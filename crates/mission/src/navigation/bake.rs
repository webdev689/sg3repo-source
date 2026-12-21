//! Build one rectangular piece of the walking surface. Merge the occupied intervals at each sample, connect
//! compatible floors, then check support and headroom over the whole footprint. A bridge and its underpass
//! have independent neighbours, even in one column. Only the centre of the patch is published.

mod diagonals;

use super::tiles::{CLOSED, SEAM};
use super::{Agent, Bounds, Collider, Rise, Terrain, Tile, TrianglePatch};
use alloc::{collections::VecDeque, vec, vec::Vec};
use core::ops::Range;

#[derive(Clone, Copy)]
struct Frame {
    bounds: Bounds,
    west: usize,
    north: usize,
    width: usize,
    rows: usize,
    scale: f64,
}

impl Frame {
    fn centre(self, index: usize) -> (f64, f64) {
        let ix = self.west + index % self.width;
        let iy = self.north + index / self.width;
        (self.bounds.min_x + (ix as f64 + 0.5) * self.scale, self.bounds.min_y + (iy as f64 + 0.5) * self.scale)
    }

    fn overlap(self, start: f64, end: f64, base: f64, offset: usize, count: usize) -> Range<usize> {
        let low = libm::floor((start - base) / self.scale) as usize;
        let high = libm::ceil((end - base) / self.scale) as usize;
        low.saturating_sub(offset).min(count)..high.saturating_sub(offset).min(count)
    }
}

// At a shared height, partial coverage may join a supporting neighbour but cannot override a barrier.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Top {
    Partial,
    Floor,
    Barrier,
}

impl Top {
    fn surface(walks: bool) -> Self {
        if walks { Self::Floor } else { Self::Barrier }
    }
}

#[derive(Clone, Copy)]
struct Solid {
    bottom: f64,
    top: f64,
    support: Top,
}

impl Solid {
    // Maintain a disjoint union. Whichever surface is highest decides whether feet may stand there.
    fn add(mut self, column: &mut Vec<Self>) -> bool {
        let at = column.partition_point(|item| item.top < self.bottom);
        let mut end = at;
        while let Some(other) = column.get(end) {
            if other.bottom > self.top {
                break;
            }
            self.bottom = libm::fmin(self.bottom, other.bottom);
            if other.top > self.top {
                self.top = other.top;
                self.support = other.support;
            } else if other.top == self.top {
                self.support = self.support.max(other.support);
            }
            end += 1;
        }
        if end > at {
            column[at] = self;
            column.drain(at + 1..end);
        } else if column.len() >= 256 {
            return false;
        } else {
            column.insert(at, self);
        }
        true
    }
}

fn objects(
    frame: Frame,
    solids: &mut [Vec<Solid>],
    body: &Agent,
    objects: &[Collider],
    mut budget: usize,
) -> Option<()> {
    for &object in objects {
        let [x0, y0, x1, y1] = object.footprint();
        // The last column and row can extend beyond the requested rectangle. Geometry outside it
        // cannot dirty a tile, so it must not enter the initial bake either.
        if x0 >= frame.bounds.max_x || y0 >= frame.bounds.max_y || x1 <= frame.bounds.min_x || y1 <= frame.bounds.min_y
        {
            continue;
        }
        let across = frame.overlap(x0, x1, frame.bounds.min_x, frame.west, frame.width);
        let along = frame.overlap(y0, y1, frame.bounds.min_y, frame.north, frame.rows);
        budget = budget.checked_sub(across.len() * along.len())?;
        for iy in along {
            for ix in across.clone() {
                let index = ix + iy * frame.width;
                // Like triangles, even a sliver can obstruct the cell, but only a surface under its
                // actual sample can support feet. Otherwise a very narrow strip grows two extra columns.
                let (x, y) = frame.centre(index);
                let centred = (x0..=x1).contains(&x) && (y0..=y1).contains(&y);
                let support = |walks| if centred { Top::surface(walks) } else { Top::Partial };
                let solid = match object {
                    Collider::Block(block) | Collider::Trunk(block) => {
                        let support = if matches!(object, Collider::Trunk(_)) { Top::Barrier } else { support(true) };
                        Solid { bottom: block.bottom, top: block.top, support }
                    }
                    Collider::Ramp(ramp) => {
                        let (at, span) = match ramp.rises {
                            Rise::East => (x - x0, x1 - x0),
                            Rise::South => (y - y0, y1 - y0),
                        };
                        let delta = ramp.high - ramp.low;
                        Solid {
                            bottom: f64::NEG_INFINITY,
                            top: ramp.low + delta * (at / span).clamp(0., 1.),
                            support: support(delta.abs() <= body.max_slope * span),
                        }
                    }
                };
                if !solid.add(&mut solids[index]) {
                    return None;
                }
            }
        }
    }
    Some(())
}

fn sample(frame: Frame, ground: &dyn Terrain, body: &Agent) -> Option<Vec<Option<f64>>> {
    let mut samples = Vec::with_capacity(frame.width * frame.rows);
    for index in 0..frame.width * frame.rows {
        let (x, y) = frame.centre(index);
        if !ground.stands_in_cell(x, y, frame.scale) {
            samples.push(None);
            continue;
        }
        let feet = ground.height_at(x, y);
        if !feet.is_finite() || (feet / body.cell_height).abs() > f64::from(i32::MAX) {
            return None;
        }
        samples.push(Some(feet));
    }
    Some(samples)
}

fn gentle(frame: Frame, heights: &[Option<f64>], at: usize, feet: f64, limit: f64) -> bool {
    let axis = |stride: usize, index: usize, length: usize| {
        let low = if index > 0 { heights[at - stride] } else { None };
        let high = if index + 1 < length { heights[at + stride] } else { None };
        // A central difference halves the grade of a one-cell incline and erases a ridge entirely.
        libm::fmax((feet - low.unwrap_or(feet)).abs(), (high.unwrap_or(feet) - feet).abs())
    };
    let dx = axis(1, at % frame.width, frame.width);
    let dy = axis(frame.width, at / frame.width, frame.rows);
    let cap = limit * frame.scale;
    dx * dx + dy * dy <= cap * cap
}

const NONE: u32 = u32::MAX;

struct Floor {
    feet: f64,
    ceiling: f64,
    steps: [u32; 4],
    layer: u16,
}

impl Floor {
    // Check first against local ceilings when matching floors, then against full-width ceilings before
    // emitting a step. Both standing positions may fit while a shoulder still hits the roof on ascent.
    fn fits(&self, other: &Self, body: &Agent) -> bool {
        let top = libm::fmax(self.feet, other.feet);
        top <= libm::fmin(self.feet, other.feet) + body.climb
            && top + body.height <= libm::fmin(self.ceiling, other.ceiling)
    }

    // Both routes around a corner must reach the same layer. An open cardinal step alone does not imply
    // the other side of a diagonal is supported, especially on overlapping decks.
    fn corner(&self, dir: usize, floors: &[Floor]) -> Option<usize> {
        let next = (dir + 1) % 4;
        let first = floors.get(self.steps[dir] as usize)?.steps[next];
        let second = floors.get(self.steps[next] as usize)?.steps[dir];
        (first != NONE && first == second).then_some(first as usize)
    }
}

struct Surface {
    grid: Frame,
    start: Vec<usize>,
    floors: Vec<Floor>,
}

impl Surface {
    fn build(
        grid: Frame,
        body: &Agent,
        ground: &dyn Terrain,
        mut columns: Vec<Vec<Solid>>,
        base: bool,
    ) -> Option<Self> {
        let terrain = if base { sample(grid, ground, body)? } else { Vec::new() };
        let mut floors = Vec::with_capacity(columns.len());
        let mut start = Vec::with_capacity(columns.len() + 1);
        for (index, solids) in columns.iter_mut().enumerate() {
            start.push(floors.len());
            let mut flat;
            let mut bands = solids.as_slice();
            if base && let Some(feet) = terrain[index] {
                let deck = Solid {
                    bottom: f64::NEG_INFINITY,
                    top: feet,
                    support: Top::surface(gentle(grid, &terrain, index, feet, body.max_slope)),
                };
                // Most columns consist of terrain alone. Keep that path allocation free.
                if solids.is_empty() {
                    flat = [deck];
                    bands = &mut flat;
                } else {
                    if !deck.add(solids) {
                        return None;
                    }
                    bands = solids;
                }
            }
            for (level, solid) in bands.iter().enumerate() {
                let ceiling = bands.get(level + 1).map_or(f64::INFINITY, |next| next.bottom);
                if solid.support == Top::Floor && solid.top + body.height <= ceiling {
                    floors.push(Floor { feet: solid.top, ceiling, steps: [NONE; 4], layer: 0 });
                }
            }
        }
        start.push(floors.len());
        Some(Self { grid, start, floors })
    }

    // Match sorted floors without crossing links. A step has to fit under both ceilings at its higher end.
    fn meet(&mut self, first: usize, second: usize, dir: usize, body: &Agent, ground: &dyn Terrain) {
        if ground.walled(self.grid.centre(first), self.grid.centre(second)) {
            return;
        }
        let (mut left, mut right) = (self.start[first], self.start[second]);
        while left < self.start[first + 1] && right < self.start[second + 1] {
            let (a, b) = (&self.floors[left], &self.floors[right]);
            if a.fits(b, body) {
                self.floors[left].steps[dir] = right as u32;
                self.floors[right].steps[dir + 2] = left as u32;
                left += 1;
                right += 1;
            } else if a.feet < b.feet {
                left += 1;
            } else {
                right += 1;
            }
        }
    }

    fn fit(&mut self, body: &Agent, ground: &dyn Terrain) {
        let width = self.grid.width;
        for index in 0..self.start.len() - 1 {
            if index % width + 1 < width {
                self.meet(index, index + 1, 0, body, ground);
            }
            if index + width + 1 < self.start.len() {
                self.meet(index, index + width, 1, body, ground);
            }
        }
        let radius = libm::ceil(body.radius / body.cell_size) as usize;
        if radius == 0 {
            return;
        }
        // A footprint of (2r + 1)² samples covers (2r)² unit squares. Anchor each square at its
        // northwest floor. Missing support, a wall or a mismatched layer closes the entire square.
        let mut squares = Vec::with_capacity(self.floors.len());
        for floor in &self.floors {
            let ceiling = floor.corner(0, &self.floors).map_or(f64::NEG_INFINITY, |corner| {
                let east = &self.floors[floor.steps[0] as usize];
                let south = &self.floors[floor.steps[1] as usize];
                libm::fmin(
                    libm::fmin(floor.ceiling, east.ceiling),
                    libm::fmin(south.ceiling, self.floors[corner].ceiling),
                )
            });
            squares.push(ceiling);
        }
        let mut strips = vec![f64::NEG_INFINITY; squares.len()];
        self.minimum(0, radius, &squares, &mut strips);
        squares.fill(f64::NEG_INFINITY);
        self.minimum(1, radius, &strips, &mut squares);
        // Measure the lowest ceiling across the shoulders against the centre's feet, not the ground
        // directly below that ceiling. Keep the result for testing diagonal transitions.
        for (floor, ceiling) in self.floors.iter_mut().zip(squares) {
            if floor.feet + body.height > ceiling {
                floor.layer = CLOSED;
            }
            floor.ceiling = ceiling;
        }
    }

    // Slide a window over each uninterrupted chain of linked floors. Each entry is queued and removed
    // at most once per axis, regardless of the body's radius. Incomplete windows stay closed.
    fn minimum(&self, dir: usize, radius: usize, input: &[f64], output: &mut [f64]) {
        let width = 2 * radius;
        let mut window = VecDeque::with_capacity(width);
        for (start, floor) in self.floors.iter().enumerate() {
            if floor.steps[dir + 2] != NONE {
                continue;
            }
            window.clear();
            let mut cursor = start as u32;
            let mut centre = cursor;
            let mut count = 0;
            while cursor != NONE {
                let limit = input[cursor as usize];
                if window.front().is_some_and(|&(index, _)| index + width == count) {
                    window.pop_front();
                }
                while window.back().is_some_and(|&(_, value)| value >= limit) {
                    window.pop_back();
                }
                window.push_back((count, limit));
                count += 1;
                if count >= radius {
                    if count >= width {
                        output[centre as usize] = window[0].1;
                    }
                    centre = self.floors[centre as usize].steps[dir];
                }
                cursor = self.floors[cursor as usize].steps[dir];
            }
        }
    }

    fn finish(mut self, [left, top, width, rows]: [usize; 4], body: &Agent) -> Tile {
        for column in self.start.windows(2) {
            let mut visible = 0;
            for floor in &mut self.floors[column[0]..column[1]] {
                if floor.layer != CLOSED {
                    floor.layer = visible;
                    visible += 1;
                }
            }
        }
        let mut offsets = Vec::with_capacity(width * rows + 1);
        let mut result = Vec::new();
        for y in 0..rows {
            for x in 0..width {
                offsets.push(result.len() as u32);
                let index = left + x + (y + top) * self.grid.width;
                let seams = [x + 1 == width, y + 1 == rows, x == 0, y == 0];
                for floor in &self.floors[self.start[index]..self.start[index + 1]] {
                    if floor.layer == CLOSED {
                        continue;
                    }
                    let exits = core::array::from_fn(|dir| {
                        let Some(to) = self.floors.get(floor.steps[dir] as usize) else { return CLOSED };
                        if to.layer == CLOSED || !floor.fits(to, body) {
                            return CLOSED;
                        }
                        to.layer | self.diagonal_flag(floor, dir, body) | if seams[dir] { SEAM } else { 0 }
                    });
                    result.push((floor.feet, exits));
                }
            }
        }
        offsets.push(result.len() as u32);
        Tile::from_parts(width, offsets, result.into_iter())
    }
}

pub(super) fn surface(
    bounds: Bounds,
    body: &Agent,
    [west, north, width, rows]: [usize; 4],
    core: [usize; 4],
    ground: &dyn Terrain,
    colliders: &[Collider],
) -> Option<Tile> {
    let frame = Frame { bounds, west, north, width, rows, scale: body.cell_size };
    let mut patch =
        TrianglePatch::new(bounds, [west, north], [width, rows], body.cell_size, body.cell_height, body.max_slope);
    ground.triangles(&mut patch);
    let base = patch.has_ground();
    let mut columns = vec![Vec::new(); width * rows];
    let remaining = patch.emit(|index, bottom, top, stands| {
        Solid { bottom, top, support: Top::surface(stands) }.add(&mut columns[index])
    })?;
    objects(frame, &mut columns, body, colliders, remaining)?;
    let mut surface = Surface::build(frame, body, ground, columns, base)?;
    surface.fit(body, ground);
    Some(surface.finish(core, body))
}
