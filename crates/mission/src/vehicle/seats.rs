//! The Panther has four seats. Without a turret, its gunner’s seat holds another rider.
//! The Meerkat and Mastiff have one seat each. Their pilots also aim the gun.
//! Every seat is seen from outside. The hull takes hits for its occupants.

use super::arms::Arms;
use super::boom::Boom;
use super::crash::Ground;
use super::drive::{Controls, follow};
use super::gunner::{BOARDS, Gunner, Met};
use super::turret::{Sights, way};
use super::{Frame, Vehicle};
use crate::events::{Command, Held};
use crate::json::Writer;
use crate::maths::{angle, clamp, hypot, max, mix};
use crate::operation::{Hands, Operation};
use crate::ordnance::sight::along;
use crate::parts::{Action, Player};
use crate::run::Run;
use crate::squad::Cause;

/// Seconds E is held to get in or out.
const TAKES: f64 = 0.4;
/// How far the Panther's gun carries and the Meerkat's sight looks for its mark, and the seconds between two looks.
pub(crate) const CARRIES: f64 = 77.;
const LOOKS: f64 = 95.;
const EVERY: f64 = 0.032;
/// How far down and up the Meerkat's gunner looks, and the Panther's over how its hull leans.
const MEERKAT_LOOKS: [f64; 2] = [-0.72, 0.62];
const MASTIFF_LOOKS: [f64; 2] = [-0.88, 0.78];
/// How high the camera swings over a vehicle whoever drives or rides sees by, and where it starts.
const LIFTS: [f64; 2] = [0.035, 1.14];
const LIFT: f64 = 0.235;
/// Seconds the driver's view is left where it was turned, and how fast it comes back behind after that.
const STAYS: f64 = 0.54;
const RETURNS: f64 = 3.4;
/// How far off its plates a hull is bitten, so that it is not in the way of its own bite.
const SKIN: f64 = 0.05;
/// Seconds between two sparks of a repair.
const SPARKS: f64 = 0.185;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Chair {
    Wheel,
    Gun,
    Left,
    Right,
}

impl Chair {
    pub(crate) const fn name(self) -> &'static str {
        match self {
            Self::Wheel => "wheel",
            Self::Gun => "gun",
            Self::Left => "left",
            Self::Right => "right",
        }
    }

    pub(crate) const fn drives(self) -> bool {
        matches!(self, Self::Wheel)
    }

    /// Whether it has the vehicle's gun, where there is one.
    pub(crate) fn guns(self, car: &Vehicle) -> bool {
        !car.racked() && matches!((self, car.frame), (Self::Gun, _) | (Self::Wheel, Frame::Meerkat | Frame::Mastiff))
    }
}

/// What a seat's view keeps from one tick to the next.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct View {
    boom: Boom,
    /// The hull's heading as it was, and how it leans along the gun.
    heading: f64,
    lean: f64,
    /// How far round the vehicle the view is turned, and how long it has been let be.
    orbit: f64,
    still: f64,
    /// Seconds its driver has asked it to go and it has not.
    stuck: f64,
    /// When the gunner's sight last looked for its mark, and where a round fired then would have come down.
    looked: f64,
    falls: Option<[f64; 3]>,
}

/// What E does at a called vehicle.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Door {
    In(u32, Chair),
    Out,
}

impl Vehicle {
    /// A field crew offers a pickup only on the same level and with a clear path to the door.
    pub(crate) fn boarding_path(&self, run: &Run, body: &Player) -> bool {
        (body.motion.height - self.y).abs() < 1.8
            && (!self.fielded
                || run.land.as_deref().is_some_and(|land| land.straight([body.x, body.z], [self.x, self.z], 0.15)))
    }

    /// Whether it stands still enough, or lies, for anybody to get in or out.
    pub(crate) fn stands_by(&self) -> bool {
        self.roam.is_some_and(|roam| roam.tipped() || roam.settled(self, 3.))
    }
}

impl Run {
    /// Whether the player sits in a vehicle that was called down.
    pub(crate) fn riding(&self) -> bool {
        self.gunner.is_some_and(|gunner| self.vehicle(gunner.car).is_some_and(|car| car.roam.is_some()))
    }

    /// Whether a seat is there and no commander has it. A squadmate gives theirs up to one.
    pub(crate) fn vacant_chair(&self, car: &Vehicle, chair: Chair) -> bool {
        (car.frame == Frame::Panther || chair == Chair::Wheel)
            && !self.gunners().iter().any(|(_, gunner)| gunner.car == car.id && gunner.chair == chair)
    }

    /// The called vehicle the player could get into from where they stand.
    fn boardable(&self) -> Option<&Vehicle> {
        if self.gunner.is_some() || self.occupied() || self.attends() || self.laden() || !self.utility_ready() {
            return None;
        }
        let me = &self.player;
        let near = self
            .vehicles
            .iter()
            .filter(|car| !car.hostile && car.intact() && car.running && car.gap(me.x, me.z) < BOARDS);
        let left = |id: u32| matches!(self.operation.as_deref(), Some(Operation::Conquest(fight)) if fight.left(id));
        near.filter(|car| car.stands_by() && !left(car.id))
            .filter(|car| car.boarding_path(self, me))
            .min_by(|a, b| a.gap(me.x, me.z).total_cmp(&b.gap(me.x, me.z)))
    }

    /// What E would do here, where the mission has nothing for it.
    fn door(&self) -> Option<Door> {
        if self.riding() {
            return self.vehicle(self.gunner?.car)?.intact().then_some(Door::Out);
        }
        let car = self.boardable()?;
        let chairs = [Chair::Wheel, Chair::Gun, Chair::Left, Chair::Right];
        let chair = chairs.into_iter().find(|&chair| self.vacant_chair(car, chair))?;
        Some(Door::In(car.id, chair))
    }

    /// Whether the mission has something for E where the player stands, which goes before any door.
    fn spoken_for(&self) -> bool {
        self.operation.as_ref().is_some_and(|operation| operation.busy(self))
            || self.front.as_ref().is_some_and(|front| front.offered(self).is_some())
    }

    fn offered_door(&self) -> Option<(Door, f64)> {
        if self.spoken_for() { None } else { self.door().map(|door| (door, TAKES)) }
    }

    /// A tick of E held, or not, by a vehicle. Whether it has it, so that the mission does not.
    pub(crate) fn work_door(&mut self, held: bool, dt: f64) -> bool {
        let offered = self.offered_door();
        let mut hands = core::mem::replace(&mut self.hatch, Hands::empty());
        let done = hands.work(held, || offered, dt);
        if held && offered.is_none() && self.spoken_for() {
            hands.spend();
        }
        self.hatch = hands;
        match done {
            Some(Door::In(car, chair)) => self.climb_in(car, chair),
            Some(Door::Out) => self.climb_out(),
            None => {}
        }
        offered.is_some() || done.is_some()
    }

    /// The commands of a vehicle, for whoever is in one or beside it. Whether it took the key.
    pub(crate) fn vehicle_command(&mut self, command: Command) -> bool {
        let chair = match command {
            Command::SeatGun => Chair::Gun,
            Command::SeatLeft => Chair::Left,
            Command::SeatRight => Chair::Right,
            Command::Jump if self.riding() => {
                if let Some(seat) = self.gunner.filter(|seat| seat.chair.drives())
                    && let Some(car) = self.car(seat.car)
                    && car.frame == Frame::Mastiff
                    && car.running
                    && car.intact()
                    && let Some(roam) = &mut car.roam
                {
                    roam.ask_boost();
                }
                return true;
            }
            Command::Reload if self.riding() => {
                self.recover_vehicle();
                return true;
            }
            _ => return false,
        };
        if self.riding() {
            if self.gunner.is_some_and(|gunner| gunner.chair == chair) {
                self.climb_out();
            }
        } else if let Some(car) = self.boardable().filter(|car| self.vacant_chair(car, chair)).map(|car| car.id) {
            self.climb_in(car, chair);
        }
        true
    }

    fn climb_in(&mut self, id: u32, chair: Chair) {
        let Some(car) = self.vehicle(id).copied() else { return };
        self.make_room(id, chair);
        self.clear_incoming();
        self.cancel_burst();
        self.patch = None;
        self.put_by();
        self.douse();
        self.service.owed = false;
        self.pose(Action::Idle);
        (self.player.vx, self.player.vz, self.sprint, self.aim) = (0., 0., false, 0.);
        let view = View { heading: car.yaw, looked: -1., ..View::default() };
        self.gunner = Some(Gunner {
            car: id,
            sights: Sights::new(car.frame),
            controls: Controls::default(),
            handbrake: false,
            chair,
            view,
        });
        let (yaw, pitch) = if chair.guns(&car) { (car.turret.yaw, -0.05) } else { (car.yaw, -LIFT) };
        (self.player.yaw, self.player.pitch) = (angle(yaw), pitch);
        self.sit(&car);
        self.sound(if car.frame == Frame::Panther { "board" } else { "hatch" });
    }

    fn climb_out(&mut self) {
        let Some((gunner, car)) = self.gunner.and_then(|gunner| Some((gunner, *self.vehicle(gunner.car)?))) else {
            return;
        };
        if !car.intact() {
            return;
        }
        if car.frame == Frame::Mastiff && !car.stands_by() {
            return self.advise("Wait for the Mastiff to settle");
        }
        if car.frame == Frame::Meerkat && car.motion.speed.abs() > 3. {
            return self.advise("Slow down first");
        }
        if car.roam.is_some_and(|roam| roam.tumbles() && !roam.tipped()) {
            return self.advise("Wait for the Panther to settle");
        }
        if car.fielded && self.safe_exit(&car, gunner.chair).is_none() {
            return self.advise("Exit blocked");
        }
        self.leave_gun();
        self.player.pitch = if car.frame == Frame::Panther { -0.1 } else { -0.05 };
        if !gunner.chair.guns(&car) {
            self.player.yaw = car.yaw;
        }
        self.sound(if car.frame == Frame::Panther { "board" } else { "hatch" });
    }

    /// A tick in a called vehicle, in place of all that a soldier on foot does.
    pub(super) fn rides(&mut self, held: &Held, dt: f64) {
        let Some(mut gunner) = self.gunner else { return };
        let Some(car) = self.vehicle(gunner.car).filter(|car| car.intact()).copied() else { return };
        let guns = gunner.chair.guns(&car);
        (self.sprint, self.action) = (false, Action::Idle);
        self.aim = mix(self.aim, if held.aim && guns { 1. } else { 0. }, 1. - libm::exp(-dt * 9.));
        if gunner.chair.drives() {
            self.drives(&mut gunner.view, &car, held, dt);
        }
        // What it ran into may have been its end.
        let Some(car) = self.vehicle(gunner.car).filter(|car| car.intact()).copied() else { return };
        self.sit(&car);
        self.look_from(&mut gunner, &car, held, dt);
        if guns {
            self.guns(&mut gunner, held, dt);
        }
        self.gunner = Some(gunner);
    }

    /// The wheel and the pedals, and a repair where it stands.
    fn drives(&mut self, view: &mut View, car: &Vehicle, held: &Held, dt: f64) {
        let Some(roam) = car.roam else { return };
        let walker = car.frame == Frame::Mastiff;
        let (ahead, right) = (clamp(held.z, -1., 1.), clamp(held.x, -1., 1.));
        let push = if walker { hypot(&[ahead, right]) } else { ahead.abs() };
        let mends = held.mend && push == 0. && roam.condition.needs_mending() && !roam.tumbles();
        let brake = held.brake || mends;
        // The pilot walks relative to the camera even with the hips facing across the sight line.
        let (throttle, steer) = if walker {
            let (sin, cos) = libm::sincos(self.player.yaw - car.yaw);
            (ahead * cos - right * sin, ahead * sin + right * cos)
        } else {
            (ahead, right)
        };
        let sprint = held.sprint && (!walker || (!brake && push > 0.));
        self.roams(car.id, Controls { throttle, steer, brake }, sprint, dt);
        let Some(car) = self.car(car.id).filter(|car| car.intact()) else { return };
        let still = car.roam.is_some_and(|roam| roam.settled(car, 0.24));
        let pace = if walker { hypot(&[car.motion.speed, car.motion.slip]) } else { car.motion.speed.abs() };
        view.stuck = if push > 0.3 && pace < 0.4 && !(walker && brake) {
            view.stuck + dt
        } else if pace > 1. {
            0.
        } else {
            max(0., view.stuck - dt)
        };
        let (at, frame) = (*car, car.frame);
        let Some(roam) = &mut car.roam else { return };
        let was = roam.condition.service;
        let whole = roam.condition.mend(mends && still, dt);
        let (now, beat) = (roam.condition.service, |service: f64| libm::floor(service * 1.45 / SPARKS));
        if whole || now > 0. && beat(now) != beat(was) {
            let side = if beat(now) % 2. == 0. { 1. } else { -1. };
            let spot = match frame {
                Frame::Panther => [0.89 * side, 1.26, -2.69],
                Frame::Meerkat => [1.44 * side, 1.8, -2.92],
                Frame::Mastiff => [0.82 * side, 1.44, -0.63],
            };
            self.happened("mend", at.point(spot), [0., 1., 0.], "metal", if whole { 1. } else { 0. });
        }
        if whole {
            self.sound("repair");
            self.advise(match frame {
                Frame::Panther => "Panther repaired",
                Frame::Meerkat => "Meerkat repaired",
                Frame::Mastiff => "Mastiff repaired",
            });
        }
    }

    /// Where a seat's view looks: the gunners' own, and the driver's and the riders' round the vehicle.
    fn look_from(&mut self, gunner: &mut Gunner, car: &Vehicle, held: &Held, dt: f64) {
        let view = &mut gunner.view;
        let carried = angle(car.yaw - view.heading);
        view.heading = car.yaw;
        let rolling = car.roam.is_some_and(|roam| roam.tumbles());
        let me = &mut self.player;
        match (car.frame, gunner.chair) {
            (Frame::Meerkat | Frame::Mastiff, _) => {
                let slow = if held.aim { 0.58 } else { 1. };
                let [low, high] = if car.frame == Frame::Mastiff { MASTIFF_LOOKS } else { MEERKAT_LOOKS };
                me.yaw = angle(me.yaw + held.turn * dt * 2.15 * slow);
                me.pitch = clamp(me.pitch + held.tilt * dt * 1.29 * slow, low, high);
            }
            (Frame::Panther, Chair::Gun) if !car.racked() => {
                let (slow, was) = (if held.aim { 0.55 } else { 1. }, view.lean);
                if !rolling {
                    let aside = me.yaw - car.yaw;
                    let lean = car.motion.pitch * libm::cos(aside) + car.motion.roll * libm::sin(aside);
                    view.lean = follow(was, lean, 7., dt);
                }
                let mount = car.frame.mount();
                me.yaw = angle(me.yaw + carried + held.turn * dt * 2.2 * slow);
                let pitch = me.pitch + view.lean - was + held.tilt * dt * 1.62 * slow;
                me.pitch = clamp(pitch, mount.low + view.lean, mount.high + view.lean);
            }
            _ => {
                // The page leaves the look where the hand had it. What has changed since is the hand's.
                let turned = angle(me.yaw - (car.yaw - carried) - view.orbit) + held.turn * dt * 2.94;
                view.still = if turned.abs() > 1e-5 || held.tilt != 0. { 0. } else { view.still + dt };
                view.orbit = angle(view.orbit + turned);
                if gunner.chair.drives() && view.still > STAYS && car.motion.speed.abs() > 0.8 {
                    view.orbit *= libm::exp(-dt * RETURNS);
                }
                me.yaw = angle(car.yaw + view.orbit);
                me.pitch = -clamp(-me.pitch - held.tilt * dt * 1.75, LIFTS[0], LIFTS[1]);
            }
        }
    }

    /// The gun: what its sight is on, how it is laid, and its trigger.
    fn guns(&mut self, gunner: &mut Gunner, held: &Held, dt: f64) {
        let Some(car) = self.vehicle(gunner.car).copied() else { return };
        let (Some(arms), look) = (car.arms(), [self.player.yaw, self.player.pitch]) else { return };
        let (view, line) = (&mut gunner.view, way(look[0], look[1]));
        let eye = view.boom.hang(self, &car, look, held.aim, dt);
        gunner.sights.eye = eye;
        let roof = arms == Arms::Roof;
        if roof || self.t - view.looked > EVERY {
            view.looked = self.t;
            let start = along(eye, line, view.boom.past());
            let (far, met) = self.meets(&car, start, line, if roof { CARRIES } else { LOOKS });
            gunner.sights.target = along(start, line, far);
            gunner.sights.marked = match met {
                Met::Hull(id) => self.vehicle(id).filter(|car| car.hostile && car.intact()).map(|car| car.id),
                Met::Soldier(index) => Some(self.host[index].id),
                _ if self.options.assist => self.near_middle(eye, line).map(|(id, middle)| {
                    gunner.sights.target = middle;
                    id
                }),
                _ => None,
            };
            view.falls = self.falls_on(&car);
        }
        let target = gunner.sights.target;
        let rolling = car.roam.is_some_and(|roam| roam.tumbles());
        let Some(car) = self.car(gunner.car) else { return };
        car.cycle(dt);
        if roof {
            car.point_at(target);
        } else {
            car.lay(target, dt);
        }
        let (car, cold) = (*car, !car.turret.locked);
        if roof {
            let (from, (_, way)) = (car.muzzle(), car.gun());
            gunner.view.falls = Some(along(from, way, self.meets(&car, from, way, CARRIES).0));
        }
        if !held.fire || rolling {
            return;
        }
        let Some(car) = self.pull(gunner.car) else { return };
        if roof {
            self.turret_shot(&car, car.gun().1, CARRIES);
        } else {
            self.shell(&car);
        }
        if car.turret.locked && cold {
            self.sound("turretHot");
            self.advise("Gun too hot");
        }
    }

    /// Puts a vehicle that lies on its side, or is wedged, back on its wheels.
    fn recover_vehicle(&mut self) {
        let Some(gunner) = self.gunner else { return };
        let Some(car) = self.vehicle(gunner.car).filter(|car| car.intact()).copied() else { return };
        if car.frame == Frame::Mastiff && !car.stands_by() {
            return;
        }
        let tipped = car.roam.is_some_and(|roam| roam.tipped());
        if !tipped && gunner.view.stuck < 2. {
            return;
        }
        if !gunner.chair.drives() {
            return self.advise("Leave your seat to recover");
        }
        let round = (0..=24).map(|n| (f64::from(n.min(1) + (n - n.min(1)) / 8) * 1.2, f64::from(n) * 0.785));
        let place = round.map(|(far, turn)| [car.x + far * libm::sin(turn), car.z - far * libm::cos(turn)]);
        let found = place.map(|[x, z]| Vehicle { x, z, motion: super::drive::Motion::default(), ..car }).find_map(
            |mut stands| {
                let ground = Ground::about(self, &stands);
                stands.rest(&ground);
                ((stands.y - car.y).abs() < 1.6 && ground.bump(&stands, None).is_none()).then_some(stands)
            },
        );
        let Some(stands) = found else { return self.advise("Recovery area blocked") };
        if let Some(car) = self.car(gunner.car) {
            *car = stands;
        }
        self.sound("repair");
        self.advise(match car.frame {
            Frame::Panther => "Panther recovered",
            Frame::Meerkat => "Meerkat recovered",
            Frame::Mastiff => "Mastiff recovered",
        });
    }

    /// Something hit whoever is in a called vehicle: its hull takes it, and its riders feel it. A blast reaches each of
    /// them, who all sit at one place, and the hull takes it once.
    pub(crate) fn hull_takes(&mut self, cause: Cause, [x, z]: [f64; 2], amount: f64) {
        if matches!(cause, Cause::Blast) && self.crew().any(|own| own.seat < self.seat) {
            return;
        }
        let Some(car) = self.occupied_hull().copied() else { return };
        // The field crews already resolve projectile and blast damage to their
        // vehicles. Only direct Lattice attacks reach them through a rider.
        let direct = matches!(cause, Cause::Claws | Cause::Beam);
        if car.intact() && (direct || car.roam.is_some()) {
            let eased = if self.hull_story(&car) { 0.45 } else { 1. };
            // Lattice attacks hit the hull directly, just as they do against a field crew.
            // The cabin's protection still applies to fire aimed at its riders.
            let share = if direct { 1. } else { super::driver::plate(&car) };
            self.batter_hull(car.id, amount * share * eased, [x, z], false);
        }
    }

    /// One difficulty per hull. A different passenger standing in for the player
    /// must not change either the swarm cap or the damage of the same impact.
    pub(crate) fn hull_story(&self, car: &Vehicle) -> bool {
        if car.fielded {
            // A commandeered hull has a pilot but no calling commander. Neither
            // army's unattended vehicles inherit a player's difficulty setting.
            if self.gunner.is_some_and(|gunner| gunner.car == car.id) {
                return self.options.story;
            }
            return self
                .squad
                .iter()
                .flat_map(|squad| squad.commanders())
                .any(|own| own.gunner.is_some_and(|gunner| gunner.car == car.id) && own.options.story);
        }
        let caller = car.roam.map_or(0, |roam| roam.by);
        self.squad
            .iter()
            .flat_map(|squad| squad.commanders())
            .find(|own| own.seat == caller)
            .map_or(self.options.story, |own| own.options.story)
    }

    /// Conquest keeps a Panther's or Meerkat's suspension with the field crew.
    /// Its occupants still present one physical target, just like a called hull.
    pub(crate) fn occupied_hull(&self) -> Option<&Vehicle> {
        self.vehicle(self.rides_in()?).filter(|car| car.roam.is_some() || car.fielded)
    }

    /// Where a creature finds a rider, at the nearest side of the hull on its own level.
    pub(crate) fn at_hull(&self, x: f64, z: f64) -> Option<[f64; 3]> {
        let car = self.occupied_hull()?;
        let ([half, _, long], [across, ahead]) = (car.frame.size().map(|size| size + SKIN), car.local(x, z));
        Some(car.point([clamp(across, -half, half), 0., -clamp(ahead, -long, long)]))
    }

    /// What E does beside a called vehicle, and which of its other seats are free.
    pub(crate) fn write_door(&self, out: &mut Writer<'_>) {
        let Some((door, seconds)) = self.offered_door() else { return };
        out.open("hatch", "{");
        let (does, id) = match door {
            Door::In(id, chair) => (chair.name(), id),
            Door::Out => ("out", self.gunner.map_or(0, |gunner| gunner.car)),
        };
        out.text("does", does);
        out.whole("id", id);
        out.number("held", self.hatch.held(door));
        out.number("seconds", seconds);
        if let (Door::In(..), Some(car)) = (door, self.vehicle(id)) {
            for chair in [Chair::Gun, Chair::Left, Chair::Right] {
                out.flag(chair.name(), self.vacant_chair(car, chair));
            }
        }
        out.close("}");
    }

    /// The seat the player has, for the page's camera and its display.
    pub(super) fn write_seat(&self, out: &mut Writer<'_>, gunner: &Gunner, car: &Vehicle) {
        let view = &gunner.view;
        out.text("chair", gunner.chair.name());
        let guns = gunner.chair.guns(car);
        let tilt = match (car.frame, guns) {
            (Frame::Meerkat, _) => MEERKAT_LOOKS,
            (Frame::Mastiff, _) => MASTIFF_LOOKS,
            (_, true) => [car.frame.mount().low + view.lean, car.frame.mount().high + view.lean],
            _ => [-LIFTS[1], -LIFTS[0]],
        };
        out.list("tilt", &tilt);
        out.number("stuck", view.stuck);
        if guns {
            out.list("boom", &view.boom.told());
            out.number("close", view.boom.close);
            gunner.sights.write_mark(out);
            if let Some(falls) = &view.falls {
                out.list("falls", falls);
            }
        } else {
            out.number("orbit", view.orbit);
        }
    }
}
