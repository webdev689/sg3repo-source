//! A running fight on a road, from the turret of a vehicle someone else drives. The player looks, and the gun follows
//! the look; the camera hangs behind the turret, so nobody sees inside. The mission's script says which vehicles give
//! chase and when it ends. `raider.rs` drives and fights those that do.

pub(crate) mod raider;

use crate::events::{Event, Held};
use crate::json::Writer;
use crate::maths::{clamp, hypot, max, min, mix};
use crate::parts::{Action, HitKind};
use crate::run::Run;
use crate::squad::Harm;
use crate::vehicle::drive::Controls;
use crate::vehicle::road::Road;
use crate::vehicle::{Contact, Frame, Vehicle};
use alloc::vec::Vec;
use raider::{Duty, Raider};

/// How far the camera hangs behind the turret, and beside and above it, from the hip and down the sights.
const BOOM: [f64; 2] = [7.2, 4.9];
const SHOULDER: [f64; 2] = [0.8, 1.3];
const ABOVE: [f64; 2] = [3.15, 3.25];
/// The camera looks from a little above the way the gun does.
const TIP: f64 = 0.055;
const DOWN: f64 = -0.52;
const UP: f64 = 0.8;

/// How far a round carries, and what it takes off a hull.
const REACH: f64 = 130.;
const ROUND: f64 = 8.5;
/// A round bites less past this far out, down to a share of itself at the end of its reach.
const NEAR: f64 = 34.;
const SPENT: f64 = 0.35;
/// A round between the wheels and the sills: it cuts tyres and hoses.
const RUNNING_GEAR: f64 = 0.62;
const LOW_BLOW: f64 = 1.6;
/// Armory points in one point of a hull's health.
const POINTS: f64 = 12.;
/// A target this far off the crosshair, radians, takes the aim when aim assistance is on.
const ASSIST: f64 = 0.034;

/// The crew patch the hull once it has gone this long unhit, this much a second, and no further than this.
const QUIET: f64 = 3.2;
const PATCH: f64 = 3.4;
const PATCHED: f64 = 72.;
/// How far back a wreck is still kept.
const BEHIND: f64 = 260.;

/// A vehicle on its way down from orbit in its frame: the beacon, the landing, and the frame leaving.
const LANDS: f64 = 2.39;
const LEAVES: f64 = 0.85;

/// A shell in flight, on a straight line between two places on the ground's own frame.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Shell {
    from: [f64; 3],
    to: [f64; 3],
    born: f64,
    lands: f64,
    /// It will land on the vehicle ridden, wherever that has gone.
    home: bool,
}

/// A vehicle on its way down from orbit. It joins the field, and gets its number, as it lands.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Fall {
    id: Option<u32>,
    frame: Frame,
    side: Option<crate::tables::Gun>,
    pub at: f64,
    pub x: f64,
    pub z: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Pursuit {
    pub road: Road,
    /// The vehicle ridden, and how fast its driver goes.
    pub ride: u32,
    pub(crate) pace: f64,
    lane: f64,
    /// The camera, how far it has closed to the sights, and the point its middle looks at.
    pub eye: [f64; 3],
    close: f64,
    pub(crate) target: [f64; 3],
    /// The one the crosshair is on.
    marked: Option<u32>,
    pub(crate) raiders: Vec<Raider>,
    shells: Vec<Shell>,
    pub(crate) fall: Option<Fall>,
    hurt_at: f64,
    /// When the script sends what it sends next.
    pub(crate) due: f64,
}

impl Pursuit {
    #[must_use]
    pub(crate) fn new(road: Road, ride: u32, pace: f64) -> Self {
        Self {
            road,
            ride,
            pace,
            lane: 0.,
            eye: [0.; 3],
            close: 0.,
            target: [0.; 3],
            marked: None,
            raiders: Vec::new(),
            shells: Vec::new(),
            fall: None,
            hurt_at: -QUIET,
            due: 0.,
        }
    }

    /// The boom the camera hangs on: its length, how far beside and over the hull it starts, and how far under the
    /// look it runs.
    fn boom(&self) -> [f64; 4] {
        [
            mix(BOOM[0], BOOM[1], self.close),
            mix(SHOULDER[0], SHOULDER[1], self.close),
            mix(ABOVE[0], ABOVE[1], self.close),
            TIP,
        ]
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        fn place(out: &mut Writer<'_>, key: &str, at: &[f64]) {
            out.open(key, "[");
            for value in at {
                out.number("", *value);
            }
            out.close("]");
        }
        out.open("pursuit", "{");
        self.road.write(out);
        out.whole("ride", self.ride);
        out.number("pace", self.pace);
        place(out, "boom", &self.boom());
        place(out, "tilt", &[DOWN, UP]);
        out.number("close", self.close);
        place(out, "target", &self.target);
        match self.marked {
            Some(id) => out.whole("marked", id),
            None => out.null("marked"),
        }
        out.open("raiders", "[");
        for raider in &self.raiders {
            raider.write(out);
        }
        out.close("]");
        out.open("shells", "[");
        for shell in &self.shells {
            out.open("", "{");
            place(out, "from", &shell.from);
            place(out, "to", &shell.to);
            out.number("born", shell.born);
            out.number("lands", shell.lands);
            out.close("}");
        }
        out.close("]");
        if let Some(fall) = self.fall {
            out.open("fall", "{");
            out.text("frame", fall.frame.name());
            match fall.side {
                Some(side) => out.text("side", side.name()),
                None => out.null("side"),
            }
            for (key, value) in [("at", fall.at), ("x", fall.x), ("z", fall.z)] {
                out.number(key, value);
            }
            out.close("}");
        }
        out.number("hurtAt", self.hurt_at);
        out.number("due", self.due);
        out.close("}");
    }
}

/// The way a heading and a tilt look.
fn way(yaw: f64, pitch: f64) -> [f64; 3] {
    let out = libm::cos(pitch);
    [libm::sin(yaw) * out, libm::sin(pitch), -libm::cos(yaw) * out]
}

fn away(from: [f64; 3], to: [f64; 3]) -> f64 {
    hypot(&[to[0] - from[0], to[1] - from[1], to[2] - from[2]])
}

impl Run {
    /// Adds a vehicle to the field. Its number is its own among those there, apart from the soldiers' numbers.
    pub(crate) fn field(&mut self, frame: Frame, side: Option<crate::tables::Gun>, at: [f64; 3], yaw: f64) -> u32 {
        let id = 1 + self.vehicles.iter().map(|car| car.id).max().unwrap_or(0);
        self.vehicles.push(Vehicle::new(id, frame, side, at, yaw));
        id
    }

    pub(crate) fn car(&mut self, id: u32) -> Option<&mut Vehicle> {
        self.vehicles.iter_mut().find(|car| car.id == id)
    }

    /// One tick in the turret, in place of everything a soldier on foot does.
    pub(crate) fn ride(&mut self, held: &Held, dt: f64) {
        let Some(mut chase) = self.pursuit.take() else { return };
        self.look_about(held, dt);
        self.drive_on(&mut chase, dt);
        self.press(&mut chase, dt);
        self.shells_land(&mut chase);
        self.frame_down(&mut chase);
        self.gunner(&mut chase, held, dt);
        self.patch_hull(&chase, dt);
        self.leave_wrecks(&mut chase);
        self.pursuit = Some(chase);
        let me = &mut self.player;
        me.lag = mix(me.lag, me.hp, min(1., dt * 3.));
    }

    fn look_about(&mut self, held: &Held, dt: f64) {
        let slow = if held.aim { 0.55 } else { 1. };
        let me = &mut self.player;
        me.yaw = crate::maths::angle(me.yaw + held.turn * dt * 2.2 * slow);
        me.pitch = clamp(me.pitch + held.tilt * dt * 1.62 * slow, DOWN, UP);
        self.aim = mix(self.aim, if held.aim { 1. } else { 0. }, 1. - libm::exp(-dt * 9.));
        self.sprint = false;
        self.action = Action::Idle;
    }

    /// The driver holds the middle of the road and weaves a little when shot at.
    fn drive_on(&mut self, chase: &mut Pursuit, dt: f64) {
        let shot_at = self.t - chase.hurt_at < 2.5;
        let weave = if shot_at { 1.7 } else { 0.7 };
        let wish = weave * libm::sin(self.t * if shot_at { 1.1 } else { 0.6 });
        chase.lane = mix(chase.lane, wish, 1. - libm::exp(-dt * 1.6));
        let (road, lane, pace) = (chase.road, chase.lane, chase.pace);
        if let Some(car) = self.car(chase.ride) {
            let controls = road.follow(car, lane, pace, 24.15);
            car.drive(controls, &|_, z| road.y(z), dt);
        }
    }

    /// The camera and the gun. The crosshair is the camera's middle, so the gun is laid on the first thing there,
    /// and a round goes where the barrel truly points.
    fn gunner(&mut self, chase: &mut Pursuit, held: &Held, dt: f64) {
        let Some(ride) = self.vehicle(chase.ride).copied() else { return };
        chase.close = self.aim;
        let [arm, side, high, tip] = chase.boom();
        let (yaw, pitch) = (self.player.yaw, self.player.pitch);
        let (sin, cos) = (libm::sin(yaw), libm::cos(yaw));
        let back = way(yaw, pitch - tip);
        let pivot = [ride.x + cos * side, ride.y + high, ride.z + sin * side];
        let mut eye: [f64; 3] = core::array::from_fn(|i| pivot[i] - back[i] * arm);
        eye[1] = max(eye[1], chase.road.y(eye[2]) + 0.55);
        chase.eye = eye;
        (self.player.x, self.player.y, self.player.z) = (eye[0], eye[1], eye[2]);
        let look = way(yaw, pitch);
        chase.marked = None;
        // What the camera sees past its own vehicle.
        let start: [f64; 3] = core::array::from_fn(|i| eye[i] + look[i] * (arm + 1.4));
        let mut at = self.first_hit(chase, start, look).map_or(REACH, |(id, contact)| {
            chase.marked = Some(id);
            contact.at
        });
        let mut aim: [f64; 3] = core::array::from_fn(|i| start[i] + look[i] * at);
        if chase.marked.is_none() {
            // The ground, near enough: the road's own height where the look comes down to it.
            for step in 1..=65 {
                let far = f64::from(step) * 2.;
                let (y, z) = (start[1] + look[1] * far, start[2] + look[2] * far);
                if y <= chase.road.y(z) {
                    at = far;
                    aim = core::array::from_fn(|i| start[i] + look[i] * at);
                    break;
                }
            }
            if self.options.assist
                && let Some((id, middle)) = self.near_look(chase, eye, look)
            {
                chase.marked = Some(id);
                aim = middle;
            }
        }
        chase.target = aim;
        let (now, mut fired) = (self.t, None);
        if let Some(car) = self.car(chase.ride) {
            car.cycle(dt);
            car.aim(aim, dt);
            let hot = car.turret.locked;
            if held.fire && car.fire(now) {
                fired = Some((car.muzzle(), car.gun().1, car.turret.locked && !hot));
            }
        }
        if let Some((from, ray, hot)) = fired {
            self.turret_round(chase, from, ray);
            if hot {
                self.sound("turretHot");
            }
        }
    }

    /// The nearest chaser a ray meets, standing or wrecked.
    fn first_hit(&self, chase: &Pursuit, from: [f64; 3], ray: [f64; 3]) -> Option<(u32, Contact)> {
        self.vehicles
            .iter()
            .filter(|car| car.id != chase.ride)
            .filter_map(|car| car.intercept(from, ray, REACH).map(|contact| (car.id, contact)))
            .min_by(|(_, a), (_, b)| a.at.total_cmp(&b.at))
    }

    /// The live chaser nearest the middle of the view, if aim assistance would take it.
    fn near_look(&self, chase: &Pursuit, eye: [f64; 3], look: [f64; 3]) -> Option<(u32, [f64; 3])> {
        let mut best = (ASSIST, None);
        for car in self.vehicles.iter().filter(|car| car.id != chase.ride && car.alive()) {
            let middle = [car.x, car.y + car.frame.size()[1] * 0.62, car.z];
            let far = away(eye, middle);
            let along = (0..3).map(|i| (middle[i] - eye[i]) * look[i]).sum::<f64>() / far;
            let off = libm::acos(clamp(along, -1., 1.));
            if far < REACH && off < best.0 {
                best = (off, Some((car.id, middle)));
            }
        }
        best.1
    }

    fn turret_round(&mut self, chase: &mut Pursuit, from: [f64; 3], ray: [f64; 3]) {
        self.sound("turretShot");
        self.recoil = min(1., self.recoil + 0.34);
        let met = self.first_hit(chase, from, ray);
        let far = met.map_or(REACH, |(_, contact)| contact.at);
        let mark: [f64; 3] = core::array::from_fn(|i| from[i] + ray[i] * far);
        self.trace = Some(crate::parts::Trace {
            x: mark[0],
            y: mark[1],
            z: mark[2],
            born: self.t,
            beam: false,
            kind: crate::tables::Gun::Gatling,
            impact: met.is_some(),
            organic: false,
        });
        let Some((id, contact)) = met else { return };
        if self.vehicle(id).is_some_and(Vehicle::alive) {
            self.hit_chaser(chase, id, contact, mark);
        }
    }

    /// A round of the player's lands: more low down, and next to nothing on a tank's closed armour.
    fn hit_chaser(&mut self, chase: &mut Pursuit, id: u32, contact: Contact, at: [f64; 3]) {
        let Some(raider) = chase.raiders.iter_mut().find(|raider| raider.id == id) else { return };
        let Some(car) = self.vehicles.iter_mut().find(|car| car.id == id) else { return };
        let (share, spoiled) = raider.struck(car, contact);
        let before = car.hp;
        let spent = clamp((away(chase.eye, at) - NEAR) / (REACH - NEAR), 0., 1.);
        car.hp = max(0., car.hp - ROUND * share * mix(1., SPENT, spent));
        car.struck = Some(self.t);
        let (car, loss, dead) = (*car, before - car.hp, car.hp <= 0.);
        let guard = share < 0.5;
        self.hit = 1.;
        self.hit_kind = if dead {
            HitKind::Kill
        } else if guard {
            HitKind::Guard
        } else {
            HitKind::Hit
        };
        self.burst(at, if guard { "#c9d4dc" } else { "#ffb45a" }, if guard { 3 } else { 6 }, 3.4);
        self.enemy_sound(if guard { "hullGuard" } else { "hullHit" }, at[0], at[2]);
        let result = if dead {
            "kill"
        } else if share > 1. {
            "weak"
        } else {
            "hit"
        };
        let [x, y, z] = at;
        self.events.push(Event::Damage { id, born: self.t, x, y, z, amount: loss * POINTS, result });
        if spoiled {
            let (tank, muzzle) = (car.frame == Frame::Meerkat, car.muzzle());
            self.enemy_sound("spoiled", at[0], at[2]);
            if tank && !dead {
                let eye = chase.eye;
                self.wild_shot(chase, muzzle, eye);
            }
        }
        if dead {
            self.wreck(chase, id);
        }
    }

    /// A chaser's hull is gone: it burns where it stops.
    pub(crate) fn wreck(&mut self, chase: &mut Pursuit, id: u32) {
        let now = self.t;
        let Some(car) = self.car(id) else { return };
        car.hp = 0.;
        car.wrecked = Some(now);
        car.running = false;
        let at = [car.x, car.y + 1.1, car.z];
        if let Some(raider) = chase.raiders.iter_mut().find(|raider| raider.id == id) {
            raider.turn(Duty::Down);
        }
        self.kills += 1;
        self.unconfirmed_kills += 1;
        self.enemy_sound("wreck", at[0], at[2]);
        self.burst(at, "#ffb054", 22, 7.);
        self.shake = max(self.shake, 0.3 * (1. - min(1., self.near(at[0], at[2]) / 70.)));
    }

    /// Something hits the vehicle ridden. Its hull is the health on the player's screen.
    pub(crate) fn batter(&mut self, chase: &mut Pursuit, from: [f64; 2], amount: f64) {
        chase.hurt_at = self.t;
        let was = self.dead;
        self.harm(from[0], from[1], amount, Harm::Explosion);
        if self.dead && !was {
            self.sound("wreck");
        }
        let now = self.t;
        self.wear(chase.ride);
        if let Some(car) = self.car(chase.ride) {
            car.struck = Some(now);
        }
    }

    /// The crew mend what they can reach once nobody is hitting it.
    fn patch_hull(&mut self, chase: &Pursuit, dt: f64) {
        if self.dead || self.t - chase.hurt_at < QUIET || self.player.hp >= PATCHED {
            return;
        }
        self.player.hp = min(PATCHED, self.player.hp + PATCH * dt);
        self.wear(chase.ride);
    }

    /// The vehicle ridden has the share of its hull that the player has of their health.
    fn wear(&mut self, ride: u32) {
        let share = self.player.hp / 100.;
        if let Some(car) = self.car(ride) {
            car.hp = car.frame.hull() * share;
        }
    }

    fn shells_land(&mut self, chase: &mut Pursuit) {
        for index in (0..chase.shells.len()).rev() {
            let shell = chase.shells[index];
            if self.t < shell.lands {
                continue;
            }
            chase.shells.remove(index);
            let [x, y, z] = shell.to;
            self.enemy_sound("shellBurst", x, z);
            self.burst([x, y + 0.4, z], "#ffb054", 18, 6.);
            self.shake = max(self.shake, 0.26);
            if shell.home {
                self.batter(chase, [shell.from[0], shell.from[2]], raider::SHELL);
            }
        }
        // A shell on its way home follows the vehicle: its place was worked out as it was fired.
        if let Some(ride) = self.vehicle(chase.ride) {
            let at = [ride.x, ride.y + 1.2, ride.z];
            for shell in chase.shells.iter_mut().filter(|shell| shell.home) {
                shell.to = at;
            }
        }
    }

    /// The shells still in the air fall wide of the ride.
    pub(crate) fn shells_stray(chase: &mut Pursuit) {
        for shell in &mut chase.shells {
            shell.home = false;
        }
    }

    /// Calls a vehicle down from orbit on the road behind.
    pub(crate) fn call_down(&mut self, chase: &mut Pursuit, frame: Frame, side: Option<crate::tables::Gun>, back: f64) {
        let Some(ride) = self.vehicle(chase.ride) else { return };
        let z = ride.z + back;
        let x = chase.road.x(z);
        chase.fall = Some(Fall { id: None, frame, side, at: self.t, x, z });
        self.enemy_sound("dropCall", x, z);
    }

    fn frame_down(&mut self, chase: &mut Pursuit) {
        let Some(mut fall) = chase.fall else { return };
        let age = self.t - fall.at;
        if fall.id.is_none() && age >= LANDS {
            let y = chase.road.y(fall.z);
            let id = self.field(fall.frame, fall.side, [fall.x, y, fall.z], chase.road.yaw(fall.z));
            if let Some(car) = self.car(id) {
                car.running = false;
            }
            chase.raiders.push(Raider::new(id, fall.frame, 0.));
            fall.id = Some(id);
            self.enemy_sound("dropLand", fall.x, fall.z);
            self.shake = max(self.shake, 0.42);
            self.burst([fall.x, y + 0.3, fall.z], "#d5a45f", 26, 8.);
        }
        if age >= LANDS + LEAVES
            && let Some(id) = fall.id
            && let Some(car) = self.car(id)
            && !car.running
            && car.alive()
        {
            car.running = true;
            self.enemy_sound("tankWake", fall.x, fall.z);
        }
        chase.fall = Some(fall);
    }

    fn leave_wrecks(&mut self, chase: &mut Pursuit) {
        let Some(z) = self.vehicle(chase.ride).map(|car| car.z) else { return };
        self.vehicles.retain(|car| car.alive() || car.z - z < BEHIND);
        let cars = &self.vehicles;
        chase.raiders.retain(|raider| cars.iter().any(|car| car.id == raider.id));
    }

    /// A vehicle joins the chase on the road behind.
    pub(crate) fn join_chase(&mut self, frame: Frame, side: Option<crate::tables::Gun>, back: f64, lane: f64) {
        let Some(mut chase) = self.pursuit.take() else { return };
        if let Some(ride) = self.vehicle(chase.ride) {
            let z = ride.z + back;
            let speed = ride.motion.speed;
            let at = [chase.road.x(z) + lane, chase.road.y(z), z];
            let id = self.field(frame, side, at, chase.road.yaw(z));
            if let Some(car) = self.car(id) {
                car.motion.speed = speed;
            }
            chase.raiders.push(Raider::new(id, frame, lane));
        }
        self.pursuit = Some(chase);
    }

    /// Whether every vehicle that gave chase is a wreck, and none is on its way down.
    pub(crate) fn road_clear(&self) -> bool {
        self.pursuit.as_ref().is_none_or(|chase| {
            chase.fall.is_none_or(|fall| fall.id.is_some())
                && chase.raiders.iter().all(|raider| self.vehicle(raider.id).is_none_or(|car| !car.alive()))
        })
    }

    /// A wreck rolls to a stop with its wheels locked.
    pub(crate) fn roll_out(car: &mut Vehicle, road: Road, dt: f64) {
        let steer = if car.id.is_multiple_of(2) { 0.7 } else { -0.7 };
        car.drive(Controls { throttle: 0., steer, brake: car.motion.speed.abs() < 9. }, &|_, z| road.y(z), dt);
    }
}

#[cfg(test)]
#[path = "pursuit_tests.rs"]
mod tests;
