//! The way to a place for a vehicle. A road for feet goes through doorways and along ledges that no hull fits, and
//! whoever drives by one is led to where they cannot go on.

use super::way::Way;
use super::{Land, Road};
use alloc::sync::Arc;
use alloc::vec::Vec;

/// How far beyond a hull's side the ground it would rather have reaches, and the least it gets through on, metres.
pub(crate) const TRACKS: f64 = 0.85;
pub(crate) const SQUEEZE: f64 = 0.2;
/// How far the ground may rise from under the middle of a hull to its side, over the way there.
pub(crate) const LEVEL: f64 = 0.57;
const STEEP: f64 = 0.9;
/// How many times further round a driver goes than through a squeeze.
pub(crate) const TIGHT: u32 = 4;

impl Land {
    /// What a metre costs a hull `half` as wide as it is here: 1, `TIGHT`, or nothing where it does not fit.
    /// `soil` is how high the ground is now, craters and all.
    pub(crate) fn fits(&self, [x, z]: [f64; 2], half: f64, soil: impl Fn(f64, f64) -> f64) -> Option<u32> {
        if !self.bears([x, z], half + SQUEEZE, STEEP, &soil) {
            return None;
        }
        Some(if self.bears([x, z], half + TRACKS, LEVEL, &soil) { 1 } else { TIGHT })
    }

    /// Whether there is this much room every way from a point, on ground that rises no faster than `rise`.
    pub(crate) fn bears(&self, [x, z]: [f64; 2], room: f64, rise: f64, soil: impl Fn(f64, f64) -> f64) -> bool {
        if !self.free(x, z, room) || self.past(x, z).is_some() {
            return false;
        }
        let height = soil(x, z);
        let sides = [[-room, 0.], [room, 0.], [0., -room], [0., room]];
        sides.iter().all(|[dx, dz]| self.open(x + dx, z + dz) && (soil(x + dx, z + dz) - height).abs() < room * rise)
    }

    /// The sample nearest a point, and how far apart they are.
    pub(crate) fn sampled(&self, [x, z]: [f64; 2]) -> ([f64; 2], f64) {
        (self.place(self.nearest(x, z)), self.step)
    }

    /// What every sample of the ground costs a hull this wide, before any crater: nought where it does not fit.
    pub(crate) fn tracks(&self, half: f64) -> Vec<u8> {
        let price = |at| self.fits(self.place(at), half, |x, z| self.height(x, z)).unwrap_or(0) as u8;
        (0..self.across * self.along).map(price).collect()
    }

    /// The way for a hull to within `near` metres of a place, over what `tracks` gave for it.
    pub(crate) fn drive(&self, tracks: &[u8], to: [f64; 2], near: f64) -> Road {
        Road(Arc::new(Way::drives(self, tracks, to, near)))
    }
}
