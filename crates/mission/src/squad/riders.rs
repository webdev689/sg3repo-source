//! Squadmates in a called vehicle. They get in with the commander they follow, the roof gun first and then the seats
//! behind, fire that gun in short pulls, and get out when that commander leaves it behind or when they are wanted on
//! foot. None of them drives, and a commander who wants a seat one of them has is given it.

use super::{FRESH, Mate, Order, RISES, Squad, apart};
use crate::extraction::{CIRCLE, Phase as Exit};
use crate::foes::navigation::RADIUS;
use crate::maths::{clamp, max, min};
use crate::operation::Operation;
use crate::ordnance::sight::unit_of;
use crate::parts::Action;
use crate::run::Run;
use crate::traversal::Motion;
use crate::vehicle::Vehicle;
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
    /// Whether they could take a seat, for all they are told and have to do. A commander's own soldier waits on foot
    /// for whoever plays them.
    fn free_to_ride(&self) -> bool {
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
    fn left_behind(&self, car: &Vehicle) -> bool {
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

    /// The seat one on foot may have by the commander they follow, who is the player, and where they get in.
    pub(super) fn lift_for(&self, at: usize) -> Option<(Seat, [f64; 2])> {
        let car = self
            .vehicle(self.gunner?.car)
            .filter(|car| (car.roam.is_some() || self.personnel_carrier(car)) && car.intact())?;
        let (squad, land) = (self.squad.as_deref()?, self.land.as_deref()?);
        let goes = |mate: &&Mate| {
            let idle = !squad.busy(mate.slot) && !squad.carries(mate.slot);
            mate.free_to_ride() && mate.seat.is_none() && idle && squad.leads(self.seat, mate)
        };
        let mate = Some(&squad.mates[at]).filter(goes)?;
        if self.left_behind(car) {
            return None;
        }
        let before = squad.mates[..at].iter().filter(goes).count();
        let field = self.personnel_carrier(car);
        let chair = CHAIRS
            .into_iter()
            .filter(|&chair| (!field || chair != Chair::Gun) && self.open_chair(car, chair))
            .nth(before)?;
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
        if self.personnel_carrier(&car) {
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

    /// Gets one of them out and onto their feet beside the hull, where one told to hold a place holds that one.
    pub(super) fn get_out(&mut self, at: usize) {
        let Some(seat) = self.squad.as_mut().and_then(|squad| squad.mates[at].seat.take()) else { return };
        let Some(car) = self.vehicle(seat.car).copied() else { return };
        let [x, height, z] = self.step_out(&car, seat.chair);
        let Some(squad) = &mut self.squad else { return };
        let mate = &mut squad.mates[at];
        let me = &mut mate.body;
        (me.x, me.y, me.z, me.motion) = (x, height + 1.61, z, Motion::standing(height));
        (me.vx, me.vz) = (0., 0.);
        if matches!(mate.order, Order::Hold(_)) {
            mate.order = Order::Hold([x, height, z]);
        }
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
        let led = self.gunner.map_or(car.gap(self.player.x, self.player.z) < STAYS, |gunner| gunner.car == seat.car);
        let carrier = self.personnel_carrier(&car);
        let dismount = carrier && self.gunner.is_none();
        if self.passenger_stop(&car)
            && (!free || !led || dismount || self.left_behind(&car))
            && (!carrier || self.safe_exit(&car, seat.chair).is_some())
        {
            return self.get_out(at);
        }
        if !carrier && seat.chair != Chair::Gun && !car.racked() && self.open_chair(&car, Chair::Gun) {
            self.take_chair(at, Seat { chair: Chair::Gun, ..seat });
        }
        let guns = seat.chair.guns(&car);
        let mark = self.with_squad(|squad, run| {
            let mate = &mut squad.mates[at];
            let ([x, y, z], me) = (car.point(car.frame.mount().ring), &mut mate.body);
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
        mind.looks -= dt;
        if mind.looks <= 0. {
            mind.looks = max(0., min(LOOKS, mind.looks + LOOKS));
            let rolls = car.roam.is_some_and(|roam| roam.tumbles());
            let id = self.pick(run, at).filter(|_| !rolls).map(|index| run.host[index].id);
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
