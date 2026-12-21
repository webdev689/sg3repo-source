//! The wreck as No Shores' navmesh bakes it (`crates/navmesh`), read from what `navigation`'s grid reads: a gallery
//! foe's floor is the passages' lane, a ledge a ramp it walks over (`footing`), and the run's hull walls, sealed doors
//! and standing cover blocks. Nothing in play paths on it yet: the wreck's foes still chase on the grid.

use super::navigation::{footing, free};
use crate::maze::Structure;
use crate::passages::edges;
use crate::run::Run;
use alloc::vec::Vec;
use navmesh::{Agent, Block, Bounds, NavMesh, Terrain};

/// A gallery foe: a husk's radius and pace, a skitterling's surge as its run, and steps and slopes enough to walk a
/// ledge's ramp, which rises 0.74 m at most across a cell and 3.03 m a metre at its steepest.
pub const AGENT: Agent = Agent {
    radius: 0.21,
    height: 1.8,
    climb: 0.8,
    max_slope: 3.1,
    cell_size: 0.25,
    cell_height: 0.1,
    walks_to_drops: false,
    walk_pace: 1.39,
    run_pace: 3.9,
    climb_pace: 1.39,
};

/// The galleries, x across and y the wreck's z, as `navigation`'s grid spans them.
pub const BOUNDS: Bounds = Bounds { min_x: -30.5, min_y: -54.5, max_x: 30.5, max_y: 436.5 };

/// The deck a gallery foe stands on: the lane's floor and ledges, and nothing past its edges.
struct Wreck;

impl Terrain for Wreck {
    fn height_at(&self, x: f64, y: f64) -> f64 {
        footing(x, y)
    }

    fn stands_at(&self, x: f64, y: f64) -> bool {
        let (left, right) = edges(y, 0.);
        (-53.0..=434.2).contains(&y) && (left..=right).contains(&x)
    }
}

/// A box from the deck under its middle to `high` over it, solid down through the floor.
fn block(x: f64, z: f64, half_x: f64, half_z: f64, high: f64) -> Block {
    Block {
        min_x: x - half_x,
        min_y: z - half_z,
        max_x: x + half_x,
        max_y: z + half_z,
        top: footing(x, z) + high,
        bottom: -100.,
    }
}

/// What a gallery foe cannot pass this tick, as the grid blocks it: every barrier but a ledge, and the cover still
/// standing in the galleries.
fn blocks(run: &Run) -> Vec<Block> {
    let walls = run
        .barriers()
        .filter(|wall| !matches!(wall.kind, Structure::Mantle | Structure::Climb))
        .map(|wall| block(wall.x, wall.z, wall.w * 0.5, wall.depth * 0.5, wall.high));
    let cover = run
        .damage
        .rails()
        .filter(|panel| panel.z > -52.)
        .map(|panel| block(panel.x, panel.z, panel.wx, panel.wz, panel.high));
    walls.chain(cover).collect()
}

/// The lane's middle every ten metres where a body stands free: each part of the galleries a foe can be in keeps its
/// floor, and no wall's or cover's top does.
fn anchors(run: &Run) -> Vec<[f64; 3]> {
    (0..49)
        .map(|step| -50. + f64::from(step) * 10.)
        .filter_map(|z| {
            let (left, right) = edges(z, 0.);
            let x = (left + right) * 0.5;
            free(run, x, z).then(|| at(x, z))
        })
        .collect()
}

/// The point on the galleries' floor at (x, z), as the navmesh takes one.
#[must_use]
pub fn at(x: f64, z: f64) -> [f64; 3] {
    [x, z, footing(x, z)]
}

/// The galleries' navmesh as they stand in `run`: its points are (x, the wreck's z, height).
#[must_use]
pub fn bake(run: &Run) -> NavMesh {
    NavMesh::bake_anchored(&blocks(run), &Wreck, BOUNDS, &AGENT, &anchors(run), None)
}
