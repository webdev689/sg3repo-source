//! A vehicle driven freely, wherever its driver takes it: its springs, its grip and what it runs into, as the two
//! trials had them. Whoever moves one asks for a step at a time and is told what it struck.

use super::arms::Arms;
use super::boost::Boost;
use super::condition::{Condition, Place};
use super::crash::{Bump, Ground};
use super::drive::{Controls, Feel, approach, follow};
use super::springs::Springs;
use super::tumble::Tumble;
use super::{Frame, Vehicle};
use crate::json::Writer;
use crate::maths::{angle, clamp, hypot, max, min};

/// Leaning on something this long, slower than this, brings it down if a faster blow would.
const LEANS: f64 = 0.5;
const SLOW: f64 = 2.5;
const GIVES: f64 = 9.;
/// Seconds between two blows that are heard and felt.
const QUIET: f64 = 0.22;
/// Sliding this fast sideways when its wheels catch, the Panther goes over.
const CATCHES: f64 = 7.45;
/// And with no turret on its roof.
const LOW: f64 = 8.6;
/// More of a change of pace than this in a step, metres a second, is a blow. How fast a walker's legs then take it up:
/// this share of what is left a second, but never slower or faster than these, metres a second squared.
const JOLT: f64 = 0.5;
const EASES: f64 = 10.;
const RATES: [f64; 2] = [0.1, 25.];

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Roam {
    /// The gun it came down with, and the seat of the commander who called it.
    /// A gunner on the relay road keeps the chase gun and its thermal cycle.
    pub(crate) pursuit: bool,
    pub arms: Arms,
    pub by: usize,
    /// The rank they have it at.
    pub rank: u32,
    pub condition: Condition,
    pub(super) springs: Springs,
    pub(super) boost: Boost,
    pub(super) tumble: Option<Tumble>,
    /// How much faster than its hull a walker's legs still go, ahead and to its right, since a blow took off its pace.
    legs: [f64; 2],
    /// How soft the ground under it is, and what it has felt lately, ahead and to its right.
    rough: f64,
    felt: [f64; 2],
    /// The handbrake, or the belts' slide.
    hand: bool,
    /// Its own clock, what it leans on, when it last did and for how long, and when a blow can be heard again.
    clock: f64,
    leans: Option<(usize, f64, f64)>,
    quiet: f64,
    /// How fast its turret turns.
    pub(crate) traverse: f64,
}

/// What a step ran into.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum Knock {
    /// Through a solid, this part of the field, which way and how fast.
    Broke { id: usize, at: [f64; 3], way: [f64; 2], speed: f64 },
    /// Against something that stood.
    Struck { at: [f64; 3], way: [f64; 2], speed: f64 },
    /// Down from the air.
    Landed { speed: f64 },
}

/// A blow's measure by frame: how a broken solid turns and dips the hull, and how a standing one rocks it.
const fn blows(frame: Frame) -> [f64; 5] {
    match frame {
        Frame::Panther => [0.041, 0.32, 0.066, 0.045, 0.72],
        Frame::Mastiff => [0.04, 0.3, 0.056, 0.04, 0.52],
        Frame::Meerkat => [0.06, 0.4, 0.1, 0.06, 0.9],
    }
}

/// How much faster than its hull a walker's legs go after a step they began `had` faster and would end `left` faster.
/// Without a blow they keep to the hull's pace, and again once it has caught up with them.
fn eased(had: f64, left: f64, dt: f64) -> f64 {
    if had * left <= 0. && left.abs() < JOLT {
        return 0.;
    }
    approach(left, 0., clamp(left.abs() * EASES, RATES[0], RATES[1]) * dt)
}

impl Roam {
    pub(crate) fn new(arms: Arms, by: usize) -> Self {
        Self {
            arms,
            pursuit: false,
            by,
            rank: 1,
            condition: Condition::default(),
            springs: Springs::default(),
            boost: Boost::default(),
            tumble: None,
            legs: [0.; 2],
            rough: 0.,
            felt: [0.; 2],
            hand: false,
            clock: 0.,
            leans: None,
            quiet: 0.,
            traverse: 0.,
        }
    }

    /// Set down this fast from the air.
    pub(crate) fn sits(&mut self, falls: f64) {
        (self.springs.vy, self.springs.air) = (falls, 0.5);
    }

    /// Seconds since it was set down.
    pub(crate) const fn age(&self) -> f64 {
        self.clock
    }

    /// Off its wheels, rolling or not.
    pub(crate) fn tumbles(&self) -> bool {
        self.tumble.is_some()
    }

    /// On its side or its roof, and done rolling.
    pub(crate) fn tipped(&self) -> bool {
        self.tumble.is_some_and(|tumble| tumble.rests)
    }

    /// Whether a wreck of it has come to rest, on the ground or on its side. Off level ground the springs never quite
    /// do, though they no longer move it, and it is stepped for as long as it burns.
    pub(crate) fn lies(&self) -> bool {
        let springs = self.springs.contact > 0. && self.springs.vy == 0.;
        let still = springs && self.legs == [0.; 2] && self.boost.rests();
        self.tumble.map_or(still, |tumble| tumble.rests)
    }

    /// Whether it is on its wheels, near enough still, for whoever would get in, get out or mend it.
    pub(crate) fn settled(&self, car: &Vehicle, pace: f64) -> bool {
        let speed = hypot(&[car.motion.speed, car.motion.slip]);
        self.tumble.is_none()
            && !self.boost.pending()
            && speed < pace
            && self.springs.vy.abs() <= 0.4
            && self.springs.contact >= 0.5
    }

    pub(crate) fn write(&self, key: &str, car: &Vehicle, crew: u32, supplies: Option<[u32; 2]>, out: &mut Writer<'_>) {
        out.open(key, "{");
        out.text("arms", self.arms.name());
        out.whole("by", self.by as u32);
        out.whole("crew", crew);
        if let Some(rack) = supplies {
            out.list("supplies", &rack.map(f64::from));
        }
        self.condition.write(out);
        self.springs.write(car.frame, out);
        if car.frame == Frame::Mastiff {
            out.flag("braced", car.braced());
            out.number("vy", self.springs.vy);
            out.list("legs", &self.legs);
            self.boost.write(out);
        } else {
            out.list("felt", &self.felt);
        }
        for (key, value) in [("rough", self.rough), ("traverse", self.traverse)] {
            out.number(key, value);
        }
        out.flag("hand", self.hand);
        out.flag("tumbles", self.tumbles());
        out.flag("tipped", self.tipped());
        out.close("}");
    }
}

impl Vehicle {
    /// One step over the ground at the controls. Only a vehicle that roams takes one.
    pub(super) fn step(&mut self, controls: Controls, hand: bool, ground: &Ground<'_>, dt: f64) -> Option<Knock> {
        let mut roam = self.roam?;
        let pace = hypot(&[self.motion.speed, self.motion.slip]);
        roam.clock += dt;
        roam.condition.weather(pace * dt * roam.springs.contact, roam.rough, self.motion.skid, dt);
        if let Some(tumble) = roam.tumble {
            return self.tumbles(roam, tumble, ground, dt);
        }
        let wheels = self.frame == Frame::Panther;
        let caught = wheels && roam.hand && !hand && roam.rough > 0.52;
        roam.rough = follow(roam.rough, ground.rough(self.x, self.z), 9., dt);
        roam.hand = hand;
        let was = *self;
        let Springs { grade, contact, loads, .. } = roam.springs;
        let feel = Feel { grade, rough: roam.rough, contact, loads, hand, left: roam.condition.left(self.frame) };
        let step = self.advance(controls, &feel, dt);
        let ([dx, dz], ahead, side) = (step.by, self.motion.speed, self.motion.slip);
        (self.x, self.z, self.yaw) = (self.x + dx, self.z + dz, angle(self.yaw + step.turn));
        let (sin, cos) = (libm::sin(self.yaw), libm::cos(self.yaw));
        let speed = [sin * ahead + cos * side, sin * side - cos * ahead];
        roam.felt = [0, 1].map(|i| follow(roam.felt[i], step.felt[i], 15., dt));
        roam.springs = self.bear(&roam.springs, ground, roam.felt, dt);
        if self.frame == Frame::Mastiff && self.y > was.y {
            let top = ground.headroom(&was);
            if self.y > top {
                self.y = top;
                roam.springs.vy = min(0., roam.springs.vy);
            }
        }
        let moved = dx.abs() + dz.abs() + step.turn.abs() > 1e-6;
        let bump = if moved { ground.bump(self, None) } else { None };
        let mut knock = bump.and_then(|bump| self.crash(&was, bump, speed, &mut roam, ground));
        if self.frame == Frame::Mastiff {
            // A step counts only after collisions. A turn in place still carries each foot around the hips.
            let walked = hypot(&[self.x - was.x, self.z - was.z]);
            let pivot = angle(self.yaw - was.yaw).abs() * 0.85;
            self.motion.travel = [was.motion.travel[0] + max(walked, pivot) * roam.springs.contact; 2];
            let ran = [was.motion.speed + roam.legs[0], was.motion.slip + roam.legs[1]];
            let left = [ran[0] - self.motion.speed, ran[1] - self.motion.slip];
            roam.legs = [0, 1].map(|i| eased(roam.legs[i], left[i], dt));
        }
        let land = roam.springs.land;
        let blow = if self.frame == Frame::Mastiff { roam.touch_down(was.motion.travel[0]) } else { land };
        let catches = if self.racked() { LOW } else { CATCHES };
        if bump.is_none() && wheels && contact >= 0.5 && self.motion.slip.abs() > catches && (caught || land > 6.7) {
            self.tips_over(&mut roam, ground);
        }
        if land > 1.75 {
            roam.condition.lands(blow, [self.motion.pitch, self.motion.roll]);
            knock.get_or_insert(Knock::Landed { speed: land });
        }
        self.roam = Some(roam);
        knock
    }

    /// Where a blow is on the hull, and the way it pushes it.
    pub(super) fn place(&self, at: [f64; 3], way: [f64; 2]) -> Place {
        let (sin, cos) = (libm::sin(self.yaw), libm::cos(self.yaw));
        Place { at: self.local(at[0], at[2]), push: [way[0] * cos + way[1] * sin, way[0] * sin - way[1] * cos] }
    }

    /// It has run into something: it breaks through, or it stops against it and slides along.
    fn crash(
        &mut self,
        was: &Vehicle,
        bump: Bump,
        [mut vx, mut vz]: [f64; 2],
        roam: &mut Roam,
        ground: &Ground<'_>,
    ) -> Option<Knock> {
        let [nx, nz] = bump.way;
        let now = was.motion.speed;
        let incoming = max(0., -vx * nx - vz * nz);
        let [turns, most, dips, rocks, rears] = blows(self.frame);
        // Too slow to break it at a blow, belts keep climbing at it. A moment of that does what a faster blow would.
        let throttle = self.motion.throttle;
        let belts = self.frame == Frame::Meerkat;
        let leaning = belts && bump.limit < GIVES && throttle * now >= 0. && throttle.abs() > 0.3 && now.abs() < SLOW;
        let clock = roam.clock;
        roam.leans = bump.id.filter(|_| leaning).map(|id| match roam.leans {
            // The hull rocks off and on, so the count runs from touch to touch.
            Some((other, at, time)) if other == id && clock - at < 0.2 => (id, clock, time + clock - at),
            _ => (id, clock, 0.),
        });
        let leant = roam.leans.is_some_and(|(.., time)| time > LEANS);
        let mut knock = None;
        let place = self.place(bump.at, bump.way);
        if let Some(id) = bump.id.filter(|_| incoming >= bump.limit || leant) {
            roam.leans = None;
            let loss = min(incoming * 0.82, bump.cost);
            (vx, vz) = (vx + loss * nx, vz + loss * nz);
            let arm = (bump.at[0] - was.x) * nz - (bump.at[2] - was.z) * nx;
            self.motion.yaw_rate += clamp(arm * loss * turns, -most, most);
            if self.frame == Frame::Mastiff {
                self.motion.rates[0] -= sign(now) * loss * dips;
            } else {
                self.take_load(place.push, min(rears, loss * dips));
            }
            if ground.bump(self, Some(id)).is_some() {
                (self.x, self.z, self.yaw) = (was.x, was.z, was.yaw);
            }
            roam.condition.strikes(self.frame, incoming, Some(bump.cost), place);
            knock = Some(Knock::Broke { id, at: bump.at, way: [-nx, -nz], speed: max(incoming, 1.) });
        } else {
            // Absorb the normal velocity. Only a hard strike rebounds, with less give from the
            // tank's tracks. A glancing scrape retains the velocity along the obstacle.
            let rebound = match self.frame {
                Frame::Mastiff if incoming > 4. => incoming * 0.105,
                Frame::Mastiff => 0.,
                Frame::Panther => min(0.95, max(0., incoming - 3.) * 0.067),
                Frame::Meerkat => min(0.34, max(0., incoming - 3.) * 0.044),
            };
            let loss = incoming + rebound;
            (vx, vz) = ((vx + loss * nx) * 0.986, (vz + loss * nz) * 0.986);
            if !self.slides(was, &bump, ground) && (incoming < 0.18 || hypot(&[vx, vz]) < 0.7) {
                (vx, vz) = (0., 0.);
            }
            self.motion.yaw_rate *= 0.35;
            if incoming > 1.5 && clock > roam.quiet {
                if self.frame == Frame::Mastiff {
                    self.motion.rates[0] -= sign(now) * min(rears, incoming * rocks);
                    let across = nx * libm::cos(was.yaw) + nz * libm::sin(was.yaw);
                    self.motion.rates[1] += clamp(across * incoming * 0.05, -0.57, 0.57);
                } else {
                    self.take_load(place.push, min(rears * 1.35, incoming * rocks * 1.5));
                }
                roam.condition.strikes(self.frame, incoming, None, place);
                roam.quiet = clock + QUIET;
                knock = Some(Knock::Struck { at: bump.at, way: bump.way, speed: incoming });
            }
        }
        let (sin, cos) = (libm::sin(self.yaw), libm::cos(self.yaw));
        (self.motion.speed, self.motion.slip) = (vx * sin - vz * cos, vx * cos + vz * sin);
        knock
    }

    /// A low contact loads the suspension along its normal. A side swipe must not pitch the nose
    /// down just because the driver was moving forward. Cap the accumulated rate through debris.
    fn take_load(&mut self, [across, ahead]: [f64; 2], impulse: f64) {
        let [pitch, roll] = &mut self.motion.rates;
        *pitch = clamp(*pitch + ahead * impulse, -1.6, 1.6);
        *roll = clamp(*roll + across * impulse, -1.6, 1.6);
    }

    /// Moves it as far as what it is against lets it. False where it cannot move at all.
    fn slides(&mut self, was: &Vehicle, bump: &Bump, ground: &Ground<'_>) -> bool {
        let [nx, nz] = bump.way;
        let pose = |[x, z, yaw]: [f64; 3]| Vehicle { x, z, yaw, ..*self };
        let next = [self.x, self.z, self.yaw];
        let (dx, dz) = (self.x - was.x, self.z - was.z);
        let slide = min(0., dx * nx + dz * nz);
        // Every move is judged against standing still at the same tilt. A clear place is always fine. A hull already
        // touching may take any move that goes no deeper, or one that comes free within a metre or so.
        let held = ground.depths(&pose([was.x, was.z, was.yaw]));
        let stuck = held != [0.; 2];
        let allows = |to: [f64; 3]| {
            let deep = ground.depths(&pose(to));
            if deep == [0.; 2] || stuck && deep[0] <= held[0] + 0.0004 && deep[1] <= held[1] + 0.0004 {
                return true;
            }
            let far = hypot(&[to[0] - was.x, to[1] - was.z]);
            if !stuck || far < 0.0005 {
                return false;
            }
            let [x, z] = [(to[0] - was.x) / far * 1.2, (to[1] - was.z) / far * 1.2];
            let on = ground.depths(&pose([was.x + x, was.z + z, to[2]]));
            on[0] <= max(0., held[0] - 0.2) && on[1] <= max(0., held[1] - 0.2)
        };
        let (out, near) = (bump.deep + 0.006, bump.id.is_some() && bump.deep < 0.25);
        let tries = [
            near.then_some([next[0] + nx * out, next[1] + nz * out, was.yaw]),
            Some(next),
            Some([next[0] - slide * nx, next[1] - slide * nz, was.yaw]),
            Some([was.x + dx, was.z, was.yaw]),
            Some([was.x, was.z + dz, was.yaw]),
            Some([was.x, was.z, next[2]]),
        ];
        let found = tries.into_iter().flatten().find(|&to| allows(to));
        let [x, z, yaw] = found.unwrap_or([was.x, was.z, was.yaw]);
        (self.x, self.z, self.yaw) = (x, z, yaw);
        found.is_some()
    }

    /// The gun's own kick, through the hull: it squats, rocks and shifts it on its springs.
    pub(super) fn kick(&mut self, power: f64) {
        self.kick_on(power, None);
    }

    /// The same recoil on a field crew's detached suspension, without moving the gear between owners.
    pub(crate) fn kick_on(&mut self, power: f64, field: Option<&mut Roam>) {
        let Some(roam) = field.or(self.roam.as_mut()) else { return };
        let (aside, planted) = (angle(self.turret.yaw - self.yaw), roam.springs.contact);
        let (sin, cos) = (libm::sin(aside), libm::cos(aside));
        roam.springs.vy -= power * libm::sin(self.turret.pitch) * 0.3;
        let motion = &mut self.motion;
        motion.speed -= power * cos * 0.62 * (1. - 0.55 * planted);
        motion.slip -= power * sin * 0.62 * (1. - 0.75 * planted);
        motion.rates[0] = clamp(motion.rates[0] + power * cos * 0.78, -2.6, 2.6);
        motion.rates[1] = clamp(motion.rates[1] + power * sin * 0.92, -2.6, 2.6);
    }

    /// Lost: it stops where it is, and a walker's legs run down the pace it had.
    pub(crate) fn halt(&mut self) {
        let was = [self.motion.speed, self.motion.slip];
        (self.motion.speed, self.motion.slip, self.motion.yaw_rate) = (0., 0., 0.);
        let Some(roam) = &mut self.roam else { return };
        roam.springs.vy = 0.;
        if self.frame == Frame::Mastiff {
            roam.legs = [0, 1].map(|i| roam.legs[i] + was[i]);
        }
    }

    /// Set down on the ground as it stands, at rest.
    pub(crate) fn rest(&mut self, ground: &Ground<'_>) {
        self.motion = super::drive::Motion::default();
        self.y = ground.floor(self.x, self.z, f64::INFINITY);
        let Some(mut roam) = self.roam else { return };
        (roam.springs, roam.tumble, roam.felt) = (Springs::default(), None, [0.; 2]);
        roam.springs = self.bear(&roam.springs, ground, [0.; 2], 0.);
        self.roam = Some(roam);
    }
}

/// `Math.sign`: nought for nought.
pub(super) fn sign(x: f64) -> f64 {
    if x == 0. { 0. } else { x.signum() }
}

impl Vehicle {
    /// Keep the field driveline, axle loads and suspension travel. On the relay road the pursuit
    /// resolves vehicle collisions, and no commander can recall this crew's vehicle.
    pub(crate) fn pursue(&mut self, mut controls: Controls, road: super::road::Road, dt: f64) -> f64 {
        let mut gear = self.roam.unwrap_or_else(|| Roam::new(self.frame.standard(), 0));
        gear.pursuit = true;
        self.roam = Some(gear);
        if !self.running {
            controls.throttle = 0.;
        }
        let mut landing: f64 = 0.;
        for _ in 0..2 {
            let t = dt * 0.5;
            gear.clock += t;
            gear.rough = super::road::rough(self.z) * (0.62 + 0.36 * super::road::water(self.z));
            let Springs { grade, contact, loads, .. } = gear.springs;
            let hand = controls.brake && controls.steer.abs() > 0.55 && gear.rough > 0.4 && self.running;
            gear.hand = hand;
            let step =
                self.advance(controls, &Feel { grade, rough: gear.rough, contact, loads, hand, left: [1.; 3] }, t);
            self.x += step.by[0];
            self.z += step.by[1];
            self.yaw = angle(self.yaw + step.turn);
            gear.felt = [0, 1].map(|i| follow(gear.felt[i], step.felt[i], 15., t));
            gear.springs = self.bear(&gear.springs, &road, gear.felt, t);
            landing = max(landing, gear.springs.land);
        }
        self.roam = Some(gear);
        landing
    }
}

#[cfg(test)]
#[path = "roam_tests.rs"]
mod tests;
