//! Walkable spans in a shared tile grid. A tile owns its
//! interior. The apron sampled round it makes its slopes, clearance and links independent of tile boundaries.
//! Every floor survives, even a pocket isolated by a door that may open later.

use super::{Agent, Bounds, Collider, Terrain, bake};
use alloc::sync::Arc;
use alloc::vec;
use alloc::vec::Vec;

/// A column in the whole course, and its walkable floor counting from the lowest. Refresh after a tile changes.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Cell {
    pub x: usize,
    pub y: usize,
    pub layer: usize,
}

pub(super) const CLOSED: u16 = u16::MAX;
/// Store clearance for the clockwise corner alongside the cardinal exit.
pub(super) const BLOCK_DIAGONAL: u16 = 1 << 14;
/// Only seams need a check against another tile.
pub(super) const SEAM: u16 = 1 << 15;

/// In each direction, the layer in the adjacent column a step reaches, including over a seam.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Span {
    height: f64,
    exits: [u16; 4],
}

/// Dense spans and an offset per column. Neither the eroded margins nor the temporary solid field are retained.
#[derive(Clone, Debug, PartialEq)]
pub struct Tile {
    width: usize,
    starts: Vec<u32>,
    spans: Vec<Span>,
}

impl Tile {
    /// Number of walkable spans. Use with `TileMap::slot` for a field over only resident, walkable ground.
    #[must_use]
    pub fn len(&self) -> usize {
        self.spans.len()
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.spans.is_empty()
    }

    pub(super) fn from_parts(width: usize, starts: Vec<u32>, floors: impl Iterator<Item = (f64, [u16; 4])>) -> Self {
        Self { width, starts, spans: floors.map(|(height, exits)| Span { height, exits }).collect() }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct TileMap {
    bounds: Bounds,
    agent: Agent,
    width: usize,
    height: usize,
    side: usize,
    columns: usize,
    margin: usize,
    tiles: Vec<Option<Arc<Tile>>>,
    epoch: u64,
    stamp: Arc<()>,
}

impl TileMap {
    pub(super) fn side(&self) -> usize {
        self.side
    }

    /// An unbuilt map. At most 262,144 tiles of 1–256 cells per side, with body radius up to 64 cells.
    /// The apron needs the radius in cells, a cell for the neighbour's link and another for that cell's slope.
    #[must_use]
    pub fn new(bounds: Bounds, agent: Agent, side: usize) -> Option<Self> {
        let cell = agent.cell_size;
        let voxel = agent.cell_height;
        let nonnegative = [agent.radius, agent.climb, agent.max_slope, agent.walk_pace, agent.run_pace];
        // Even at the grid limits, the difference of two coordinates plus one body's height must stay finite.
        let max_unit = f64::MAX / (4.0 * f64::from(i32::MAX));
        if !(1..=256).contains(&side)
            || ![cell, voxel, agent.height].iter().all(|n| n.is_normal() && *n > 0.0 && *n < max_unit)
            || !nonnegative.iter().all(|n| n.is_finite() && *n >= 0.0)
            || agent.radius / cell > 64.0
            || agent.height / voxel > f64::from(i32::MAX)
            || agent.climb / voxel > f64::from(i32::MAX)
        {
            return None;
        }
        let axis = |low: f64, high: f64| {
            let count = libm::ceil((high - low) / cell - 0.5);
            (low + 0.5 * cell > low && high - 0.5 * cell < high && (1.0..=f64::from(i32::MAX)).contains(&count))
                .then_some(count as usize)
        };
        let width = axis(bounds.min_x, bounds.max_x)?;
        let height = axis(bounds.min_y, bounds.max_y)?;
        let columns = width.div_ceil(side);
        let count = columns.checked_mul(height.div_ceil(side))?;
        if count > 262_144 {
            return None;
        }
        Some(Self {
            bounds,
            agent,
            width,
            height,
            side,
            columns,
            margin: libm::ceil(agent.radius / cell) as usize + 2,
            tiles: vec![None; count],
            epoch: 0,
            stamp: Arc::new(()),
        })
    }

    #[must_use]
    pub fn bounds(&self) -> Bounds {
        self.bounds
    }

    #[must_use]
    pub fn agent(&self) -> &Agent {
        &self.agent
    }

    #[must_use]
    pub fn width(&self) -> usize {
        self.width
    }

    #[must_use]
    pub fn height(&self) -> usize {
        self.height
    }

    /// All tile slots, including missing tiles, west to east and north to south.
    #[must_use]
    pub fn len(&self) -> usize {
        self.tiles.len()
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.tiles.is_empty()
    }

    /// The tile containing a column, clamped at the map edges.
    #[must_use]
    pub fn tile_at(&self, x: usize, y: usize) -> usize {
        y.min(self.height - 1) / self.side * self.columns + x.min(self.width - 1) / self.side
    }

    #[must_use]
    pub fn tile(&self, index: usize) -> Option<&Tile> {
        self.tiles.get(index)?.as_deref()
    }

    /// Counts every change to the set of baked tiles, a newly arrived tile included.
    #[must_use]
    pub fn epoch(&self) -> u64 {
        self.epoch
    }

    pub(crate) fn stamp(&self) -> &Arc<()> {
        &self.stamp
    }

    // Resident tiles changing or leaving the map invalidate any shared search over their old spans. A tile
    // arriving where none was changes no span a search has read, so searches keep their settled costs.
    fn changed(&mut self, resident: bool) {
        self.epoch = self.epoch.wrapping_add(1);
        if resident {
            self.stamp = Arc::new(());
        }
    }

    /// Withdraw a tile immediately so a route cannot cross old geometry while a rebuild is pending.
    pub fn invalidate(&mut self, index: usize) {
        if self.tiles.get_mut(index).and_then(Option::take).is_some() {
            self.changed(true);
        }
    }

    /// Tile indices in row order whose bake can read this rectangle, including their apron.
    pub fn affected(&self, bounds: Bounds) -> impl ExactSizeIterator<Item = usize> + use<> {
        let span = |low: f64, high: f64, origin: f64, limit: f64, size: usize| {
            if !low.is_finite() || !high.is_finite() || low > high || high < origin || low >= limit {
                return (0, 0);
            }
            let min = libm::floor((low - origin) / self.agent.cell_size) as usize;
            let max = (libm::ceil((high - origin) / self.agent.cell_size) as usize).max(min + 1);
            let first = min.saturating_sub(self.margin) / self.side;
            let end = max.saturating_add(self.margin).min(size).div_ceil(self.side);
            (first, end - first)
        };
        let (left, width) = span(bounds.min_x, bounds.max_x, self.bounds.min_x, self.bounds.max_x, self.width);
        let (top, height) = span(bounds.min_y, bounds.max_y, self.bounds.min_y, self.bounds.max_y, self.height);
        let stride = self.columns;
        (0..width * height).map(move |slot| (top + slot / width) * stride + left + slot % width)
    }

    pub(crate) fn valid_collider(&self, collider: &Collider) -> bool {
        let [left, top, right, bottom] = collider.footprint();
        let valid = |z: f64| (z / self.agent.cell_height).abs() <= f64::from(i32::MAX);
        [left, top, right, bottom].iter().all(|n| n.is_finite())
            && left < right
            && top < bottom
            && (right - left).is_finite()
            && (bottom - top).is_finite()
            && match collider {
                Collider::Block(block) | Collider::Trunk(block) => {
                    valid(block.bottom) && valid(block.top) && block.bottom < block.top
                }
                Collider::Ramp(ramp) => valid(ramp.low) && valid(ramp.high) && (ramp.high - ramp.low).is_finite(),
            }
    }

    /// Replace one tile from terrain and every collider touching its apron. Invalid geometry closes the tile,
    /// as do more than 262,144 collider-cell overlaps in its bake or 256 solid layers in one column.
    pub fn rebuild(&mut self, index: usize, ground: &dyn Terrain, colliders: &[Collider]) -> bool {
        if index >= self.len() {
            return false;
        }
        let Some(tile) = self.bake(index, ground, colliders) else {
            self.invalidate(index);
            return false;
        };
        let resident = self.tiles[index].replace(Arc::new(tile)).is_some();
        self.changed(resident);
        true
    }

    fn bake(&self, index: usize, ground: &dyn Terrain, colliders: &[Collider]) -> Option<Tile> {
        if colliders.iter().any(|collider| !self.valid_collider(collider)) {
            return None;
        }
        let x = index % self.columns * self.side;
        let y = index / self.columns * self.side;
        let west = x.saturating_sub(self.margin);
        let north = y.saturating_sub(self.margin);
        let east = (x + self.side + self.margin).min(self.width);
        let south = (y + self.side + self.margin).min(self.height);
        let patch = [west, north, east - west, south - north];
        let core = [x - west, y - north, self.side.min(self.width - x), self.side.min(self.height - y)];
        bake::surface(self.bounds, &self.agent, patch, core, ground, colliders)
    }

    /// The containing column in metres, excluding the east and south map boundaries.
    #[must_use]
    pub fn column(&self, [x, y]: [f64; 2]) -> Option<(usize, usize)> {
        let bounds = self.bounds;
        if !(bounds.min_x..bounds.max_x).contains(&x) || !(bounds.min_y..bounds.max_y).contains(&y) {
            return None;
        }
        let ix = ((x - bounds.min_x) / self.agent.cell_size) as usize;
        let iy = ((y - bounds.min_y) / self.agent.cell_size) as usize;
        (ix < self.width && iy < self.height).then_some((ix, iy))
    }

    fn spans(&self, x: usize, y: usize) -> Option<(usize, usize, &[Span])> {
        if x >= self.width || y >= self.height {
            return None;
        }
        let index = self.tile_at(x, y);
        let tile = self.tile(index)?;
        let column = y % self.side * tile.width + x % self.side;
        let start = tile.starts[column] as usize;
        Some((index, start, &tile.spans[start..tile.starts[column + 1] as usize]))
    }

    /// Number of walkable layers in a column, zero on missing ground.
    #[must_use]
    pub fn layers(&self, x: usize, y: usize) -> usize {
        self.spans(x, y).map_or(0, |(_, _, spans)| spans.len())
    }

    /// The dense (tile, span) index of a walkable cell. Valid until the tile changes.
    #[must_use]
    pub fn slot(&self, cell: Cell) -> Option<(usize, usize)> {
        let (tile, start, spans) = self.spans(cell.x, cell.y)?;
        (cell.layer < spans.len()).then(|| (tile, start + cell.layer))
    }

    /// Resolve a standing position to the nearest layer under these coordinates, within one step or voxel.
    #[must_use]
    pub fn cell(&self, [x, y, height]: [f64; 3]) -> Option<Cell> {
        let (x, y) = self.column([x, y])?;
        let (_, _, spans) = self.spans(x, y)?;
        let mut best = None;
        let mut gap = libm::fmax(self.agent.climb, self.agent.cell_height);
        for (layer, span) in spans.iter().enumerate() {
            let difference = (span.height - height).abs();
            if difference <= gap && (best.is_none() || difference < gap) {
                best = Some(Cell { x, y, layer });
                gap = difference;
            }
        }
        best
    }

    fn span(&self, cell: Cell) -> Option<&Span> {
        self.spans(cell.x, cell.y)?.2.get(cell.layer)
    }

    /// Centre coordinates and the real surface height of a walkable cell.
    #[must_use]
    pub fn centre(&self, cell: Cell) -> Option<[f64; 3]> {
        let height = self.span(cell)?.height;
        Some([
            self.bounds.min_x + (cell.x as f64 + 0.5) * self.agent.cell_size,
            self.bounds.min_y + (cell.y as f64 + 0.5) * self.agent.cell_size,
            height,
        ])
    }

    /// One step east, south, west or north (0..4). Both tiles must agree on the crossing.
    #[must_use]
    pub fn neighbour(&self, cell: Cell, direction: usize) -> Option<Cell> {
        self.step(cell, direction).map(|(next, _)| next)
    }

    pub(super) fn step(&self, cell: Cell, direction: usize) -> Option<(Cell, bool)> {
        let from = self.span(cell)?;
        let exit = *from.exits.get(direction)?;
        if exit == CLOSED {
            return None;
        }
        let x = cell.x.wrapping_add_signed([1, 0, -1, 0][direction]);
        let y = cell.y.wrapping_add_signed([0, 1, 0, -1][direction]);
        let next = Cell { x, y, layer: usize::from(exit & !(SEAM | BLOCK_DIAGONAL)) };
        let step = (next, exit & BLOCK_DIAGONAL == 0);
        if exit & SEAM == 0 {
            return Some(step);
        }
        let to = self.span(next)?;
        (to.exits[direction ^ 2] & !BLOCK_DIAGONAL == (cell.layer as u16 | SEAM)
            && libm::fmax(from.height, to.height) <= libm::fmin(from.height, to.height) + self.agent.climb)
            .then_some(step)
    }
}
