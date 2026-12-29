//! A body moved by something else: set down somewhere, or pushed by a blow. A push carries a soldier in their own
//! steps over a quarter of a second, and never puts them elsewhere at once.
use super::{Motion, Travel};
use crate::json::Writer;

/// The share of what is left of a shove that each tick moves: nine tenths of it in a quarter of a second.
const SHARE: f64 = 0.14;

impl Motion {
    /// A body that has just been set down, its feet at `height`.
    pub(crate) const fn standing(height: f64) -> Self {
        Self { height, ..Self::IDLE }
    }

    /// Their feet are on the ground, so a blow can move them.
    pub(crate) const fn shovable(&self) -> bool {
        matches!(self.kind, Travel::Ground | Travel::Slide)
    }

    /// Moves the soldier this far, metres east and south.
    pub(crate) const fn shove(&mut self, way: [f64; 2]) {
        self.shoved = way;
    }

    /// What of a shove this tick moves the soldier. One who leaves the ground is free of the rest.
    pub(super) fn spend_shove(&mut self) -> [f64; 2] {
        if !self.shovable() {
            self.shoved = [0.; 2];
        }
        let step = self.shoved.map(|left| if left.abs() < 0.004 { left } else { left * SHARE });
        self.shoved = [self.shoved[0] - step[0], self.shoved[1] - step[1]];
        step
    }

    /// Only a shove under way is written.
    pub(super) fn write_shove(&self, out: &mut Writer<'_>) {
        for (way, step) in ["east", "south"].into_iter().zip(self.shoved).filter(|&(_, step)| step != 0.) {
            out.number(way, step);
        }
    }
}
