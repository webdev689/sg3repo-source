//! What a vehicle driven freely stands on: a sprung wheel at each of its stations, four under the Panther and ten under
//! the Meerkat's belts, each feeling the ground beneath its own tread. Their push holds the hull up, tilts it and tells
//! the drive how much weight each carries. Each frame has its own spring and damper rates and keeps its trial's stops.

use super::crash::Ground;
use super::drive::{Grade, TRACK};
use super::{Frame, MEERKAT_SCALE, Vehicle};
use crate::json::Writer;
use crate::maths::{clamp, hypot, max, min, mix};

/// The same tyre contacts work on the pursuit road and the free drive's stack of solids.
pub(super) trait Surface {
    fn floor(&self, x: f64, z: f64, top: f64) -> f64;
}

impl Surface for Ground<'_> {
    fn floor(&self, x: f64, z: f64, top: f64) -> f64 {
        self.floor(x, z, top)
    }
}

impl Surface for super::road::Road {
    fn floor(&self, x: f64, z: f64, _top: f64) -> f64 {
        self.ground(x, z)
    }
}

const WEIGHT: f64 = 16.;

/// How a frame is sprung.
struct Set {
    /// Half its track, and how far ahead of its middle each row of wheels stands, front row first.
    across: f64,
    rows: &'static [f64],
    /// How far a wheel hangs down, and rises to its stop in the front row and in the others.
    droop: f64,
    stops: [f64; 2],
    /// How much of a wheel's travel takes up its load, and how much one wheel helps to brace the hull.
    engages: f64,
    braces: f64,
    /// Spring rate and damping on compression and rebound. A loaded axle settles once before levelling.
    spring: f64,
    damping: [f64; 2],
    /// How a push on a wheel turns the hull: nose up by how far ahead it stands, and over by how far across.
    arms: fn([f64; 2]) -> [f64; 2],
    /// How hard speeding up and turning rock it: for each, the share it feels, its bounds and its arm.
    rocks: [[f64; 4]; 2],
    /// How fast and how far it may tilt, and how many times its stops are worked out together, over how stiff a set.
    rates: [f64; 2],
    tilts: [f64; 2],
    passes: u32,
    stiff: f64,
    /// Fewer wheels down than this and it settles in the air.
    few: usize,
    /// How far over its hanging wheel a step still counts as ground, before it has felt any and after.
    climbs: [f64; 2],
    /// Where each tread feels the ground: ahead, across, and how far up the tyre that is.
    treads: &'static [[f64; 3]],
    /// Where a belt runs up from its end wheels.
    ramps: &'static [[f64; 3]],
    /// Under its middle: how high it still counts, and how deep the belly may sink.
    belly: [f64; 2],
}

const LARGE: f64 = MEERKAT_SCALE;

const fn set(frame: Frame) -> Set {
    match frame {
        Frame::Panther => Set {
            across: TRACK,
            rows: &[1.7, -1.7],
            droop: 0.25,
            stops: [0.108, 0.14],
            engages: 0.15,
            braces: 0.5,
            spring: 116.,
            damping: [9.6, 15.4],
            arms: |[across, ahead]| {
                [
                    if ahead > 0. { 0.95 / 1.7 } else { -0.95 / 1.7 },
                    if across > 0. { 1.15 / TRACK } else { -1.15 / TRACK },
                ]
            },
            rocks: [[1.16, -14.5, 11.6, 0.95 / 1.7], [0.91, -12., 12., 1.15 / TRACK]],
            rates: [1.85, 2.2],
            tilts: [0.72, 0.49],
            passes: 6,
            stiff: 4.6,
            few: 3,
            climbs: [0.9, 0.425],
            treads: &[[0., 0., 0.], [0.38, 0., 0.126], [-0.38, 0., 0.126], [0., 0.156, 0.009], [0., -0.156, 0.009]],
            ramps: &[],
            belly: [0.7, 0.32],
        },
        // Toe and heel on each side support the waist. A long stroke lets a leg step up while the other reaches
        // down, and the torso's levellers take the excess lean out of the sights.
        Frame::Mastiff => Set {
            across: 0.82,
            rows: &[0.58, -0.58],
            droop: 0.62,
            stops: [0.56; 2],
            engages: 0.35,
            braces: 0.5,
            spring: 132.,
            damping: [11.8, 15.2],
            arms: |[across, ahead]| [ahead * 1.85, across * 1.22],
            rocks: [[0.55, -7., 7., -0.66], [0.48, -6., 6., -0.7]],
            rates: [1.25; 2],
            tilts: [0.22, 0.18],
            passes: 6,
            stiff: 4.6,
            few: 2,
            climbs: [1.15, 0.82],
            treads: &[[0., 0., 0.], [0., -0.21, 0.04], [0., 0.21, 0.04]],
            ramps: &[[0.32, 0., 0.12]],
            belly: [0.85, 0.32],
        },
        // Its hull is its trial's, made larger, so its weight sits on arms as much longer and it rocks as it did.
        Frame::Meerkat => Set {
            across: 0.86 * LARGE,
            rows: &[1.04 * LARGE, 0.52 * LARGE, 0., -0.52 * LARGE, -1.04 * LARGE],
            droop: 0.14,
            stops: [0.13; 2],
            engages: 0.1,
            braces: 0.2,
            spring: 122.,
            damping: [11.4, 18.8],
            arms: |[across, ahead]| [ahead / (1.05 * LARGE * LARGE), across / (0.78 * LARGE * LARGE)],
            // Low mass centre and long belts resist a braking nose stand. Impacts still act on the hull directly.
            rocks: [[0.85, -6., 6., 0.62 / 1.05], [0.84, -9., 9., 0.62 / 0.78]],
            rates: [2.6; 2],
            tilts: [0.72, 0.52],
            passes: 14,
            stiff: 10.3,
            few: 5,
            climbs: [0.9 * LARGE, 0.44 * LARGE],
            treads: &[
                [0., -0.12 * LARGE, 0.],
                [0., 0.12 * LARGE, 0.],
                [0.18 * LARGE, 0., 0.064 * LARGE],
                [-0.18 * LARGE, 0., 0.064 * LARGE],
            ],
            ramps: &[[0.31 * LARGE, 0., 0.18 * LARGE], [0.48 * LARGE, 0., 0.33 * LARGE]],
            belly: [0.7 * LARGE, 0.33 * LARGE],
        },
    }
}

impl Set {
    const fn count(&self) -> usize {
        self.rows.len() * 2
    }

    /// Where a wheel stands, across and ahead: left then right, from the front row back.
    fn at(&self, wheel: usize) -> [f64; 2] {
        [if wheel.is_multiple_of(2) { -self.across } else { self.across }, self.rows[wheel / 2]]
    }

    fn stop(&self, wheel: usize) -> f64 {
        self.stops[usize::from(wheel > 1)]
    }

    /// The ground's own slope under the wheels that are down, across or ahead: the line that fits them best. Two wheels
    /// corner to corner cannot tell a hill from a bank, so fewer than three say nothing.
    fn slope(&self, road: &[f64; 10], down: u32, axis: usize) -> f64 {
        let on = || (0..self.count()).filter(|wheel| down & (1 << wheel) != 0);
        let count = f64::from(down.count_ones());
        if count < 3. {
            return 0.;
        }
        let middle = on().map(|wheel| self.at(wheel)[axis]).sum::<f64>() / count;
        let height = on().map(|wheel| road[wheel]).sum::<f64>() / count;
        let (mut wide, mut rise) = (0., 0.);
        for wheel in on() {
            let off = self.at(wheel)[axis] - middle;
            wide += off * off;
            rise += off * (road[wheel] - height);
        }
        if wide > 0.05 { libm::atan2(rise, wide) } else { 0. }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Springs {
    /// How fast it rises, metres a second.
    pub vy: f64,
    /// Seconds with no wheel on the ground.
    pub air: f64,
    /// The share of its wheels on the ground, which they are, and how many times its even share each carries.
    pub contact: f64,
    down: u32,
    pub loads: [f64; 10],
    pub grade: Grade,
    /// How far each wheel stands over its rest.
    travel: [f64; 10],
    /// The ground each last felt, once they have.
    felt: Option<[f64; 10]>,
    /// How hard it came down in the last step, metres a second.
    pub land: f64,
}

impl Default for Springs {
    fn default() -> Self {
        Self {
            vy: 0.,
            air: 0.,
            contact: 1.,
            down: u32::MAX,
            loads: [1.; 10],
            grade: Grade::default(),
            travel: [0.; 10],
            felt: None,
            land: 0.,
        }
    }
}

impl Springs {
    /// Off its wheels, as it rolls over.
    pub(super) const fn lift(&mut self) {
        (self.contact, self.down, self.loads, self.travel, self.felt, self.land) =
            (0., 0, [0.; 10], [0.; 10], None, 0.);
    }

    pub(super) fn write(&self, frame: Frame, out: &mut Writer<'_>) {
        out.number("contact", self.contact);
        let count = set(frame).count();
        if frame != Frame::Mastiff {
            out.whole("down", self.down & ((1 << count) - 1));
        }
        out.list("springs", &self.travel[..count]);
        out.list("grade", &[self.grade.along, self.grade.across]);
    }
}

/// The hull's tilt, as each wheel's height follows from it.
#[derive(Clone, Copy)]
struct Lean {
    ahead: f64,
    across: f64,
    up: f64,
}

impl Lean {
    fn of(pitch: f64, roll: f64) -> Self {
        let level = libm::cos(pitch);
        Self { ahead: libm::sin(pitch), across: libm::sin(roll) * level, up: level * libm::cos(roll) }
    }

    fn rise(self, [across, ahead]: [f64; 2]) -> f64 {
        ahead * self.ahead + across * self.across
    }
}

impl Vehicle {
    /// How high the ground stands under each wheel, felt all round its tread.
    fn feel_out(&self, set: &Set, was: &Springs, ground: &impl Surface) -> [f64; 10] {
        let (sin, cos) = (libm::sin(self.yaw), libm::cos(self.yaw));
        let (dip, level) = (libm::sin(self.motion.pitch), libm::cos(self.motion.pitch));
        let (tip, flat) = (libm::sin(self.motion.roll), libm::cos(self.motion.roll));
        let mut road = [0.; 10];
        for (wheel, road) in road.iter_mut().enumerate().take(set.count()) {
            let [across, ahead] = set.at(wheel);
            let hangs = was.travel[wheel];
            let beside = across * flat - hangs * tip;
            let along = ahead * level - (across * tip + hangs * flat) * dip;
            let (x, z) = (self.x + beside * cos + along * sin, self.z + beside * sin - along * cos);
            // A step is measured from the wheel as it hangs, so one over a broken edge catches the lip of it.
            let over = if was.felt.is_some() { hangs * flat * level + set.climbs[1] } else { set.climbs[0] };
            let top = self.y + ahead * dip + across * tip * level + over;
            // The front wheels turn, the inner one more.
            let turned = if self.frame == Frame::Panther && wheel < 2 { self.front_lock(across) } else { 0. };
            let (turn, straight) = (libm::sin(turned), libm::cos(turned));
            let probe = |[length, width, sag]: [f64; 3]| {
                let (aside, before) = (length * turn + width * straight, length * straight - width * turn);
                let rise = aside * tip + sag * flat;
                let (right, forth) = (aside * flat - sag * tip, before * level - rise * dip);
                let floor = ground.floor(x + right * cos + forth * sin, z + right * sin - forth * cos, top);
                floor - (before * dip + rise * level)
            };
            *road = set.treads.iter().map(|&tread| probe(tread)).fold(f64::NEG_INFINITY, max);
            let end = if wheel < 2 { 1. } else { -1. };
            if wheel < 2 || wheel >= set.count() - 2 {
                let ramps = set.ramps.iter().map(|&[length, width, sag]| probe([length * end, width, sag]));
                *road = ramps.fold(*road, max);
            }
        }
        road
    }

    /// A step on its springs, with what it felt ahead and to its right: how high it stands, its tilt and its load.
    pub(super) fn bear(&mut self, was: &Springs, ground: &impl Surface, felt: [f64; 2], dt: f64) -> Springs {
        let set = set(self.frame);
        let wheels = 0..set.count();
        let every = set.count() as f64;
        let road = self.feel_out(&set, was, ground);
        let [mut pitch, mut roll] = [self.motion.pitch, self.motion.roll];
        let [mut dips, mut tips] = self.motion.rates;
        let (mut y, mut vy) = (self.y, was.vy);
        let stands = Lean::of(pitch, roll);
        // A wheel that stretches must reach the ground before it can carry any weight.
        let least = |wheel: usize| {
            let hung = if was.felt.is_some() { was.travel[wheel] } else { -set.droop };
            max(-set.droop, hung - dt * 3.6)
        };
        let mut loads = [0.; 10];
        let (mut count, mut heave, mut turns) = (0, 0., [0., 0.]);
        for wheel in wheels.clone() {
            let at = set.at(wheel);
            let pressed = (road[wheel] - y - stands.rise(at)) / max(0.7, stands.up);
            if pressed < least(wheel) - 0.0001 {
                continue;
            }
            count += 1;
            let rose = match was.felt {
                Some(old) if dt > 0. && was.down & (1 << wheel) != 0 => clamp((road[wheel] - old[wheel]) / dt, -5., 5.),
                _ => 0.,
            };
            let closing = rose - vy - at[1] * dips - at[0] * tips;
            let damps = clamp(closing * set.damping[usize::from(closing <= 0.)], -35., 57.);
            let travel = clamp(pressed, -0.1, set.stop(wheel));
            let bump = 210. * max(0., travel - 0.074);
            let takes = clamp((pressed + set.droop) / set.engages, 0., 1.);
            let force = max(0., WEIGHT + set.spring * travel + damps + bump) * takes;
            let [nose, side] = (set.arms)(at);
            heave += force;
            turns[0] += nose * force;
            turns[1] += side * force;
            loads[wheel] = force / WEIGHT;
        }
        let braced = min(1., f64::from(count) * set.braces);
        let rocks = |at: usize| {
            let [share, low, high, arm] = set.rocks[at];
            braced * clamp(felt[at] * share, low, high) * arm
        };
        vy = clamp(vy + (heave / every - WEIGHT) * dt, -32., 15.);
        dips = clamp(dips + (turns[0] / every + rocks(0)) * dt, -set.rates[0], set.rates[0]);
        tips = clamp(tips + (turns[1] / every + rocks(1)) * dt, -set.rates[1], set.rates[1]);
        if (count as usize) < set.few {
            let settles = libm::exp(-dt * if count > 0 { 2.1 } else { 1.45 });
            (dips, tips) = (dips * settles, tips * settles);
        }
        (y, pitch, roll) = (y + vy * dt, pitch + dips * dt, roll + tips * dt);
        // Every wheel at its stop pushes back at once, so a flat landing stays level whichever comes first.
        for _ in 0..set.passes {
            let leans = Lean::of(pitch, roll);
            let (mut lift, mut by, mut stops, mut slows) = (0., [0., 0.], 0., [0., 0.]);
            for wheel in wheels.clone() {
                let at = set.at(wheel);
                let gap = road[wheel] - y - leans.rise(at) - set.stop(wheel) * leans.up;
                if gap <= 0.00005 {
                    continue;
                }
                let (amount, [nose, side]) = (gap / set.stiff, (set.arms)(at));
                let hit = max(0., -(vy + at[1] * dips + at[0] * tips)) / set.stiff;
                lift += amount;
                by = [by[0] + amount * nose, by[1] + amount * side];
                stops += hit;
                slows = [slows[0] + hit * nose, slows[1] + hit * side];
            }
            if lift == 0. {
                break;
            }
            (y, pitch, roll) = (y + lift, pitch + by[0], roll + by[1]);
            (vy, dips, tips) = (vy + stops, dips + slows[0], tips + slows[1]);
        }
        for (tilt, rate, most) in [(&mut roll, &mut tips, set.tilts[1]), (&mut pitch, &mut dips, set.tilts[0])] {
            if tilt.abs() > most {
                *tilt = clamp(*tilt, -most, most);
                if *rate * *tilt > 0. {
                    *rate = 0.;
                }
            }
        }
        let [counts, sinks] = set.belly;
        let middle = ground.floor(self.x, self.z, self.y + counts);
        let lies = middle < self.y + counts - 0.01 && y < middle - sinks;
        if lies {
            (y, vy) = (middle - sinks, max(vy, 0.));
        }
        // A walker on its belly pushes itself off with its legs, however far they hang.
        let held = if lies && self.frame == Frame::Mastiff { 0.5 } else { 0. };
        let leans = Lean::of(pitch, roll);
        for wheel in wheels.clone() {
            y = max(y, road[wheel] - leans.rise(set.at(wheel)) - set.stop(wheel) * leans.up);
        }
        if count as usize == set.count() && road[..set.count()].iter().all(|&at| at == road[0]) {
            if (y - road[0]).abs() < 0.0002 && vy.abs() < 0.002 {
                (y, vy) = (road[0], 0.);
            }
            if pitch.abs() < 0.0001 && dips.abs() < 0.001 && felt[0].abs() < 0.005 {
                (pitch, dips) = (0., 0.);
            }
            if roll.abs() < 0.0001 && tips.abs() < 0.001 && felt[1].abs() < 0.005 {
                (roll, tips) = (0., 0.);
            }
        }
        // Which wheels are down is read off where it ended: one can touch or leave the ground within the step.
        let leans = Lean::of(pitch, roll);
        let speed = hypot(&[self.motion.speed, self.motion.slip]);
        let (mut down, mut land, mut travel) = (0, 0., [0.; 10]);
        for wheel in wheels {
            let (at, reach) = (set.at(wheel), least(wheel));
            let needs = (road[wheel] - y - leans.rise(at)) / leans.up;
            travel[wheel] = clamp(needs, reach, set.stop(wheel));
            if needs < reach - 0.0001 {
                loads[wheel] = 0.;
                continue;
            }
            down |= 1 << wheel;
            if was.air > 0.08 {
                // Coming down on a bank, only how fast the two close is a blow. A cliff's edge is not one.
                let rose = was.felt.map_or(0., |old| road[wheel] - old[wheel]);
                let rises = if dt > 0. && rose.abs() < 0.7 * speed * dt { rose / dt } else { 0. };
                let closing = rises - was.vy - at[1] * self.motion.rates[0] - at[0] * self.motion.rates[1];
                land = max(land, closing / hypot(&[1., rises / max(1., speed)]));
            }
        }
        let blend = 1. - libm::exp(-dt * 14.);
        let [across, along] = [0, 1].map(|axis| set.slope(&road, down, axis));
        (self.y, self.motion.pitch, self.motion.roll, self.motion.rates) = (y, pitch, roll, [dips, tips]);
        Springs {
            vy,
            air: if down == 0 && held == 0. { was.air + dt } else { 0. },
            contact: max(f64::from(down.count_ones()) / every, held),
            down,
            loads,
            grade: Grade { along: mix(was.grade.along, along, blend), across: mix(was.grade.across, across, blend) },
            travel,
            felt: Some(road),
            land: if land > 1.5 { land } else { 0. },
        }
    }
}
