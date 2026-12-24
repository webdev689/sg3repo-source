//! The way between any two places on a mission's ground, for a band that sets out for somewhere new, and what is in
//! plain sight across it. `Way` says beforehand which samples can be walked at all.

use super::Land;
use super::way::{STEPS, Way};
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
    /// The shortest way from one place to another over the samples `way` reaches, ending on the second. Nothing where
    /// either is off them, or where it is further round than anyone would go.
    pub(crate) fn trail(&self, way: &Way, from: [f64; 2], to: [f64; 2]) -> Option<Vec<[f64; 2]>> {
        let (start, end) = (self.nearest(from[0], from[1]), self.nearest(to[0], to[1]));
        if !way.open(start) || !way.open(end) {
            return None;
        }
        // Tenths of a sample still to go, were nothing in the way.
        let ahead = |at: usize| {
            let apart = |a: usize, b: usize| a.abs_diff(b) as u32;
            let (dx, dz) = (apart(at % self.across, end % self.across), apart(at / self.across, end / self.across));
            10 * dx.max(dz) + 4 * dx.min(dz)
        };
        let samples = self.across * self.along;
        let (mut cost, mut before) = (vec![u32::MAX; samples], vec![0_u32; samples]);
        let mut heap = BinaryHeap::new();
        cost[start] = 0;
        heap.push(Reverse((ahead(start), start)));
        let mut looked = 0;
        while let Some(Reverse((_, at))) = heap.pop() {
            if at == end {
                let mut back = vec![to];
                let mut at = at;
                while at != start {
                    for _ in 0..LEG {
                        if at != start {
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
            for (dx, dz, price) in STEPS {
                let Some(next) = self.step_from(at, dx, dz).filter(|&next| way.open(next)) else { continue };
                // A diagonal needs both of the samples it passes between.
                let sides = [self.step_from(at, dx, 0), self.step_from(at, 0, dz)];
                if dx != 0 && dz != 0 && !sides.into_iter().all(|side| side.is_some_and(|side| way.open(side))) {
                    continue;
                }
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
