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
/// Half the width a creature needs on its way.
const ROOM: f64 = RADIUS + MARGIN;

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Way {
    /// The step to take from each sample of the land, by its place in `STEPS`.
    next: Vec<u8>,
    /// Every step that can be taken from each sample, a bit for each of `STEPS`.
    steps: Vec<u8>,
}

/// What `Way` keeps as `steps`. A wall can be thinner than two samples are apart, so the ground between them counts.
fn steps(land: &Land) -> Vec<u8> {
    let samples = land.across * land.along;
    let places = || (0..samples).map(|at| land.place(at));
    let open: Vec<bool> = places().map(|[x, z]| land.passable(x, z, ROOM)).collect();
    // Most of the ground has nothing solid by it, and needs no closer look.
    let near: Vec<bool> =
        places().map(|[x, z]| land.field.around(x, z, land.step * 1.5 + ROOM).next().is_some()).collect();
    let parts = libm::ceil(land.step / (2. * ROOM));
    let clear = |at: usize, to: usize| {
        let ([x, z], [tx, tz]) = (land.place(at), land.place(to));
        let between = core::iter::successors(Some(1.), |part| Some(part + 1.)).take_while(|&part| part < parts);
        !near[at] || between.map(|part| part / parts).all(|t| land.passable(x + (tx - x) * t, z + (tz - z) * t, ROOM))
    };
    let joins = |at: usize, dx: isize, dz: isize| {
        land.step_from(at, dx, dz).is_some_and(|to| open[at] && open[to] && clear(at, to))
    };
    let joined: Vec<[bool; 2]> = (0..samples).map(|at| [joins(at, 1, 0), joins(at, 0, 1)]).collect();
    let go = |at: usize, dx: isize, dz: isize| {
        let to = land.step_from(at, dx, dz)?;
        joined[if dx + dz > 0 { at } else { to }][usize::from(dz != 0)].then_some(to)
    };
    let takes = |at: usize, dx: isize, dz: isize| {
        if dx == 0 || dz == 0 {
            return go(at, dx, dz).is_some();
        }
        // A diagonal needs both of the ways round it.
        let first = go(at, dx, 0).and_then(|side| go(side, 0, dz));
        let other = go(at, 0, dz).and_then(|side| go(side, dx, 0));
        other.is_some() && first.is_some_and(|to| clear(at, to))
    };
    let bits = |at| STEPS.iter().enumerate().fold(0, |bits, (n, &(dx, dz, _))| bits | u8::from(takes(at, dx, dz)) << n);
    (0..samples).map(bits).collect()
}

impl Way {
    /// To the samples within `near` metres of a point, which itself may stand under something solid.
    pub(crate) fn to(land: &Land, x: f64, z: f64, near: f64) -> Self {
        let steps = steps(land);
        let samples = steps.len();
        let mut next = vec![NONE; samples];
        let mut cost = vec![u32::MAX; samples];
        let mut heap = BinaryHeap::new();
        for at in (0..samples).filter(|&at| steps[at] != 0) {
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
                let Some(from) = land.step_from(at, -dx, -dz).filter(|&from| steps[from] >> step & 1 != 0) else {
                    continue;
                };
                let total = spent + price;
                if total < cost[from] {
                    cost[from] = total;
                    next[from] = u8::try_from(step).unwrap_or(NONE);
                    heap.push(Reverse((total, from)));
                }
            }
        }
        Self { next, steps }
    }

    /// Whether the place can be reached from here.
    pub(crate) fn reaches(&self, land: &Land, x: f64, z: f64) -> bool {
        self.next[land.nearest(x, z)] != NONE
    }

    /// Whether the place can be reached from a sample.
    pub(super) fn open(&self, at: usize) -> bool {
        self.next[at] != NONE
    }

    /// Whether a creature can take one of the `STEPS` from a sample.
    pub(super) fn leads(&self, at: usize, step: usize) -> bool {
        self.steps[at] >> step & 1 != 0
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
