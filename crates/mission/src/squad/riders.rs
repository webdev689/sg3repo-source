//! Squadmates in a called vehicle. They get in with the commander they follow, the roof gun first and then the seats
//! behind, fire that gun in short pulls, and get out when that commander leaves it behind or when they are wanted on
//! foot. Only a direct escort order gives a recruit the wheel. A commander always has first claim.

use super::{FRESH, HEARS, Mate, Order, RISES, Squad, apart};
use crate::extraction::{CIRCLE, Phase as Exit};
use crate::foes::navigation::RADIUS;
use crate::maths::{clamp, max, min};
use crate::operation::Operation;
use crate::ordnance::sight::unit_of;
use crate::parts::Action;
use crate::run::Run;
use crate::traversal::Motion;
use crate::vehicle::Vehicle;
use crate::vehicle::arms::Arms;
use crate::vehicle::gunner::BOARDS;
use crate::vehicle::seats::{CARRIES, Chair};

/// Every seat one of them takes, the first first.
const CHAIRS: [Chair; 3] = [Chair::Gun, Chair::Left, Chair::Right];
/// How far from the hull their commander may be, metres, before they get out too: whoever only changes seats, or looks
/// round outside, finds them where they were.
const STAYS: f64 = 5.;
/// How far beside the hull they go to get in.
const DOOR: f64 = 0.8;
/// Seconds between two looks round from the roof, and from a new target to the first round at it.
const LOOKS: f64 = 0.2;
const SETTLES: f64 = 0.3;
/// How near the barrel must be to its mark before they fire, radians.
const ON: f64 = 0.05;
/// The fewest rounds of a pull and how many more it may be, which keeps the gun from jamming, and the same of the
/// seconds they let it cool for.
const PULL: [f64; 2] = [5., 4.];
const RESTS: [f64; 2] = [1., 1.1];
/// How wide of their mark a round may go, metres, and how much more for each metre it is off.
const STRAY: [f64; 2] = [0.35, 0.014];

/// The seat one of them has, and in which vehicle.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Seat {
    pub car: u32,
    pub chair: Chair,
}

impl Mate {
    /// Told in their seat to hold where they are, which is wherever they get out of it.
    fn holds_seat(&self) -> bool {
        self.order == Order::Hold([self.body.x, self.body.motion.height, self.body.z])
    }

    /// Whether they could take a seat, for all they are told and have to do. A commander's own soldier waits on foot
    /// for whoever plays them.
    pub(super) fn free_to_ride(&self) -> bool {
        let told = matches!(self.order, Order::Hold(_)) || self.errand.is_some();
        self.up() && self.own.is_none() && !told
    }
}

impl Run {
    /// The vehicle an enemy finds the player in, or whoever stands in the player's place.
    pub(crate) fn rides_in(&self) -> Option<u32> {
        let double = self.squad.as_deref().and_then(|squad| Some(&squad.mates[squad.stand_in?]));
        match double.filter(|mate| mate.own.is_none()) {
            Some(mate) => mate.seat.map(|seat| seat.car),
            None => self.gunner.map(|gunner| gunner.car),
        }
    }

    /// The hull around a specific soldier, even during another soldier's turn.
    pub(crate) fn carrier_of(&self, pad: u32) -> Option<u32> {
        if pad == self.squad.as_ref().map_or(0, |squad| squad.me) {
            return self.gunner.map(|gunner| gunner.car);
        }
        let mate = self.squad.as_ref()?.mate(pad)?;
        mate.seat.map(|seat| seat.car).or_else(|| mate.own.as_ref()?.gunner.map(|gunner| gunner.car))
    }

    /// Every squadmate in a called vehicle: their pad, the vehicle and the seat.
    pub(crate) fn riders(&self) -> impl Iterator<Item = (u32, u32, Chair)> {
        let mates = self.squad.iter().flat_map(|squad| &squad.mates);
        mates.filter_map(|mate| mate.seat.map(|seat| (mate.slot, seat.car, seat.chair)))
    }

    /// Whether neither a commander nor a squadmate has a seat.
    fn open_chair(&self, car: &Vehicle, chair: Chair) -> bool {
        self.vacant_chair(car, chair) && !self.riders().any(|(_, id, taken)| id == car.id && taken == chair)
    }

    /// Whether the way out goes without whoever sits in a vehicle where it is.
    pub(super) fn left_behind(&self, car: &Vehicle) -> bool {
        let exit = self.operation.as_deref().map(Operation::exit);
        exit.is_some_and(|exit| exit.phase == Exit::Closing && apart([car.x, car.z], [exit.x, exit.z]) > CIRCLE * 0.8)
    }

    /// A field Panther's commander already controls both the steering and gun. Its army keeps
    /// the running gear separately, so a passenger must check the actual crew's suspension.
    fn personnel_carrier(&self, car: &Vehicle) -> bool {
        car.fielded && matches!(self.operation.as_deref(), Some(Operation::Conquest(fight)) if fight.rear_seats(car))
    }

    fn passenger_stop(&self, car: &Vehicle) -> bool {
        car.stands_by()
            || matches!(self.operation.as_deref(),Some(Operation::Conquest(fight)) if fight.passenger_stop(car))
    }

    /// A named driver keeps the same commander even while another commander is taking their turn.
    fn escort_goal(&self, mate: &Mate, car: &Vehicle) -> Option<[f64; 2]> {
        let squad = self.squad.as_ref()?;
        let owner = squad.owners[mate.slot as usize];
        if mate.escort.as_ref()?.id() != car.id
            || !mate.free_to_ride()
            || squad.is_away(owner)
            || squad.busy(mate.slot)
            || squad.carries(mate.slot)
            || self.left_behind(car)
            || !car.intact()
            || !car.running
            || car.fielded
            || car.hostile
            || car.roam?.by != owner
        {
            return None;
        }
        if self.seat == owner {
            return (!self.fallen() && !self.dead).then_some([self.player.x, self.player.z]);
        }
        squad
            .mates
            .iter()
            .find(|other| other.up() && other.own.as_ref().is_some_and(|own| own.seat == owner))
            .map(Mate::at)
    }

    /// Do not strand a recruit by a wreck, a commandeered vehicle or an unreachable door.
    pub(super) fn check_driver(&mut self, at: usize) {
        let Some(mate) = self.squad.as_ref().map(|squad| &squad.mates[at]) else { return };
        let Some(order) = &mate.escort else { return };
        let valid = self.vehicle(order.id()).is_some_and(|car| {
            self.escort_goal(mate, car).is_some()
                && (mate.seat.is_some() || order.waiting(self.t) && self.open_chair(car, Chair::Wheel))
        });
        if !valid && let Some(squad) = &mut self.squad {
            squad.mates[at].escort = None;
        }
    }

    /// The vehicle pass calls the driver once. Leave the squad in the run for navigation, collision
    /// and friendly-fire checks, even when the wheel belongs to another commander's recruit.
    pub(crate) fn drive_escort(&mut self, car: &Vehicle, dt: f64) -> bool {
        let seat = Seat { car: car.id, chair: Chair::Wheel };
        let Some(squad) = &self.squad else { return false };
        let Some(at) = squad.mates.iter().position(|mate| mate.seat == Some(seat)) else { return false };
        let Some(goal) = self.escort_goal(&squad.mates[at], car) else { return false };
        let Some(mut order) = self.squad.as_mut().and_then(|squad| squad.mates[at].escort.take()) else { return false };
        order.drive(self, car, dt, goal);
        if let Some(mate) = self.squad.as_mut().and_then(|squad| squad.mates.get_mut(at))
            && mate.seat == Some(seat)
        {
            mate.escort = Some(order);
        }
        true
    }

    /// Pair one free recruit with an escort driver. Only an armed Panther has a second job to fill.
    fn escort_roof(&self, at: usize) -> Option<&Vehicle> {
        let squad = self.squad.as_ref()?;
        let willing = |mate: &Mate| {
            mate.free_to_ride()
                && mate.seat.is_none()
                && mate.escort.is_none()
                && squad.obeys(self.seat, mate)
                && !squad.busy(mate.slot)
                && !squad.carries(mate.slot)
        };
        if !willing(&squad.mates[at]) {
            return None;
        }
        let cars = squad
            .mates
            .iter()
            .filter(|driver| squad.obeys(self.seat, driver))
            .filter_map(|driver| self.vehicle(driver.escort.as_ref()?.id()));
        cars.filter(|car| {
            car.fitted() == Arms::Roof && car.intact() && car.rounds()[0] > 0 && self.open_chair(car, Chair::Gun)
        })
        .find(|car| {
            let near = |mate: &Mate| car.gap(mate.body.x, mate.body.z);
            squad
                .mates
                .iter()
                .filter(|mate| willing(mate) && near(mate) < HEARS)
                .min_by(|a, b| near(a).total_cmp(&near(b)))
                .is_some_and(|mate| mate.slot == squad.mates[at].slot)
        })
    }

    /// The seat one on foot may have by the commander they follow, or the wheel they were sent to.
    pub(super) fn lift_for(&self, at: usize) -> Option<(Seat, [f64; 2])> {
        let (squad, land) = (self.squad.as_deref()?, self.land.as_deref()?);
        let mate = &squad.mates[at];
        if mate.seat.is_some() {
            return None;
        }
        let (car, chair) = if let Some(order) = &mate.escort {
            (self.vehicle(order.id())?, Chair::Wheel)
        } else if self.gunner.is_none() {
            (self.escort_roof(at)?, Chair::Gun)
        } else {
            let car = self
                .vehicle(self.gunner?.car)
                .filter(|car| (car.roam.is_some() || self.personnel_carrier(car)) && car.intact())?;
            let goes = |mate: &&Mate| {
                let idle = !squad.busy(mate.slot) && !squad.carries(mate.slot);
                mate.free_to_ride()
                    && mate.seat.is_none()
                    && mate.escort.is_none()
                    && idle
                    && squad.leads(self.seat, mate)
            };
            if !goes(&mate) || self.left_behind(car) {
                return None;
            }
            let before = squad.mates[..at].iter().filter(goes).count();
            let field = self.personnel_carrier(car);
            let chair = CHAIRS
                .into_iter()
                .filter(|&chair| (!field || chair != Chair::Gun) && self.open_chair(car, chair))
                .nth(before)?;
            (car, chair)
        };
        let ([half, _, long], [across, ahead]) = (car.frame.size(), car.local(mate.body.x, mate.body.z));
        let near = if across < 0. { -half - DOOR } else { half + DOOR };
        let sides = [near, -near].map(|aside| car.point([aside, 0., -clamp(ahead, -long * 0.6, long * 0.6)]));
        let door = sides.into_iter().map(|[x, _, z]| [x, z]).find(|&[x, z]| land.free(x, z, RADIUS))?;
        Some((Seat { car: car.id, chair }, door))
    }

    /// Gets one of them in, if they stand by the hull and it stands for them.
    pub(super) fn get_in(&mut self, at: usize, seat: Seat) {
        let Some(car) = self.vehicle(seat.car).copied() else { return };
        if !self.passenger_stop(&car) {
            return;
        }
        if car.fielded || seat.chair.drives() {
            let Some(mate) = self.squad.as_ref().and_then(|squad| squad.mates.get(at)) else { return };
            if !self.open_chair(&car, seat.chair)
                || !car.boarding_path(self, &mate.body)
                || self.safe_exit(&car, seat.chair).is_none()
            {
                return;
            }
        }
        let Some(squad) = &mut self.squad else { return };
        let risen = self.t >= squad.mates[at].fresh - FRESH + RISES;
        let mate = &mut squad.mates[at];
        let level = (mate.body.motion.height - car.y).abs() < 1.8;
        if !risen || !level || !car.running || car.gap(mate.body.x, mate.body.z) > BOARDS {
            return;
        }
        mate.seat = Some(seat);
        (mate.action, mate.act, mate.aim, mate.sprint) = (Action::Idle, 0., 0., false);
        (mate.body.vx, mate.body.vz) = (0., 0.);
        mate.mind = super::Mind::new(mate.slot);
        self.sound_at("board", car.x, car.z);
    }

    /// Gets one of them out and onto their feet beside the hull, where one told to hold in their seat holds.
    pub(super) fn get_out(&mut self, at: usize) {
        let Some(seat) = self.squad.as_mut().and_then(|squad| squad.mates[at].seat.take()) else { return };
        if let Some(squad) = &mut self.squad {
            squad.mates[at].escort = None;
        }
        let Some(car) = self.vehicle(seat.car).copied() else { return };
        let [x, height, z] = self.step_out(&car, seat.chair);
        let Some(squad) = &mut self.squad else { return };
        let mate = &mut squad.mates[at];
        if mate.holds_seat() {
            mate.order = Order::Hold([x, height, z]);
        }
        let me = &mut mate.body;
        (me.x, me.y, me.z, me.motion) = (x, height + 1.61, z, Motion::standing(height));
        (me.vx, me.vz) = (0., 0.);
        (mate.trace, mate.mind) = (None, super::Mind::new(mate.slot));
        self.sound_at("board", car.x, car.z);
    }

    /// A commander wants a seat: the squadmate who has it takes another, or gets out where there is none.
    pub(crate) fn make_room(&mut self, id: u32, chair: Chair) {
        let has = |mate: &Mate| mate.seat == Some(Seat { car: id, chair });
        let Some(at) = self.squad.as_ref().and_then(|squad| squad.mates.iter().position(has)) else { return };
        let Some(car) = self.vehicle(id).copied() else { return };
        match CHAIRS.into_iter().find(|&chair| self.open_chair(&car, chair)) {
            Some(chair) => self.take_chair(at, Seat { car: id, chair }),
            None => self.get_out(at),
        }
    }

    fn take_chair(&mut self, at: usize, seat: Seat) {
        if let Some(squad) = &mut self.squad {
            squad.mates[at].escort = None;
            squad.mates[at].seat = Some(seat);
        }
    }

    /// Everyone of the squad in a vehicle that is lost is thrown out of it, as whoever else is in it is.
    pub(crate) fn throw_out(&mut self, id: u32, harm: impl Fn(&mut Self)) {
        for at in 0..self.squad.as_ref().map_or(0, |squad| squad.mates.len()) {
            let Some(mate) = self.squad.as_ref().map(|squad| &squad.mates[at]) else { return };
            let slot = mate.slot;
            if mate.seat.is_some_and(|seat| seat.car == id) {
                self.get_out(at);
                self.stand_in(slot);
                harm(self);
                self.stand_back();
            }
        }
    }

    /// A tick of one of them in a seat, in place of all they do on foot.
    pub(super) fn ride_along(&mut self, at: usize, dt: f64) {
        let Some(mate) = self.squad.as_ref().map(|squad| &squad.mates[at]) else { return };
        let Some(seat) = mate.seat else { return };
        let free = mate.free_to_ride();
        let Some(car) = self.vehicle(seat.car).filter(|car| car.alive()).copied() else { return self.get_out(at) };
        if !car.intact() {
            return; // The wreck pass owns the ejection and its injury.
        }
        let paired = seat.chair == Chair::Gun
            && self.squad.as_ref().is_some_and(|squad| {
                squad.mates.iter().any(|driver| {
                    squad.obeys(self.seat, driver)
                        && driver.escort.as_ref().is_some_and(|assignment| assignment.id() == seat.car)
                })
            });
        let led = paired
            || self.gunner.map_or(car.gap(self.player.x, self.player.z) < STAYS, |gunner| gunner.car == seat.car);
        let carrier = self.personnel_carrier(&car);
        let driver = seat.chair.drives();
        let dismount = if driver { mate.escort.is_none() } else { !led || carrier && self.gunner.is_none() };
        if self.passenger_stop(&car)
            && (!free || dismount || self.left_behind(&car))
            && (!car.fielded || self.safe_exit(&car, seat.chair).is_some())
        {
            return self.get_out(at);
        }
        if !driver && !carrier && seat.chair != Chair::Gun && !car.racked() && self.open_chair(&car, Chair::Gun) {
            self.take_chair(at, Seat { chair: Chair::Gun, ..seat });
        }
        let guns = !driver && seat.chair.guns(&car);
        let mark = self.with_squad(|squad, run| {
            let mate = &mut squad.mates[at];
            let [x, y, z] = car.point(car.frame.mount().ring);
            if mate.holds_seat() {
                mate.order = Order::Hold([x, y - 0.8, z]);
            }
            let me = &mut mate.body;
            (me.x, me.y, me.z, me.motion) = (x, y + 0.8, z, Motion::standing(y - 0.8));
            (me.yaw, me.pitch) = (if guns { car.turret.yaw } else { car.yaw }, 0.);
            mate.handle();
            squad.mend(run, at, None, dt);
            if guns { squad.watch(run, at, &car, dt) } else { None }
        });
        if let Some(mark) = mark.flatten() {
            self.roof_burst(at, &car, mark, dt);
        }
    }

    /// The barrel follows their mark, and a round leaves it once it is there.
    fn roof_burst(&mut self, at: usize, car: &Vehicle, mark: [f64; 3], dt: f64) {
        let Some(off) = self.car(car.id).map(|car| car.swings(mark, dt)) else { return };
        let settled = self.with_squad(|squad, run| {
            let mind = &mut squad.mates[at].mind;
            mind.aimed = if off < ON { mind.aimed + dt } else { 0. };
            mind.aimed >= SETTLES && run.t >= mind.rests && squad.clear(run, at, mark)
        });
        let ready = !car.turret.locked && car.turret.wait <= 0. && car.rounds()[0] > 0;
        if settled != Some(true) || !ready {
            return;
        }
        let Some(car) = self.pull(car.id) else { return };
        let now = self.t;
        let (from, Some(squad)) = (car.muzzle(), &mut self.squad) else { return };
        let mut draw = |[least, more]: [f64; 2]| least + more * squad.random.draw();
        let wide = STRAY[0] + STRAY[1] * apart([from[0], from[2]], [mark[0], mark[2]]);
        let by = [1., 0.5, 1.].map(|share| wide * share * draw([-1., 2.]));
        let (pull, rests) = (draw(PULL) as u32, draw(RESTS));
        let mind = &mut squad.mates[at].mind;
        mind.pull = if mind.pull == 0 { pull } else { mind.pull };
        mind.pull -= 1;
        if mind.pull == 0 {
            mind.rests = now + rests;
        }
        squad.acting = Some(at);
        self.sound("turretShot");
        let way = core::array::from_fn(|i| mark[i] + by[i] - from[i]);
        let shot = self.roof_round(&car, unit_of(way), CARRIES);
        if let Some(squad) = &mut self.squad {
            squad.mates[at].trace = Some(shot);
            squad.acting = None;
        }
    }
}

impl Squad {
    /// Whom one of them at the roof gun shoots at, and where that one is hit.
    fn watch(&mut self, run: &Run, at: usize, car: &Vehicle, dt: f64) -> Option<[f64; 3]> {
        let mind = &mut self.mates[at].mind;
        if car.roam.is_some_and(|roam| roam.tumbles()) {
            mind.roof = None;
            mind.target = None;
            return None;
        }
        mind.looks -= dt;
        if let Some(Operation::Conquest(fight)) = run.operation.as_deref() {
            if mind.looks <= 0. {
                mind.looks = max(0., min(LOOKS, mind.looks + LOOKS));
                let next = fight.roof_target(run, car);
                if mind.roof.zip(next).is_none_or(|(a, b)| apart([a[0], a[2]], [b[0], b[2]]) > 6.) {
                    (mind.aimed, mind.pull) = (0., 0);
                }
                mind.roof = next;
            }
            return mind.roof;
        }
        if mind.looks <= 0. {
            mind.looks = max(0., min(LOOKS, mind.looks + LOOKS));
            let id = self.pick(run, at).map(|index| run.host[index].id);
            let mind = &mut self.mates[at].mind;
            if id != mind.target {
                (mind.target, mind.aimed, mind.pull) = (id, 0., 0);
            }
        }
        let target = self.mates[at].mind.target?;
        let foe = run.host.iter().find(|foe| foe.id == target && foe.hp > 0. && !foe.phased())?;
        self.mark(run, at, foe).map(|(point, _)| point)
    }
}
