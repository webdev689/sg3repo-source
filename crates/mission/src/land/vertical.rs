//! A way through a stairwell, in either direction. The outdoor chart ends at the foot of the first flight.
//! On each floor the landings and both possible return aisles form a small visibility graph. Every edge must
//! have a continuous walking surface and standing room on this floor, even after a building takes a hit.

#[path = "gallery.rs"]
mod gallery;
use super::{BODY, Land, STEP};
use crate::destruction::field::Part;
use crate::foes::navigation::RADIUS;
use crate::maths::{hypot, int32, max, min, mix, nearest_first, round};
use alloc::collections::{BTreeMap, VecDeque};
use alloc::vec::Vec;
use core::iter::successors;

type Point = [f64; 3];
type Place = [f64; 2];
type Cell = [i32; 2];

/// Distance beyond the last step at which it is safe to turn, and the most a landing can be out of level.
const END: f64 = 0.75;
const LEVEL: f64 = 0.24;
/// Furthest a building's floor can extend from its stairwell.
const ROOM: f64 = 56.;
/// An autonomous destination has no shared chart to a soldier.
const PATROL: u32 = u32::MAX - 1;

fn place([x, _, z]: Point) -> Place {
    [x, z]
}

fn gap(a: Place, b: Place) -> f64 {
    hypot(&[a[0] - b[0], a[1] - b[1]])
}

#[derive(Clone, Copy)]
struct Flight {
    low: Point,
    high: Point,
    width: f64,
}

impl Flight {
    fn axis(self) -> (Place, f64) {
        let length = gap(place(self.low), place(self.high));
        ([(self.high[0] - self.low[0]) / length, (self.high[2] - self.low[2]) / length], length)
    }

    fn landing(self, high: bool, aside: f64) -> Place {
        let ([dx, dz], _) = self.axis();
        let ([x, z], out) = if high { (place(self.high), END) } else { (place(self.low), -END) };
        [x + dx * out - dz * aside, z + dz * out + dx * aside]
    }

    /// Turn into the room at the depth of a fixture, even behind a row of furniture.
    fn aisle(self, [x, z]: Place, aside: f64) -> Place {
        let ([dx, dz], _) = self.axis();
        let [a, b] = self.landing(false, aside);
        let along = (x - a) * dx + (z - b) * dz;
        [a + along * dx, b + along * dz]
    }

    fn on(self, [x, feet, z]: Point) -> bool {
        let ([dx, dz], length) = self.axis();
        let (x, z) = (x - self.low[0], z - self.low[2]);
        let along = (x * dx + z * dz) / length;
        (0. ..=1.).contains(&along)
            && (x * dz - z * dx).abs() < self.width * 0.5
            && (feet - mix(self.low[1], self.high[1], along)).abs() <= LEVEL
    }

    fn same(self, other: Self) -> bool {
        gap(place(self.low), place(other.low)) < 0.5
    }

    /// In a straight stairwell all flights share a footprint. Only edges on this floor may link the two ends.
    fn across(self, land: &Land, from: Point, to: Place, pad: f64) -> Option<Place> {
        const LANDINGS: usize = 11;
        const COUNT: usize = LANDINGS + 6;
        let here = place(from);
        let open = |a, b| land.level(a, b, from[1], pad);
        if open(here, to) {
            return Some(to);
        }
        let side = self.width * 0.5 + 1.1;
        let mut nodes = [to; COUNT];
        nodes[..LANDINGS].copy_from_slice(&[
            to,
            self.landing(false, 0.),
            self.landing(true, 0.),
            self.landing(false, side),
            self.landing(true, side),
            self.landing(false, -side),
            self.landing(true, -side),
            self.aisle(here, side),
            self.aisle(here, -side),
            self.aisle(to, side),
            self.aisle(to, -side),
        ]);
        let count = if let Some(turns) = self.gallery(land) {
            for (pair, route) in nodes[LANDINGS..].chunks_exact_mut(2).zip(turns) {
                pair.copy_from_slice(&route);
            }
            COUNT
        } else {
            LANDINGS
        };
        // Work back from the destination. The first visible settled node supplies a reachable next step.
        let mut done = [false; COUNT];
        let mut cost = [f64::INFINITY; COUNT];
        cost[0] = 0.;
        let mut best = (f64::INFINITY, None);
        while let Some(i) = (0..count).filter(|&i| !done[i]).min_by(|&i, &j| cost[i].total_cmp(&cost[j])) {
            if cost[i] >= best.0 {
                break;
            }
            done[i] = true;
            let distance = gap(here, nodes[i]);
            let total = cost[i] + distance;
            if i != 0 && distance > 0.1 && total < best.0 && open(here, nodes[i]) {
                best = (total, Some(nodes[i]));
            }
            for j in 1..count {
                let next = cost[i] + gap(nodes[i], nodes[j]);
                if !done[j] && next < cost[j] && next < best.0 && open(nodes[i], nodes[j]) {
                    cost[j] = next;
                }
            }
        }
        best.1
    }
}

impl Land {
    fn flights(&self) -> impl Iterator<Item = Flight> + '_ {
        self.stairs().map(|(low, high, width)| Flight { low, high, width })
    }

    /// A jump or a low curb does not send a crowd up the nearest staircase.
    pub(crate) fn upstairs(&self, [x, y, z]: Point) -> bool {
        y > self.height(x, z) + STEP && self.stairs().next().is_some()
    }

    /// Whether somebody who walks can step from one place to another. They do not walk off a floor above the ground,
    /// nor up over the side of a flight: that is climbed from its foot, by a guide.
    pub(crate) fn steps(&self, from: Point, [x, y, z]: Point) -> bool {
        let ground = self.height(x, z) + STEP;
        if y <= ground {
            return from[1] <= ground || from[1] - y <= STEP;
        }
        let lifts = |part: Part| part.flight() && part.support(x, z, RADIUS) >= y - 1e-6;
        from[1] - y <= STEP && (self.upstairs(from) || !self.field.band(x, z, RADIUS, f64::NEG_INFINITY, y).any(lifts))
    }

    fn stairwell(&self, at: Point) -> Option<Flight> {
        let high = self.upstairs(at);
        if !high && at[1] <= self.height(at[0], at[2]) + 1e-6 {
            return None;
        }
        let mut best = (ROOM, None);
        let mut unseen = Vec::new();
        for (low, top, width, same_house) in self.field.stairs_for(at) {
            let flight = Flight { low, high: top, width };
            if at[1] + LEVEL < flight.low[1] || at[1] - LEVEL > flight.high[1] {
                continue;
            }
            let mid = [(flight.low[0] + flight.high[0]) * 0.5, (flight.low[2] + flight.high[2]) * 0.5];
            let far = gap(mid, place(at));
            if far > best.0 {
                continue;
            }
            if flight.on(at) {
                return Some(flight);
            }
            if high && far < best.0 && (at[1] - flight.high[1]).abs() <= LEVEL {
                // Fixed decks have no building ID. At least one end of the unobstructed return aisle or a
                // landing must be connected by actual floor, not through the wall of the next lot.
                let side = width * 0.5 + 1.1;
                let serves = |offset| {
                    let turn = flight.aisle(place(at), offset);
                    [true, false].into_iter().any(|end| self.level(place(at), flight.landing(end, offset), at[1], 0.04))
                        || (offset != 0.
                            && self.level(place(at), turn, at[1], 0.04)
                            && self.level(turn, flight.landing(true, offset), at[1], 0.04))
                };
                if same_house || [0., side, -side].into_iter().any(serves) || flight.serves_gallery(self, at) {
                    best = (far, Some(flight));
                } else {
                    unseen.push((far, flight));
                }
            }
        }
        // What stands on the deck may hide them all.
        best.1.or_else(|| {
            let mut order: Vec<(f64, usize)> = unseen.iter().enumerate().map(|(i, &(far, _))| (far, i)).collect();
            nearest_first(&mut order);
            order.into_iter().map(|(_, i)| unseen[i].1).find(|&flight| self.runs_on(flight, at))
        })
    }

    /// Whether the floor goes on from the top of a flight to the slab under somebody's feet, straight or by an aisle.
    fn runs_on(&self, stairs: Flight, [x, feet, z]: Point) -> bool {
        let floors = |a: Place, b: Place| {
            let steps = max(1., libm::ceil(gap(a, b) / 0.24)) as usize;
            (0..=steps).all(|step| {
                let t = step as f64 / steps as f64;
                (self.floor_at(mix(a[0], b[0], t), mix(a[1], b[1], t), feet, 0.04) - feet).abs() <= LEVEL
            })
        };
        let side = stairs.width * 0.5 + 1.1;
        let turns = [0., side, -side].map(|offset| stairs.landing(true, offset));
        let slabs = self.field.band(x, z, RADIUS, feet - LEVEL, feet);
        slabs
            .filter(|slab| !slab.flight() && (slab.top() - feet).abs() <= LEVEL)
            .any(|slab| turns.into_iter().any(|turn| floors(turns[0], turn) && floors(turn, slab.beside(turn))))
    }

    /// The arrival landing for this storey, or the foot of its stairwell on the ground floor.
    pub(crate) fn landing_at(&self, at: Point, upper: bool) -> Option<Point> {
        let stairs = self.stairwell(at)?;
        let [x, z] = stairs.landing(upper, 0.);
        let y = if upper { stairs.high[1] } else { self.height(x, z) };
        let floor = self.floor_at(x, z, y, RADIUS);
        ((floor - y).abs() <= STEP && self.clear_at(x, z, floor, RADIUS)).then_some([x, floor, z])
    }

    /// A soldier on a counter still belongs to the floor holding it. Aim at a clear edge on that
    /// deck so a pursuer can walk up to the lip and use its usual climb. Do not attach a canopy
    /// to a stairwell across the road, or a floating remnant to a deck that no longer exists.
    fn beside_fixture(&self, [x, feet, z]: Point, from: Place, pad: f64) -> Option<(Point, Flight)> {
        if feet <= self.height(x, z) + STEP {
            return None;
        }
        let fixture = self.field.band(x, z, 0., feet - 0.01, feet).find(|part| {
            let rise = feet - part.base();
            !part.flight()
                && !part.gate()
                && (part.top() - feet).abs() < 0.01
                && rise > STEP
                && rise <= crate::traversal::grip::RISE
        })?;
        let deck = fixture.base();
        if deck <= self.height(x, z) + STEP || (self.floor_at(x, z, deck, 0.) - deck).abs() > 0.04 {
            return None;
        }
        let (bounds, [cx, cz], [cos, sin]) = fixture.face();
        let local_x = (x - cx) * cos - (z - cz) * sin;
        let local_z = (z - cz) * cos + (x - cx) * sin;
        let a = bounds.wx + pad + 0.1;
        let b = bounds.wz + pad + 0.1;
        let mut best = None;
        let mut distance = f64::INFINITY;
        for [dx, dz] in [[a, local_z], [-a, local_z], [local_x, b], [local_x, -b]] {
            let at = [cx + dx * cos + dz * sin, deck, cz + dz * cos - dx * sin];
            let far = gap(from, place(at));
            if far < distance
                && (self.floor_at(at[0], at[2], deck, pad) - deck).abs() < 0.04
                && self.clear_at(at[0], at[2], deck, pad)
                && let Some(stairs) = self.stairwell(at)
            {
                best = Some((at, stairs));
                distance = far;
            }
        }
        best
    }

    /// The floor under somebody's middle, or the one whose lip they stand on where that is too far down to climb from.
    fn stood_on(&self, [x, feet, z]: Point) -> Point {
        let middle = self.floor_at(x, z, feet, 0.);
        let over = feet - middle > crate::traversal::grip::RISE;
        [x, if over { self.floor_at(x, z, feet, RADIUS) } else { middle }, z]
    }

    /// The place on an upper floor from where whoever stands there is got to, and the stairs that lead up to it.
    fn served(&self, [x, feet, z]: Point) -> Option<(Point, Flight)> {
        if !self.upstairs([x, feet, z]) {
            return None;
        }
        let here = self.stood_on([x, feet, z]);
        let floor = self.stairwell(here).map(|stairs| (here, stairs));
        floor.or_else(|| self.beside_fixture(here, [x, z], RADIUS))
    }

    /// Ground destination for the shared field of routes to this pad.
    pub(crate) fn entrance(&self, at: Point) -> Place {
        self.served(at).map_or_else(|| place(at), |(_, stairs)| stairs.landing(false, 0.))
    }

    /// Whether stairs lead to where somebody stands, as none do to the top of a crate.
    pub(crate) fn by_stairs(&self, at: Point) -> bool {
        self.served(at).is_some()
    }

    /// How high the floor is that somebody belongs to, whatever they are up on there: one that stairs lead to, or the
    /// ground.
    pub(crate) fn storey(&self, at: Point) -> f64 {
        let ground = self.floor_by(at[0], at[2], at[1]);
        if at[1] <= ground + STEP { at[1] } else { self.served(at).map_or(ground, |(floor, _)| floor[1]) }
    }

    /// The same, where the roof they are up on is a floor of its own, though no stairs lead to it: whatever is flat and
    /// held up with room for a body under it, as the page finds one (`deckContact.ts`).
    pub(crate) fn roof(&self, at: Point) -> f64 {
        let storey = self.storey(at);
        let held = self.field.band(at[0], at[2], RADIUS, storey, at[1]).filter(|part| {
            let (size, ..) = part.face();
            let flat = part.top() - part.base() < min(BODY, min(size.wx, size.wz));
            flat && part.base() > storey + BODY && part.top() <= at[1] + STEP
        });
        held.map(Part::top).fold(storey, max)
    }

    fn level(&self, a: Place, b: Place, feet: f64, pad: f64) -> bool {
        let n = max(1., libm::ceil(gap(a, b) / 0.24)) as usize;
        for step in 0..=n {
            let t = step as f64 / n as f64;
            let (x, z) = (mix(a[0], b[0], t), mix(a[1], b[1], t));
            let floor = self.floor_at(x, z, feet, pad);
            if (floor - feet).abs() > LEVEL || !self.clear_at(x, z, floor, pad) {
                return false;
            }
        }
        // A shoulder can graze the last centimetres of a stair cheek between two support samples.
        // Sweep the entire leg so that a rejected footfall cannot keep selecting that same shortcut.
        self.field.clear(a, b, pad, BODY - STEP, |_| feet + STEP)
    }

    /// The way over this floor itself, where neither a landing nor an aisle of its stairs sees past what stands on it:
    /// the furthest of its first half-metre steps that a body can walk to straight. Its rooms are too small for the
    /// samples of the ground outside. It keeps off the flights and the edge over them, which lead elsewhere.
    fn around(&self, stairs: Flight, from: Point, to: Place, pad: f64) -> Option<Place> {
        const PACE: f64 = 0.5;
        // How many of its steps are tried for a straight walk, and how many places are looked at before it gives up.
        const AHEAD: usize = 32;
        const LOOKS: usize = 4000;
        let here = place(from);
        let well: Vec<Flight> = self.flights().filter(|flight| stairs.same(*flight)).collect();
        let open = |a: Place, b: Place| {
            let steps = max(1., libm::ceil(gap(a, b) / 0.24)) as usize;
            let off = |step| {
                let t = step as f64 / steps as f64;
                let (x, z) = (mix(a[0], b[0], t), mix(a[1], b[1], t));
                let under = (self.floor_at(x, z, from[1], 0.) - from[1]).abs();
                under > LEVEL || under > 0.02 && well.iter().any(|flight| flight.on([x, from[1], z]))
            };
            self.level(a, b, from[1], pad) && !(1..=steps).any(off)
        };
        let at = |[east, south]: Cell| [here[0] + f64::from(east) * PACE, here[1] + f64::from(south) * PACE];
        let end = [0, 1].map(|axis| int32(round((to[axis] - here[axis]) / PACE)));
        let left = |[east, south]: Cell| [end[0] - east, end[1] - south].map(i32::abs);
        // How many steps it is to each place, and the one before it. A step that leads nearer is taken up first, so the
        // first way to arrive is the shortest, and of two such the one along which more is left, so it goes aslant.
        let mut seen = BTreeMap::from([([0; 2], (0, [0; 2]))]);
        let mut queue = VecDeque::from([(0, [0; 2])]);
        for _ in 0..LOOKS {
            let (steps, cell) = queue.pop_front()?;
            if seen[&cell].0 < steps {
                continue;
            }
            let stands = at(cell);
            if gap(stands, to) < PACE * 1.5 && open(stands, to) {
                let back = successors(Some(cell), |cell| Some(seen[cell].1)).take(steps);
                let way: Vec<Place> = back.map(at).collect();
                return way[steps.saturating_sub(AHEAD)..].iter().copied().find(|&point| open(here, point));
            }
            let [east, south] = left(cell);
            let mut beside = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            if east > south {
                beside.rotate_left(2);
            }
            for [dx, dz] in beside {
                let next = [cell[0] + dx, cell[1] + dz];
                if seen.get(&next).is_none_or(|&(old, _)| steps + 1 < old) && open(stands, at(next)) {
                    seen.insert(next, (steps + 1, cell));
                    if left(next).iter().sum::<i32>() < east + south {
                        queue.push_front((steps + 1, next));
                    } else {
                        queue.push_back((steps + 1, next));
                    }
                }
            }
        }
        None
    }

    /// A patrol has no soldier's chart. Solve only a blocked approach, in the local neighbourhood.
    fn approach(&self, here: Place, to: Place, pad: f64, slot: u32) -> Option<Place> {
        if slot != PATROL {
            return None;
        }
        if self.straight(here, to, pad) {
            return Some(to);
        }
        self.patrol_corner(here, to)
    }

    /// Check the street leg with the same local route the scout will use after descending.
    pub(crate) fn patrol_exit(&self, from: Point, street: Place) -> bool {
        gap(place(from), street) > 1.8 && self.approach(place(from), street, RADIUS, PATROL).is_some()
    }

    /// The next corner or landing. None leaves the existing ground and ledge navigation in charge.
    fn landing(&self, from: Point, mut to: Point, pad: f64, slot: u32) -> Option<Place> {
        to = self.stood_on(to);
        let here = place(from);
        let start = self.stairwell(from);
        // A pursuer on top of furniture needs its normal ledge movement until it steps back onto
        // a deck. Sending it to a ground entrance would stop it at the first drop over STEP.
        if slot != PATROL && start.is_none() && self.upstairs(from) {
            return None;
        }
        let mut end = self.stairwell(to);
        if end.is_none()
            && let Some((edge, flight)) = self.beside_fixture(to, here, pad)
        {
            if slot != PATROL && (edge[1] - from[1]).abs() <= LEVEL && gap(here, place(edge)) < 0.12 {
                return None;
            }
            to = edge;
            end = Some(flight);
        }
        let Some(stairs) = start.or(end) else {
            return self.approach(here, place(to), pad, slot);
        };
        let above = start.is_some();
        if above && end.is_none_or(|other| !stairs.same(other) && !stairs.paired(self, other)) {
            // Even when the destination is higher, leave this building by its own stairs first.
            to[1] = f64::NEG_INFINITY;
        }
        let up = to[1] > from[1];
        let on = stairs.on(from);
        if on && stairs.on(to) {
            return Some(place(to));
        }
        let across = |there| {
            stairs.across(self, from, there, pad).or_else(|| self.around(stairs, from, there, pad)).unwrap_or(here)
        };
        // Finish a flight before turning. At a shared landing, choose the one leaving in the right direction.
        let exit = if up { stairs.high } else { stairs.low };
        let reached = (to[1] - from[1]).abs() <= LEVEL && (from[1] - stairs.high[1]).abs() <= 0.02;
        if on && !reached && (exit[1] - from[1]).abs() > 0.02 {
            return Some(stairs.landing(up, 0.));
        }
        if (to[1] - from[1]).abs() <= LEVEL && above {
            return Some(across(place(to)));
        }
        let ground = self.height(stairs.low[0], stairs.low[2]);
        let level = if above { from[1] } else { ground };
        let flight = self.flights().find(|candidate| {
            let y = if up { candidate.low[1] } else { candidate.high[1] };
            (y - level).abs() <= STEP && stairs.same(*candidate)
        });
        let Some(flight) = flight else { return Some(here) };
        let entry = flight.landing(!up, 0.);
        let nose = if up { place(flight.low) } else { place(flight.high) };
        if gap(here, entry) + gap(here, nose) < END + 0.45 || flight.on(from) {
            return Some(flight.landing(up, 0.));
        }
        if above {
            return Some(across(entry));
        }
        let distance = gap(here, entry);
        if distance <= 12. && self.level(here, entry, from[1], pad) {
            return Some(entry);
        }
        if let Some(way) = self.way_to(slot, here).filter(|&next| gap(next, here) > 0.1 && distance > 2.) {
            return Some(way);
        }
        if distance <= 12.
            && let Some(corner) = stairs.across(self, from, entry, pad)
        {
            return Some(corner);
        }
        self.approach(here, entry, pad, slot)
    }
}

/// An actor keeps only its next corner. A change to the building invalidates it immediately.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Guide {
    corner: Place,
    goal: Point,
    until: f64,
    broken: usize,
    slot: u32,
    /// With no way on they stand, and with no stairs on their way they go by the ground's.
    waiting: bool,
    nowhere: bool,
}

impl Default for Guide {
    fn default() -> Self {
        Self::EMPTY
    }
}

impl Guide {
    pub(crate) const EMPTY: Self =
        Self { corner: [0.; 2], goal: [0.; 3], until: -1., broken: 0, slot: 0, waiting: false, nowhere: false };

    pub(crate) fn patrol(
        &mut self,
        land: &Land,
        from: Point,
        to: Point,
        pad: f64,
        step: f64,
        now: f64,
    ) -> Option<Point> {
        self.walk(land, from, to, PATROL, pad, step, now)
    }

    /// A single movement increment. Validate the actual footfall even on a cached leg.
    #[allow(clippy::too_many_arguments, reason = "one actor's positions, pace and clock")]
    pub(crate) fn walk(
        &mut self,
        land: &Land,
        from: Point,
        to: Point,
        slot: u32,
        pad: f64,
        step: f64,
        now: f64,
    ) -> Option<Point> {
        let here = place(from);
        let patrol = slot == PATROL;
        if !patrol {
            land.stairs().next()?;
        }
        if self.until <= now
            || self.slot != slot
            || self.broken != land.field.broken()
            || (!self.waiting && !self.nowhere && gap(self.corner, here) < 0.1)
            || gap(place(self.goal), place(to)) > 1.
            || (self.goal[1] - to[1]).abs() > 0.5
        {
            let arriving = self.until >= 0. && !self.nowhere && from[1] > land.height(from[0], from[2]);
            *self = Self::EMPTY;
            if !patrol && !arriving && !land.upstairs(from) && !land.upstairs(to) {
                return None;
            }
            let found = land.landing(from, to, pad, slot).or_else(|| patrol.then_some(here));
            // Whoever finds none looks again only as often as anybody plans, or later on a floor walked all over.
            let (corner, nowhere) = (found.unwrap_or(here), found.is_none());
            let waiting = !nowhere && gap(here, corner) < 0.01;
            let until = now
                + match (patrol, waiting) {
                    (false, false) => 0.3,
                    (false, true) => 1.,
                    (true, true) => 0.75,
                    (true, false) => 1.5,
                };
            *self = Self { corner, goal: to, until, broken: land.field.broken(), slot, waiting, nowhere };
        }
        if self.nowhere {
            return None;
        }
        if self.waiting {
            return Some(from);
        }
        let t = min(1., step / max(1e-9, gap(here, self.corner)));
        let (x, z) = (mix(here[0], self.corner[0], t), mix(here[1], self.corner[1], t));
        let y = land.floor_at(x, z, from[1], pad);
        if (from[1] - y).abs() > STEP || !land.clear_at(x, z, y, pad) {
            self.waiting = patrol;
            self.until = if patrol { now + 0.75 } else { -1. };
            return Some(from);
        }
        Some([x, y, z])
    }
}

#[cfg(test)]
#[path = "vertical_tests.rs"]
pub(crate) mod tests;
