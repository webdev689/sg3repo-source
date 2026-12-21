//! Ground known only by its heights at the centres of a grid of square cells, as a bake samples it: between centres a
//! blend of the nearest that hold one, and a wall wherever a cell holds no height or the grid ends, standing at that
//! cell's edge, so a body walks every cell to its edge and is stopped there as ground rising past a step stops it. A
//! terrain wall is never climbed, as a block's is.

use super::Terrain;
use alloc::vec::Vec;

/// How far a wall stands over the highest cell, metres: past any step or slope a body walks up.
const WALL_RISE_M: f64 = 10.0;

/// A grid of heights (x east, y south, metres): its west and north edges, its square cell, its columns and rows, and
/// each cell's height row by row from the north, west to east along a row, none where no body stands.
#[derive(Clone, Debug, PartialEq)]
pub struct Heights {
    west: f64,
    north: f64,
    cell: f64,
    columns: usize,
    rows: usize,
    heights: Vec<Option<f64>>,
    wall: f64,
}

impl Heights {
    /// The grid, if its shape holds its heights: a cell over 0 m, as many heights as cells, every number finite.
    #[must_use]
    pub fn new(
        west: f64,
        north: f64,
        cell: f64,
        columns: usize,
        rows: usize,
        heights: Vec<Option<f64>>,
    ) -> Option<Self> {
        let finite = [west, north, cell].iter().all(|number| number.is_finite())
            && heights.iter().flatten().all(|height| height.is_finite());
        if !finite || cell <= 0.0 || columns.checked_mul(rows) != Some(heights.len()) {
            return None;
        }
        let highest = heights.iter().flatten().copied().fold(f64::NEG_INFINITY, libm::fmax);
        let wall = if highest.is_finite() { highest + WALL_RISE_M } else { WALL_RISE_M };
        Some(Self { west, north, cell, columns, rows, heights, wall })
    }

    /// A cell's height, or none where it holds none or lies off the grid.
    fn at(&self, column: i64, row: i64) -> Option<f64> {
        let on = (0..self.columns as i64).contains(&column) && (0..self.rows as i64).contains(&row);
        if on { self.heights[row as usize * self.columns + column as usize] } else { None }
    }

    /// The column and row (x, y) lies in.
    fn index_of(&self, x: f64, y: f64) -> (i64, i64) {
        (libm::floor((x - self.west) / self.cell) as i64, libm::floor((y - self.north) / self.cell) as i64)
    }

    /// The height at (x, y) read between the cells' centres, each of the four round it weighed by its nearness; but
    /// where those four differ by more than `cliff`, as at a cliff's or a storey's edge, the height of the cell it
    /// lies in, since a blend there is the height of neither floor. A wall's off the grid or where no cell holds one.
    #[must_use]
    pub fn edged_height_at(&self, x: f64, y: f64, cliff: f64) -> f64 {
        let Some(own) = self.cell_at(x, y) else { return self.wall };
        self.blended_height_at(x, y, cliff).unwrap_or(own)
    }

    /// The blend `edged_height_at` reads at (x, y), or none where the four cells round it differ by more than
    /// `cliff`. A wall's off the grid or where no cell holds one.
    #[must_use]
    pub fn blended_height_at(&self, x: f64, y: f64, cliff: f64) -> Option<f64> {
        if self.cell_at(x, y).is_none() {
            return Some(self.wall);
        }
        let across = (x - self.west) / self.cell - 0.5;
        let down = (y - self.north) / self.cell - 0.5;
        let (column, row) = (libm::floor(across), libm::floor(down));
        let (east, south) = (across - column, down - row);
        let (column, row) = (column as i64, row as i64);
        let mut corners = [
            (self.at(column, row), (1.0 - east) * (1.0 - south)),
            (self.at(column + 1, row), east * (1.0 - south)),
            (self.at(column, row + 1), (1.0 - east) * south),
            (self.at(column + 1, row + 1), east * south),
        ];
        // The cell diagonal to the one the point lies in, cut off from it by a wall on both sides of the corner they
        // share, is another floor round a wall's corner, as the deck below a rail where a ramp narrows: it is left
        // out, so it never draws the ground under a body down below its own cell's.
        let own = usize::from(east >= 0.5) + 2 * usize::from(south >= 0.5);
        if corners[own ^ 1].0.is_none() && corners[own ^ 2].0.is_none() {
            corners[3 - own].0 = None;
        }
        let held = corners.iter().filter_map(|&(height, _)| height);
        let (low, high) = held
            .fold((f64::INFINITY, f64::NEG_INFINITY), |(low, high), at| (libm::fmin(low, at), libm::fmax(high, at)));
        if high - low > cliff {
            return None;
        }
        let (sum, weight) = corners
            .iter()
            .filter_map(|&(height, weight)| height.map(|height| (height * weight, weight)))
            .fold((0.0, 0.0), |(sum, total), (part, weight)| (sum + part, total + weight));
        Some(if weight > 0.0 { sum / weight } else { self.wall })
    }

    /// The height of the cell (x, y) lies in, or none.
    fn cell_at(&self, x: f64, y: f64) -> Option<f64> {
        let (column, row) = self.index_of(x, y);
        self.at(column, row)
    }
}

impl Terrain for Heights {
    /// The wall in a cell that holds no height; in one that does, the four cell centres round the point blended by
    /// how near each is, those that hold no height left out. The point's own cell is one of the four, at a quarter of
    /// the weight or more, so a blend always has something to blend.
    fn height_at(&self, x: f64, y: f64) -> f64 {
        self.edged_height_at(x, y, f64::INFINITY)
    }

    /// Whether a body may stand at (x, y): its cell holds a height.
    fn stands_at(&self, x: f64, y: f64) -> bool {
        self.cell_at(x, y).is_some()
    }

    /// Whether a cell no body stands in lies on the move, each cell it passes through taken in turn; through a
    /// corner, both cells beside it count, so two walls meeting at a corner leave no gap.
    fn walled(&self, from: (f64, f64), to: (f64, f64)) -> bool {
        let open = |column: i64, row: i64| self.at(column, row).is_some();
        let (mut column, mut row) = self.index_of(from.0, from.1);
        let end = self.index_of(to.0, to.1);
        let (along_x, along_y) = (to.0 - from.0, to.1 - from.1);
        let (step_x, step_y) = (sign(along_x), sign(along_y));
        // The share of the move at which it first crosses into the next column and the next row, and each one after.
        let first = |at: f64, edge: f64, index: i64, step: i64, along: f64| {
            if step == 0 {
                f64::INFINITY
            } else {
                (edge + (index + i64::from(step > 0)) as f64 * self.cell - at) / along
            }
        };
        let mut cross_x = first(from.0, self.west, column, step_x, along_x);
        let mut cross_y = first(from.1, self.north, row, step_y, along_y);
        let each_x = if step_x == 0 { f64::INFINITY } else { self.cell / along_x.abs() };
        let each_y = if step_y == 0 { f64::INFINITY } else { self.cell / along_y.abs() };
        let mut left = (end.0 - column).abs() + (end.1 - row).abs();
        while (column, row) != end && left > 0 {
            left -= 1;
            if cross_x < cross_y {
                column += step_x;
                cross_x += each_x;
            } else if cross_y < cross_x {
                row += step_y;
                cross_y += each_y;
            } else {
                if !open(column + step_x, row) || !open(column, row + step_y) {
                    return true;
                }
                (column, row) = (column + step_x, row + step_y);
                (cross_x, cross_y) = (cross_x + each_x, cross_y + each_y);
            }
            if !open(column, row) {
                return true;
            }
        }
        false
    }
}

/// -1, 0 or 1 by the sign of a number.
fn sign(number: f64) -> i64 {
    if number > 0.0 {
        1
    } else if number < 0.0 {
        -1
    } else {
        0
    }
}
