//! What a navmesh is baked over: the blocks a body stands on and runs into, and the open ground under them, known
//! only by its height at any point, so a bake takes any land without depending on the crate that makes it.

mod blocks;
mod heights;

pub use blocks::{Block, Blocks, ground_at};
pub use heights::Heights;

/// The height of the open ground at any point (x east, y south, metres), metres up, and what a walker crossing it
/// reads of it.
pub trait Terrain {
    fn height_at(&self, x: f64, y: f64) -> f64;

    /// Whether a wall of the terrain stands across a move from `from` to `to` anywhere along it, so a move longer than
    /// a wall is thick never passes through it: open ground has none.
    fn walled(&self, _from: (f64, f64), _to: (f64, f64)) -> bool {
        false
    }

    /// Whether a body here may climb: take hold of a wall, hang from a lip, or go over one higher than a vault. Where
    /// it may not, it only vaults or mantles a lip within a vault of the floor under it.
    fn climbs(&self) -> bool {
        true
    }

    /// Whether the terrain holds ground for a body at (x, y): none where `walled` walls every move in. Open ground
    /// holds it everywhere.
    fn stands_at(&self, _x: f64, _y: f64) -> bool {
        true
    }
}

/// Open ground, level at 0 m everywhere.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Flat;

impl Terrain for Flat {
    fn height_at(&self, _x: f64, _y: f64) -> f64 {
        0.0
    }
}
