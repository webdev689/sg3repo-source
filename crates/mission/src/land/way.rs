//! The way to one place that stays put, from everywhere on a mission's ground: worked out once as a mission starts,
//! and shared by every creature that makes for it, however far from the player. A shut gate does not turn it aside.
//! What breaks, or a nest that falls, opens the ground it stood on, and nothing ever closes any, so only that is worked
//! out again.

use super::Land;
use super::spread::{Far, spread};
use crate::foes::navigation::{MARGIN, RADIUS};
use crate::maths::{hypot, max, nearest_first};
use alloc::collections::BinaryHeap;
use alloc::sync::Arc;
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Reverse;
use core::iter::successors;

/// The eight ways off a sample: along the row, down the column, and what the step costs, tenths of a sample.
pub(super) const STEPS: [(isize, isize, u32); 8] =
    [(1, 0, 10), (-1, 0, 10), (0, 1, 10), (0, -1, 10), (1, 1, 14), (-1, 1, 14), (1, -1, 14), (-1, -1, 14)];
/// A sample no one gets there from, and the place itself.
const NONE: u8 = 255;
const HERE: u8 = 254;
/// How many samples ahead whoever goes by a way steers for, so that they round a corner rather than turn at each.
const AHEAD: usize = 3;
/// What a metre to a sample counts against one of the way on from it: a little less, so that of two as good the further
/// one is made for.
const SHORT: f64 = 0.98;
/// Half the width a creature needs on its way.
const ROOM: f64 = RADIUS + MARGIN;

/// What is still to be looked at, nearest first: how far from the place, and which sample.
type Heap = BinaryHeap<Reverse<(u32, usize)>>;

/// The way to one more place that stays put, for whoever makes for that rather than the mission's own. It is as the
/// ground was when it was worked out, and keeps the steps there were: what breaks since only opens more.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Road(pub(super) Arc<Way>);

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(super) struct Way {
    /// The step to take from each sample of the land, by its place in `STEPS`, and how far it is from there.
    next: Vec<u8>,
    cost: Vec<Far>,
    /// Every step that can be taken from each sample, a bit for each of `STEPS`. The roads of a mission share them.
    steps: Arc<[u8]>,
}

/// Some of the ground's samples: the first column and row, and those past the last.
#[derive(Clone, Copy)]
pub(super) struct Patch {
    left: usize,
    top: usize,
    right: usize,
    bottom: usize,
}

impl Patch {
    /// Those within `reach` metres of a point, and half a sample over.
    pub(super) fn about(land: &Land, [x, z, reach]: [f64; 3]) -> Self {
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

    pub(super) fn samples(self, land: &Land) -> impl Iterator<Item = usize> + use<> {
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
        // Most of the ground has nothing solid by it, and needs no closer look.
        let near: Vec<bool> =
            places().map(|[x, z]| land.field.around(x, z, land.step * 1.5 + ROOM).next().is_some()).collect();
        let stands =
            |([x, z], &near): ([f64; 2], &bool)| if near { land.passable(x, z, ROOM) } else { land.open(x, z) };
        let open: Vec<bool> = places().zip(&near).map(stands).collect();
        let clear = |at: usize, to: usize| {
            let bare = wide.slot(land, at).is_some_and(|slot| !near[slot]);
            bare || land.straight(land.place(at), land.place(to), ROOM)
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
        let steps = Arc::make_mut(&mut self.steps);
        for at in patch.samples(land) {
            let bits = STEPS.iter().enumerate();
            steps[at] = bits.fold(0, |bits, (n, &(dx, dz, _))| bits | u8::from(takes(at, dx, dz)) << n);
        }
    }

    /// Carries what is known of the samples in `heap` to every sample that is nearer the place by one of them. They
    /// may be any distance from it, so this one needs a heap.
    fn mend(&mut self, land: &Land, mut heap: Heap) {
        while let Some(Reverse((spent, at))) = heap.pop() {
            if spent > self.cost[at].tenths() {
                continue;
            }
            for (step, &(dx, dz, price)) in STEPS.iter().enumerate() {
                // Walking the step backwards: whoever stands at `from` takes it to get here.
                let Some(from) = land.step_from(at, -dx, -dz).filter(|&from| self.leads(from, step)) else {
                    continue;
                };
                let total = spent + price;
                if let Some(near) = self.cost[from].nearer(total) {
                    self.cost[from] = near;
                    self.next[from] = u8::try_from(step).unwrap_or(NONE);
                    heap.push(Reverse((total, from)));
                }
            }
        }
    }

    /// Fills in the way to the samples within `near` metres of a point, which itself may stand under something solid.
    fn lead(&mut self, land: &Land, [x, z]: [f64; 2], near: f64) {
        let Self { next, cost, steps } = self;
        (*next, *cost) = (vec![NONE; steps.len()], vec![Far::NONE; steps.len()]);
        let stands_at_it = |&at: &usize| {
            let [east, south] = land.place(at);
            steps[at] != 0 && hypot(&[east - x, south - z]) <= near
        };
        let there: Vec<usize> =
            Patch::about(land, [x, z, near + land.step]).samples(land).filter(stands_at_it).collect();
        for &at in &there {
            next[at] = HERE;
        }
        spread(cost, [land.across, land.along, land.across], there, true, |[column, row], step| {
            let at = row * land.across + column;
            let leads = steps[at] >> step & 1 != 0;
            if leads {
                next[at] = u8::try_from(step).unwrap_or(NONE);
            }
            leads.then_some(1)
        });
    }

    /// How far it is to within `near` metres of a point for a hull, over what each sample costs it. It is never asked
    /// for its next step: a driver looks for their own about them.
    pub(super) fn drives(land: &Land, tracks: &[u8], [x, z]: [f64; 2], near: f64) -> Self {
        let mut cost = vec![Far::NONE; tracks.len()];
        let ends = |&at: &usize| {
            let [east, south] = land.place(at);
            tracks[at] != 0 && hypot(&[east - x, south - z]) <= near
        };
        let there = Patch::about(land, [x, z, near]).samples(land).filter(ends).collect();
        spread(&mut cost, [land.across, land.along, land.across], there, false, |[column, row], step| {
            let at = row * land.across + column;
            let (dx, dz, _) = STEPS[step];
            let beside = [at.wrapping_add_signed(dx), at.wrapping_add_signed(dz * land.across as isize)];
            (tracks[at] != 0 && beside.iter().all(|&side| tracks[side] != 0)).then(|| u32::from(tracks[at]))
        });
        Self { cost, ..Self::default() }
    }

    /// From one sample to another by the ways from both of them to the place: up the one to where the other joins it,
    /// and back down that.
    pub(super) fn round(&self, land: &Land, from: usize, to: usize) -> Vec<usize> {
        let mut ways = [vec![from], vec![to]];
        loop {
            let [up, down] = ways.each_ref().map(|way| way[way.len() - 1]);
            if up == down {
                ways[1].pop();
                break;
            }
            // The further of the two goes on, so that neither goes past where they join.
            let (side, at) = if self.cost[up].tenths() < self.cost[down].tenths() { (1, down) } else { (0, up) };
            let step = STEPS.get(usize::from(self.next[at]));
            let Some(on) = step.and_then(|&(dx, dz, _)| land.step_from(at, dx, dz)) else { break };
            ways[side].push(on);
        }
        let [mut way, back] = ways;
        way.extend(back.into_iter().rev());
        way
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
    /// Works out the ways across this ground, and the one to the samples within `near` metres of a point. Until then
    /// it has none.
    pub fn lead(&mut self, x: f64, z: f64, near: f64) {
        let mut way = Way { steps: vec![0; self.across * self.along].into(), ..Way::default() };
        way.walk(self, Patch { left: 0, top: 0, right: self.across, bottom: self.along });
        way.lead(self, [x, z], near);
        self.way = Arc::new(way);
    }

    /// The same once more has been put up on this ground than the `before` parts it had: only round the new ones are
    /// the ways across it worked out again.
    pub(crate) fn lead_round(&mut self, before: usize, to: [f64; 2], near: f64) {
        let mut shared = core::mem::take(&mut self.way);
        let way = Arc::make_mut(&mut shared);
        for [x, z, reach] in self.field.added_since(before) {
            way.walk(self, Patch::about(self, [x, z, reach + max(ROOM, self.step)]));
        }
        way.lead(self, to, near);
        self.way = shared;
    }

    /// The way to another place, over the ways `lead` worked out.
    pub(crate) fn road(&self, to: [f64; 2], near: f64) -> Road {
        let mut way = Way { steps: Arc::clone(&self.way.steps), ..Way::default() };
        way.lead(self, to, near);
        Road(Arc::new(way))
    }

    /// Where to head from here to be on a road, as `toward`.
    pub(crate) fn along_road(&self, road: &Road, at: [f64; 2]) -> Option<[f64; 2]> {
        self.along(&road.0, at, RADIUS)
    }

    /// How much of a road is left to walk from here, metres.
    pub(crate) fn left(&self, road: &Road, [x, z]: [f64; 2]) -> f64 {
        f64::from(road.0.cost[self.nearest(x, z)].tenths()) * 0.1 * self.step
    }

    /// Where a way leads from here a body with `pad` about it. Nothing where there is no way, or none left to go.
    /// Whoever is squeezed in where no sample can be walked to makes for the nearest all the same.
    fn along(&self, way: &Way, at: [f64; 2], pad: f64) -> Option<[f64; 2]> {
        let cost = |sample: usize| way.cost[sample].tenths();
        let on = |sample: usize| {
            let &(dx, dz, _) = STEPS.get(usize::from(way.next[sample]))?;
            self.step_from(sample, dx, dz)
        };
        let squeezed =
            || self.doors_for(at, pad).into_iter().filter(|&at| cost(at) != u32::MAX).min_by_key(|&at| cost(at));
        let to = self.steer(at, pad, cost, on).or_else(squeezed)?;
        (cost(to) > 0 || to != self.nearest(at[0], at[1])).then(|| self.place(to))
    }

    /// The sample to head for by a way: of the four about a place and the next few after each, the one that makes the
    /// whole way from there the shortest, as far as a body can walk to them straight. Every step to it makes it the
    /// better choice, so nobody goes to and fro where two ways are as long, or where a corner hides a sample by a hair.
    /// `cost` is how far each is from the end of the way, tenths of a sample, and `on` which comes after it.
    pub(super) fn steer(
        &self,
        [x, z]: [f64; 2],
        pad: f64,
        cost: impl Fn(usize) -> u32,
        on: impl Fn(usize) -> Option<usize>,
    ) -> Option<usize> {
        let far = |at: usize| {
            let [east, south] = self.place(at);
            hypot(&[east - x, south - z])
        };
        let first = self.nearest(x - self.step * 0.5, z - self.step * 0.5);
        let about = [(0, 0), (1, 0), (0, 1), (1, 1)].into_iter().filter_map(|(dx, dz)| self.step_from(first, dx, dz));
        let ways = about.filter(|&at| cost(at) != u32::MAX);
        let ways = ways.flat_map(|at| successors(Some(at), |&at| on(at)).take(AHEAD + 1));
        let mut ahead: Vec<(f64, usize)> =
            ways.map(|at| (f64::from(cost(at)) * 0.1 * self.step + far(at) * SHORT, at)).collect();
        nearest_first(&mut ahead);
        ahead.dedup();
        let sees = |&at: &usize| self.straight([x, z], self.place(at), pad);
        let best = ahead.into_iter().map(|(_, at)| at).find(sees).or_else(|| {
            // Beside a wall, none of the four may be in sight.
            let doors = self.doors_for([x, z], pad).into_iter();
            doors.filter(|&at| cost(at) != u32::MAX).filter(sees).min_by_key(|&at| cost(at))
        })?;
        // Whoever stands right on a sample can take the step from it, however near it goes by something.
        on(best).filter(|_| far(best) < MARGIN).or(Some(best))
    }

    /// How far it is by road from here, metres. Infinitely far where there is no way.
    pub(crate) fn by_road(&self, road: &Road, [x, z]: [f64; 2]) -> f64 {
        match road.0.cost[self.nearest(x, z)].tenths() {
            u32::MAX => f64::INFINITY,
            tenths => f64::from(tenths) * 0.1 * self.step,
        }
    }

    /// Opens the ways that whatever has broken since there were `before` stood across.
    pub(crate) fn reopen(&mut self, before: usize) {
        if self.field.broken() == before || self.way.steps.is_empty() {
            return;
        }
        let mut shared = core::mem::take(&mut self.way);
        let way = Arc::make_mut(&mut shared);
        // A collapse can remove hundreds of parts on the same footprint. Rebuild overlapping
        // regions together so an upper storey never triggers a fresh flood for each wall and tread.
        let mut patches: Vec<Patch> = Vec::new();
        for [x, z, reach] in self.field.broken_since(before) {
            let patch = Patch::about(self, [x, z, reach + max(ROOM, self.step)]);
            if let Some(area) = patches.iter_mut().find(|rect| {
                rect.left <= patch.right
                    && rect.right >= patch.left
                    && rect.top <= patch.bottom
                    && rect.bottom >= patch.top
            }) {
                area.left = area.left.min(patch.left);
                area.right = area.right.max(patch.right);
                area.top = area.top.min(patch.top);
                area.bottom = area.bottom.max(patch.bottom);
            } else {
                patches.push(patch);
            }
        }
        for patch in patches {
            way.walk(self, patch);
            let known = patch.wider(self, 1).samples(self).filter(|&at| way.open(at));
            let heap = known.map(|at| Reverse((way.cost[at].tenths(), at))).collect();
            way.mend(self, heap);
        }
        self.way = shared;
    }

    /// A nest falls, and opens the ground it stood on.
    pub(crate) fn raze(&mut self, id: usize) {
        let before = self.field.broken();
        self.field.raze(id);
        self.reopen(before);
    }

    /// A field has routes once `lead` has chosen, sample by sample, where everyone makes for.
    pub(super) fn charted(&self) -> bool {
        !self.way.next.is_empty()
    }

    /// Whether the mission's own place can be reached from here.
    pub(crate) fn reaches(&self, x: f64, z: f64) -> bool {
        self.way.open(self.nearest(x, z))
    }

    /// Where to head for it from here. Nothing where there is no way, or none left to go.
    pub(crate) fn toward(&self, x: f64, z: f64) -> Option<[f64; 2]> {
        self.along(&self.way, [x, z], RADIUS)
    }

    /// The same for a soldier, who needs more room about them than a creature.
    pub(super) fn soldier_toward(&self, at: [f64; 2]) -> Option<[f64; 2]> {
        self.along(&self.way, at, crate::traversal::RADIUS)
    }
}

#[cfg(test)]
#[path = "way_tests.rs"]
mod tests;
