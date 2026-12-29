//! Short, driveable sections of the hull road. The search keeps heading and gear,
//! so arriving beside a gate is different from arriving lined up with it.

use super::{Route, apart, standoff};
use crate::maths::{angle, clamp, max, min};
use crate::vehicle::Vehicle;
use crate::vehicle::drive::{Controls, turn_radius};
use crate::vehicle::leaves::{Lane, Pose};
use alloc::collections::{BTreeMap, BinaryHeap};
use alloc::vec;
use core::cmp::Reverse;

const STEP: f64 = 3.;
const LIMIT: usize = 9;
const NODES: usize = 160;
const BEND: f64 = 5.;
const SPACE: f64 = 0.32;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct Leg {
    from: Pose,
    gear: f64,
    curve: f64,
}

impl Leg {
    fn point(self, distance: f64) -> Pose {
        self.from.along(distance * self.gear, self.curve)
    }

    fn fits(self, lane: &Lane<'_>, start: f64) -> bool {
        (1..=4).all(|i| lane.clear(self.point(start + (STEP - start) * f64::from(i) / 4.), SPACE))
    }
}

#[derive(Clone, Copy)]
struct Node {
    pose: Pose,
    leg: Leg,
    parent: usize,
    depth: usize,
    cost: u32,
}

impl Node {
    fn key(self) -> (i32, i32, i32, bool) {
        let [x, z] = self.pose.at.map(|coordinate| libm::round(coordinate) as i32);
        let heading = libm::round(self.pose.yaw * 32. / core::f64::consts::TAU) as i32;
        (x, z, heading.rem_euclid(32), self.leg.gear < 0.)
    }
}

/// Store only the chosen legs. Keep a direction through a manoeuvre, even when
/// a new look at the same gate would put the target just behind the driver.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(in crate::conquest::armour) struct Path {
    legs: [Leg; LIMIT],
    count: usize,
    index: usize,
    goal: [f64; 2],
    hazard: Option<[f64; 2]>,
    checked: f64,
    shifts: Shifts,
}

/// Count actual direction changes, not pedal requests while braking. After a
/// three-point turn, require a clear way out before shunting in the same pocket again.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct Shifts {
    anchor: [f64; 2],
    gear: f64,
    changes: u8,
}

impl Shifts {
    fn observe(&mut self, at: [f64; 2], speed: f64) {
        if self.gear == 0. || apart(self.anchor, at) > 10. {
            self.anchor = at;
            self.changes = 0;
        }
        if speed.abs() > 0.4 {
            if self.gear * speed < 0. {
                if self.changes == 0 {
                    self.anchor = at;
                }
                self.changes = self.changes.saturating_add(1);
            }
            self.gear = speed.signum();
        }
    }
}

fn pose(car: &Vehicle) -> Pose {
    Pose { at: [car.x, car.z], yaw: car.yaw }
}

impl Route<'_> {
    fn remaining(&self, at: [f64; 2]) -> f64 {
        let direct = max(0., apart(at, self.end) - standoff(self.car.frame));
        if direct < 0.5 {
            return 0.;
        }
        let distance = self.by_road(at).map_or_else(
            || {
                if self.road.is_some_and(|road| apart(road.at, self.end) < 15.) { super::LOST + direct } else { direct }
            },
            |road| road + direct * 0.12,
        );
        distance + self.blocked.map_or(0., |spot| 2.5 * max(0., 12. - apart(spot, at)))
    }

    fn search(&self, lane: &Lane<'_>, last: f64) -> Path {
        let here = pose(self.car);
        let mut nodes = vec![Node { pose: here, leg: Leg::default(), parent: 0, depth: 0, cost: 0 }];
        let mut open = BinaryHeap::from([Reverse((0, 0))]);
        let mut seen = BTreeMap::new();
        let mut best = (self.remaining(here.at), 0);
        // Leave a little lock free to correct for steering lag. Price a gear
        // change in metres so a slightly better heading cannot cause shunting.
        let curve = 0.92 / turn_radius(BEND);
        // A whole leg can stay in the same distance block on coarse roads. Only
        // there do we need a second sample to resolve progress. On finer roads
        // it double-counts progress and pulls a crew away from its local line.
        let coarse = self.land.drive_spacing() > STEP && self.by_road(here.at).is_some();
        for _ in 0..NODES {
            let Some(Reverse((_, id))) = open.pop() else { break };
            let node = nodes[id];
            if seen.get(&node.key()).is_some_and(|&cost| cost < node.cost) {
                continue;
            }
            let left = self.remaining(node.pose.at);
            let score = left + f64::from(node.cost) * 0.002;
            if score < best.0 {
                best = (score, id);
            }
            if left == 0. || node.depth == LIMIT && best.1 == id {
                break;
            }
            if node.depth == LIMIT {
                continue;
            }
            let previous = if id == 0 { last } else { node.leg.gear };
            for gear in [1., -1.] {
                for lock in [0., -1., 1., -0.5, 0.5] {
                    let leg = Leg { from: node.pose, gear, curve: lock * curve };
                    let change = previous * gear < 0.;
                    // Never insert a one-leg reversal between two legs in the
                    // same direction. It invites a repeated three-metre shuffle.
                    if change && node.depth > 1 && nodes[node.parent].leg.gear != previous {
                        continue;
                    }
                    let cost = node.cost
                        + if gear > 0. { 300 } else { 380 }
                        + if change { 520 } else { 0 }
                        + ((leg.curve - node.leg.curve).abs() * 350.) as u32;
                    let step = Node { pose: leg.point(STEP), leg, parent: id, depth: node.depth + 1, cost };
                    let key = step.key();
                    if seen.get(&key).is_some_and(|&old| old <= cost) || !leg.fits(lane, 0.) {
                        continue;
                    }
                    seen.insert(key, cost);
                    // Near a gate, a short approach broadside can outrank a slightly
                    // longer one lined up with the lane. Look two legs along the nose
                    // to break that bias. This only orders the search: each actual
                    // arc must still pass the swept clearance check above.
                    let remaining = self.remaining(step.pose.at);
                    let alignment = if coarse && gear > 0. && remaining > 0. {
                        let nose = step.pose.along(2. * STEP, 0.);
                        let change = clamp(self.remaining(nose.at) - remaining, -8., 8.);
                        let obstruction = if lane.clear(nose, SPACE) { 0. } else { STEP };
                        0.5 * change + obstruction
                    } else {
                        0.
                    };
                    let rank = cost + (max(0., remaining + alignment) * 165.) as u32;
                    open.push(Reverse((rank, nodes.len())));
                    nodes.push(step);
                }
            }
        }
        let mut id = best.1;
        let mut path = Path { goal: self.end, hazard: self.blocked, count: nodes[id].depth, ..Path::default() };
        while id != 0 {
            let node = nodes[id];
            path.legs[node.depth - 1] = node.leg;
            id = node.parent;
        }
        path
    }
}

impl Path {
    pub(in crate::conquest::armour) fn invalidate(&mut self) {
        self.count = 0;
    }

    fn progress(&self, car: &Vehicle) -> f64 {
        let leg = self.legs[self.index];
        let [x, z] = pose(car).rear();
        let [a, b] = leg.from.rear();
        let mid = leg.from.yaw + leg.gear * leg.curve * STEP * 0.5;
        ((x - a) * libm::sin(mid) - (z - b) * libm::cos(mid)) * leg.gear
    }

    pub(in crate::conquest::armour) fn plan(&mut self, route: &Route<'_>, lane: &Lane<'_>) -> [f64; 2] {
        let car = route.car;
        let old = self.legs.get(self.index).filter(|_| self.index < self.count).copied();
        let keep = old.is_some_and(|leg| {
            let start = clamp(self.progress(car), 0., STEP);
            let expected = leg.point(start);
            apart(expected.at, pose(car).at) < 0.9
                && angle(expected.yaw - car.yaw).abs() < 0.32
                && apart(self.goal, route.end) < 3.
                && self.hazard == route.blocked
                && (self.count - self.index > 4
                    || self.legs[self.index..self.count].iter().any(|step| step.gear != leg.gear))
                && leg.fits(lane, start)
                && self.legs[self.index + 1..self.count].iter().all(|next| next.fits(lane, 0.))
        });
        if !keep {
            let last =
                if car.motion.speed.abs() > 0.4 { car.motion.speed.signum() } else { old.map_or(0., |leg| leg.gear) };
            let shifts = self.shifts;
            let reset = apart(route.end, self.goal) > 12.;
            *self = route.search(lane, last);
            if !reset {
                self.shifts = shifts;
            }
        }
        self.legs.get(self.index).filter(|_| self.index < self.count).map_or(pose(car).at, |leg| leg.point(STEP).at)
    }

    pub(in crate::conquest::armour) fn follow(
        &mut self,
        car: &Vehicle,
        lane: &Lane<'_>,
        left: f64,
        check: &mut f64,
    ) -> Controls {
        use super::super::pilot::PARK;
        if self.index >= self.count {
            return PARK;
        }
        while self.progress(car) >= STEP - 0.15 {
            self.index += 1;
            if self.index == self.count {
                *check = 0.;
                return PARK;
            }
        }
        let leg = self.legs[self.index];
        let pace = car.motion.speed.abs();
        self.shifts.observe([car.x, car.z], car.motion.speed);
        if self.shifts.changes >= 2 && self.shifts.gear * leg.gear < 0. {
            let exit = self.legs[self.index..self.count].iter().take_while(|step| step.gear == leg.gear).any(|step| {
                let at = step.point(STEP).at;
                apart(at, [car.x, car.z]) > 12. || apart(at, self.goal) < standoff(car.frame) + 0.6
            });
            if !exit {
                self.count = 0;
                return PARK;
            }
        }
        if car.motion.speed * leg.gear < -0.08 {
            return PARK;
        }
        let start = clamp(self.progress(car), 0., STEP);
        let mut aim = leg.point(STEP);
        let mut ahead = 0.;
        let look = clamp(3.4 + pace * 0.18, 3.6, 5.4);
        let mut speed = if leg.gear > 0. { 11.8 } else { 4.8 };
        for (i, step) in self.legs[self.index..self.count].iter().enumerate() {
            if step.gear != leg.gear {
                break;
            }
            let offset = if i == 0 { start } else { 0. };
            if ahead < look {
                aim = step.point(min(STEP, offset + look - ahead));
            }
            // Allow braking distance before reaching the turn or a change of gear.
            if step.curve != 0. {
                speed = min(speed, roots::sqrt(BEND * BEND + 10. * ahead));
            }
            ahead += STEP - offset;
        }
        speed = min(speed, roots::sqrt(min(7. * left, 10. * ahead)));
        // Pure pursuit on the rear axle. Signed travel reverses yaw in the
        // driveline already. Invert the approved wheel input response here.
        let [x, z] = pose(car).rear();
        let [a, b] = aim.rear();
        let across = (a - x) * libm::cos(car.yaw) + (b - z) * libm::sin(car.yaw);
        let radius = turn_radius(pace);
        let demand = clamp(2. * across * radius / max(1., (a - x) * (a - x) + (b - z) * (b - z)), -1., 1.);
        let steer = demand.signum() * (roots::sqrt(0.61 * 0.61 + 1.56 * demand.abs()) - 0.61) / 0.78;
        // Test the immediate roll on fresh ground between the more expensive searches.
        if lane.run.t >= self.checked {
            self.checked = lane.run.t + 0.1;
            let stop = min(12., 0.55 + pace * 0.16 + pace * pace / 22.);
            let samples = libm::ceil(stop / 0.75) as u32;
            if !(1..=samples).all(|n| {
                let distance = leg.gear * stop * f64::from(n) / f64::from(samples);
                lane.clear(pose(car).along(distance, demand / radius), 0.08)
            }) {
                // The actual line may be tighter than the nominal arc. Hold
                // the brake while stopping instead of searching on every tick.
                *check = lane.run.t + 0.25;
                self.count = 0;
                return PARK;
            }
        }
        let gas = clamp(0.39 + (speed - pace) * 0.4 + 0.019 * speed, 0., 1.);
        Controls { throttle: leg.gear * gas, steer, brake: pace > speed + 0.5 }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn replanning_in_the_same_pocket_keeps_the_gear_history() {
        let mut path = Path::default();
        for speed in [4., 0., -0.1, -2., 0., 2.] {
            path.shifts.observe([0., 0.], speed);
            path.invalidate();
        }
        assert_eq!(path.shifts.changes, 2);
        path.shifts.observe([0., 9.], 3.);
        assert_eq!(path.shifts.changes, 2);
        path.shifts.observe([0., 11.], 3.);
        assert_eq!(path.shifts.changes, 0);
    }
}
