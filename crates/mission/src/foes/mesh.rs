//! Walkable ground and live obstacles from the same geometry the mission moves bodies against. Navmesh points
//! are [mission x, mission z, height]. Each terrain supplies the raw floor so the bake applies body clearance once.

mod body;

pub use body::Body;

use super::navigation::{MARGIN, RADIUS, footing, ledge};
use super::{HUSK_PACE, SKITTER_PACE, SKITTER_SURGE};
use crate::bounds::{APRON_FAR, APRON_HALF_WIDTH, apron_limit};
use crate::deck;
use crate::destruction::Pit;
use crate::land::Land;
use crate::navigation::{Agent, Block, Bounds, Collider, Stream, Terrain};
use crate::passages::edges;
use crate::run::Run;
use crate::vehicle::Vehicle;
use alloc::vec::Vec;

/// A gallery foe: a husk's radius and pace, a skitterling's surge as its run, and steps and slopes enough to walk a
/// ledge's ramp, which rises 0.74 m at most across a cell and 3.03 m a metre at its steepest.
pub const AGENT: Agent = Agent {
    radius: RADIUS,
    height: 1.8,
    climb: 0.8,
    max_slope: 3.1,
    cell_size: 0.25,
    cell_height: 0.1,
    walk_pace: HUSK_PACE,
    run_pace: SKITTER_PACE + SKITTER_SURGE,
};

/// The galleries, x across and y the wreck's z.
pub const BOUNDS: Bounds = Bounds { min_x: -30.5, min_y: -54.5, max_x: 30.5, max_y: 436.5 };

/// The deck a gallery foe stands on: the lane's floor and ledges, and nothing past its edges.
#[derive(Clone, Copy, Debug)]
pub struct Wreck;

impl Terrain for Wreck {
    fn height_at(&self, x: f64, y: f64) -> f64 {
        footing(x, y)
    }

    fn stands_at(&self, x: f64, y: f64) -> bool {
        let (left, right) = edges(y, MARGIN);
        (-53.0..=434.2).contains(&y) && (left..=right).contains(&x)
    }
}

/// A wall solid down through the floor, including where an impact has lowered the ground around it.
fn block(x: f64, z: f64, half_x: f64, half_z: f64, top: f64) -> Block {
    Block { min_x: x - half_x, min_y: z - half_z, max_x: x + half_x, max_y: z + half_z, top, bottom: -100. }
}

/// A ledge is already a ramp in `footing`. Doors and cover remain solid until the mission opens them.
fn blocks(run: &Run) -> impl Iterator<Item = Block> + '_ {
    let walls = run
        .barriers()
        .filter(|wall| !ledge(wall.kind))
        .map(|wall| block(wall.x, wall.z, wall.w * 0.5, wall.depth * 0.5, footing(wall.x, wall.z) + wall.high));
    let cover = run
        .damage
        .rails()
        .filter(|panel| panel.z > -52.)
        .map(|panel| block(panel.x, panel.z, panel.wx, panel.wz, footing(panel.x, panel.z) + panel.high));
    walls.chain(cover)
}

/// The wreck's barriers this tick. Trunks forbid standing on their tops even in a closed room.
#[must_use]
pub fn colliders(run: &Run) -> Vec<Collider> {
    solids(run).collect()
}

pub(super) fn solids(run: &Run) -> impl Iterator<Item = Collider> + '_ {
    blocks(run).map(Collider::Trunk)
}

/// The point on the galleries' floor at (x, z), as the navmesh takes one.
#[must_use]
pub fn at(x: f64, z: f64) -> [f64; 3] {
    [x, z, footing(x, z)]
}

/// The Keel's command bay, including the passage, thresholds, consoles and railing.
#[derive(Clone, Copy, Debug)]
pub struct Vessel;

pub const VESSEL_BOUNDS: Bounds =
    Bounds { min_x: -deck::HALF_WIDTH, max_x: deck::HALF_WIDTH, min_y: deck::AFT, max_y: deck::FORE };

impl Terrain for Vessel {
    fn height_at(&self, _x: f64, _y: f64) -> f64 {
        0.
    }

    fn stands_at(&self, x: f64, y: f64) -> bool {
        deck::clear(x, y, 0.)
    }

    fn stands_in_cell(&self, x: f64, y: f64, cell_size: f64) -> bool {
        // The 100 mm trim and corners of the fixtures can sit between cell centres. Check the disc enclosing
        // this cell before the bake applies a body's own clearance.
        deck::clear(x, y, cell_size * core::f64::consts::FRAC_1_SQRT_2)
    }
}

/// The relay yard. Read excavation from this run, including the deepest surviving pit at an overlap, and nobody
/// stands inside a vehicle parked there.
#[derive(Clone, Copy, Debug)]
pub struct Apron<'a>(pub &'a Run);

pub const APRON_BOUNDS: Bounds =
    Bounds { min_x: -APRON_HALF_WIDTH, max_x: APRON_HALF_WIDTH, min_y: APRON_FAR, max_y: apron_limit(0.) };

impl Terrain for Apron<'_> {
    fn height_at(&self, x: f64, y: f64) -> f64 {
        -self.0.crater_depth(x, y)
    }

    fn stands_at(&self, x: f64, y: f64) -> bool {
        x.abs() <= APRON_HALF_WIDTH
            && (APRON_FAR..=apron_limit(x)).contains(&y)
            && !self.0.vehicles.iter().any(|car| car.covers(x, y, 0.05))
    }

    fn stands_in_cell(&self, x: f64, y: f64, cell_size: f64) -> bool {
        self.stands_at(x, y)
            && !self.0.vehicles.iter().any(|car| car.covers(x, y, cell_size * core::f64::consts::FRAC_1_SQRT_2))
    }
}

/// A creature in the open, whose way need not be judged as finely as in a gallery.
pub(super) const RANGER: Agent = Agent { cell_size: 0.5, ..AGENT };

/// A mission's own ground, solids and all: they stand at any angle, so a cell is open or shut as a body finds it.
#[derive(Clone, Copy, Debug)]
pub struct Country<'a>(pub &'a Run, pub &'a Land);

impl Terrain for Country<'_> {
    fn height_at(&self, x: f64, y: f64) -> f64 {
        self.1.height(x, y) - self.0.crater_depth(x, y)
    }

    fn stands_at(&self, x: f64, y: f64) -> bool {
        self.1.passable(x, y, 0.05)
    }

    fn stands_in_cell(&self, x: f64, y: f64, cell_size: f64) -> bool {
        self.1.passable(x, y, cell_size * core::f64::consts::FRAC_1_SQRT_2)
    }
}

/// What has changed on it since the last tick: the parts broken and the craters dug.
#[derive(Clone, Debug, Default, PartialEq)]
pub(super) struct LandChanges {
    broken: usize,
    pits: Vec<Pit>,
}

impl LandChanges {
    pub(super) fn sync(&mut self, run: &Run, land: &Land, stream: &mut Stream) {
        let around =
            |[x, z, reach]: [f64; 3]| Bounds { min_x: x - reach, min_y: z - reach, max_x: x + reach, max_y: z + reach };
        for part in land.field.broken_since(self.broken) {
            stream.dirty(around(part));
        }
        self.broken = land.field.broken();
        dirty_pits(&mut self.pits, run.damage.craters(), stream);
    }
}

/// Standing yard panels retain their tops at the original grade when a nearby blast excavates the floor.
#[must_use]
pub fn apron_colliders(run: &Run) -> Vec<Collider> {
    panels(run).collect()
}

fn panels(run: &Run) -> impl Iterator<Item = Collider> + '_ {
    run.damage
        .rails()
        .filter(|panel| panel.z < -85.)
        .map(|panel| Collider::Trunk(block(panel.x, panel.z, panel.wx, panel.wz, panel.high)))
}

/// One snapshot per relay yard stream. Keep outside the gameplay fingerprint, alongside the derived tiles.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct ApronChanges {
    pits: Vec<Pit>,
    panels: Vec<Collider>,
    parked: Vec<Bounds>,
}

impl ApronChanges {
    /// Apply panel damage and the full extent of each cut that appeared, deepened, moved or disappeared.
    /// Call before advancing the stream with `Apron(run)`.
    pub fn sync(&mut self, run: &Run, stream: &mut Stream) {
        self.panels.clear();
        self.panels.extend(panels(run));
        stream.sync(&self.panels);
        let parked: Vec<Bounds> = run.vehicles.iter().map(Vehicle::ground).collect();
        if parked != self.parked {
            self.parked.iter().chain(&parked).for_each(|&around| stream.dirty(around));
            self.parked = parked;
        }
        dirty_pits(&mut self.pits, run.damage.craters(), stream);
    }
}

/// Damage appends cuts or deepens one in place. A reset can also remove them.
fn dirty_pits(pits: &mut Vec<Pit>, now: &[Pit], stream: &mut Stream) {
    if pits == now {
        return;
    }
    for (before, after) in [(&pits[..], now), (now, &pits[..])] {
        for (index, pit) in before.iter().enumerate() {
            if after.get(index) != Some(pit) {
                let reach = pit.reach();
                stream.dirty(Bounds {
                    min_x: pit.x - reach,
                    min_y: pit.z - reach,
                    max_x: pit.x + reach,
                    max_y: pit.z + reach,
                });
            }
        }
    }
    pits.clear();
    pits.extend_from_slice(now);
}
