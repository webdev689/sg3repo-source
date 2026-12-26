//! How far it is to a place from each sample about it, carried outward from there with the nearest looked at first.
//! No step costs more than 14 tenths of a sample, so whatever is still to be looked at is less than 15 further than
//! what is looked at, and a list for each of those distances does a heap's work.

use super::way::STEPS;
use alloc::vec::Vec;

const LISTS: usize = 15;

/// Fills in `cost` from the `first` of its slots, which are at the place. It has `columns` by `rows` samples, each row
/// `wide` slots after the last. `takes` is asked whether whoever stands at a column and row can take one of the
/// `STEPS`, and only where that brings them nearer than any before. Of samples equally far, the lowest slot is looked
/// at first where they go `in_turn`: which step is found first then never changes, though the cost is the same anyway.
pub(super) fn spread(
    cost: &mut [u32],
    [columns, rows, wide]: [usize; 3],
    first: Vec<usize>,
    in_turn: bool,
    mut takes: impl FnMut([usize; 2], usize) -> bool,
) {
    for &slot in &first {
        cost[slot] = 0;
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
            if spent > cost[slot] {
                continue;
            }
            let (column, row) = (slot % wide, slot / wide);
            for (step, &(dx, dz, price)) in STEPS.iter().enumerate() {
                // The step backwards: whoever stands at `from` takes it to get here.
                let from = [column.wrapping_add_signed(-dx), row.wrapping_add_signed(-dz)];
                if from[0] >= columns || from[1] >= rows {
                    continue;
                }
                let (slot, total) = (from[1] * wide + from[0], spent + price);
                if total < cost[slot] && takes(from, step) {
                    cost[slot] = total;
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
