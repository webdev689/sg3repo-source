//! The way to one place that stays put, from everywhere on a mission's ground: worked out once as a mission starts,
//! and shared by every creature that makes for it, however far from the player. A shut gate does not turn it aside.
//! What breaks opens the ground it stood on, and nothing ever closes any, so only that is worked out again.

use super::Land;
use crate::foes::navigation::{MARGIN, RADIUS};
use crate::maths::{hypot, max};
use alloc::collections::BinaryHeap;
use alloc::sync::Arc;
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

/// What is still to be looked at, nearest first: how far from the place, and which sample.
type Heap = BinaryHeap<Reverse<(u32, usize)>>;

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(super) struct Way {
    /// The step to take from each sample of the land, by its place in `STEPS`, and how far it is from there.
    next: Vec<u8>,
    cost: Vec<u32>,
    /// Every step that can be taken from each sample, a bit for each of `STEPS`.
    steps: Vec<u8>,
}

/// Some of the ground's samples: the first column and row, and those past the last.
#[derive(Clone, Copy)]
struct Patch {
    left: usize,
    top: usize,
    right: usize,
    bottom: usize,
}

impl Patch {
    /// Those within `reach` metres of a point, and half a sample over.
    fn about(land: &Land, [x, z, reach]: [f64; 3]) -> Self {
        let (first, last) = (land.nearest(x - reach, z - reach), land.nearest(x + reach, z + reach));
        let across = land.across;
        Self { left: first % across, top: first / across, right: last % across + 1, bottom: last / across + 1 }
    }

    /// As many samples more on every side as there are.
    fn wider(self, land: &Land, by: usize) -> Self {
        Self {
            left: self.left.saturating_sub(by),
            top: self.top.saturating_sub(by),
            right: (self.right + by).min(land.across),
            bottom: (self.bottom + by).min(land.along),
        }
    }

    fn samples(self, land: &Land) -> impl Iterator<Item = usize> + use<> {
        let across = land.across;
        (self.top..self.bottom).flat_map(move |row| (self.left..self.right).map(move |column| row * across + column))
    }

    /// Where a sample is among them.
    fn slot(self, land: &Land, at: usize) -> Option<usize> {
        let (column, row) = (at % land.across, at / land.across);
        let within = (self.left..self.right).contains(&column) && (self.top..self.bottom).contains(&row);
        within.then(|| (row - self.top) * (self.right - self.left) + column - self.left)
    }
}

impl Way {
    /// What `steps` holds, for some of the samples. A wall can be thinner than two samples are apart, so the ground
    /// between them counts.
    fn walk(&mut self, land: &Land, patch: Patch) {
        // A step is judged by the samples beside it, and each of those by its own.
        let wide = patch.wider(land, 2);
        let places = || wide.samples(land).map(|at| land.place(at));
        let open: Vec<bool> = places().map(|[x, z]| land.passable(x, z, ROOM)).collect();
        // Most of the ground has nothing solid by it, and needs no closer look.
        let near: Vec<bool> =
            places().map(|[x, z]| land.field.around(x, z, land.step * 1.5 + ROOM).next().is_some()).collect();
        let parts = libm::ceil(land.step / (2. * ROOM));
        let clear = |at: usize, to: usize| {
            let ([x, z], [tx, tz]) = (land.place(at), land.place(to));
            let mut between = core::iter::successors(Some(1.), |part| Some(part + 1.)).take_while(|&part| part < parts);
            let bare = wide.slot(land, at).is_some_and(|slot| !near[slot]);
            bare || between.all(|part| {
                let t = part / parts;
                land.passable(x + (tx - x) * t, z + (tz - z) * t, ROOM)
            })
        };
        let joins = |at: usize, dx: isize, dz: isize| {
            let stands = |at: usize| wide.slot(land, at).is_some_and(|slot| open[slot]);
            land.step_from(at, dx, dz).is_some_and(|to| stands(at) && stands(to) && clear(at, to))
        };
        let joined: Vec<[bool; 2]> = wide.samples(land).map(|at| [joins(at, 1, 0), joins(at, 0, 1)]).collect();
        let go = |at: usize, dx: isize, dz: isize| {
            let to = land.step_from(at, dx, dz)?;
            let slot = wide.slot(land, if dx + dz > 0 { at } else { to })?;
            joined[slot][usize::from(dz != 0)].then_some(to)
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
        for at in patch.samples(land) {
            let bits = STEPS.iter().enumerate();
            self.steps[at] = bits.fold(0, |bits, (n, &(dx, dz, _))| bits | u8::from(takes(at, dx, dz)) << n);
        }
    }

    /// Carries what is known of the samples in `heap` to every sample that is nearer the place by one of them.
    fn spread(&mut self, land: &Land, mut heap: Heap) {
        while let Some(Reverse((spent, at))) = heap.pop() {
            if spent > self.cost[at] {
                continue;
            }
            for (step, &(dx, dz, price)) in STEPS.iter().enumerate() {
                // Walking the step backwards: whoever stands at `from` takes it to get here.
                let Some(from) = land.step_from(at, -dx, -dz).filter(|&from| self.leads(from, step)) else {
                    continue;
                };
                let total = spent + price;
                if total < self.cost[from] {
                    self.cost[from] = total;
                    self.next[from] = u8::try_from(step).unwrap_or(NONE);
                    heap.push(Reverse((total, from)));
                }
            }
        }
    }

    /// Whether the place can be reached from a sample.
    pub(super) fn open(&self, at: usize) -> bool {
        self.next[at] != NONE
    }

    /// Whether a creature can take one of the `STEPS` from a sample.
    pub(super) fn leads(&self, at: usize, step: usize) -> bool {
        self.steps[at] >> step & 1 != 0
    }
}

impl Land {
    /// Works out the ways across this ground, and the one to the samples within `near` metres of a point, which itself
    /// may stand under something solid. Until then it has none.
    pub fn lead(&mut self, x: f64, z: f64, near: f64) {
        let samples = self.across * self.along;
        let mut way = Way { next: vec![NONE; samples], cost: vec![u32::MAX; samples], steps: vec![0; samples] };
        way.walk(self, Patch { left: 0, top: 0, right: self.across, bottom: self.along });
        let mut heap = Heap::new();
        for at in (0..samples).filter(|&at| way.steps[at] != 0) {
            let [east, south] = self.place(at);
            if hypot(&[east - x, south - z]) <= near {
                (way.next[at], way.cost[at]) = (HERE, 0);
                heap.push(Reverse((0, at)));
            }
        }
        way.spread(self, heap);
        self.way = Arc::new(way);
    }

    /// Opens the ways that whatever has broken since there were `before` stood across.
    pub(super) fn reopen(&mut self, before: usize) {
        if self.field.broken() == before || self.way.steps.is_empty() {
            return;
        }
        let mut shared = core::mem::take(&mut self.way);
        let way = Arc::make_mut(&mut shared);
        for [x, z, reach] in self.field.broken_since(before) {
            let patch = Patch::about(self, [x, z, reach + max(ROOM, self.step)]);
            way.walk(self, patch);
            let known = patch.wider(self, 1).samples(self).filter(|&at| way.open(at));
            let heap = known.map(|at| Reverse((way.cost[at], at))).collect();
            way.spread(self, heap);
        }
        self.way = shared;
    }

    /// Whether the mission's own place can be reached from here.
    pub(crate) fn reaches(&self, x: f64, z: f64) -> bool {
        self.way.open(self.nearest(x, z))
    }

    /// Where to head for it from here, the furthest of the next few samples that a body can walk straight to. Nothing
    /// where there is no way, or none left to go.
    pub(crate) fn toward(&self, x: f64, z: f64) -> Option<[f64; 2]> {
        let start = self.nearest(x, z);
        let mut at = start;
        for _ in 0..AHEAD {
            let Some(&(dx, dz, _)) = STEPS.get(usize::from(self.way.next[at])) else { break };
            let next = self.step_from(at, dx, dz)?;
            // Round a corner no straight walk clears, by the sample before it.
            if !self.straight([x, z], self.place(next), RADIUS) {
                return Some(self.place(at));
            }
            at = next;
        }
        (at != start).then(|| self.place(at))
    }
}

#[cfg(test)]
#[path = "way_tests.rs"]
mod tests;
