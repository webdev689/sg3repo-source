//! Mission checks and squad positions on the same tiles, one-way crossings and danger costs as movement.
//! Run checks for each participating body after the relevant tiles load. Points are feet in metres, east, south, up.

use super::{Bounds, Cell, Flow, TileMap, Travel};
use alloc::collections::BTreeMap;
use alloc::vec::Vec;

/// Index into the supplied spawns or ordered objectives, or the final exit.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Endpoint {
    Spawn(usize),
    Objective(usize),
    Extraction,
}

/// Every failure identifies its input, so a generator can repair the offending point or passage.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Issue {
    NoSpawns,
    /// Off the loaded walkable surface for this body, including a point on the wrong storey.
    Unplaced(Endpoint),
    /// A travel exclusion covers this point or the centre of its cell.
    Blocked(Endpoint),
    /// Both ends stand on the floor but there is no route in this direction.
    NoRoute {
        from: Endpoint,
        to: Endpoint,
    },
}

/// A point must be safe at its precise feet and where the field would send it. A thin exclusion may cover just one.
fn landing(map: &TileMap, travel: &Travel, point: [f64; 3]) -> Option<(Cell, u16)> {
    let cell = map.cell(point)?;
    let cost = travel.multiplier(point);
    let centre = travel.multiplier(map.centre(cell)?);
    Some((cell, if cost == 0 || centre == 0 { 0 } else { cost.max(centre) }))
}

// Complete just enough of the shared search to price this leg, including when other legs settled it already.
fn distance(field: &mut Flow, map: &TileMap, cell: Cell) -> Option<u64> {
    loop {
        if let Some(cost) = field.cost(map, cell) {
            return Some(cost);
        }
        if field.advance(map, 256) == 0 {
            return None;
        }
    }
}

/// Check every spawn to the first objective, each objective to the next, then the last to extraction.
/// With no objectives every spawn must reach the exit. Invalid endpoints are reported once, never snapped to a
/// neighbouring cell or also blamed for broken legs. Use `check_stage` on each state when a goal changes the map.
#[must_use]
pub fn validate(
    map: &TileMap,
    travel: &Travel,
    spawns: &[[f64; 3]],
    objectives: &[[f64; 3]],
    extraction: [f64; 3],
) -> Vec<Issue> {
    let mut issues = Vec::new();
    if spawns.is_empty() {
        issues.push(Issue::NoSpawns);
    }
    let mut place = |endpoint, point| {
        match landing(map, travel, point) {
            Some((_, 0)) => issues.push(Issue::Blocked(endpoint)),
            Some((cell, _)) => return Some((endpoint, cell)),
            None => issues.push(Issue::Unplaced(endpoint)),
        }
        None
    };
    let mut origins: Vec<_> =
        spawns.iter().enumerate().filter_map(|(index, &point)| place(Endpoint::Spawn(index), point)).collect();
    let mut legs = BTreeMap::new();
    let goals = objectives.iter().enumerate().map(|(index, &point)| (Endpoint::Objective(index), point));
    for (to, point) in goals.chain([(Endpoint::Extraction, extraction)]) {
        let Some((_, goal)) = place(to, point) else {
            origins.clear();
            continue;
        };
        for (from, start) in origins.drain(..) {
            if start != goal {
                legs.entry(goal).or_insert_with(Vec::new).push((from, to, start));
            }
        }
        origins.push((to, goal));
    }
    // One reverse search per distinct destination. Only one field is resident even for a long mission.
    for (goal, approaches) in legs {
        let mut field = Flow::begin(map, goal, travel);
        for (from, to, start) in approaches {
            if field.as_mut().and_then(|flow| distance(flow, map, start)).is_none() {
                issues.push(Issue::NoRoute { from, to });
            }
        }
    }
    issues
}

/// Validate one stage against its actual door and terrain state. Its starts are spawns and its goal the exit.
#[must_use]
pub fn check_stage(map: &TileMap, travel: &Travel, starts: &[[f64; 3]], goal: [f64; 3]) -> Vec<Issue> {
    validate(map, travel, starts, &[], goal)
}

/// Eight bearings clockwise from north. Bit zero is north, bit two east, bit four south and bit six west.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Spot {
    pub point: [f64; 3],
    /// A nearby obstruction along the bearing.
    pub cover: u8,
    /// A clear line all the way to the survey distance.
    pub lanes: u8,
}

/// Sample every nth cell on both axes. Distances are metres, with 0 < cover < lane.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Probe {
    pub every: usize,
    pub cover: f64,
    pub lane: f64,
}

const DIAGONAL: f64 = core::f64::consts::FRAC_1_SQRT_2;
const COMPASS: [[f64; 2]; 8] = [
    [0., -1.],
    [DIAGONAL, -DIAGONAL],
    [1., 0.],
    [DIAGONAL, DIAGONAL],
    [0., 1.],
    [-DIAGONAL, DIAGONAL],
    [-1., 0.],
    [-DIAGONAL, -DIAGONAL],
];

fn sample(map: &TileMap, point: [f64; 3], probe: Probe, visible: &mut impl FnMut([f64; 3], [f64; 3]) -> bool) -> Spot {
    let mut spot = Spot { point, cover: 0, lanes: 0 };
    for (i, [dx, dy]) in COMPASS.into_iter().enumerate() {
        let mut ray = |length: f64| {
            let end = [point[0] + dx * length, point[1] + dy * length, point[2]];
            map.column([end[0], end[1]]).map(|_| visible(point, end))
        };
        match ray(probe.cover) {
            Some(false) => spot.cover |= 1 << i,
            Some(true) if ray(probe.lane) == Some(true) => spot.lanes |= 1 << i,
            _ => {}
        }
    }
    spot
}

/// Survey loaded walkable cells whose centres fall inside the half-open rectangle, on every storey. Spacing
/// aligns to the map origin so overlapping surveys agree. An invalid rectangle or probe gives no spots.
/// The caller casts horizontal lines from feet to feet, adding the appropriate eye height at both ends.
/// A ray ending outside the map supplies no evidence of cover or a lane. Survey again when sight changes.
#[must_use]
pub fn survey(
    map: &TileMap,
    bounds: Bounds,
    probe: Probe,
    mut visible: impl FnMut([f64; 3], [f64; 3]) -> bool,
) -> Vec<Spot> {
    let mut spots = Vec::new();
    if probe.every == 0
        || !(0. < probe.cover && probe.cover < probe.lane && probe.lane.is_finite())
        || ![bounds.min_x, bounds.min_y, bounds.max_x, bounds.max_y].into_iter().all(f64::is_finite)
        || bounds.min_x >= bounds.max_x
        || bounds.min_y >= bounds.max_y
    {
        return spots;
    }
    let world = map.bounds();
    let size = map.agent().cell_size;
    let axis = |min: f64, max: f64, origin: f64, count: usize| {
        let first = (libm::floor((min - origin) / size) as usize).min(count);
        let end = (libm::ceil((max - origin) / size) as usize).min(count);
        first..end
    };
    let columns = axis(bounds.min_x, bounds.max_x, world.min_x, map.width());
    let rows = axis(bounds.min_y, bounds.max_y, world.min_y, map.height());
    let side = map.side();
    let clip = |range: &core::ops::Range<usize>, offset: usize| {
        let first = range.start.max(offset).checked_next_multiple_of(probe.every).unwrap_or(range.end);
        (first..range.end.min(offset + side)).step_by(probe.every)
    };
    // Skip unloaded tiles as a unit, preserving row order across tile sizes for equally good posts.
    let mut loaded = Vec::new();
    for row in rows.start / side..rows.end.div_ceil(side) {
        let top = row * side;
        let ys = clip(&rows, top);
        if ys.len() == 0 {
            continue;
        }
        loaded.clear();
        for column in columns.start / side..columns.end.div_ceil(side) {
            let left = column * side;
            if map.tile(map.tile_at(left, top)).is_some_and(|tile| !tile.is_empty()) {
                loaded.push(clip(&columns, left));
            }
        }
        if loaded.is_empty() {
            continue;
        }
        for y in ys {
            for x in loaded.iter().cloned().flatten() {
                for layer in 0..map.layers(x, y) {
                    let Some(point) = map.centre(Cell { x, y, layer }) else { continue };
                    if (bounds.min_x..bounds.max_x).contains(&point[0])
                        && (bounds.min_y..bounds.max_y).contains(&point[1])
                    {
                        spots.push(sample(map, point, probe, &mut visible));
                    }
                }
            }
        }
    }
    spots
}

/// A firing order needs sight of the threat. Hiding needs sight broken. The flank is relative to the direction
/// from origin to threat, in a 90 degree sector centred on the chosen side of the threat.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tactic {
    Hide,
    Fire,
    FlankLeft,
    FlankRight,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Order {
    pub origin: [f64; 3],
    pub threat: [f64; 3],
    pub tactic: Tactic,
    /// Minimum lateral distance to squadmates on this floor, metres. Always at least two body radii.
    pub spacing: f64,
}

/// A scored destination and its route, in travel order. The score prefers safer ground, then useful cover and
/// lanes, then the lower travel cost. Equal choices keep the first spot in the caller's order.
#[derive(Clone, Debug, PartialEq)]
pub struct Position {
    pub spot: Spot,
    pub path: Vec<Cell>,
    /// Weighted travel cost in millimetres.
    pub cost: u64,
    /// Cover towards the threat when hiding, or one bearing to either side when firing.
    pub covered: bool,
    /// A long open lane in the threat's direction at the time of the survey.
    pub lane: bool,
}

impl Order {
    fn accepts(self, point: [f64; 3]) -> bool {
        let east = self.threat[0] - self.origin[0];
        let south = self.threat[1] - self.origin[1];
        let dx = point[0] - self.threat[0];
        let dy = point[1] - self.threat[1];
        let side = east * dy - south * dx;
        let along = (east * dx + south * dy).abs();
        match self.tactic {
            Tactic::FlankLeft => side < 0.0 && -side >= along,
            Tactic::FlankRight => side > 0.0 && side >= along,
            Tactic::Fire | Tactic::Hide => true,
        }
    }

    // Select the survey direction with the greatest projection onto the threat's bearing.
    fn bearings(self, spot: &Spot) -> (bool, bool) {
        let east = self.threat[0] - spot.point[0];
        let south = self.threat[1] - spot.point[1];
        let mut bit = 0_u8;
        let mut best = 0.;
        for (i, [dx, dy]) in COMPASS.into_iter().enumerate() {
            let projection = east * dx + south * dy;
            if projection > best {
                bit = 1 << i;
                best = projection;
            }
        }
        let shelter = if self.tactic == Tactic::Hide { bit } else { bit.rotate_left(1) | bit.rotate_right(1) };
        (spot.cover & shelter != 0, spot.lanes & bit != 0)
    }
}

/// Choose among [`survey`] results or other spots using one outward search. Pass the game's current
/// sight test (spot feet, threat feet) so a sampled bearing cannot grant a shot through a new obstruction. Reserve
/// each winner's point for the next squadmate. An impossible order never silently relaxes sight or separation.
#[must_use]
pub fn position<'a>(
    map: &TileMap,
    travel: &Travel,
    order: Order,
    reserved: &[[f64; 3]],
    candidates: impl IntoIterator<Item = &'a Spot>,
    mut visible: impl FnMut([f64; 3], [f64; 3]) -> bool,
) -> Option<Position> {
    let (start, risk) = landing(map, travel, order.origin)?;
    if risk == 0 || !order.spacing.is_finite() || order.spacing < 0.0 || !order.threat.iter().all(|n| n.is_finite()) {
        return None;
    }
    let mut field = Flow::start(map, start, travel, true)?;
    let diameter = 2.0 * map.agent().radius;
    let spacing = libm::fmax(order.spacing, diameter);
    let hide = order.tactic == Tactic::Hide;
    let mut best = None;
    for spot in candidates {
        let point = spot.point;
        let Some((cell, danger)) = landing(map, travel, point) else { continue };
        let clear = |other: [f64; 3], gap: f64| {
            (point[2] - other[2]).abs() >= map.agent().height
                || libm::hypot(point[0] - other[0], point[1] - other[1]) >= gap
        };
        if danger == 0
            || !order.accepts(point)
            || !clear(order.threat, diameter)
            || !reserved.iter().all(|&other| clear(other, spacing))
        {
            continue;
        }
        let Some(cost) = distance(&mut field, map, cell) else { continue };
        let (covered, lane) = order.bearings(spot);
        let score = (danger, !covered, !hide && !lane, cost);
        if best.as_ref().is_none_or(|(prior, _, _, _, _)| score < *prior) && visible(point, order.threat) != hide {
            best = Some((score, cell, *spot, covered, lane));
        }
    }
    let ((_, _, _, cost), cell, spot, covered, lane) = best?;
    Some(Position { spot, path: field.path(map, cell)?, cost, covered, lane })
}
