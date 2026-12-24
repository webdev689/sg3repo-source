//! The way between any two places on a mission's ground, for a band that sets out for somewhere new, and what is in
//! plain sight across it. `Way` says beforehand which samples can be walked at all.

use super::Land;
use super::way::STEPS;
use crate::maths::{hypot, max, min};
use alloc::collections::BinaryHeap;
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Reverse;

/// Samples from one point of a trail to the next.
const LEG: usize = 2;
/// The most samples a search looks at: a trail right round a hill, and never the whole country.
const WIDEST: usize = 24_000;
/// How finely a look is held against the ground, metres.
const GLANCE: f64 = 2.;

impl Land {
    /// A short way from one place to another over the samples the mission's own place is reached from, ending on
    /// the second. Nothing where there are none by either of them, or where it is further round than anyone would go.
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
                let mut back = vec![to];
                let mut at = at;
                while cost[at] > 0 {
                    for _ in 0..LEG {
                        if cost[at] > 0 {
                            at = before[at] as usize;
                        }
                    }
                    back.push(self.place(at));
                }
                back.reverse();
                return Some(back);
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

    /// Whether nothing stands between two points, neither a solid nor the ground itself, however far apart they are.
    pub(crate) fn sees(&self, from: [f64; 3], to: [f64; 3]) -> bool {
        let line: [f64; 3] = core::array::from_fn(|i| to[i] - from[i]);
        let glances = max(1., libm::ceil(hypot(&line) / GLANCE));
        let mut at = 1.;
        while at < glances {
            let [x, y, z]: [f64; 3] = core::array::from_fn(|i| from[i] + line[i] * min(1., at / glances));
            if self.height(x, z) > y {
                return false;
            }
            at += 1.;
        }
        self.field.nearest(from, line, 1.).is_none()
    }
}

#[cfg(test)]
#[path = "trail_tests.rs"]
mod tests;
