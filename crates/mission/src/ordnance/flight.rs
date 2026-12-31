//! The Fletcher's flight, planned once when the beacon locks. Both payloads fly the same airframe. The room and
//! the page use this pose for the guns, the bomb release and the picture.

use super::sight::unit_of;
use super::sky::{FIRING, HIT, LONG, OPENS};
use super::{LOCK, TOLD};
use crate::json::Writer;
use crate::land::Land;
use crate::maths::{clamp, ease, hypot, max, min};
use alloc::vec::Vec;

/// Seconds since the throw. The bomb comes off level and its fins slow it before impact.
const OVER: f64 = HIT - 0.72;
pub(super) const RELEASE: f64 = HIT - 0.98;
pub(super) const BOMB_END: f64 = HIT + 0.95 + TOLD;
pub(super) const GUN_END: f64 = OPENS + FIRING + 5.;
/// A sphere enclosing the nose, tail, slung guns and both 8.45 m wings, even in the bank.
const RADIUS: f64 = 10.;
const MARGIN: f64 = 5.;
const BACK: f64 = 84.;
const PACE: f64 = 62.;

/// Army observers signal from the start of the warning. Commanders wait for the beacon to lock.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Attack {
    Guns,
    Bomb,
    Observer,
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Fletcher {
    pub(super) from: [f64; 3],
    pub(super) way: [f64; 2],
    attack: Attack,
    turn: f64,
    lift: f64,
    dive: f64,
    climb: f64,
    /// It keeps its bomb, to spare a friend below, and flies on.
    pub(crate) kept: bool,
}

/// Along and above the beacon or lane origin, and the rates of change of both.
struct Leg {
    along: f64,
    high: f64,
    across: f64,
    lateral: f64,
    speed: f64,
    rise: f64,
}

pub(super) struct Craft {
    at: [f64; 3],
    axes: [[f64; 3]; 3],
}

fn cross(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

pub(super) fn vector(out: &mut Writer<'_>, key: &str, value: [f64; 3]) {
    out.open(key, "[");
    for part in value {
        out.number("", part);
    }
    out.close("]");
}

impl Craft {
    pub(super) fn place(&self, [x, y, z]: [f64; 3]) -> [f64; 3] {
        let [right, up, nose] = self.axes;
        core::array::from_fn(|i| self.at[i] + x * right[i] + y * up[i] + z * nose[i])
    }

    pub(super) fn write(&self, out: &mut Writer<'_>) {
        vector(out, "at", self.at);
        for (key, axis) in ["right", "up", "nose"].into_iter().zip(self.axes) {
            vector(out, key, axis);
        }
    }
}

impl Fletcher {
    pub(super) fn plan(land: Option<&Land>, mut from: [f64; 3], yaw: f64, attack: Attack) -> Self {
        let heading = if attack == Attack::Guns { yaw } else { yaw + 0.3 };
        let way = [libm::sin(heading), -libm::cos(heading)];
        if attack == Attack::Guns {
            // The lane starts two metres short of the beacon.
            from[0] -= 2. * way[0];
            from[2] -= 2. * way[1];
        }
        let mut path = Self { from, way, attack, turn: 1., lift: 0., dive: 0., climb: 0., kept: false };
        let Some(land) = land else { return path };
        path.clear(land);
        // Try the other wing only if the exit is obstructed. Prefer the lower attack, then the shallower climb.
        if path.climb > 0. || path.lift > 0. {
            let mut other = Self { turn: -1., lift: 0., dive: 0., climb: 0., ..path };
            other.clear(land);
            if (other.lift, other.climb) < (path.lift, path.climb) {
                return other;
            }
        }
        path
    }

    fn departure(&self, age: f64) -> f64 {
        max(0., age - if self.attack == Attack::Guns { OPENS + FIRING } else { OVER })
    }

    /// The extra speed of the dive bleeds off by release. Keep the flyby and gun run on their original clocks.
    fn leg(&self, age: f64) -> Leg {
        // Integrate a smooth change in sideways speed. The aircraft stays exactly on the attack line until
        // the last round leaves or the bomb carrier crosses the beacon.
        let after = self.departure(age);
        let span = 2.2;
        let progress = min(1., after / span);
        let drift = self.turn * 36.;
        let lateral = drift * ease(progress);
        let across = drift * (span * progress * progress * progress * (1. - 0.5 * progress) + max(0., after - span));
        if self.attack == Attack::Guns {
            let t = age - OPENS;
            let before = min(t, 0.);
            let (arc, rate) = approach(before);
            Leg {
                along: -BACK + PACE * t - 60. * before * before + 2. * after * after,
                high: 42. - 10. * t + 28. * after * after + 100. * arc,
                across,
                lateral,
                speed: PACE - 120. * before + 4. * after,
                rise: -10. + 56. * after - 100. * rate,
            }
        } else {
            // On an observer's longer approach the jet sheds speed more gradually. It starts 441 m back,
            // inside the flight survey even with a target on the mission edge.
            let brake = if self.attack == Attack::Observer { 35. } else { 100. };
            let before = min(age - RELEASE, 0.);
            let (arc, rate) = approach(before);
            let drop = if self.attack == Attack::Observer { 68. } else { 150. };
            Leg {
                along: 88. * (age - OVER) - brake * before * before,
                high: 19. + drop * arc + 32. * after * after,
                across,
                lateral,
                speed: 88. - 2. * brake * before,
                rise: 64. * after - drop * rate,
            }
        }
    }

    /// Signed distance outside the attack, zero through the lane or from bomb release to the beacon.
    fn outside(&self, along: f64) -> f64 {
        let (start, end) = if self.attack == Attack::Guns { (0., LONG) } else { (88. * (RELEASE - OVER), 0.) };
        along - clamp(along, start, end)
    }

    /// Each interval is covered by one disc expanded by half its length. Use the lowest point of the arc and
    /// the least extra clearance anywhere in that interval, so even a narrow obstacle between samples counts.
    fn clear(&mut self, land: &Land) {
        let end = if self.attack == Attack::Guns { GUN_END } else { BOMB_END };
        let low = if self.attack == Attack::Guns { OPENS + FIRING + 10. / 56. } else { OVER };
        let [dx, dz] = self.way;
        let [x, y, z] = self.from;
        let mut needs = Vec::new();
        let mut start = if self.attack == Attack::Observer { 0. } else { LOCK };
        while start < end {
            let a = self.leg(start);
            let stop = min(end, start + 6. / a.speed);
            let b = self.leg(stop);
            let mid = (a.along + b.along) * 0.5;
            let side = (a.across + b.across) * 0.5;
            // Both coordinates are monotone. The half-diagonal covers the whole turning arc between samples.
            let pad = RADIUS + hypot(&[b.along - a.along, b.across - a.across]) * 0.5;
            let obstacle = land.flight_top(x + dx * mid + dz * side, z + dz * mid - dx * side, pad);
            let floor = self.leg(clamp(low, start, stop)).high;
            let need = obstacle + RADIUS + MARGIN - (y + floor);
            if need > 0. {
                let off = self.outside(clamp(0., a.along, b.along));
                let extra = ramp(off.abs()).0;
                // Prefer a steeper approach or departure. Lift the attack only for obstacles too close to clear.
                self.lift = max(self.lift, need - 1.5 * extra);
                needs.push((off, extra, need));
            }
            start = stop;
        }
        for (off, extra, need) in needs {
            if need > self.lift && extra > 0. {
                let grade = if off < 0. { &mut self.dive } else { &mut self.climb };
                *grade = max(*grade, (need - self.lift) / extra);
            }
        }
    }

    pub(super) fn craft(&self, age: f64) -> Craft {
        let Leg { along, high, across, lateral, speed, rise } = self.leg(age);
        let off = self.outside(along);
        let (extra, slope) = ramp(off.abs());
        let grade = if off < 0. { self.dive } else { self.climb };
        let [dx, dz] = self.way;
        let [x, y, z] = self.from;
        let nose = unit_of([
            dx + dz * lateral / speed,
            rise / speed + off.signum() * grade * slope,
            dz - dx * lateral / speed,
        ]);
        let t = self.departure(age);
        let rock = if self.attack == Attack::Guns { 0.05 * libm::sin((age - OPENS) * 2.3) } else { 0. };
        let roll = rock * (1. - ease(t)) - self.turn * 0.95 * ease(t) * (1. - ease((t - 1.2) / 1.8));
        let right = unit_of(cross([0., 1., 0.], nose));
        let over = cross(nose, right);
        let (cos, sin) = (libm::cos(roll), libm::sin(roll));
        let axes = [
            core::array::from_fn(|i| right[i] * cos + over[i] * sin),
            core::array::from_fn(|i| over[i] * cos - right[i] * sin),
            nose,
        ];
        Craft {
            at: [x + dx * along + dz * across, y + high + self.lift + grade * extra, z + dz * along - dx * across],
            axes,
        }
    }

    /// Height at the beacon, known at lock so the page can start the flyby sound before the crossing.
    pub(super) fn crossing_y(&self) -> f64 {
        let age = if self.attack == Attack::Guns { OPENS + (BACK + 2.) / PACE } else { OVER };
        self.from[1] + self.lift + self.leg(age).high
    }

    pub(super) fn write_bomber(&self, out: &mut Writer<'_>, age: f64) {
        out.open("bomber", "{");
        self.craft(age).write(out);
        out.number("crossingY", self.crossing_y());
        if age < HIT && !self.kept {
            vector(out, "release", self.craft(RELEASE).place([0., -1.5, 0.]));
        }
        out.close("}");
    }
}

/// Ease out the dive acceleration as the aircraft levels for release. Return height and its rate of descent.
fn approach(before: f64) -> (f64, f64) {
    let t = -before;
    let blend = t / (t + 0.1);
    (1.1 * t * t * blend, 1.1 * t * blend * (3. - blend))
}

/// Extra height per unit grade and its slope. The nose levels smoothly where the ramp meets the attack.
fn ramp(distance: f64) -> (f64, f64) {
    let blend = distance / (distance + 24.);
    (distance * blend * blend, blend * blend * (3. - 2. * blend))
}

#[cfg(test)]
#[path = "flight_tests.rs"]
mod tests;
