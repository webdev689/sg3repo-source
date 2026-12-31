//! The way between any two places on a mission's ground, for a band that sets out for somewhere new, and what is in
//! plain sight across it. `Way` says beforehand which samples can be walked at all.

use super::Land;
use super::way::STEPS;
use crate::destruction::{Damage, Pit};
use crate::foes::navigation::RADIUS;
use crate::maths::{hypot, max, min};
use alloc::collections::BinaryHeap;
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Reverse;

/// The most samples a search looks at: a trail right round a hill, and never the whole country.
const WIDEST: usize = 24_000;
/// How finely a look is held against the ground, metres.
const GLANCE: f64 = 2.;
/// And how finely against a crater's edges.
const EDGE: f64 = 0.4;

impl Land {
    /// A short way from one place to another over the samples the mission's own place is reached from, ending on
    /// the second. Nothing where there are none by either of them, or where it is further round than a band would go.
    pub(crate) fn trail(&self, from: [f64; 2], to: [f64; 2]) -> Option<Vec<[f64; 2]>> {
        let end = *self.doors(to).first()?;
        // Tenths of a sample still to go, were nothing in the way, and half as much again: it looks at a few of the
        // samples it otherwise would, for a way a little longer than the shortest.
        let ahead = |at: usize| {
            let apart = |a: usize, b: usize| a.abs_diff(b) as u32;
            let (dx, dz) = (apart(at % self.across, end % self.across), apart(at / self.across, end / self.across));
            15 * dx.max(dz) + 6 * dx.min(dz)
        };
        let samples = self.across * self.along;
        let (mut cost, mut before) = (vec![u32::MAX; samples], vec![0_u32; samples]);
        let mut heap = BinaryHeap::new();
        for start in self.doors(from) {
            cost[start] = 0;
            heap.push(Reverse((ahead(start), start)));
        }
        let mut looked = 0;
        while let Some(Reverse((due, at))) = heap.pop() {
            // One that has been come to by a shorter way since.
            if due > cost[at] + ahead(at) {
                continue;
            }
            if at == end {
                let mut way = vec![at];
                let mut at = at;
                while cost[at] > 0 {
                    at = before[at] as usize;
                    way.push(at);
                }
                way.reverse();
                return Some(self.legs(way, to));
            }
            looked += 1;
            if looked > WIDEST {
                return None;
            }
            let taken = STEPS.into_iter().enumerate().filter(|&(step, _)| self.way.leads(at, step));
            for (_, (dx, dz, price)) in taken {
                let Some(next) = self.step_from(at, dx, dz) else { continue };
                let total = cost[at] + price;
                if total < cost[next] {
                    cost[next] = total;
                    before[next] = at as u32;
                    heap.push(Reverse((total + ahead(next), next)));
                }
            }
        }
        None
    }

    /// The same for whoever goes there however far round it is. Where the search gives up they go by the ways to the
    /// mission's own place, from where the two of them meet.
    pub(crate) fn trek(&self, from: [f64; 2], to: [f64; 2]) -> Option<Vec<[f64; 2]>> {
        self.trail(from, to).or_else(|| {
            let [start, end] = [*self.doors(from).first()?, *self.doors(to).first()?];
            Some(self.legs(self.way.round(self, start, end), to))
        })
    }

    /// A strategic column reuses the deployment flood. It never runs a separate A* search.
    /// Keep the sample beside a nest, rather than appending the solid nest as the final leg.
    pub(crate) fn corridor(&self, from: [f64; 2], to: [f64; 2]) -> Option<Vec<[f64; 2]>> {
        let start = *self.doors(from).first()?;
        let end = *self.doors(to).first()?;
        let way = self.way.round(self, start, end);
        // Shortcuts are capped both in sample distance and in number of probes per stop.
        let mut road = vec![self.place(start)];
        let mut index = 0;
        while index + 1 < way.len() {
            let at = self.place(way[index]);
            let next = [16, 4]
                .into_iter()
                .map(|step| (index + step).min(way.len() - 1))
                .find(|&next| next > index + 1 && self.straight(at, self.place(way[next]), RADIUS))
                .unwrap_or(index + 1);
            road.push(self.place(way[next]));
            index = next;
            if road.len() > 512 {
                return None;
            }
        }
        Some(road)
    }

    /// Every other stop of a way over the samples, and those between where the two are no straight walk.
    fn legs(&self, way: Vec<usize>, to: [f64; 2]) -> Vec<[f64; 2]> {
        let stops: Vec<[f64; 2]> = way.into_iter().map(|at| self.place(at)).chain([to]).collect();
        let (mut legs, mut at) = (vec![stops[0]], 0);
        while at + 1 < stops.len() {
            let two = stops.get(at + 2).is_some_and(|&stop| self.straight(stops[at], stop, RADIUS));
            at += 1 + usize::from(two);
            legs.push(stops[at]);
        }
        legs
    }

    /// Whether nothing stands between two points, however far apart they are: neither a solid nor the ground as it is
    /// now, so whoever is down in a crater is hidden by its edge, and is seen by whoever looks over it.
    pub(crate) fn sees(&self, dug: &Damage, from: [f64; 3], to: [f64; 3]) -> bool {
        let line: [f64; 3] = core::array::from_fn(|i| to[i] - from[i]);
        let long = hypot(&line);
        let glances = max(1., libm::ceil(long / GLANCE));
        let mut at = 1.;
        while at < glances {
            let [x, y, z]: [f64; 3] = core::array::from_fn(|i| from[i] + line[i] * min(1., at / glances));
            let over = self.bed(x, z) - y;
            if over > 0. && over > dug.dug(x, z) {
                return false;
            }
            at += 1.;
        }
        dug.craters().iter().all(|pit| self.clears(dug, pit, from, line, long))
            && self.field.nearest(from, line, 1.).is_none()
    }

    /// Whether a look passes over the edges of one crater on its way.
    fn clears(&self, dug: &Damage, pit: &Pit, from: [f64; 3], line: [f64; 3], long: f64) -> bool {
        let flat = max(1e-9, line[0] * line[0] + line[2] * line[2]);
        let (x, z, reach) = (pit.x - from[0], pit.z - from[2], pit.reach());
        let nearest = (x * line[0] + z * line[2]) / flat;
        let aside = x * x + z * z - nearest * nearest * flat;
        if aside >= reach * reach {
            return true;
        }
        let half = roots::sqrt((reach * reach - aside) / flat);
        let (mut at, end) = (max(0., nearest - half), min(1., nearest + half));
        while at < end {
            let [x, y, z]: [f64; 3] = core::array::from_fn(|i| from[i] + line[i] * at);
            if self.bed(x, z) - dug.dug(x, z) > y {
                return false;
            }
            at += EDGE / max(EDGE, long);
        }
        true
    }
}

#[cfg(test)]
#[path = "trail_tests.rs"]
mod tests;
