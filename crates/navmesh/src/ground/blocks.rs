//! The blocks a body stands on and runs into, and a grid over them that answers for a point every block that could
//! hold it within a body's radius, in the order the blocks were given. A rule still tests each answered block itself,
//! and the blocks left out could not have held the point, so a rule answers exactly what it would over the whole list,
//! to the bit.

use super::Terrain;
use alloc::vec;
use alloc::vec::Vec;

/// A block: its footprint (x east, y south, metres), its top, and its underside.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Block {
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
    pub top: f64,
    /// Its underside: the ground's height where it stands, or below it, for a block from the ground up; over the
    /// ground for a floor, a bridge or a roof a body walks under.
    pub bottom: f64,
}

impl Block {
    /// Whether a point stands on its top, its edges included: blocks that tile a deck share their edges, so a point on
    /// a seam stands on both and none falls between them.
    fn under(&self, x: f64, y: f64) -> bool {
        x >= self.min_x && x <= self.max_x && y >= self.min_y && y <= self.max_y
    }
}

/// The ground under a point: the higher of the terrain and the highest block top over it at or below `up_to`, a
/// body's feet and a step for the floor it walks onto, or infinite for the highest floor there.
#[must_use]
pub fn ground_at(blocks: &Blocks, terrain: &dyn Terrain, x: f64, y: f64, up_to: f64) -> f64 {
    blocks
        .near(x, y)
        .filter(|block| block.under(x, y) && block.top <= up_to)
        .fold(terrain.height_at(x, y), |ground, block| if block.top > ground { block.top } else { ground })
}

/// The side of a cell, metres, at its smallest: about a body's reach, so a point's cell holds few blocks.
const SMALLEST_CELL: f64 = 2.0;

/// The most cells the grid has, so a block spanning a whole node costs a few hundred kilobytes at most.
const MOST_CELLS: f64 = 16_384.0;

/// Blocks with a grid over them: each cell lists, in the blocks' order, every block whose footprint grown by a body's
/// radius reaches into it.
#[derive(Clone, Debug)]
pub struct Blocks {
    list: Vec<Block>,
    west: f64,
    north: f64,
    cell: f64,
    columns: usize,
    rows: usize,
    /// Where each cell's list starts in `members`; one more than there are cells.
    starts: Vec<u32>,
    members: Vec<u32>,
}

/// A block's footprint grown by `reach`, a body's radius: the cells it is listed in.
fn grown(block: &Block, reach: f64) -> [f64; 4] {
    [block.min_x - reach, block.min_y - reach, block.max_x + reach, block.max_y + reach]
}

impl Blocks {
    /// The grid over `list`, each block listed wherever its footprint comes within `reach` (a body's radius).
    #[must_use]
    pub fn new(list: Vec<Block>, reach: f64) -> Self {
        let finite =
            list.iter().map(|block| grown(block, reach)).filter(|edges| edges.iter().all(|edge| edge.is_finite()));
        let [west, north, east, south] = finite.fold(
            [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY],
            |[west, north, east, south], [min_x, min_y, max_x, max_y]| {
                [libm::fmin(west, min_x), libm::fmin(north, min_y), libm::fmax(east, max_x), libm::fmax(south, max_y)]
            },
        );
        let mut index = Self {
            list,
            west: 0.0,
            north: 0.0,
            cell: SMALLEST_CELL,
            columns: 1,
            rows: 1,
            starts: Vec::new(),
            members: Vec::new(),
        };
        if west <= east && north <= south {
            let (width, depth) = (east - west, south - north);
            let cell = libm::fmax(SMALLEST_CELL, libm::sqrt(width * depth / MOST_CELLS));
            index.cell = libm::fmax(cell, libm::fmax(width, depth) / 1024.0);
            index.west = west;
            index.north = north;
            index.columns = cells_across(width, index.cell);
            index.rows = cells_across(depth, index.cell);
        }
        index.fill(reach);
        index
    }

    /// Every block that could hold (x, y) within a body's radius, in the order given, and perhaps others.
    pub fn near(&self, x: f64, y: f64) -> impl Iterator<Item = &Block> {
        let cell = self.row(y) * self.columns + self.column(x);
        let (start, end) = (self.starts[cell] as usize, self.starts[cell + 1] as usize);
        self.members[start..end].iter().map(|&number| &self.list[number as usize])
    }

    /// Lists each block in every cell its grown footprint reaches, counting first so the lists sit in one array.
    fn fill(&mut self, reach: f64) {
        let spans: Vec<[usize; 4]> = self
            .list
            .iter()
            .map(|block| {
                let [min_x, min_y, max_x, max_y] = grown(block, reach);
                [self.column(min_x), self.row(min_y), self.column(max_x), self.row(max_y)]
            })
            .collect();
        let mut counts = vec![0_u32; self.columns * self.rows + 1];
        for &[west, north, east, south] in &spans {
            for row in north..=south {
                (west..=east).for_each(|column| counts[row * self.columns + column + 1] += 1);
            }
        }
        for cell in 1..counts.len() {
            counts[cell] += counts[cell - 1];
        }
        let mut next = counts.clone();
        self.members = vec![0; counts.last().map_or(0, |&total| total as usize)];
        for (number, &[west, north, east, south]) in spans.iter().enumerate() {
            for row in north..=south {
                for column in west..=east {
                    let slot = &mut next[row * self.columns + column];
                    self.members[*slot as usize] = u32::try_from(number).expect("fewer than 4 billion blocks");
                    *slot += 1;
                }
            }
        }
        self.starts = counts;
    }

    /// The column holding `x`: the same rounding for a point as for a block's edge, so a point inside a grown
    /// footprint always falls in a column the block is listed in. Points past the grid fall in its edge columns.
    fn column(&self, x: f64) -> usize {
        clamped(libm::floor((x - self.west) / self.cell), self.columns)
    }

    fn row(&self, y: f64) -> usize {
        clamped(libm::floor((y - self.north) / self.cell), self.rows)
    }
}

impl core::ops::Deref for Blocks {
    type Target = [Block];

    fn deref(&self) -> &[Block] {
        &self.list
    }
}

/// How many cells of side `cell` cover `length`, at least one.
fn cells_across(length: f64, cell: f64) -> usize {
    clamped(libm::floor(length / cell), usize::MAX) + 1
}

/// A cell's number, kept on the grid: NaN and anything below it to the first, anything past it to the last.
fn clamped(cell: f64, cells: usize) -> usize {
    if cell >= 0.0 { (libm::fmin(cell, 1e9) as usize).min(cells - 1) } else { 0 }
}
