//! Build one rectangular piece of the walking surface. Merge the occupied intervals at each sample, connect
//! compatible floors, then propagate the body clearance inwards from exposed edges. A bridge and its underpass
//! have independent neighbours, even in one column. Only the centre of the patch is published.

use super::tiles::{CLOSED, SEAM};
use super::{Agent, Bounds, Collider, Rise, Terrain, Tile, TrianglePatch};
use alloc::{vec, vec::Vec};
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

#[derive(Clone, Copy)]
struct Solid {
    bottom: f64,
    top: f64,
    stands: bool,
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
                self.stands = other.stands;
            } else if other.top == self.top {
                self.stands &= other.stands;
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
        let across = frame.overlap(x0, x1, frame.bounds.min_x, frame.west, frame.width);
        let along = frame.overlap(y0, y1, frame.bounds.min_y, frame.north, frame.rows);
        budget = budget.checked_sub(across.len() * along.len())?;
        for iy in along {
            for ix in across.clone() {
                let index = ix + iy * frame.width;
                let solid = match object {
                    Collider::Block(block) | Collider::Trunk(block) => {
                        Solid { bottom: block.bottom, top: block.top, stands: matches!(object, Collider::Block(_)) }
                    }
                    Collider::Ramp(ramp) => {
                        let (x, y) = frame.centre(index);
                        let (at, span) = match ramp.rises {
                            Rise::East => (x - x0, x1 - x0),
                            Rise::South => (y - y0, y1 - y0),
                        };
                        let delta = ramp.high - ramp.low;
                        Solid {
                            bottom: f64::NEG_INFINITY,
                            top: ramp.low + delta * (at / span).clamp(0., 1.),
                            stands: delta.abs() <= body.max_slope * span,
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
        match (low, high) {
            (Some(a), Some(b)) => (b - a) * 0.5,
            (Some(a), _) => feet - a,
            (_, Some(b)) => b - feet,
            _ => 0.,
        }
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
                    stands: gentle(grid, &terrain, index, feet, body.max_slope),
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
                if solid.stands && solid.top + body.height <= ceiling {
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
            let top = libm::fmax(a.feet, b.feet);
            if top <= libm::fmin(a.feet, b.feet) + body.climb && top + body.height <= libm::fmin(a.ceiling, b.ceiling) {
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
        // Grow the excluded rim in whole cell rings, including diagonal contacts. Mark at enqueue time so
        // each floor enters the queue at most once, independent of the radius or the number of walls.
        let rings = libm::ceil(body.radius / body.cell_size) as usize;
        if rings == 0 {
            return;
        }
        let mut queue = Vec::new();
        for (index, floor) in self.floors.iter_mut().enumerate() {
            if floor.steps.contains(&NONE) {
                floor.layer = CLOSED;
                queue.push(index);
            }
        }
        let mut front = 0;
        for _ in 1..rings {
            let stop = queue.len();
            if front == stop {
                break;
            }
            for index in front..stop {
                let steps = self.floors[queue[index]].steps;
                for (dir, side) in steps.into_iter().enumerate() {
                    if side == NONE {
                        continue;
                    }
                    let other = self.floors[side as usize].steps;
                    for next in [side, other[(dir + 1) % 4], other[(dir + 3) % 4]] {
                        if next != NONE && self.floors[next as usize].layer != CLOSED {
                            self.floors[next as usize].layer = CLOSED;
                            queue.push(next as usize);
                        }
                    }
                }
            }
            front = stop;
        }
    }

    fn finish(mut self, [left, top, width, rows]: [usize; 4]) -> Tile {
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
                        self.floors
                            .get(floor.steps[dir] as usize)
                            .map_or(CLOSED, |to| to.layer | if seams[dir] { SEAM } else { 0 })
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
    let remaining = patch.emit(|index, bottom, top, stands| Solid { bottom, top, stands }.add(&mut columns[index]))?;
    objects(frame, &mut columns, body, colliders, remaining)?;
    let mut surface = Surface::build(frame, body, ground, columns, base)?;
    surface.fit(body, ground);
    Some(surface.finish(core))
}
