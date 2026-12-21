//! What a navmesh is baked from: blocks standing on the ground, and ramps. Their tops, and the ground between them,
//! are also the heights a path rides.

use crate::{Block, Terrain};
use alloc::vec;
use alloc::vec::Vec;

/// How far past a footprint's edge a path's waypoint still stands on it, as a share of the point's distance from the
/// origin: far more than a rounding of a coordinate that large, far less than a cell.
const EDGE_SHARE: f64 = 1e-12;

/// How far past a footprint's edge a path's waypoint at (x, y) still stands on it, metres (`EDGE_SHARE`): a mesh's
/// corner on a cell's edge, where a dungeon's slab ends, comes back from the grid a rounding's width either side of
/// it. The bake's own lookups take edges exactly (0), so a lower floor's corner by a slab is never read as the slab.
#[must_use]
pub(crate) fn rounding(x: f64, y: f64) -> f64 {
    EDGE_SHARE * libm::fmax(libm::fmax(x.abs(), y.abs()), 1.0)
}

/// The way a ramp rises: from its footprint's west edge to its east edge, or from its north edge to its south.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Rise {
    East,
    South,
}

/// A ramp: a footprint (x east, y south, metres) whose top rises in a plane from `low` at the footprint's minimum
/// the way it `rises` to `high` at its maximum. It stands solid from the ground beneath it up to the plane.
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

/// One solid thing on the course.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Collider {
    Block(Block),
    Ramp(Ramp),
    /// A tree's trunk: as solid as a block and gone round, but its top is never floor, so no way leads up or off it
    /// and no foe climbs a tree.
    Trunk(Block),
}

impl From<Block> for Collider {
    fn from(block: Block) -> Self {
        Self::Block(block)
    }
}

impl Collider {
    /// The footprint: min x, min y, max x, max y.
    pub(crate) fn footprint(&self) -> [f64; 4] {
        match self {
            Self::Block(block) | Self::Trunk(block) => [block.min_x, block.min_y, block.max_x, block.max_y],
            Self::Ramp(ramp) => [ramp.min_x, ramp.min_y, ramp.max_x, ramp.max_y],
        }
    }

    /// The highest point of its top.
    pub(crate) fn highest(&self) -> f64 {
        match self {
            Self::Block(block) | Self::Trunk(block) => block.top,
            Self::Ramp(ramp) => libm::fmax(ramp.low, ramp.high),
        }
    }

    /// Its underside: a block's, which may stand over the ground as a roof or a deck does; a ramp stands on the
    /// ground, so it has none above it.
    pub(crate) fn underside(&self) -> f64 {
        match self {
            Self::Block(block) | Self::Trunk(block) => block.bottom,
            Self::Ramp(_) => f64::NEG_INFINITY,
        }
    }

    /// Whether its top is shallow enough to walk: a block's always is, a ramp's within `max_slope` rise over run, a
    /// trunk's never.
    pub(crate) fn walkable_top(&self, max_slope: f64) -> bool {
        match self {
            Self::Block(_) => true,
            Self::Trunk(_) => false,
            Self::Ramp(ramp) => {
                let run = match ramp.rises {
                    Rise::East => ramp.max_x - ramp.min_x,
                    Rise::South => ramp.max_y - ramp.min_y,
                };
                ((ramp.high - ramp.low) / run).abs() <= max_slope
            }
        }
    }

    /// The height of its top at (x, y): a block's top, or the ramp's plane there, held to its ends.
    pub(crate) fn surface(&self, x: f64, y: f64) -> f64 {
        match self {
            Self::Block(block) | Self::Trunk(block) => block.top,
            Self::Ramp(ramp) => {
                let along = match ramp.rises {
                    Rise::East => (x - ramp.min_x) / (ramp.max_x - ramp.min_x),
                    Rise::South => (y - ramp.min_y) / (ramp.max_y - ramp.min_y),
                };
                let t = along.clamp(0.0, 1.0);
                ramp.low + (ramp.high - ramp.low) * t
            }
        }
    }

    /// Whether (x, y) is on its footprint, edges included, to within `edge` past them.
    fn covers(&self, x: f64, y: f64, edge: f64) -> bool {
        let [min_x, min_y, max_x, max_y] = self.footprint();
        !(x < min_x - edge || x > max_x + edge || y < min_y - edge || y > max_y + edge)
    }
}

/// The surface a body stands on at (x, y): of the tops over it and not under the ground, and the ground where nothing
/// stands on it, the one nearest `near` (a poly's own level, so a floor under an overhang or a deck is not taken for
/// the one above it); the tallest when `near` is none; the ground when no top is over it. A footprint is over (x, y)
/// to within `edge` past its edges.
pub(crate) fn surface_near<'a>(
    colliders: impl IntoIterator<Item = &'a Collider>,
    ground: &dyn Terrain,
    (x, y, edge): (f64, f64, f64),
    near: Option<f64>,
) -> f64 {
    let floor = ground.height_at(x, y);
    let Some(near) = near else { return surface_top(colliders, floor, (x, y, edge)) };
    let mut found = None;
    let mut best = f64::INFINITY;
    let mut ground_open = true;
    for collider in colliders.into_iter().filter(|collider| collider.covers(x, y, edge)) {
        let top = collider.surface(x, y);
        if top < floor {
            continue;
        }
        ground_open &= collider.underside() > floor;
        let off = (top - near).abs();
        if off < best {
            best = off;
            found = Some(top);
        }
    }
    match found {
        Some(top) if !ground_open || best <= (floor - near).abs() => top,
        _ => floor,
    }
}

/// The tallest top over (x, y), never below the ground there, at `floor`.
fn surface_top<'a>(
    colliders: impl IntoIterator<Item = &'a Collider>,
    floor: f64,
    (x, y, edge): (f64, f64, f64),
) -> f64 {
    let tallest = colliders
        .into_iter()
        .filter(|collider| collider.covers(x, y, edge))
        .fold(f64::NEG_INFINITY, |tallest, collider| libm::fmax(tallest, collider.surface(x, y)));
    if tallest == f64::NEG_INFINITY { floor } else { libm::fmax(tallest, floor) }
}

/// Metres to a side of a bucket of the ground the colliders' footprints cover.
const FOOTPRINT_BUCKET_M: f64 = 4.0;
/// How far past its footprint a collider is still filed in a bucket (m): far past any edge a lookup allows
/// (`rounding`), so every collider over a point is in that point's bucket.
const FOOTPRINT_MARGIN_M: f64 = 1e-3;

/// The colliders by bucket of the ground their footprints cover, each list in ascending order: a lookup over a
/// point's bucket reads only the few near it, and takes them in a full scan's order, tie-breaks and all.
#[derive(Clone, Debug, PartialEq, Default)]
pub(crate) struct Footprints {
    min_x: f64,
    min_y: f64,
    max_x: f64,
    max_y: f64,
    columns: usize,
    rows: usize,
    buckets: Vec<Vec<usize>>,
}

impl Footprints {
    /// Files each collider in every bucket its footprint, FOOTPRINT_MARGIN_M wider, reaches.
    pub(crate) fn new(colliders: &[Collider]) -> Self {
        let widened = |collider: &Collider| {
            let [min_x, min_y, max_x, max_y] = collider.footprint();
            let margin = FOOTPRINT_MARGIN_M;
            [min_x - margin, min_y - margin, max_x + margin, max_y + margin]
        };
        let [min_x, min_y, max_x, max_y] = colliders.iter().map(widened).fold(
            [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY],
            |found, [low_x, low_y, high_x, high_y]| {
                [
                    libm::fmin(found[0], low_x),
                    libm::fmin(found[1], low_y),
                    libm::fmax(found[2], high_x),
                    libm::fmax(found[3], high_y),
                ]
            },
        );
        if colliders.is_empty() || !(min_x.is_finite() && min_y.is_finite() && max_x.is_finite() && max_y.is_finite()) {
            return Self::default();
        }
        let columns = libm::fmax(libm::ceil((max_x - min_x) / FOOTPRINT_BUCKET_M), 1.0) as usize;
        let rows = libm::fmax(libm::ceil((max_y - min_y) / FOOTPRINT_BUCKET_M), 1.0) as usize;
        let mut footprints =
            Self { min_x, min_y, max_x, max_y, columns, rows, buckets: vec![Vec::new(); columns * rows] };
        for (number, collider) in colliders.iter().enumerate() {
            let [low_x, low_y, high_x, high_y] = widened(collider);
            let (first_x, last_x) = (footprints.column(low_x), footprints.column(high_x));
            let (first_y, last_y) = (footprints.row(low_y), footprints.row(high_y));
            for row in first_y..=last_y {
                for column in first_x..=last_x {
                    footprints.buckets[row * columns + column].push(number);
                }
            }
        }
        footprints
    }

    fn column(&self, x: f64) -> usize {
        (libm::fmax(libm::floor((x - self.min_x) / FOOTPRINT_BUCKET_M), 0.0) as usize).min(self.columns - 1)
    }

    fn row(&self, y: f64) -> usize {
        (libm::fmax(libm::floor((y - self.min_y) / FOOTPRINT_BUCKET_M), 0.0) as usize).min(self.rows - 1)
    }

    /// The colliders whose footprints may stand over (x, y), every one that does among them, in ascending order;
    /// none off the ground they cover.
    pub(crate) fn near<'a>(&'a self, colliders: &'a [Collider], x: f64, y: f64) -> impl Iterator<Item = &'a Collider> {
        let off = self.buckets.is_empty()
            || !(self.min_x..=self.max_x).contains(&x)
            || !(self.min_y..=self.max_y).contains(&y);
        let bucket: &[usize] = if off { &[] } else { &self.buckets[self.row(y) * self.columns + self.column(x)] };
        bucket.iter().map(move |&number| &colliders[number])
    }
}

#[cfg(test)]
#[path = "collider_tests.rs"]
mod collider_tests;
