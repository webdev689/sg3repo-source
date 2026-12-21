//! Indexed collision faces for layered floors, caves and bridges. Coordinates are in metres, with z up.
//! A face may obstruct any cell it touches. Only an upward, gentle face under the centre can support a body.

use super::{Bounds, Terrain};
use alloc::vec::Vec;
use core::ops::Range;

type Vertex = [f64; 3];
type Face = [Vertex; 3];

// Leave room in f64 for products of three distances in a plane equation.
const COORD_LIMIT: f64 = 1e100;

/// Borrow the collision mesh without copying the vertices or expanding the indices. Winding is the order of
/// the cross product (b - a) × (c - a). A positive z component points up. Passing this directly as the terrain
/// supplies just the mesh, including empty space below it. For chunks or mixed terrain see [`TrianglePatch`].
#[derive(Clone, Copy, Debug)]
pub struct Triangles<'a> {
    vertices: &'a [Vertex],
    faces: &'a [[u32; 3]],
}

impl<'a> Triangles<'a> {
    /// Validate once when loading or generating a chunk. Vertical faces are valid. Collapsed triangles, missing
    /// vertices and coordinates too large for the plane calculations fail before any tile can use them.
    #[must_use]
    pub fn new(vertices: &'a [Vertex], faces: &'a [[u32; 3]]) -> Option<Self> {
        if !vertices.iter().flatten().all(|value| value.abs() <= COORD_LIMIT) {
            return None;
        }
        for &indices in faces {
            if indices.iter().any(|&i| i as usize >= vertices.len()) {
                return None;
            }
            let face = indices.map(|i| vertices[i as usize]);
            if normal(face) == [0.; 3] {
                return None;
            }
        }
        Some(Self { vertices, faces })
    }
}

impl Terrain for Triangles<'_> {
    fn height_at(&self, _x: f64, _y: f64) -> f64 {
        0.
    }

    fn stands_at(&self, _x: f64, _y: f64) -> bool {
        false
    }

    fn triangles(&self, patch: &mut TrianglePatch) {
        patch.without_ground();
        patch.add(*self);
    }
}

fn normal([a, b, end]: Face) -> Vertex {
    let vector = |to: Vertex| [to[0] - a[0], to[1] - a[1], to[2] - a[2]];
    let [x, y, z] = vector(b);
    let [dx, dy, dz] = vector(end);
    [y * dz - z * dy, z * dx - x * dz, x * dy - y * dx]
}

/// A contact's vertical extent, highest floor at the centre, and highest obstructing wall or underside.
/// Joining clipped pieces before selecting a floor keeps the diagonal of a triangulated ramp from becoming
/// a row of false ceilings. Pieces reaching only a corner of the cell cannot extend the floor into a void.
#[derive(Clone, Copy, Debug)]
struct Contact {
    low: f64,
    high: f64,
    floor: f64,
    barrier: f64,
}

impl Contact {
    fn add(mut self, column: &mut Vec<Self>) -> Option<()> {
        let start = column.partition_point(|other| separate(other.high, self.low));
        let mut end = start;
        while let Some(other) = column.get(end) {
            if separate(self.high, other.low) {
                break;
            }
            self.low = libm::fmin(self.low, other.low);
            self.high = libm::fmax(self.high, other.high);
            self.floor = libm::fmax(self.floor, other.floor);
            self.barrier = libm::fmax(self.barrier, other.barrier);
            end += 1;
        }
        if start < end {
            column[start] = self;
            column.drain(start + 1..end);
        } else {
            if column.len() >= 256 {
                return None;
            }
            column.reserve_exact(1);
            column.insert(start, self);
        }
        Some(())
    }
}

// Heights on a shared edge evaluated in opposite directions can differ by a few units of rounding.
fn separate(low: f64, high: f64) -> bool {
    high - low > 16. * f64::EPSILON * libm::fmax(1., libm::fmax(low.abs(), high.abs()))
}

/// One tile's request, including the extra cells needed for clearance along the border. In
/// [`Terrain::triangles`], add each chunk intersecting [`Self::bounds`]. Call [`Self::without_ground`] when
/// the mesh defines the entire floor. Mark old and new footprints dirty after edits.
#[derive(Debug)]
pub struct TrianglePatch {
    bounds: Bounds,
    offset: [usize; 2],
    size: [usize; 2],
    cell: f64,
    voxel: f64,
    slope: f64,
    ground: bool,
    faces_left: usize,
    clips_left: usize,
    hits_left: Option<usize>,
    columns: Vec<Vec<Contact>>,
}

impl TrianglePatch {
    pub(super) fn new(bounds: Bounds, offset: [usize; 2], size: [usize; 2], cell: f64, voxel: f64, slope: f64) -> Self {
        Self {
            bounds,
            offset,
            size,
            cell,
            voxel,
            slope,
            ground: true,
            faces_left: 262_144,
            clips_left: 1_048_576,
            hits_left: Some(262_144),
            columns: Vec::new(),
        }
    }

    /// World rectangle to query, rounded outwards so a chunk on a decimal grid line is included.
    #[must_use]
    pub fn bounds(&self) -> Bounds {
        let extent = |axis: usize, origin: f64, limit: f64| {
            let margin = 4. * f64::EPSILON * libm::fmax(origin.abs(), limit.abs());
            let start = self.offset[axis];
            let end = start + self.size[axis];
            (
                libm::fmax(origin, origin + start as f64 * self.cell - margin),
                libm::fmin(limit, origin + end as f64 * self.cell + margin),
            )
        };
        let (min_x, max_x) = extent(0, self.bounds.min_x, self.bounds.max_x);
        let (min_y, max_y) = extent(1, self.bounds.min_y, self.bounds.max_y);
        Bounds { min_x, min_y, max_x, max_y }
    }

    /// Omit the sampled heightfield, leaving holes and open space below and between faces.
    pub fn without_ground(&mut self) {
        self.ground = false;
    }

    pub(super) fn has_ground(&self) -> bool {
        self.ground
    }

    /// Add a validated chunk. A tile fails closed past 262,144 faces, 1,048,576 candidate cells, 262,144
    /// contacts including ordinary colliders, or 256 distinct intervals in a column. Use the patch bounds
    /// to select local chunks of a large world.
    pub fn add(&mut self, mesh: Triangles<'_>) {
        if let Some(remaining) = self.hits_left {
            self.hits_left = self.raster(mesh, remaining);
        }
    }

    fn raster(&mut self, mesh: Triangles<'_>, mut remaining: usize) -> Option<usize> {
        self.faces_left = self.faces_left.checked_sub(mesh.faces.len())?;
        let [width, height] = self.size;
        let cols = (self.bounds.max_x - self.bounds.min_x) / self.cell;
        let rows = (self.bounds.max_y - self.bounds.min_y) / self.cell;
        for &indices in mesh.faces {
            let face = indices.map(|i| mesh.vertices[i as usize]);
            // Transform once. Selecting cells and clipping in the very same coordinates keeps walls on
            // decimal grid lines from falling between adjacent, independently rounded world rectangles.
            let local =
                face.map(|[x, y, z]| [(x - self.bounds.min_x) / self.cell, (y - self.bounds.min_y) / self.cell, z]);
            let across = self.range(local, 0, cols);
            let down = self.range(local, 1, rows);
            if across.is_empty() || down.is_empty() {
                continue;
            }
            if local.iter().any(|[x, y, z]| {
                x.abs() > COORD_LIMIT || y.abs() > COORD_LIMIT || (z / self.voxel).abs() > f64::from(i32::MAX)
            }) {
                return None;
            }
            self.clips_left = self.clips_left.checked_sub(across.len().checked_mul(down.len())?)?;
            if self.columns.is_empty() {
                self.columns.resize_with(width.checked_mul(height)?, Vec::new);
            }
            let [nx, ny, nz] = normal(face);
            let plane = normal(local);
            if plane == [0.; 3] {
                return None;
            }
            let gentle = nz > 0. && plane[2] > 0. && libm::hypot(nx, ny) / nz <= self.slope;
            for y in down {
                for x in across.clone() {
                    let cell =
                        Bounds { min_x: x as f64, min_y: y as f64, max_x: (x + 1) as f64, max_y: (y + 1) as f64 };
                    if let Some(hit) = contact(local, plane, gentle, cell)? {
                        if libm::fmax(hit.low.abs(), hit.high.abs()) / self.voxel > f64::from(i32::MAX) {
                            return None;
                        }
                        remaining = remaining.checked_sub(1)?;
                        let column = (y - self.offset[1]) * width + x - self.offset[0];
                        hit.add(&mut self.columns[column])?;
                    }
                }
            }
        }
        Some(remaining)
    }

    // Use global cell indices throughout. A vertical wall exactly on a boundary belongs to the positive side.
    fn range(&self, face: Face, axis: usize, limit: f64) -> Range<usize> {
        let values = face.map(|point| point[axis]);
        let low = values.into_iter().fold(f64::INFINITY, libm::fmin);
        let high = values.into_iter().fold(f64::NEG_INFINITY, libm::fmax);
        if low >= limit || high < 0. {
            return 0..0;
        }
        let first = libm::floor(low) as usize;
        let last = libm::ceil(high) as usize;
        let start = self.offset[axis];
        first.max(start)..last.max(first.saturating_add(1)).min(start + self.size[axis])
    }

    /// A flat sheet has zero thickness, so its two heights may be equal.
    pub(super) fn emit(self, mut add: impl FnMut(usize, f64, f64, bool) -> bool) -> Option<usize> {
        let remaining = self.hits_left?;
        for (column, hits) in self.columns.into_iter().enumerate() {
            for hit in hits {
                let walks = hit.floor.is_finite() && !separate(hit.floor, hit.barrier);
                let top = if walks { hit.floor } else { hit.high };
                if !add(column, hit.low, top, walks) {
                    return None;
                }
            }
        }
        Some(remaining)
    }
}

/// Extrema of a clipped plane occur at the clipped edges of the triangle or at rectangle corners inside it.
/// Clipping each edge in its parameter preserves the vertical extent even when the projection is just a line.
/// The outer option rejects invalid geometry and the inner one records whether the face touched this cell.
fn contact(face: Face, normal: Vertex, gentle: bool, cell: Bounds) -> Option<Option<Contact>> {
    let (mut low, mut high) = (f64::INFINITY, f64::NEG_INFINITY);
    for i in 0..3 {
        if let Some([a, b]) = edge(face[i], face[(i + 1) % 3], cell) {
            low = libm::fmin(low, libm::fmin(a, b));
            high = libm::fmax(high, libm::fmax(a, b));
        }
    }
    if normal[2] != 0. {
        for x in [cell.min_x, cell.max_x] {
            for y in [cell.min_y, cell.max_y] {
                if let Some(z) = on_face(face, normal, x, y) {
                    if !z.is_finite() {
                        return None;
                    }
                    low = libm::fmin(low, z);
                    high = libm::fmax(high, z);
                }
            }
        }
    }
    if low > high {
        return Some(None);
    }
    let mut floor = f64::NEG_INFINITY;
    if gentle {
        let (x, y) = ((cell.min_x + cell.max_x) * 0.5, (cell.min_y + cell.max_y) * 0.5);
        if let Some(z) = on_face(face, normal, x, y) {
            if !z.is_finite() {
                return None;
            }
            floor = z.clamp(low, high);
        }
    }
    let barrier = if gentle { f64::NEG_INFINITY } else { high };
    Some(Some(Contact { low, high, floor, barrier }))
}

fn edge(a: Vertex, b: Vertex, cell: Bounds) -> Option<[f64; 2]> {
    let (mut start, mut end) = (0., 1.);
    for (axis, low, high) in [(0, cell.min_x, cell.max_x), (1, cell.min_y, cell.max_y)] {
        let length = b[axis] - a[axis];
        if length == 0. {
            if a[axis] < low || a[axis] > high {
                return None;
            }
        } else {
            let first = (low - a[axis]) / length;
            let last = (high - a[axis]) / length;
            start = libm::fmax(start, libm::fmin(first, last));
            end = libm::fmin(end, libm::fmax(first, last));
            if start > end {
                return None;
            }
        }
    }
    Some([start, end].map(|t| a[2] + t * (b[2] - a[2])))
}

fn on_face(face: Face, [nx, ny, nz]: Vertex, x: f64, y: f64) -> Option<f64> {
    for i in 0..3 {
        let (a, b) = (face[i], face[(i + 1) % 3]);
        let side = (a[0] - x) * (b[1] - y) - (a[1] - y) * (b[0] - x);
        if side != 0. && (side < 0.) != (nz < 0.) {
            return None;
        }
    }
    let [x0, y0, z0] = face[0];
    Some(z0 - ((x - x0) * nx + (y - y0) * ny) / nz)
}
