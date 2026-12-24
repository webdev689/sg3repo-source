//! The way to a place that moves, from everywhere within reach of it: to one soldier, for the creatures after them and
//! for the squadmates who keep by them. `Way` says beforehand which samples of the ground can be walked at all.

use super::Land;
use super::way::{STEPS, Way};
use crate::foes::navigation::RADIUS;
use alloc::collections::BinaryHeap;
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Reverse;

/// How far about the place it leads from, metres.
pub(crate) const REACH: f64 = 40.;
/// How many samples ahead it steers for, so that whoever follows it rounds a corner rather than turning at each.
const AHEAD: usize = 3;
/// A sample no one gets there from.
const NONE: u32 = u32::MAX;

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Near {
    /// The place, as it was when this was worked out.
    at: [f64; 2],
    /// The first column and row it covers, and how many of each.
    left: usize,
    top: usize,
    wide: usize,
    /// How far each of them is from the place, tenths of a sample.
    cost: Vec<u32>,
}

impl Near {
    pub(crate) fn to(land: &Land, way: &Way, at: [f64; 2]) -> Self {
        let root = land.nearest(at[0], at[1]);
        let out = (REACH / land.step) as usize;
        let (left, top) = ((root % land.across).saturating_sub(out), (root / land.across).saturating_sub(out));
        let wide = 2 * out + 1;
        let mut near = Self { at, left, top, wide, cost: vec![NONE; wide * wide] };
        let mut heap = BinaryHeap::new();
        // The way begins at the samples nearest to them that they could step to, not at one across a wall. Whoever
        // stands on a roof, or in a corner no creature fits, is got to from beside them.
        let around = |far: usize| {
            let square = move |n: usize| n.saturating_sub(far)..=n + far;
            square(root / land.across).flat_map(move |row| square(root % land.across).map(move |column| (column, row)))
        };
        for (far, steps) in (0..4).map(|far| (far, true)).chain((0..4).map(|far| (far, false))) {
            for (column, row) in around(far) {
                if column >= land.across || row >= land.along || !way.open(row * land.across + column) {
                    continue;
                }
                let sample = row * land.across + column;
                if steps && !land.straight(at, land.place(sample), RADIUS) {
                    continue;
                }
                if let Some(slot) = near.slot(land, sample) {
                    near.cost[slot] = 0;
                    heap.push(Reverse((0, sample)));
                }
            }
            if !heap.is_empty() {
                break;
            }
        }
        while let Some(Reverse((spent, at))) = heap.pop() {
            if near.slot(land, at).is_none_or(|slot| spent > near.cost[slot]) {
                continue;
            }
            for (step, &(dx, dz, price)) in STEPS.iter().enumerate() {
                // Walking the step backwards, as `Way` does.
                let Some(from) = land.step_from(at, -dx, -dz).filter(|&from| way.leads(from, step)) else { continue };
                let Some(slot) = near.slot(land, from) else { continue };
                if spent + price < near.cost[slot] {
                    near.cost[slot] = spent + price;
                    heap.push(Reverse((spent + price, from)));
                }
            }
        }
        near
    }

    fn slot(&self, land: &Land, at: usize) -> Option<usize> {
        let column = (at % land.across).checked_sub(self.left).filter(|&column| column < self.wide)?;
        let row = (at / land.across).checked_sub(self.top).filter(|&row| row < self.wide)?;
        Some(row * self.wide + column)
    }

    /// How far the place has moved since, metres.
    pub(crate) fn moved(&self, [x, z]: [f64; 2]) -> f64 {
        crate::maths::hypot(&[x - self.at[0], z - self.at[1]])
    }

    /// Where to head from here: the furthest of the next few samples that a body can walk straight to. Nothing where
    /// it does not lead from here, or is there already.
    pub(crate) fn ahead(&self, land: &Land, way: &Way, x: f64, z: f64) -> Option<[f64; 2]> {
        let cost = |at: usize| self.slot(land, at).map_or(NONE, |slot| self.cost[slot]);
        let walks = |at: usize| land.straight([x, z], land.place(at), RADIUS);
        let mut at = land.nearest(x, z);
        if cost(at) == NONE || !walks(at) {
            // Squeezed up to something solid: on to the best sample beside that it does not stand between.
            let beside = STEPS.iter().filter_map(|&(dx, dz, _)| land.step_from(at, dx, dz));
            let best = beside.filter(|&at| cost(at) != NONE && walks(at)).min_by_key(|&at| cost(at));
            return best.map(|at| land.place(at));
        }
        let mut best = None;
        for _ in 0..AHEAD {
            let taken = STEPS.iter().enumerate().filter(|&(step, _)| way.leads(at, step));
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
