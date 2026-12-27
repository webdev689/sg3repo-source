//! The way to a place that moves, from everywhere within reach of it: to one soldier, for the creatures after them and
//! for the squadmates who keep by them. `Way` says beforehand which samples of the ground can be walked at all.

use super::Land;
use super::spread::spread;
use super::way::STEPS;
use crate::foes::navigation::RADIUS;
use alloc::sync::Arc;
use alloc::vec;
use alloc::vec::Vec;

/// How far about the place it leads from, metres.
pub(crate) const REACH: f64 = 40.;
/// How far it may move before the way is worked out again, metres.
const MOVED: f64 = 1.5;
/// How many samples ahead it steers for, so that whoever follows it rounds a corner rather than turning at each.
const AHEAD: usize = 3;
/// A sample no one gets there from.
const NONE: u32 = u32::MAX;

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Near {
    /// The place, and how much of the ground had broken, as they were when this was worked out.
    at: [f64; 2],
    broken: usize,
    /// The first column and row it covers, and how many of each.
    left: usize,
    top: usize,
    wide: usize,
    /// How far each of them is from the place, tenths of a sample.
    cost: Vec<u32>,
}

impl Land {
    /// Where a way to or from a place begins: the samples nearest to it that whoever is there could step to, not one
    /// across a wall. Whoever stands on a roof, or in a corner no creature fits, is got to from beside them.
    pub(super) fn doors(&self, at: [f64; 2]) -> Vec<usize> {
        let root = self.nearest(at[0], at[1]);
        let mut found = Vec::new();
        for (far, steps) in (0..4).map(|far| (far, true)).chain((0..4).map(|far| (far, false))) {
            let square = |n: usize| n.saturating_sub(far)..=n + far;
            for row in square(root / self.across).filter(|&row| row < self.along) {
                for column in square(root % self.across).filter(|&column| column < self.across) {
                    let sample = row * self.across + column;
                    if self.way.open(sample) && (!steps || self.straight(at, self.place(sample), RADIUS)) {
                        found.push(sample);
                    }
                }
            }
            if !found.is_empty() {
                break;
            }
        }
        found
    }

    /// Keeps up the way to the soldier with this pad, who is at `at`. True where it had to be worked out again.
    pub(crate) fn chart(&mut self, pad: u32, at: [f64; 2]) -> bool {
        let old = self.nears.get(pad as usize);
        let fresh = |near: &Near| near.broken == self.field.broken() && near.moved(at) <= MOVED;
        if old.is_none_or(|near| near.as_deref().is_some_and(fresh)) {
            return false;
        }
        self.nears[pad as usize] = Some(Arc::new(Near::to(self, at)));
        true
    }

    /// An unshared approach to a building, for one patrol.
    pub(super) fn patrol_corner(&self, [x, z]: [f64; 2], to: [f64; 2]) -> Option<[f64; 2]> {
        if *self.way == super::way::Way::default() {
            return None;
        }
        Near::to(self, to).ahead(self, x, z)
    }

    /// How far a walk it is to the soldier with this pad, metres. Infinitely far from out of reach of them.
    pub(crate) fn walk_to(&self, pad: u32, [x, z]: [f64; 2]) -> f64 {
        let near = self.nears.get(pad as usize).and_then(Option::as_ref);
        let tenths = near.map_or(NONE, |near| near.walk(self, [x, z]));
        if tenths == NONE { f64::INFINITY } else { f64::from(tenths) * 0.1 * self.step }
    }

    /// Where to head for the soldier with this pad: for an enemy after them, or another who goes to them.
    pub(crate) fn way_to(&self, pad: u32, [x, z]: [f64; 2]) -> Option<[f64; 2]> {
        self.nears.get(pad as usize)?.as_ref()?.ahead(self, x, z)
    }

    /// The same from up on something: the best place beside it to come down at.
    pub(crate) fn way_down(&self, pad: u32, [x, z]: [f64; 2]) -> Option<[f64; 2]> {
        let near = self.nears.get(pad as usize)?.as_ref()?;
        near.beside(self, self.nearest(x, z), |_| true).map(|at| self.place(at))
    }
}

impl Near {
    fn to(land: &Land, at: [f64; 2]) -> Self {
        let root = land.nearest(at[0], at[1]);
        let out = (REACH / land.step) as usize;
        let (left, top) = ((root % land.across).saturating_sub(out), (root / land.across).saturating_sub(out));
        let wide = 2 * out + 1;
        let mut near = Self { at, broken: land.field.broken(), left, top, wide, cost: vec![NONE; wide * wide] };
        let doors = land.doors(at).into_iter().filter_map(|sample| near.slot(land, sample)).collect();
        // The land's edge may cut it short to the east and the south.
        let size = [wide.min(land.across - left), wide.min(land.along - top), wide];
        spread(&mut near.cost, size, doors, false, |[column, row], step| {
            land.way.leads((top + row) * land.across + left + column, step)
        });
        near
    }

    /// The best of the samples beside one that a way leads on from.
    fn beside(&self, land: &Land, at: usize, fits: impl Fn(usize) -> bool) -> Option<usize> {
        let cost = |at: usize| self.slot(land, at).map_or(NONE, |slot| self.cost[slot]);
        let beside = STEPS.iter().filter_map(|&(dx, dz, _)| land.step_from(at, dx, dz));
        beside.filter(|&at| cost(at) != NONE && fits(at)).min_by_key(|&at| cost(at))
    }

    /// How far a walk it is from here, tenths of a sample. Whoever is squeezed up to something solid, where the sample
    /// nearest them is shut, goes by the best beside it that can be walked to straight.
    fn walk(&self, land: &Land, [x, z]: [f64; 2]) -> u32 {
        let cost = |at: usize| self.slot(land, at).map(|slot| self.cost[slot]);
        let at = land.nearest(x, z);
        match cost(at) {
            Some(NONE) => {
                let beside = self.beside(land, at, |at| land.straight([x, z], land.place(at), RADIUS));
                beside.and_then(cost).map_or(NONE, |tenths| tenths + STEPS[0].2)
            }
            known => known.unwrap_or(NONE),
        }
    }

    fn slot(&self, land: &Land, at: usize) -> Option<usize> {
        let column = (at % land.across).checked_sub(self.left).filter(|&column| column < self.wide)?;
        let row = (at / land.across).checked_sub(self.top).filter(|&row| row < self.wide)?;
        Some(row * self.wide + column)
    }

    /// How far the place has moved since, metres.
    fn moved(&self, [x, z]: [f64; 2]) -> f64 {
        crate::maths::hypot(&[x - self.at[0], z - self.at[1]])
    }

    /// Where to head from here: the furthest of the next few samples that a body can walk straight to. Nothing where
    /// it does not lead from here, or is there already.
    fn ahead(&self, land: &Land, x: f64, z: f64) -> Option<[f64; 2]> {
        let cost = |at: usize| self.slot(land, at).map_or(NONE, |slot| self.cost[slot]);
        let walks = |at: usize| land.straight([x, z], land.place(at), RADIUS);
        let mut at = land.nearest(x, z);
        if cost(at) == NONE || !walks(at) {
            // Squeezed up to something solid: on to the best sample beside that it does not stand between.
            let further = || {
                let doors = land.doors([x, z]).into_iter();
                doors.filter(|&at| cost(at) != NONE && walks(at)).min_by_key(|&at| cost(at))
            };
            return self.beside(land, at, walks).or_else(further).map(|at| land.place(at));
        }
        let mut best = None;
        for _ in 0..AHEAD {
            let taken = STEPS.iter().enumerate().filter(|&(step, _)| land.way.leads(at, step));
            let next = taken.filter_map(|(_, &(dx, dz, _))| land.step_from(at, dx, dz)).min_by_key(|&next| cost(next));
            let Some(next) = next.filter(|&next| cost(next) < cost(at)) else { break };
            // Round a corner no straight walk clears, by the sample before it.
            if !walks(next) {
                return Some(land.place(best.unwrap_or(at)));
            }
            (at, best) = (next, Some(next));
        }
        best.map(|at| land.place(at))
    }
}
