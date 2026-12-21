//! A diagonal crosses the common corner of four spans in a single step.
use super::super::tiles::BLOCK_DIAGONAL;
use super::{Agent, Floor, Surface};

impl Surface {
    pub(super) fn diagonal_flag(&self, floor: &Floor, dir: usize, body: &Agent) -> u16 {
        let Some(index) = floor.corner(dir, &self.floors) else { return BLOCK_DIAGONAL };
        let opposite = &self.floors[index];
        let first = &self.floors[floor.steps[dir] as usize];
        let second = &self.floors[floor.steps[(dir + 1) % 4] as usize];
        // Flow checks the four cardinal edges. Testing the other two pairs enforces the common
        // ceiling and total rise even when the opposite endpoints have the same height.
        if floor.fits(opposite, body) && first.fits(second, body) { 0 } else { BLOCK_DIAGONAL }
    }
}
