//! How far it is to a place from each sample about it, carried outward from there with the nearest looked at first.
//! No step costs more than 14 tenths of a sample `TIGHT` times over, so whatever is still to be looked at is no further
//! than that past what is looked at, and a list for each of those distances does a heap's work.

use super::hull::TIGHT;
use super::way::STEPS;
use alloc::vec::Vec;

const LISTS: usize = 14 * TIGHT as usize + 1;

/// How far a sample is from a place, in two bytes, as a mission keeps one for every sample of its ground on every road.
/// Each step is an even number of tenths of a sample, so half of them loses nothing. A sample past the 131,068 tenths
/// that fit, 26 km at two metres, counts as one with no way.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Far(u16);

impl Far {
    pub(super) const HERE: Self = Self(0);
    pub(super) const NONE: Self = Self(u16::MAX);

    /// In tenths of a sample, `u32::MAX` where there is no way.
    pub(super) fn tenths(self) -> u32 {
        if self == Self::NONE { u32::MAX } else { u32::from(self.0) * 2 }
    }

    /// In metres, on ground with a sample each `step`. Infinitely far where there is no way.
    pub(super) fn metres(self, step: f64) -> f64 {
        if self == Self::NONE { f64::INFINITY } else { f64::from(self.tenths()) * 0.1 * step }
    }

    /// `tenths` where that is nearer than this and fits.
    pub(super) fn nearer(self, tenths: u32) -> Option<Self> {
        let near = u16::try_from(tenths / 2).ok().filter(|_| tenths < self.tenths()).map(Self);
        near.filter(|&near| near != Self::NONE)
    }
}

/// Fills in `cost` from the `first` of its slots, which are at the place. It has `columns` by `rows` samples, each row
/// `wide` slots after the last. `takes` is asked how many times its price one of the `STEPS` costs whoever stands at a
/// column and row, if they can take it, and only where that could bring them nearer than any before. Of samples as far
/// as each other, the lowest slot is looked at first where they go `in_turn`: which step is found first then never
/// changes, though the cost is the same anyway.
pub(super) fn spread(
    cost: &mut [Far],
    [columns, rows, wide]: [usize; 3],
    first: Vec<usize>,
    in_turn: bool,
    mut takes: impl FnMut([usize; 2], usize) -> Option<u32>,
) {
    for &slot in &first {
        cost[slot] = Far::HERE;
    }
    let mut lists = [const { Vec::new() }; LISTS];
    lists[0] = first;
    let (mut spent, mut empty) = (0, 0);
    while empty < LISTS {
        let mut here = core::mem::take(&mut lists[spent as usize % LISTS]);
        empty = if here.is_empty() { empty + 1 } else { 0 };
        if in_turn {
            here.sort_unstable();
        }
        for &slot in &here {
            // A shorter way to it has been found since.
            if spent > cost[slot].tenths() {
                continue;
            }
            let (column, row) = (slot % wide, slot / wide);
            for (step, &(dx, dz, price)) in STEPS.iter().enumerate() {
                // The step backwards: whoever stands at `from` takes it to get here.
                let from = [column.wrapping_add_signed(-dx), row.wrapping_add_signed(-dz)];
                if from[0] >= columns || from[1] >= rows {
                    continue;
                }
                let slot = from[1] * wide + from[0];
                if cost[slot].nearer(spent + price).is_none() {
                    continue;
                }
                let Some(times) = takes(from, step) else { continue };
                let total = spent + price * times;
                if let Some(near) = cost[slot].nearer(total) {
                    cost[slot] = near;
                    lists[total as usize % LISTS].push(slot);
                }
            }
        }
        // Emptied and put back, for the room it has.
        here.clear();
        lists[spent as usize % LISTS] = here;
        spent += 1;
    }
}
