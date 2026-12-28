//! The way to a place that moves, from everywhere within reach of it: to one soldier, for the creatures after them and
//! for the squadmates who keep by them. `Way` says beforehand which samples of the ground can be walked at all.

use super::Land;
use super::spread::{Far, spread};
use super::way::STEPS;
use crate::foes::navigation::RADIUS;
use crate::maths::hypot;
use alloc::sync::Arc;
use alloc::vec;
use alloc::vec::Vec;

/// How far about the place it leads from, metres: enough for the way out of one house and into another down the street.
pub(crate) const REACH: f64 = 60.;
/// How far it may move before the way is worked out again, metres.
const MOVED: f64 = 1.5;
/// How far whoever is upstairs moves before the stairs to them are looked for again, metres.
const STIRS: f64 = 0.5;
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
    cost: Vec<Far>,
}

/// Where the ways to a soldier upstairs end, as they and the ground were when it was looked for.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Foot {
    at: [f64; 3],
    broken: usize,
    foot: [f64; 2],
}

impl Land {
    /// Where a way to or from a place begins: the samples nearest to it that whoever is there could step to, not one
    /// across a wall. Whoever stands on a roof, or in a corner no creature fits, is got to from beside them.
    pub(super) fn doors(&self, at: [f64; 2]) -> Vec<usize> {
        self.doors_for(at, RADIUS)
    }

    /// The same for a body with this much room about it.
    pub(super) fn doors_for(&self, at: [f64; 2], pad: f64) -> Vec<usize> {
        let root = self.nearest(at[0], at[1]);
        let mut found = Vec::new();
        for (far, steps) in (0..4).map(|far| (far, true)).chain((0..4).map(|far| (far, false))) {
            let square = |n: usize| n.saturating_sub(far)..=n + far;
            for row in square(root / self.across).filter(|&row| row < self.along) {
                for column in square(root % self.across).filter(|&column| column < self.across) {
                    let sample = row * self.across + column;
                    if self.way.open(sample) && (!steps || self.straight(at, self.place(sample), pad)) {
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

    /// Keeps up the way to the soldier with this pad, whose feet are at `at`. True where it had to be worked out again.
    pub(crate) fn chart(&mut self, pad: u32, at: [f64; 3]) -> bool {
        if pad as usize >= self.nears.len() {
            return false;
        }
        let at = self.foot(pad as usize, at);
        let fresh = |near: &Near| near.broken == self.field.broken() && near.moved(at) <= MOVED;
        if self.nears[pad as usize].as_deref().is_some_and(fresh) {
            return false;
        }
        self.nears[pad as usize] = Some(Arc::new(Near::to(self, at)));
        true
    }

    /// Something new stands on this ground, so the ways to the soldiers may lead through it.
    pub(super) fn forget(&mut self) {
        self.nears = [const { None }; 4];
        self.feet = [None; 4];
    }

    /// Where the way to a soldier ends on the ground: under them, or at the foot of the stairs to where they are.
    /// Which stairs those are is a long look, and is asked again only once they have moved.
    fn foot(&mut self, pad: usize, at: [f64; 3]) -> [f64; 2] {
        let [x, _, z] = at;
        if !self.upstairs(at) {
            return [x, z];
        }
        let broken = self.field.broken();
        let still =
            |old: &Foot| old.broken == broken && hypot(&[old.at[0] - x, old.at[1] - at[1], old.at[2] - z]) <= STIRS;
        let foot = self.feet[pad].filter(still).unwrap_or_else(|| Foot { at, broken, foot: self.entrance(at) });
        self.feet[pad] = Some(foot);
        foot.foot
    }

    /// An unshared approach to a building, for one patrol.
    pub(super) fn patrol_corner(&self, [x, z]: [f64; 2], to: [f64; 2]) -> Option<[f64; 2]> {
        if !self.charted() {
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
        let mut near = Self { at, broken: land.field.broken(), left, top, wide, cost: vec![Far::NONE; wide * wide] };
        let doors = land.doors(at).into_iter().filter_map(|sample| near.slot(land, sample)).collect();
        // The land's edge may cut it short to the east and the south.
        let size = [wide.min(land.across - left), wide.min(land.along - top), wide];
        spread(&mut near.cost, size, doors, false, |[column, row], step| {
            land.way.leads((top + row) * land.across + left + column, step).then_some(1)
        });
        near
    }

    /// The best of the samples beside one that a way leads on from.
    fn beside(&self, land: &Land, at: usize, fits: impl Fn(usize) -> bool) -> Option<usize> {
        let cost = |at: usize| self.slot(land, at).map_or(NONE, |slot| self.cost[slot].tenths());
        let beside = STEPS.iter().filter_map(|&(dx, dz, _)| land.step_from(at, dx, dz));
        beside.filter(|&at| cost(at) != NONE && fits(at)).min_by_key(|&at| cost(at))
    }

    /// How far a walk it is from here, tenths of a sample. Whoever is squeezed up to something solid, where the sample
    /// nearest them is shut, goes by the best beside it that can be walked to straight.
    fn walk(&self, land: &Land, [x, z]: [f64; 2]) -> u32 {
        let cost = |at: usize| self.slot(land, at).map(|slot| self.cost[slot].tenths());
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
        hypot(&[x - self.at[0], z - self.at[1]])
    }

    /// Where to head from here. Nothing where it does not lead from here, or is there already.
    fn ahead(&self, land: &Land, x: f64, z: f64) -> Option<[f64; 2]> {
        let cost = |at: usize| self.slot(land, at).map_or(NONE, |slot| self.cost[slot].tenths());
        let on = |at: usize| {
            let taken = STEPS.iter().enumerate().filter(|&(step, _)| land.way.leads(at, step));
            let next = taken.filter_map(|(_, &(dx, dz, _))| land.step_from(at, dx, dz)).min_by_key(|&next| cost(next));
            next.filter(|&next| cost(next) < cost(at))
        };
        let to = land.steer([x, z], RADIUS, cost, on)?;
        let ([east, south], last) = (land.place(to), |from| land.straight(from, self.at, RADIUS));
        if cost(to) > 0 {
            return Some([east, south]);
        }
        // The end of the way is straight, and by that sample where a corner hides the place from here.
        if last([x, z]) {
            return (self.moved([x, z]) > land.step).then_some(self.at);
        }
        (hypot(&[east - x, south - z]) > land.step || last([east, south])).then_some([east, south])
    }
}
