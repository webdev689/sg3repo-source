//! The way to one place that stays put, from everywhere on a mission's ground: worked out once as a mission starts,
//! and shared by every creature that makes for it, however far from the player. A shut gate does not turn it aside.
//! shortcut: a wall broken later opens no new way, worth it once a mission lets creatures come through one.

use super::Land;
use crate::foes::navigation::{MARGIN, RADIUS};
use alloc::collections::BinaryHeap;
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Reverse;

/// The eight ways off a sample: along the row, down the column, and what the step costs, tenths of a sample.
pub(super) const STEPS: [(isize, isize, u32); 8] =
    [(1, 0, 10), (-1, 0, 10), (0, 1, 10), (0, -1, 10), (1, 1, 14), (-1, 1, 14), (1, -1, 14), (-1, -1, 14)];
/// A sample no one gets there from, and the place itself.
const NONE: u8 = 255;
const HERE: u8 = 254;
/// How many samples ahead a creature steers for, so that it rounds a corner rather than turning at each.
const AHEAD: usize = 3;

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Way {
    /// The step to take from each sample of the land, by its place in `STEPS`.
    next: Vec<u8>,
}

impl Way {
    /// To the samples within `near` metres of a point, which itself may stand under something solid.
    pub(crate) fn to(land: &Land, x: f64, z: f64, near: f64) -> Self {
        let samples = land.across * land.along;
        let open: Vec<bool> = (0..samples)
            .map(|at| {
                let [x, z] = land.place(at);
                land.passable(x, z, RADIUS + MARGIN)
            })
            .collect();
        let mut next = vec![NONE; samples];
        let mut cost = vec![u32::MAX; samples];
        let mut heap = BinaryHeap::new();
        for at in (0..samples).filter(|&at| open[at]) {
            let [east, south] = land.place(at);
            if crate::maths::hypot(&[east - x, south - z]) <= near {
                (next[at], cost[at]) = (HERE, 0);
                heap.push(Reverse((0, at)));
            }
        }
        while let Some(Reverse((spent, at))) = heap.pop() {
            if spent > cost[at] {
                continue;
            }
            for (step, &(dx, dz, price)) in STEPS.iter().enumerate() {
                // Walking the step backwards: whoever stands at `from` takes it to get here.
                let Some(from) = land.step_from(at, -dx, -dz).filter(|&from| open[from]) else { continue };
                // A diagonal needs both of the samples it passes between.
                let sides = [land.step_from(from, dx, 0), land.step_from(from, 0, dz)];
                if dx != 0 && dz != 0 && !sides.into_iter().all(|side| side.is_some_and(|side| open[side])) {
                    continue;
                }
                let total = spent + price;
                if total < cost[from] {
                    cost[from] = total;
                    next[from] = u8::try_from(step).unwrap_or(NONE);
                    heap.push(Reverse((total, from)));
                }
            }
        }
        Self { next }
    }

    /// Whether the place can be reached from here.
    pub(crate) fn reaches(&self, land: &Land, x: f64, z: f64) -> bool {
        self.next[land.nearest(x, z)] != NONE
    }

    /// Whether the place can be reached from a sample.
    pub(super) fn open(&self, at: usize) -> bool {
        self.next[at] != NONE
    }

    /// Where to head from here, a few samples on. Nothing where there is no way, or none left to go.
    pub(crate) fn ahead(&self, land: &Land, x: f64, z: f64) -> Option<[f64; 2]> {
        let start = land.nearest(x, z);
        let mut at = start;
        for _ in 0..AHEAD {
            let Some(&(dx, dz, _)) = STEPS.get(usize::from(self.next[at])) else { break };
            at = land.step_from(at, dx, dz)?;
        }
        (at != start).then(|| land.place(at))
    }
}
