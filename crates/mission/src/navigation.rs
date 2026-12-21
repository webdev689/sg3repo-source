//! Geometry and route queries shared by the mission and its offline survey. Coordinates are metres in the order
//! [east, south, elevation], corresponding to [x, z, height] on a mission actor. Every tile uses the same origin.

mod bake;
mod flow;
pub mod planning;
mod polygons;
mod stream;
mod tiles;
mod triangles;

pub use flow::{Flow, Travel};
pub use polygons::{NavMesh, Polygon};
pub use stream::Stream;
pub use tiles::{Cell, Tile, TileMap};
pub use triangles::{TrianglePatch, Triangles};

/// Clearance, maximum rise between adjacent samples, maximum continuous grade (rise/run) and resolution.
/// Cell height is a lookup tolerance. The baker keeps exact elevations even for thinner slabs.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Agent {
    pub radius: f64,
    pub height: f64,
    pub climb: f64,
    pub max_slope: f64,
    pub cell_size: f64,
    pub cell_height: f64,
    pub walk_pace: f64,
    pub run_pace: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Bounds {
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
}

/// A floor sampler may also contribute overhead geometry or replace the floor entirely with collision triangles.
pub trait Terrain {
    fn height_at(&self, x: f64, y: f64) -> f64;

    fn stands_at(&self, _x: f64, _y: f64) -> bool {
        true
    }

    fn stands_in_cell(&self, x: f64, y: f64, _size: f64) -> bool {
        self.stands_at(x, y)
    }

    /// Fence or other partition that can sit strictly between two samples.
    fn walled(&self, _from: (f64, f64), _to: (f64, f64)) -> bool {
        false
    }

    fn triangles(&self, _patch: &mut TrianglePatch) {}
}

#[derive(Clone, Copy, Debug)]
pub struct Flat;
impl Terrain for Flat {
    fn height_at(&self, _: f64, _: f64) -> f64 {
        0.
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Block {
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
    pub bottom: f64,
    pub top: f64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Rise {
    East,
    South,
}

/// A solid incline from the ground. Reverse the end heights for a downhill slope.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Ramp {
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
    pub rises: Rise,
    pub low: f64,
    pub high: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Collider {
    /// A solid with a supporting top, including a suspended floor.
    Block(Block),
    /// A solid with no usable top, such as a door, railing or tree.
    Trunk(Block),
    Ramp(Ramp),
}

impl From<Block> for Collider {
    fn from(block: Block) -> Self {
        Self::Block(block)
    }
}

impl Collider {
    fn footprint(self) -> [f64; 4] {
        match self {
            Self::Block(solid) | Self::Trunk(solid) => [solid.min_x, solid.min_y, solid.max_x, solid.max_y],
            Self::Ramp(slope) => [slope.min_x, slope.min_y, slope.max_x, slope.max_y],
        }
    }
}
