//! The baked mesh and the query every other one starts from: which poly a point stands on. Polys are bucketed by
//! their bounds on a coarse grid, so a query reads only the few near the point.

use crate::links::Link;
use crate::poly::{Corner, Poly};
use alloc::vec;
use alloc::vec::Vec;

/// Grid cells to a bucket's side.
const BUCKET: f64 = 8.0;
/// How far off every poly, in cells, a point still snaps onto the nearest: the eroded margin by a wall.
const SNAP: f64 = 2.0;

/// The polys by bucket, each list in ascending poly order, so the first-inside and nearest tie-breaks are a full
/// scan's.
#[derive(Clone, Debug, PartialEq)]
struct Index {
    min_x: f64,
    min_y: f64,
    columns: usize,
    rows: usize,
    buckets: Vec<Vec<usize>>,
}

impl Index {
    fn bucket(&self, value: f64, origin: f64, count: usize) -> usize {
        (libm::fmax(libm::floor((value - origin) / BUCKET), 0.0) as usize).min(count - 1)
    }
}

/// A link laid on the mesh: the poly it leaves and the one it reaches, and its ends and cost in grid units.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Laid {
    pub link: Link,
    pub start: usize,
    pub end: usize,
    pub from: (f64, f64),
    pub to: (f64, f64),
    pub cost: f64,
}

/// The mesh in grid units: corners, convex polys, each poly's level (the mean height of its corners) and centre, how
/// far its centre is from each neighbour's (in the order of its edges, 0 where an edge has none), its island (polys
/// a walk or a link joins share one, numbered in the order their first poly comes), the links laid on it and those
/// leaving each poly, and the height of the body it was baked for. A search's nodes are the polys, then the links:
/// node `polys.len() + n` is link `n`.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Mesh {
    pub corners: Vec<Corner>,
    pub polys: Vec<Poly>,
    pub levels: Vec<f64>,
    pub centres: Vec<(f64, f64)>,
    pub steps: Vec<Vec<f64>>,
    pub islands: Vec<usize>,
    pub links: Vec<Laid>,
    pub exits: Vec<Vec<usize>>,
    index: Option<Index>,
    body_height: f64,
}

impl Mesh {
    pub fn new(corners: Vec<Corner>, polys: Vec<Poly>, body_height: f64) -> Self {
        let mean = |poly: &Poly, value: fn(&Corner) -> f64| {
            poly.corners.iter().map(|&corner| value(&corners[corner])).sum::<f64>() / poly.corners.len() as f64
        };
        let levels = polys.iter().map(|poly| mean(poly, |corner| corner.z)).collect();
        let centres: Vec<(f64, f64)> =
            polys.iter().map(|poly| (mean(poly, |corner| corner.x), mean(poly, |corner| corner.y))).collect();
        let index = build_index(&corners, &polys);
        let islands = islands(&polys, &[]);
        let exits = vec![Vec::new(); polys.len()];
        let steps = polys
            .iter()
            .enumerate()
            .map(|(poly, found)| {
                let neighbours = found.neighbours.iter();
                neighbours.map(|next| next.map_or(0.0, |next| apart(&centres, poly, next))).collect()
            })
            .collect();
        Self { corners, polys, levels, centres, steps, islands, links: Vec::new(), exits, index, body_height }
    }

    /// Lays links on the mesh, in their order, and numbers its islands again with them.
    pub fn lay(&mut self, links: Vec<Laid>) {
        for (at, laid) in links.iter().enumerate() {
            self.exits[laid.start].push(at);
        }
        self.islands = islands(&self.polys, &links);
        self.links = links;
    }

    /// The link a search's node stands for, if it is one.
    pub fn link_of(&self, node: usize) -> Option<&Laid> {
        node.checked_sub(self.polys.len()).and_then(|at| self.links.get(at))
    }

    /// A poly's corner as a grid point (x, y).
    pub fn corner(&self, poly: usize, at: usize) -> (f64, f64) {
        let corners = &self.polys[poly].corners;
        let corner = self.corners[corners[at % corners.len()]];
        (corner.x, corner.y)
    }

    /// The poly under a grid point: of those holding it, the one whose level is nearest `height` (the first, with no
    /// height); else the nearest within the snap.
    pub fn locate(&self, x: f64, y: f64, height: Option<f64>) -> Option<usize> {
        self.scan(x, y, &self.near(x, y, SNAP), height)
    }

    /// Every poly whose bounds reach within `reach` of a grid point, across each axis, in ascending order.
    pub fn near(&self, x: f64, y: f64, reach: f64) -> Vec<usize> {
        let Some(index) = &self.index else { return Vec::new() };
        let first_x = index.bucket(x - reach, index.min_x, index.columns);
        let last_x = index.bucket(x + reach, index.min_x, index.columns);
        let first_y = index.bucket(y - reach, index.min_y, index.rows);
        let last_y = index.bucket(y + reach, index.min_y, index.rows);
        let mut candidates: Vec<usize> = (first_y..=last_y)
            .flat_map(|row| (first_x..=last_x).flat_map(move |column| &index.buckets[row * index.columns + column]))
            .copied()
            .collect();
        candidates.sort_unstable();
        candidates.dedup();
        candidates
    }

    /// The locate's kernel over a list of candidate polys, taken in the list's order: of those holding the point, the
    /// nearest by mean level; where that one's surface at the point lies a body's height or more off, or none holds it,
    /// the nearest within the snap whose surface there is within a body's height first, so a point in the margin by a
    /// wall is not set on a floor over or under it. Distances are measured only when needed.
    pub fn scan(&self, x: f64, y: f64, candidates: &[usize], height: Option<f64>) -> Option<usize> {
        let mut on_level = None;
        let mut mean_off = f64::INFINITY;
        let off = |poly: usize| height.map_or(0.0, |height| (self.surface(poly, x, y) - height).abs());
        // Of the polys that hold it, the one whose mean level is nearest; how far its surface there lies off it.
        for &poly in candidates.iter().filter(|&&poly| self.holds(poly, x, y)) {
            let Some(height) = height else { return Some(poly) };
            if (self.levels[poly] - height).abs() < mean_off {
                mean_off = (self.levels[poly] - height).abs();
                on_level = Some(poly);
            }
        }
        let level_off = on_level.map_or(f64::INFINITY, off);
        if on_level.is_some() && level_off < self.body_height {
            return on_level;
        }
        // The nearest within the snap, those within a body's height of the level first: (near the level, distance).
        let mut nearest: Option<(bool, f64, usize)> = None;
        for &poly in candidates.iter().filter(|&&poly| !self.holds(poly, x, y)) {
            if on_level.is_some() && off(poly) + self.body_height > level_off {
                continue;
            }
            let dist = self.distance(poly, x, y);
            if dist > SNAP {
                continue;
            }
            let near = off(poly) < self.body_height;
            if nearest.is_none_or(|(was_near, was, _)| (near && !was_near) || (near == was_near && dist < was)) {
                nearest = Some((near, dist, poly));
            }
        }
        nearest.map(|(_, _, poly)| poly).or(on_level)
    }

    /// `scan` over a run of polys, in the run's order, reading only those whose bounds reach within the snap of the
    /// point: one farther holds it no more than it lies nearest within the snap, so the answer is the whole run's.
    /// `run` is the run's polys sorted, each with its first place in the run.
    pub fn scan_run(&self, x: f64, y: f64, run: &[(usize, usize)], height: Option<f64>) -> Option<usize> {
        let place = |poly: &usize| run.binary_search_by_key(poly, |&(each, _)| each).ok().map(|found| run[found].1);
        let mut near: Vec<(usize, usize)> =
            self.near(x, y, SNAP).into_iter().filter_map(|poly| place(&poly).map(|at| (at, poly))).collect();
        near.sort_unstable();
        let near: Vec<usize> = near.into_iter().map(|(_, poly)| poly).collect();
        self.scan(x, y, &near, height)
    }

    /// The height of a poly's surface over a grid point: on it, on the triangle of its corners' fan from the first
    /// that holds the point; off it, at the nearest point of its rim.
    fn surface(&self, poly: usize, x: f64, y: f64) -> f64 {
        let ids = &self.polys[poly].corners;
        let at = |nth: usize| self.corners[ids[nth % ids.len()]];
        if self.holds(poly, x, y) {
            let first = at(0);
            for nth in 1..ids.len().saturating_sub(1) {
                let (second, third) = (at(nth), at(nth + 1));
                let det = (second.y - third.y) * (first.x - third.x) + (third.x - second.x) * (first.y - third.y);
                if det.abs() < 1e-12 {
                    continue;
                }
                let one = ((second.y - third.y) * (x - third.x) + (third.x - second.x) * (y - third.y)) / det;
                let two = ((third.y - first.y) * (x - third.x) + (first.x - third.x) * (y - third.y)) / det;
                let three = 1.0 - one - two;
                if one >= -1e-9 && two >= -1e-9 && three >= -1e-9 {
                    return one * first.z + two * second.z + three * third.z;
                }
            }
            return self.levels[poly];
        }
        let mut best = (f64::INFINITY, self.levels[poly]);
        for nth in 0..ids.len() {
            let (start, end) = (at(nth), at(nth + 1));
            let (dx, dy) = (end.x - start.x, end.y - start.y);
            let length_sq = dx * dx + dy * dy;
            let t = if length_sq > 0.0 { ((x - start.x) * dx + (y - start.y) * dy) / length_sq } else { 0.0 };
            let t = t.clamp(0.0, 1.0);
            let dist = libm::hypot(x - (start.x + t * dx), y - (start.y + t * dy));
            if dist < best.0 {
                best = (dist, start.z + t * (end.z - start.z));
            }
        }
        best.1
    }

    /// Whether a poly holds a grid point, its rim included.
    fn holds(&self, poly: usize, x: f64, y: f64) -> bool {
        (0..self.polys[poly].corners.len()).all(|at| {
            let (a, b) = (self.corner(poly, at), self.corner(poly, at + 1));
            let cross = (b.0 - a.0) * (y - a.1) - (x - a.0) * (b.1 - a.1);
            cross.is_nan() || cross >= -1e-6
        })
    }

    /// How far a grid point is from a poly's rim.
    fn distance(&self, poly: usize, x: f64, y: f64) -> f64 {
        let mut dist = f64::INFINITY;
        for at in 0..self.polys[poly].corners.len() {
            let (a, b) = (self.corner(poly, at), self.corner(poly, at + 1));
            let (dx, dy) = (b.0 - a.0, b.1 - a.1);
            let length_sq = dx * dx + dy * dy;
            let t = if length_sq > 0.0 { ((x - a.0) * dx + (y - a.1) * dy) / length_sq } else { 0.0 };
            let t = t.clamp(0.0, 1.0);
            dist = libm::fmin(dist, libm::hypot(x - (a.0 + t * dx), y - (a.1 + t * dy)));
        }
        dist
    }
}

/// How far apart two polys' centres are.
pub(crate) fn apart(centres: &[(f64, f64)], one: usize, two: usize) -> f64 {
    libm::hypot(centres[one].0 - centres[two].0, centres[one].1 - centres[two].1)
}

/// Each poly's island, flooded across shared edges and links, either way, from the first poly not yet reached.
fn islands(polys: &[Poly], links: &[Laid]) -> Vec<usize> {
    let mut linked = vec![Vec::new(); polys.len()];
    for laid in links {
        linked[laid.start].push(laid.end);
        linked[laid.end].push(laid.start);
    }
    let mut islands = vec![usize::MAX; polys.len()];
    let mut count = 0;
    for first in 0..polys.len() {
        if islands[first] != usize::MAX {
            continue;
        }
        islands[first] = count;
        let mut stack = vec![first];
        while let Some(poly) = stack.pop() {
            for &next in polys[poly].neighbours.iter().flatten().chain(&linked[poly]) {
                if islands[next] == usize::MAX {
                    islands[next] = count;
                    stack.push(next);
                }
            }
        }
        count += 1;
    }
    islands
}

fn build_index(corners: &[Corner], polys: &[Poly]) -> Option<Index> {
    if corners.is_empty() {
        return None;
    }
    let bounds = |points: &mut dyn Iterator<Item = &Corner>| {
        points.fold([f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY], |found, corner| {
            let (low_x, low_y) = (libm::fmin(found[0], corner.x), libm::fmin(found[1], corner.y));
            [low_x, low_y, libm::fmax(found[2], corner.x), libm::fmax(found[3], corner.y)]
        })
    };
    let [min_x, min_y, max_x, max_y] = bounds(&mut corners.iter());
    let columns = libm::fmax(libm::ceil((max_x - min_x) / BUCKET), 1.0) as usize;
    let rows = libm::fmax(libm::ceil((max_y - min_y) / BUCKET), 1.0) as usize;
    let mut index = Index { min_x, min_y, columns, rows, buckets: vec![Vec::new(); columns * rows] };
    for (poly_index, poly) in polys.iter().enumerate() {
        let [low_x, low_y, high_x, high_y] = bounds(&mut poly.corners.iter().map(|&corner| &corners[corner]));
        let (first_x, last_x) = (index.bucket(low_x, min_x, columns), index.bucket(high_x, min_x, columns));
        let (first_y, last_y) = (index.bucket(low_y, min_y, rows), index.bucket(high_y, min_y, rows));
        for row in first_y..=last_y {
            for column in first_x..=last_x {
                index.buckets[row * columns + column].push(poly_index);
            }
        }
    }
    Some(index)
}
