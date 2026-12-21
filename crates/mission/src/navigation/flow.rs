//! A shared destination field on the compact spans of the baked tiles. One Dijkstra search steers a whole group,
//! including across tile boundaries. A team can also flood outwards to price several tactical destinations.
//! Traversal costs are positive millimetres. Equal distances break by cell rather than heap or insertion order.

use super::{Bounds, Cell, TileMap};
use alloc::{collections::BinaryHeap, sync::Arc, vec, vec::Vec};
use core::cmp::Reverse;

type Point = [f64; 3];

#[derive(Clone, Copy, Debug, PartialEq)]
struct Zone {
    bounds: Bounds,
    low: f64,
    high: f64,
    factor: u16,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Travel {
    zones: Vec<Zone>,
    links: Vec<Crossing>,
}

impl Travel {
    /// A temporary area on the chosen floors, sampled at cell centres. Zero closes a cell, one is normal ground.
    /// Where areas overlap a closure wins, otherwise the highest cost wins, independently of insertion order.
    pub fn zone(&mut self, bounds: Bounds, lower: f64, upper: f64, multiplier: u16) -> bool {
        if !(bounds.min_x <= bounds.max_x && bounds.min_y <= bounds.max_y && lower <= upper) {
            return false;
        }
        self.zones.push(Zone { bounds, low: lower, high: upper, factor: multiplier });
        true
    }

    #[must_use]
    pub fn multiplier(&self, [x, y, z]: Point) -> u16 {
        let mut cost = 1;
        for &Zone { bounds, low, high, factor } in &self.zones {
            if (bounds.min_x..=bounds.max_x).contains(&x)
                && (bounds.min_y..=bounds.max_y).contains(&y)
                && (low..=high).contains(&z)
            {
                if factor == 0 {
                    return 0;
                }
                cost = cost.max(factor);
            }
        }
        cost
    }

    /// A directed crossing the caller has checked against its own movement rules, priced in metres walked.
    pub fn connect(&mut self, from: Point, to: Point, cost: f64) -> bool {
        if !(cost > 0. && cost * 1000. < f64::from(u32::MAX) - 0.5 && from.into_iter().chain(to).all(f64::is_finite)) {
            return false;
        }
        self.links.push(Crossing { from, to, cost: millimetres(cost) });
        true
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Crossing {
    from: Point,
    to: Point,
    cost: u32,
}

fn millimetres(metres: f64) -> u32 {
    (libm::round(metres * 1000.) as u32).max(1)
}

// The previous edge points back to the search root. Entries 0..8 are compass directions; the rest index crossings.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
struct Mark {
    cost: u64,
    back: u32,
}

const SETTLED: u32 = 1 << 31;
const UNSEEN: Mark = Mark { cost: u64::MAX, back: 0 };

#[derive(Clone, Debug, Default)]
struct Frontier(BinaryHeap<Reverse<(u64, Cell)>>);

impl PartialEq for Frontier {
    fn eq(&self, other: &Self) -> bool {
        self.0.as_slice() == other.0.as_slice()
    }
}

/// A snapshot of one traversal policy and one tile revision. A field from another map, or from before a rebuild,
/// cannot give directions. Only settled cells can steer a body while a search is still in progress.
#[derive(Clone, Debug, PartialEq)]
pub struct Flow {
    stamp: Arc<()>,
    epoch: u64,
    root: Cell,
    outward: bool,
    marks: Vec<Vec<Mark>>,
    frontier: Frontier,
    travel: Travel,
    crossings: Vec<(Cell, Cell, u32)>,
    lengths: [u32; 2],
}

impl Flow {
    /// All cells from which the goal can be reached. Follow `next` to the goal.
    #[must_use]
    pub fn to(map: &TileMap, goal: Cell, travel: &Travel) -> Option<Self> {
        let mut search = Self::begin(map, goal, travel)?;
        search.advance(map, usize::MAX);
        Some(search)
    }

    /// All destinations reachable from a starting cell. A directed crossing can work in just one of the two fields.
    #[must_use]
    pub fn from(map: &TileMap, start: Cell, travel: &Travel) -> Option<Self> {
        let mut search = Self::start(map, start, travel, true)?;
        search.advance(map, usize::MAX);
        Some(search)
    }

    /// Start a destination flood for a fixed amount of work per simulation tick.
    #[must_use]
    pub fn begin(map: &TileMap, goal: Cell, travel: &Travel) -> Option<Self> {
        Self::start(map, goal, travel, false)
    }

    /// A pursuit can end at any reachable contact point on the target's perimeter.
    pub(crate) fn begin_many(map: &TileMap, goals: &[Cell], travel: &Travel) -> Option<Self> {
        let (&root, others) = goals.split_first()?;
        let mut search = Self::begin(map, root, travel)?;
        for &goal in others {
            if travel.multiplier(map.centre(goal)?) == 0 {
                return None;
            }
            search.offer(map, goal, 0, 0);
        }
        Some(search)
    }

    pub(super) fn start(map: &TileMap, root: Cell, travel: &Travel, outward: bool) -> Option<Self> {
        if travel.multiplier(map.centre(root)?) == 0 {
            return None;
        }
        let mut crossings = Vec::new();
        for &link in &travel.links {
            let Crossing { from, to, cost } = link;
            if travel.multiplier(from) != 0
                && travel.multiplier(to) != 0
                && let (Some(a), Some(b)) = (map.cell(from), map.cell(to))
            {
                crossings.push(if outward { (a, b, cost) } else { (b, a, cost) });
            }
        }
        crossings.sort_unstable();
        let size = map.agent().cell_size;
        let mut search = Self {
            stamp: Arc::clone(map.stamp()),
            epoch: map.epoch(),
            root,
            outward,
            marks: vec![Vec::new(); map.len()],
            frontier: Frontier::default(),
            travel: travel.clone(),
            crossings,
            lengths: [millimetres(size), millimetres(size * core::f64::consts::SQRT_2)],
        };
        search.offer(map, root, 0, 0);
        Some(search)
    }

    #[must_use]
    pub fn current(&self, map: &TileMap) -> bool {
        Arc::ptr_eq(&self.stamp, map.stamp())
    }

    /// Current, and begun on every tile the map now holds, so a cell it never reached truly has no route.
    #[must_use]
    pub fn whole(&self, map: &TileMap) -> bool {
        self.current(map) && self.epoch == map.epoch()
    }

    #[must_use]
    pub const fn root(&self) -> Cell {
        self.root
    }

    #[must_use]
    pub fn complete(&self) -> bool {
        self.frontier.0.is_empty()
    }

    fn offer(&mut self, map: &TileMap, cell: Cell, cost: u64, back: u32) {
        let Some((tile, index)) = map.slot(cell) else { return };
        if self.marks[tile].is_empty() {
            self.marks[tile].resize(map.tile(tile).map_or(0, super::Tile::len), UNSEEN);
        }
        let entry = &mut self.marks[tile][index];
        if cost < entry.cost {
            *entry = Mark { cost, back };
            self.frontier.0.push(Reverse((cost, cell)));
        }
    }

    fn factor(&self, map: &TileMap, cell: Cell) -> u16 {
        if self.travel.zones.is_empty() {
            return 1;
        }
        map.centre(cell).map_or(0, |pos| self.travel.multiplier(pos))
    }

    fn extend(&mut self, map: &TileMap, next: Cell, cost: u64, length: u32, back: u32, here: u16) {
        let there = self.factor(map, next);
        if there != 0 {
            // Reverse search charges for entering the cell nearer the goal, exactly as a forward search would.
            let factor = u64::from(if self.outward { there } else { here });
            let cost = cost.saturating_add(u64::from(length) * factor);
            self.offer(map, next, cost, back);
        }
    }

    /// Expand at most `budget` heap entries (including superseded ones). No timing or thread order in the result.
    pub fn advance(&mut self, map: &TileMap, budget: usize) -> usize {
        if !self.current(map) {
            return 0;
        }
        for count in 0..budget {
            let Some(Reverse((cost, cell))) = self.frontier.0.pop() else { return count };
            let Some((tile, index)) = map.slot(cell) else { continue };
            let mark = &mut self.marks[tile][index];
            if cost != mark.cost {
                continue;
            }
            mark.back |= SETTLED;
            let factor = self.factor(map, cell);
            let mut sides = [None; 4];
            let mut corners = [false; 4];
            for (dir, side) in sides.iter_mut().enumerate() {
                if let Some((next, diagonal)) = map.step(cell, dir)
                    && self.factor(map, next) != 0
                {
                    *side = Some(next);
                    corners[dir] = diagonal;
                    self.extend(map, next, cost, self.lengths[0], (dir as u32 + 2) % 4, factor);
                }
            }
            // Both ways around a diagonal must exist and arrive on the very same floor.
            for dir in 0..4 {
                let turn = (dir + 1) % 4;
                if corners[dir]
                    && let (Some(a), Some(b)) = (sides[dir], sides[turn])
                    && let Some(next) = map.neighbour(a, turn)
                    && map.neighbour(b, dir) == Some(next)
                {
                    self.extend(map, next, cost, self.lengths[1], 4 + (dir as u32 + 2) % 4, factor);
                }
            }
            let first = self.crossings.partition_point(|&(origin, ..)| origin < cell);
            for link in first..self.crossings.len() {
                let (origin, next, length) = self.crossings[link];
                if origin != cell {
                    break;
                }
                self.extend(map, next, cost, length, 8 + link as u32, factor);
            }
        }
        budget
    }

    fn settled(&self, map: &TileMap, cell: Cell) -> Option<Mark> {
        if !self.current(map) {
            return None;
        }
        let (tile, index) = map.slot(cell)?;
        self.marks[tile].get(index).copied().filter(|mark| mark.back & SETTLED != 0)
    }

    /// The final weighted distance in millimetres, absent for a stale, unreachable or unfinished cell.
    #[must_use]
    pub fn cost(&self, map: &TileMap, cell: Cell) -> Option<u64> {
        Some(self.settled(map, cell)?.cost)
    }

    /// Next step towards the root. For a forward flood this walks backwards through the route.
    #[must_use]
    pub fn next(&self, map: &TileMap, cell: Cell) -> Option<Cell> {
        let mark = self.settled(map, cell)?;
        if mark.cost == 0 {
            return None;
        }
        let edge = (mark.back & !SETTLED) as usize;
        match edge {
            0..4 => map.neighbour(cell, edge),
            4..8 => map.neighbour(map.neighbour(cell, edge - 4)?, (edge + 1) % 4),
            _ => Some(self.crossings.get(edge - 8)?.0),
        }
    }

    /// In travel order, including both endpoints and both sides of each special crossing.
    #[must_use]
    pub fn path(&self, map: &TileMap, mut cell: Cell) -> Option<Vec<Cell>> {
        let mut path = vec![cell];
        while self.cost(map, cell)? != 0 {
            cell = self.next(map, cell)?;
            path.push(cell);
        }
        if self.outward {
            path.reverse();
        }
        Some(path)
    }
}

#[cfg(test)]
mod goal_tests;
