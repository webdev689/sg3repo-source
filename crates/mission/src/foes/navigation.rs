//! One flood per destination and tick, shared by all pursuers. A metre grid chooses doorways;
//! movement, sight lines and impacts still use the continuous hull, ledges and individual panels.
//! Each field fits on the stack. No random tie-breakers or cached state enter the room; only the
//! hull's open span on each row, which never moves, is worked out once and kept.

use crate::destruction::Bounds;
use crate::maths::{clamp, ease, hypot, max, min};
use crate::maze::{Structure, WALLS};
use crate::passages::{RUNS, edges};
use crate::run::Run;
use core::sync::atomic::{AtomicU16, Ordering};

const WIDTH: usize = 61;
const ROWS: usize = 492;
const CELLS: usize = WIDTH * ROWS;
const BARRED: u16 = u16::MAX;
const OPEN: u16 = BARRED - 1;
pub(crate) const RADIUS: f64 = 0.21;
pub(crate) const MARGIN: f64 = 0.05;

fn cell(x: f64, z: f64) -> usize {
    clamp(x + 30.5, 1., 59.) as usize + WIDTH * clamp(z + 54.5, 1., 490.) as usize
}
fn centre(index: usize) -> (f64, f64) {
    ((index % WIDTH) as f64 - 30., (index / WIDTH) as f64 - 54.)
}

fn square(x: f64, z: f64) -> f64 {
    x * x + z * z
}

pub(super) fn ledge(kind: Structure) -> bool {
    matches!(kind, Structure::Mantle | Structure::Climb)
}

/// Foot contact on the approach, top and far side of a ledge. A pursuer can follow the player
/// over traversable wreckage, but never through a sealed demolition door or a hull partition.
pub(crate) fn footing(x: f64, z: f64) -> f64 {
    for wall in WALLS {
        if ledge(wall.kind) && (z - wall.z).abs() <= wall.depth * 0.5 {
            let gap = (x - wall.x).abs() - wall.w * 0.5;
            if gap < 0.91 {
                return wall.high * ease(1. - max(0., gap) / 0.91);
            }
        }
    }
    crate::maze::deck(x, z)
}

impl Run {
    /// Where a creature's feet are, on whichever ground the run stands. The opening's yard is level.
    pub(crate) fn footing(&self, x: f64, z: f64) -> f64 {
        match &self.land {
            Some(land) => land.height(x, z),
            None if self.outside() => 0.,
            None => footing(x, z),
        }
    }

    /// The way round what stands between a creature and the player. While a route is still being found the galleries
    /// give a coarse one, and a mission's own ground the way about its soldiers, as it does for whoever is after a
    /// squadmate or finds no route.
    pub(super) fn way_round(&self, x: f64, z: f64, coarse: &mut Option<super::Field>) -> Option<(f64, f64)> {
        if self.land.is_some() {
            let route = if self.stood_in() { None } else { self.route_direction(x, z) };
            return route.filter(|&way| way != (0., 0.)).or_else(|| self.way_to_prey(x, z));
        }
        self.route_direction(x, z).or_else(|| {
            let me = &self.player;
            Some(coarse.get_or_insert_with(|| super::Field::to(self, me.x, me.z)).pursuit(x, z))
        })
    }
}

/// The grid and live bodies must fit the same corners, including when only the
/// shoulder, rather than the centre, reaches the narrow end of a tapered bend.
fn lane(z: f64) -> (f64, f64) {
    let (front, front_right) = edges(z - RADIUS, RADIUS);
    let (left, right) = edges(z, RADIUS);
    let (back, back_right) = edges(z + RADIUS, RADIUS);
    (max(max(front, back), left) + MARGIN, min(min(front_right, back_right), right) - MARGIN)
}

/// The first and last columns of `row` its lane leaves open, the first past the last where it leaves none.
fn worked_out(row: usize) -> (usize, usize) {
    let z = row as f64 - 54.;
    let (lo, hi) = lane(z);
    if z > 434. {
        return (1, 0);
    }
    (libm::ceil(30. + lo) as usize, libm::floor(30. + hi) as usize)
}

/// A row whose open span is not yet worked out.
const UNKNOWN: u16 = u16::MAX;
/// Each row's open span, the first column in the high byte and the last in the low, worked out on first use: working
/// out every row for every field was most of a tick's time.
static SPANS: [AtomicU16; ROWS] = [const { AtomicU16::new(UNKNOWN) }; ROWS];

/// `worked_out(row)`, worked out once.
fn open_span(row: usize) -> (usize, usize) {
    let mut packed = SPANS[row].load(Ordering::Relaxed);
    if packed == UNKNOWN {
        let (start, end) = worked_out(row);
        packed = (start as u16) << 8 | end as u16;
        SPANS[row].store(packed, Ordering::Relaxed);
    }
    (usize::from(packed >> 8), usize::from(packed & 0xff))
}

/// Within a strip both flanks are straight. Check the swept body's front and
/// back against every seam in its path before committing to direct pursuit.
fn cuts_corner(x: f64, z: f64, tx: f64, tz: f64) -> bool {
    if (tz - z).abs() < 1e-9 {
        return false;
    }
    let lo = min(z, tz) - RADIUS;
    let hi = max(z, tz) + RADIUS;
    for path in RUNS {
        if path[0].z < lo || path[path.len() - 1].z > hi {
            continue;
        }
        for stop in *path {
            if stop.z < lo || stop.z > hi {
                continue;
            }
            for at in [stop.z - RADIUS, stop.z, stop.z + RADIUS] {
                let fraction = (at - z) / (tz - z);
                if (0.0..=1.0).contains(&fraction)
                    && (x + (tx - x) * fraction - stop.x).abs() > stop.radius - RADIUS - MARGIN
                {
                    return true;
                }
            }
        }
    }
    false
}

/// The enemy has a horizontal radius, so the body's centre cannot even occupy a closed door's edge.
pub(super) fn free(run: &Run, x: f64, z: f64) -> bool {
    if let Some(land) = &run.land {
        return land.free(x, z, RADIUS);
    }
    let (left, right) = lane(z);
    (-53.0..=434.2).contains(&z)
        && (left..=right).contains(&x)
        && run.barriers().all(|wall| {
            ledge(wall.kind)
                || (x - wall.x).abs() > wall.w * 0.5 + RADIUS
                || (z - wall.z).abs() > wall.depth * 0.5 + RADIUS
        })
}

/// Straight-line pursuit needs enough clearance for the entire body. A ray through a sliver
/// beside a corner is sufficient for a shot, but cannot guide a runner around that corner.
pub(super) fn detour(run: &Run, x: f64, z: f64, skitter: bool) -> bool {
    let me = run.player;
    if let Some(land) = &run.land {
        return !land.straight([x, z], [me.x, me.z], RADIUS + MARGIN);
    }
    let obstructs = |mut bounds: Bounds| {
        bounds.wx += 0.24;
        bounds.wz += 0.24;
        bounds.intercept([x, 0.3, z], [me.x - x, 0., me.z - z], 1.).is_some()
    };
    crate::route::bay(z) != crate::route::bay(me.z)
        || cuts_corner(x, z, me.x, me.z)
        || ((crate::passages::section(z).is_some() || crate::passages::section(me.z).is_some())
            && crate::passages::intercept(
                [x, footing(x, z) + 0.6, z],
                [me.x - x, me.motion.height - footing(x, z), me.z - z],
                1.,
            )
            .is_some())
        || run.barriers().any(|wall| {
            !ledge(wall.kind)
                && obstructs(Bounds { x: wall.x, z: wall.z, wx: wall.w * 0.5, wz: wall.depth * 0.5, high: wall.high })
        })
        || skitter && run.damage.rails().any(obstructs)
}

#[derive(Debug)]
pub(crate) struct Field {
    cost: [u16; CELLS],
    x: f64,
    z: f64,
}

impl Field {
    /// Some steep strips have no shared integer column between consecutive
    /// rows. Only bridge that gap when the whole shoulder sweep clears steel.
    /// The orthogonal-only rule still applies to walls and cover in the bays.
    fn diagonal_gap(&self, at: usize, column: usize, row: usize) -> bool {
        if self.cost[column] != BARRED || self.cost[row] != BARRED {
            return false;
        }
        let (x, z) = centre(at);
        let (tx, tz) = centre(row + column - at);
        crate::passages::section(z).is_some() && crate::passages::section(tz).is_some() && !cuts_corner(x, z, tx, tz)
    }

    fn block(&mut self, x: f64, z: f64, rx: f64, rz: f64) {
        let pad = 0.32;
        let start = cell(libm::ceil(x - rx - pad), libm::ceil(z - rz - pad));
        let end = cell(libm::floor(x + rx + pad), libm::floor(z + rz + pad));
        for row in start / WIDTH..=end / WIDTH {
            self.cost[row * WIDTH + start % WIDTH..=row * WIDTH + end % WIDTH].fill(BARRED);
        }
    }

    /// The border stays closed. A doorway therefore cannot wrap to the opposite side of the ship.
    pub(crate) fn to(run: &Run, x: f64, z: f64) -> Self {
        let mut field = Self { cost: [BARRED; CELLS], x, z };
        for row in 1..ROWS - 1 {
            let (start, end) = open_span(row);
            let offset = row * WIDTH;
            if start <= end {
                field.cost[offset + start..=offset + end].fill(OPEN);
            }
        }
        for wall in run.barriers() {
            if ledge(wall.kind) {
                continue;
            }
            field.block(wall.x, wall.z, wall.w * 0.5, wall.depth * 0.5);
        }
        for panel in run.damage.rails() {
            if panel.z > -52. {
                field.block(panel.x, panel.z, panel.wx, panel.wz);
            }
        }
        let mut queue = [0u16; CELLS];
        let Some(first) = field.nearest(x, z) else {
            return field;
        };
        queue[0] = first as u16;
        field.cost[first] = 0;
        let mut tail = 1;
        let mut head = 0;
        while head < tail {
            let at = usize::from(queue[head]);
            head += 1;
            for next in [at - 1, at + 1, at - WIDTH, at + WIDTH] {
                if field.cost[next] == OPEN {
                    field.cost[next] = field.cost[at] + 1;
                    queue[tail] = next as u16;
                    tail += 1;
                }
            }
            for column in [at - 1, at + 1] {
                if field.cost[column] != BARRED {
                    continue;
                }
                for row in [at - WIDTH, at + WIDTH] {
                    let next = row + column - at;
                    if field.cost[next] == OPEN && field.diagonal_gap(at, column, row) {
                        field.cost[next] = field.cost[at] + 1;
                        queue[tail] = next as u16;
                        tail += 1;
                    }
                }
            }
        }
        field
    }

    fn nearest(&self, x: f64, z: f64) -> Option<usize> {
        let pos = cell(x, z);
        if self.cost[pos] != BARRED {
            return Some(pos);
        }
        // A foot can come closer to a corner than the nearest whole metre. Pick a local
        // approach without borrowing a square on the far side of the room.
        let mut best = None;
        let mut distance = f64::INFINITY;
        for row in (pos / WIDTH).saturating_sub(2)..=min_index(pos / WIDTH + 2, CELLS / WIDTH) {
            for col in (pos % WIDTH).saturating_sub(2)..=min_index(pos % WIDTH + 2, WIDTH) {
                let index = row * WIDTH + col;
                let (cx, cz) = centre(index);
                let gap = square(cx - x, cz - z);
                if self.cost[index] != BARRED && gap < distance {
                    best = Some(index);
                    distance = gap;
                }
            }
        }
        best
    }

    /// Descend along the best of eight headings. A diagonal requires *both* axial neighbours
    /// to be open unless this is a verified gap between rows in a sloping passage.
    pub(crate) fn waypoint(&self, x: f64, z: f64) -> Option<(f64, f64)> {
        let at = self.nearest(x, z)?;
        if self.cost[at] >= OPEN {
            return None;
        }
        if self.cost[at] < 2 {
            return Some((self.x, self.z));
        }
        let mut best = at;
        let mut distance = f64::INFINITY;
        for column in [at - 1, at, at + 1] {
            for row in [at - WIDTH, at, at + WIDTH] {
                if (self.cost[column] >= OPEN || self.cost[row] >= OPEN) && !self.diagonal_gap(at, column, row) {
                    continue;
                }
                let index = row + column - at;
                let (cx, cz) = centre(index);
                let gap = square(cx - self.x, cz - self.z);
                if self.cost[index] < self.cost[best] || self.cost[index] == self.cost[best] && gap < distance {
                    best = index;
                    distance = gap;
                }
            }
        }
        Some(centre(best))
    }

    pub(super) fn pursuit(&self, x: f64, z: f64) -> (f64, f64) {
        let Some((tx, tz)) = self.waypoint(x, z) else {
            return (0., 0.);
        };
        let span = max(0.001, hypot(&[tx - x, tz - z]));
        ((tx - x) / span, (tz - z) / span)
    }
}

fn min_index(value: usize, size: usize) -> usize {
    value.min(size - 1)
}

#[cfg(test)]
mod tests {
    use super::{ROWS, open_span, worked_out};

    #[test]
    fn a_rows_open_span_is_the_one_worked_out_whether_kept_yet_or_not() {
        for row in 1..ROWS - 1 {
            assert_eq!(open_span(row), worked_out(row), "row {row}");
            assert_eq!(open_span(row), worked_out(row), "row {row}, kept");
        }
    }
}
