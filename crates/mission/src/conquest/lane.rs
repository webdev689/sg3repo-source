//! A corridor the planner has surveyed for clear drop sites. Its distance and bearing are used only on deployment.

use super::apart;
use crate::maths::{clamp, max};
use alloc::vec::Vec;

const LEAST: f64 = 60.;

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Lane {
    /// Each corner, across the map and down it, and how far along the lane it is.
    corners: Vec<[f64; 3]>,
}

impl Lane {
    /// The lane through some corners, or nothing where they are none to speak of.
    pub(super) fn new(corners: &[[f64; 2]]) -> Option<Self> {
        let mut along = 0.;
        let mut last = *corners.first()?;
        let corners: Vec<_> = corners
            .iter()
            .map(|&at| {
                along += apart(last, at);
                last = at;
                [at[0], at[1], along]
            })
            .collect();
        (along > LEAST).then_some(Self { corners })
    }

    pub(super) fn long(&self) -> f64 {
        self.corners[self.corners.len() - 1][2]
    }

    /// The place so many metres along it.
    pub(super) fn at(&self, along: f64) -> [f64; 2] {
        let next = self.corners.partition_point(|corner| corner[2] < along).clamp(1, self.corners.len() - 1);
        let ([x, z, from], [tx, tz, to]) = (self.corners[next - 1], self.corners[next]);
        let share = clamp((along - from) / max(1e-6, to - from), 0., 1.);
        [x + (tx - x) * share, z + (tz - z) * share]
    }

    /// The way it runs there, for whoever goes along it `way`, 1 or -1.
    pub(super) fn heading(&self, along: f64, way: f64) -> f64 {
        let ([x, z], [tx, tz]) = (self.at(along - 2. * way), self.at(along + 2. * way));
        libm::atan2(tx - x, z - tz)
    }

    /// How far along it is nearest to a place, and how far off that is.
    pub(super) fn near(&self, at: [f64; 2]) -> [f64; 2] {
        let mut best = [0., f64::INFINITY];
        for pair in self.corners.windows(2) {
            let ([x, z, from], [tx, tz, to]) = (pair[0], pair[1]);
            let ([dx, dz], long) = ([tx - x, tz - z], max(1e-6, to - from));
            let share = clamp(((at[0] - x) * dx + (at[1] - z) * dz) / (long * long), 0., 1.);
            let far = apart(at, [x + dx * share, z + dz * share]);
            if far < best[1] {
                best = [from + long * share, far];
            }
        }
        best
    }
}
