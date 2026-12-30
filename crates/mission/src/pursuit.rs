//! A running fight on a road through the Panther's roof sight. Its calibrated ray determines aim, damage
//! falloff and the pursuers’ reactions.

mod crossings;
mod kovac;
pub(crate) mod raider;

use crate::events::{Event, Held};
use crate::json::Writer;
use crate::maths::{clamp, hypot, max, min, mix};
use crate::parts::HitKind;
use crate::run::Run;
use crate::squad::Cause;
use crate::vehicle::drive::Controls;
use crate::vehicle::road::Road;
use crate::vehicle::turret::{REACH, Sights};
use crate::vehicle::{Contact, Frame, Vehicle};
use alloc::vec::Vec;
use raider::{Duty, Raider};

/// What a round takes off a hull.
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

/// A shell in flight along the fixed bearing of the cannon at the moment of firing.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Shell {
    from: [f64; 3],
    to: [f64; 3],
    born: f64,
    lands: f64,
    by: u32,
    /// Metres of flight already checked for impacts.
    passed: f64,
    /// Only a live, unspoiled shot can damage the ride.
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
    /// Derived each tick for the progress of falling concrete.
    now: f64,
    /// First obstruction or target plane on the moving barrel's own line.
    lay: Option<[f64; 3]>,
    sites: [crossings::Crossing; crossings::COUNT],
    landing: Option<f64>,
    repairing: bool,
    pub(crate) omen: f64,
    pub(crate) next_call: usize,
    pub(crate) sights: Sights,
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
            now: 0.,
            lay: None,
            sites: crossings::Crossing::sites(road),
            landing: None,
            repairing: false,
            omen: 0.,
            next_call: 0,
            sights: Sights::new(Frame::Panther),
            raiders: Vec::new(),
            shells: Vec::new(),
            fall: None,
            hurt_at: -QUIET,
            due: 0.,
        }
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.open("pursuit", "{");
        self.road.write(out);
        out.whole("ride", self.ride);
        out.number("pace", self.pace);
        out.unseen(|out| {
            out.number("lane", self.lane);
            out.whole("nextCall", self.next_call as u32);
        });
        if let Some(land) = self.landing {
            out.number("landing", land);
        }
        out.number("omen", self.omen);
        out.flag("repairing", self.repairing);
        out.open("hazards", "[");
        for site in self.sites {
            site.write(out);
        }
        out.close("]");
        self.sights.write(out);
        if let Some(point) = self.lay {
            out.list("falls", &point);
        }
        out.open("raiders", "[");
        for raider in &self.raiders {
            raider.write(out);
        }
        out.close("]");
        out.open("shells", "[");
        for shell in &self.shells {
            out.open("", "{");
            out.list("from", &shell.from);
            out.list("to", &shell.to);
            out.number("born", shell.born);
            out.number("lands", shell.lands);
            out.unseen(|out| {
                out.whole("by", shell.by);
                out.number("passed", shell.passed);
                out.flag("home", shell.home);
            });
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
        chase.now = self.t;
        self.drive_on(&mut chase, dt);
        self.press(&mut chase, dt);
        self.shells_land(&mut chase);
        self.frame_down(&mut chase);
        self.gunner(&mut chase, held, dt);
        self.crossings(&mut chase);
        chase.repairing = !self.dead && self.t - chase.hurt_at >= QUIET && self.player.hp < PATCHED;
        self.patch_hull(&chase, dt);
        self.leave_wrecks(&mut chase);
        self.pursuit = Some(chase);
        let me = &mut self.player;
        me.lag = mix(me.lag, me.hp, min(1., dt * 3.));
    }

    /// The camera and the gun. The crosshair is the camera's middle, so the gun is laid on the first thing there,
    /// and a round goes where the barrel truly points.
    fn gunner(&mut self, chase: &mut Pursuit, held: &Held, dt: f64) {
        let Some(ride) = self.vehicle(chase.ride).copied() else { return };
        let ground = chase.road.ground(ride.x, ride.z);
        let [start, look] = chase.sights.chase_line(&ride, [self.player.yaw, self.player.pitch], self.aim, ground);
        let eye = chase.sights.eye;
        (self.player.x, self.player.y, self.player.z) = (eye[0], eye[1], eye[2]);
        let at = self.first_hit(chase, start, look).map_or(REACH, |(id, contact)| {
            chase.sights.marked = Some(id);
            contact.at
        });
        let mut aim: [f64; 3] = core::array::from_fn(|i| start[i] + look[i] * at);
        if chase.sights.marked.is_none() {
            let cover = chase.cover(start, look, REACH);
            if let Some(hit) = cover {
                aim = core::array::from_fn(|i| start[i] + look[i] * hit);
            }
            if cover.is_none_or(|hit| Some(hit) != chase.obstacle(start, look, REACH))
                && self.options.assist
                && let Some((id, middle)) = self.near_look(chase, eye, look)
            {
                chase.sights.marked = Some(id);
                aim = middle;
            }
        }
        chase.sights.target = aim;
        let (now, mut fired) = (self.t, None);
        if let Some(car) = self.car(chase.ride) {
            car.cycle(dt);
            car.aim(aim, dt);
            let hot = car.turret.locked;
            if held.fire && car.fire(now) {
                fired = Some((car.muzzle(), car.gun().1, car.turret.locked && !hot));
            }
        }
        if let Some(car) = self.vehicle(chase.ride) {
            let from = car.muzzle();
            let ray = car.gun().1;
            let plane = min(REACH, away(from, aim));
            let far = self.pursuit_hull(chase.ride, from, ray, plane).map_or(plane, |(_, hit)| hit.at);
            let stop = chase.cover(from, ray, far).unwrap_or(far);
            chase.lay = Some(core::array::from_fn(|i| from[i] + ray[i] * stop));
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
        self.pursuit_hull(chase.ride, from, ray, REACH)
            .filter(|(_, contact)| chase.cover(from, ray, contact.at).is_none())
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
                let ray = core::array::from_fn(|i| (middle[i] - eye[i]) / far);
                if self.first_hit(chase, eye, ray).is_some_and(|(id, _)| id == car.id) {
                    best = (off, Some((car.id, middle)));
                }
            }
        }
        best.1
    }

    fn turret_round(&mut self, chase: &mut Pursuit, from: [f64; 3], ray: [f64; 3]) {
        self.sound("turretShot");
        self.recoil = min(1., self.recoil + 0.34);
        let mut met = self.pursuit_hull(chase.ride, from, ray, REACH);
        let reach = met.map_or(REACH, |(_, contact)| contact.at);
        let cover = chase.cover(from, ray, reach);
        let hazard = cover.is_some() && cover == chase.obstacle(from, ray, reach);
        if cover.is_some() {
            met = None;
        }
        let far = cover.unwrap_or(reach);
        let mark: [f64; 3] = core::array::from_fn(|i| from[i] + ray[i] * far);
        self.trace = Some(crate::parts::Trace {
            x: mark[0],
            y: mark[1],
            z: mark[2],
            born: self.t,
            beam: false,
            kind: crate::tables::Gun::Gatling,
            impact: met.is_some() || hazard,
            organic: false,
        });
        if hazard {
            self.hit_hazard(chase, mark);
        }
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
        let origin = chase.sights.chase_range_origin(self.player.yaw, self.player.pitch);
        let spent = clamp((away(origin, at) - NEAR) / (REACH - NEAR), 0., 1.);
        // Story expects about half as many hits. Keep the same time on the road without
        // making a closed breech, a blocked shot or a miss count as a clean hit.
        let round = if self.options.story && share >= 1. { 2. * ROUND } else { ROUND };
        car.hp = max(0., car.hp - round * share * mix(1., SPENT, spent));
        car.struck = Some(self.t);
        car.hit_from = car.pursuit_mark(at);
        let loss = before - car.hp;
        let tyre = car.hp > 0. && raider.tyre_hit(car, contact, loss);
        let (car, dead) = (*car, car.hp <= 0.);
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
        if tyre {
            self.burst(at, "#e3b282", 15, 5.2);
            self.enemy_sound("ram", x, z);
        }
        if spoiled {
            let (tank, muzzle) = (car.frame == Frame::Meerkat, car.muzzle());
            self.enemy_sound("spoiled", at[0], at[2]);
            if tank && !dead {
                let eye = chase.sights.eye;
                self.wild_shot(chase, id, muzzle, eye);
            }
        }
        if dead {
            self.wreck(chase, id);
        }
    }

    /// A chaser's hull is gone: it burns where it stops.
    pub(crate) fn wreck(&mut self, chase: &mut Pursuit, id: u32) {
        let now = self.t;
        let Some(car) = self.car(id).filter(|car| car.alive()) else { return };
        car.hp = 0.;
        car.wrecked = Some(now);
        car.running = false;
        let side = if car.hit_from[0] > 0. { 1. } else { -1. };
        let shove = min(1., car.motion.speed.abs() / 12.);
        car.shove(-0.8 * shove, 2.8 * side * shove);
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
        self.harm(Cause::Crash, from[0], from[1], amount);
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
        let share = self.player.hp / self.soldier.max_hp();
        if let Some(car) = self.car(ride) {
            car.hp = car.full * share;
        }
    }

    fn shells_land(&mut self, chase: &mut Pursuit) {
        for index in (0..chase.shells.len()).rev() {
            let mut shell = chase.shells[index];
            let Some((at, direct)) = self.shell_impact(chase, &mut shell) else {
                if self.t >= shell.lands {
                    chase.shells.remove(index);
                } else {
                    chase.shells[index] = shell;
                }
                continue;
            };
            chase.shells.remove(index);
            let [x, y, z] = at;
            self.enemy_sound("shellBurst", x, z);
            self.burst([x, y + 0.4, z], "#ffb054", 18, 6.);
            self.shake = max(self.shake, 0.26 * (1. - min(1., self.near(x, z) / 45.)));
            if direct {
                self.batter(chase, [shell.from[0], shell.from[2]], raider::SHELL);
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
        let mut z = ride.z + back;
        let mut lane = if frame == Frame::Meerkat { chase.road.ridge(z) } else { 0. };
        // A long fight can leave the shelf behind. Do not drop the frame into the crew's lane ahead.
        if frame == Frame::Meerkat && back < 0. && lane.abs() < chase.road.half {
            z = ride.z + 3.;
            lane = 0.;
        }
        let x = chase.road.x(z) + lane;
        chase.fall = Some(Fall { id: None, frame, side, at: self.t, x, z });
        self.enemy_sound("dropCall", x, z);
    }

    fn frame_down(&mut self, chase: &mut Pursuit) {
        let Some(mut fall) = chase.fall else { return };
        let age = self.t - fall.at;
        if fall.id.is_none() && age >= LANDS {
            let y = chase.road.ground(fall.x, fall.z);
            let id = self.field(fall.frame, fall.side, [fall.x, y, fall.z], chase.road.yaw(fall.z));
            if let Some(car) = self.car(id) {
                car.running = false;
            }
            let lane = fall.x - chase.road.x(fall.z);
            chase.raiders.push(Raider::new(id, fall.frame, lane));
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
            let road = chase.road;
            let mut z = ride.z + back;
            let mut lane = lane;
            let mut spur = None;
            if frame == Frame::Panther && lane.abs() > road.half {
                spur = crate::vehicle::road::feeder(z, lane);
                let bank = if lane > 0. { 1. } else { -1. };
                if let Some(center) = spur {
                    // Keep a delayed interceptor upstream of the screen until the entrance closes.
                    z = max(z, crate::finale::SETS_OFF - center + 48.);
                    lane = bank * crate::vehicle::road::shoulder(z, center);
                } else {
                    z = ride.z + max(back, 72.);
                    lane = bank * 3.7;
                }
            }
            let x = road.x(z) + lane;
            let at = [x, road.ground(x, z), z];
            let id = self.field(frame, side, at, road.yaw(z));
            if let Some(car) = self.car(id) {
                chase.raiders.push(Raider::joining(car, lane, spur));
            }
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
        let steer = if car.hit_from[0] > 0. { 0.85 } else { -0.85 };
        car.pursue(Controls { throttle: 0., steer, brake: true }, road, dt);
    }
}

#[cfg(test)]
#[path = "pursuit_tests.rs"]
mod tests;
