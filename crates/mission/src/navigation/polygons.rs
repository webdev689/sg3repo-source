//! A compact view of the same walkable floors used for steering. Merge strips into convex rectangles only if
//! every internal step is open, at precisely the same height. Keep steps, walls and changes of grade as edges.
//! A borrowed snapshot lets generators ask many connectivity questions before changing any geometry.

use super::{Bounds, Cell, TileMap};
use alloc::{vec, vec::Vec};

#[derive(Clone, Debug, PartialEq)]
pub struct Polygon {
    pub bounds: Bounds,
    pub height: f64,
    /// Faces reached across a walkable edge, in ascending index order.
    pub neighbours: Vec<usize>,
    /// Connected component before one-way crossings or temporary travel policies.
    pub island: usize,
}

#[derive(Debug)]
pub struct NavMesh<'a> {
    map: &'a TileMap,
    owners: Vec<Vec<usize>>,
    polygons: Vec<Polygon>,
}

impl<'a> NavMesh<'a> {
    /// Build from resident tiles only. Each polygon stays in one tile, including where a floor spans a seam.
    #[must_use]
    pub fn new(map: &'a TileMap) -> Self {
        let mut mesh = Self { map, owners: vec![Vec::new(); map.len()], polygons: Vec::new() };
        let side = map.side();
        let stride = map.width().div_ceil(side);
        for tile in 0..map.len() {
            let Some(piece) = map.tile(tile) else { continue };
            mesh.owners[tile].resize(piece.len(), usize::MAX);
            let left = tile % stride * side;
            let top = tile / stride * side;
            for y in top..(top + side).min(map.height()) {
                for x in left..(left + side).min(map.width()) {
                    for layer in 0..map.layers(x, y) {
                        let here = Cell { x, y, layer };
                        if mesh.face(here).is_none() {
                            mesh.grow(here, tile);
                        }
                        for dir in [2, 3] {
                            if let Some(other) = map.neighbour(here, dir) {
                                mesh.join(here, other);
                            }
                        }
                    }
                }
            }
        }
        mesh.regions();
        mesh
    }

    #[must_use]
    pub fn polygons(&self) -> &[Polygon] {
        &self.polygons
    }

    #[must_use]
    pub fn face(&self, cell: Cell) -> Option<usize> {
        let (tile, index) = self.map.slot(cell)?;
        let id = *self.owners[tile].get(index)?;
        (id != usize::MAX).then_some(id)
    }

    /// Geometry only. Use the shared search for routes with hazards or special moves.
    #[must_use]
    pub fn connected(&self, a: Cell, b: Cell) -> bool {
        matches!((self.face(a),self.face(b)),(Some(left),Some(right))
            if self.polygons[left].island==self.polygons[right].island)
    }

    fn grow(&mut self, seed: Cell, tile: usize) {
        let map = self.map;
        let id = self.polygons.len();
        let height = map.centre(seed).expect("seed floor")[2];
        let free = |cell: Cell| {
            map.tile_at(cell.x, cell.y) == tile && map.centre(cell).is_some_and(|point| point[2] == height)
        };
        let mut row = vec![seed];
        let mut last = seed;
        while let Some(next) = map.neighbour(last, 0)
            && free(next)
            && self.face(next).is_none()
        {
            row.push(next);
            last = next;
        }
        let mut bottom = seed.y;
        'extend: loop {
            for &cell in &row {
                let (_, index) = map.slot(cell).expect("row floor");
                self.owners[tile][index] = id;
            }
            let mut previous = None;
            for cell in &mut row {
                let Some(next) = map.neighbour(*cell, 1) else { break 'extend };
                if !free(next)
                    || self.face(next).is_some()
                    || previous.is_some_and(|west| map.neighbour(west, 0) != Some(next))
                {
                    break 'extend;
                }
                previous = Some(next);
                *cell = next;
            }
            bottom += 1;
        }
        let origin = map.bounds();
        let size = map.agent().cell_size;
        let bounds = Bounds {
            min_x: origin.min_x + seed.x as f64 * size,
            min_y: origin.min_y + seed.y as f64 * size,
            max_x: libm::fmin(origin.max_x, origin.min_x + (last.x + 1) as f64 * size),
            max_y: libm::fmin(origin.max_y, origin.min_y + (bottom + 1) as f64 * size),
        };
        self.polygons.push(Polygon { bounds, height, neighbours: Vec::new(), island: usize::MAX });
    }

    fn join(&mut self, one: Cell, two: Cell) {
        let a = self.face(one).expect("visited floor");
        let b = self.face(two).expect("west or north floor");
        if a != b {
            self.polygons[a].neighbours.push(b);
            self.polygons[b].neighbours.push(a);
        }
    }

    fn regions(&mut self) {
        let mut stack = Vec::new();
        for seed in 0..self.polygons.len() {
            if self.polygons[seed].island != usize::MAX {
                continue;
            }
            self.polygons[seed].island = seed;
            stack.push(seed);
            while let Some(id) = stack.pop() {
                let neighbours = &mut self.polygons[id].neighbours;
                neighbours.sort_unstable();
                neighbours.dedup();
                for index in 0..neighbours.len() {
                    let next = self.polygons[id].neighbours[index];
                    if self.polygons[next].island == usize::MAX {
                        self.polygons[next].island = seed;
                        stack.push(next);
                    }
                }
            }
        }
    }
}
