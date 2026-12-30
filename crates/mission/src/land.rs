//! A mission's own ground, in place of the opening's wreck and yard: how high it stands, where a body can walk, the
//! solids on it and the mission perimeter. The page and the room's host each make it from the mission's
//! seed and hand it over as whole numbers, so both runs stand on the same ground to the bit. The run holds it, and
//! every shared system asks the run, never which map it is on. Metres, x east, z south, y up from the region's zero.

use crate::destruction::field::building::Make;
use crate::destruction::field::{Field, Kind, MAX_PARTS};
use crate::json::Writer;
use crate::maths::{clamp, hypot, max, min};
use crate::run::Run;
use crate::whole::Reader;
use alloc::sync::Arc;
use alloc::vec::Vec;

pub(crate) mod decks;
#[cfg(test)]
#[allow(dead_code, reason = "the squad and attack tests use different parts of the shared field")]
#[path = "../tests/common/field.rs"]
pub(crate) mod field;
mod flight;
#[cfg(test)]
#[path = "../tests/common/ground.rs"]
pub(crate) mod ground;
mod hoist;
pub(crate) mod hull;
mod layers;
mod near;
mod perimeter;
mod spots;
mod spread;
mod trail;
pub(crate) mod vertical;
mod way;

pub(crate) use near::REACH as LEADS;
pub(crate) use way::Road;

/// The form `Land::read` takes.
pub const FORM: i32 = 2;
/// From the soles to the crown of a standing soldier.
pub(crate) const BODY: f64 = 1.8;
/// A rise a creature steps up without a climb, such as a curb.
pub(crate) const STEP: f64 = 0.35;
/// How far a round and a creature's look carry.
pub(crate) const FAR: f64 = 60.;
/// Closed to planned routes: a mountainside, water over the knees or a hard boundary.
const CLOSED: u8 = 1;
/// Terrain closures are coarse hints. Contact depends on the triangle under a boot or hull.
const GRADE: u8 = 8;
const WATER: u8 = 32;
/// Steepest local rise over run on a flagged bank, and deepest ford in metres.
const SCRAMBLE: f64 = 1.15;
const WADE: f64 = -0.5;
/// A blast digs no crater here.
const PAVED: u8 = 2;
/// A bed that is left on foot beneath a bridge, where no planned route goes.
const BENEATH: u8 = 16;

/// A mission's ground.
#[derive(Clone, Debug, PartialEq)]
pub struct Land {
    west: f64,
    north: f64,
    /// Metres between two samples.
    pub(crate) step: f64,
    across: usize,
    along: usize,
    /// Centimetres, west to east and north to south.
    heights: Arc<[i16]>,
    /// The visible high ground beyond what the squad walks on.
    peaks: Option<flight::Peaks>,
    flags: Arc<[u8]>,
    /// The mission's edge: the way out over each side, `[x, z]`, and how far that way it lies.
    sides: Vec<[f64; 3]>,
    pub(crate) field: Field,
    /// The way to the mission's own place, and to each soldier on it by pad.
    way: Arc<way::Way>,
    nears: [Option<Arc<near::Near>>; 4],
    feet: [Option<near::Foot>; 4],
    hoist: Option<hoist::Piston>,
    print: u32,
}

impl Land {
    /// The ground `bytes` describe, or nothing where they are not one. Whole numbers of four bytes: the form, the west
    /// and north corner and the step in millimetres, and the samples across and along; then each sample's height in
    /// centimetres, two bytes; then flags for each, 1 for closed routes, 2 for no craters, 8 for steep ground, 16 for
    /// `BENEATH`, 32 for open-country water; then the sides, by count, each its bearing in millionths of a radian
    /// and reach in millimetres; then the count of solids, each its kind, its centre and size in millimetres
    /// and its turn in millionths of a radian, a row of four rails bearings first and last; then the buildings, by
    /// count: each its first solid, how many it has, what it can take, the least blow it feels, 1 for metal and 2 for
    /// one that never falls, stages (1 whole, 2 torn, 4 fallen), then the optional flight grid in `flight.rs`.
    #[must_use]
    pub fn read(bytes: &[u8]) -> Option<Self> {
        let mut from = Reader(bytes);
        if from.whole()? != FORM {
            return None;
        }
        let [west, north, step] = [from.metres()?, from.metres()?, from.metres()?];
        let [across, along] = [from.count(2, 2049)?, from.count(2, 2049)?].map(usize::from);
        if !(0.25..=8.).contains(&step) {
            return None;
        }
        let samples = across * along;
        let heights = from.bytes(samples * 2)?.chunks_exact(2).map(|pair| i16::from_le_bytes([pair[0], pair[1]]));
        let heights = heights.collect();
        let flags = from.bytes(samples)?.into();
        let mut sides = Vec::new();
        for _ in 0..from.count(3, 64)? {
            let (bearing, reach) = (from.turn()?, from.metres()?);
            sides.push([libm::sin(bearing), -libm::cos(bearing), reach]);
        }
        let mut field = Field::default();
        let mut hoist = None;
        for _ in 0..from.count(0, MAX_PARTS)? {
            // The original four tags stay compatible with single-level missions. Each pair of
            // flight tags describes a positive or negative rise in local z, fixed or destructible.
            let tag = from.whole()?;
            let (kind, stair) = match tag {
                0 => (Kind::Shell, 0),
                1 => (Kind::Bay, 0),
                2 => (Kind::Rail, 0),
                3 => (Kind::Piece, 0),
                4 => (Kind::Shell, 1),
                5 => (Kind::Shell, -1),
                6 => (Kind::Piece, 1),
                7 => (Kind::Piece, -1),
                8 => (Kind::Deck, 0),
                9 => (Kind::Shell, 0),
                10 => (Kind::Overpass, 0),
                _ => return None,
            };
            let centre = [from.metres()?, from.metres()?, from.metres()?];
            let size = [from.metres()?, from.metres()?, from.metres()?];
            let yaw = from.turn()?;
            if tag == 9 {
                if hoist.is_some() || yaw != 0. {
                    return None;
                }
                hoist = Some(hoist::Piston::new(field.count(), centre, size)?);
            }
            if !field.shape(centre, size, yaw, kind, stair) {
                return None;
            }
        }
        for _ in 0..from.count(0, 1024)? {
            let (first, count) = (from.count(0, MAX_PARTS - 1)?, from.count(1, 2048)?);
            let [strength, least] = [from.count(1, 250)? as u8, from.count(1, 250)? as u8];
            let flags = from.count(0, 3)?;
            let make = Make { strength, least, metal: flags & 1 != 0, stays: flags & 2 != 0 };
            let mut stages = Vec::new();
            for _ in 0..count {
                stages.push(from.count(1, 7)? as u8);
            }
            if !field.build(usize::from(first), &stages, make) {
                return None;
            }
        }
        let peaks = if from.0.is_empty() {
            None
        } else {
            let east = west + (across - 1) as f64 * step;
            let south = north + (along - 1) as f64 * step;
            Some(flight::Peaks::read(&mut from, [west, north, east, south])?)
        };
        // FNV-1a over the bytes: two runs on other ground never agree.
        let print =
            bytes.iter().fold(0x811c_9dc5_u32, |print, &byte| (print ^ u32::from(byte)).wrapping_mul(16_777_619));
        let mut land = Self {
            west,
            north,
            step,
            across,
            along,
            heights,
            peaks,
            flags,
            sides,
            field,
            way: Arc::default(),
            nears: [const { None }; 4],
            feet: [None; 4],
            hoist,
            print,
        };
        land.mark_decks();
        from.0.is_empty().then_some(land)
    }

    /// The ground's corners, west, north, east and south.
    pub(crate) fn corners(&self) -> [f64; 4] {
        let [east, south] = [self.across, self.along].map(|count| (count - 1) as f64 * self.step);
        [self.west, self.north, self.west + east, self.north + south]
    }

    fn sample(&self, column: usize, row: usize) -> f64 {
        f64::from(self.heights[row * self.across + column]) * 0.01
    }

    /// The north-west corner of the square and how far east and south a point lies in it.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    fn square(&self, x: f64, z: f64) -> ([usize; 2], [f64; 2]) {
        let along = |at: f64, count: usize| {
            let at = clamp(at / self.step, 0., (count - 1) as f64);
            let cell = (at as usize).min(count - 2);
            (cell, at - cell as f64)
        };
        let (column, east) = along(x - self.west, self.across);
        let (row, south) = along(z - self.north, self.along);
        ([column, row], [east, south])
    }

    /// The square a point is over: how far over it the point is, and the heights of its north and south corners.
    fn over(&self, x: f64, z: f64) -> [[f64; 2]; 3] {
        let ([column, row], fractions) = self.square(x, z);
        let corners = |row| [self.sample(column, row), self.sample(column + 1, row)];
        [fractions, corners(row), corners(row + 1)]
    }

    /// How high the ground stands, before any crater and under any deck. A square is the two triangles it is drawn as,
    /// split from its north-east corner to its south-west one, so whoever stands on it stands on what is seen.
    #[cfg_attr(target_arch = "wasm32", inline(never))]
    pub(crate) fn bed(&self, x: f64, z: f64) -> f64 {
        let [[east, south], [nw, ne], [sw, se]] = self.over(x, z);
        if east + south <= 1. {
            nw + (ne - nw) * east + (sw - nw) * south
        } else {
            se + (sw - se) * (1. - east) + (ne - se) * (1. - south)
        }
    }

    /// How steeply it rises to the east and to the south.
    pub(crate) fn slope(&self, x: f64, z: f64) -> [f64; 2] {
        let [[east, south], [nw, ne], [sw, se]] = self.over(x, z);
        let rise = if east + south <= 1. { [ne - nw, sw - nw] } else { [se - sw, se - ne] };
        rise.map(|rise| rise / self.step)
    }

    /// The lowest and the highest ground under what is built `half` a width each way of a point: it stands level on
    /// the one, on a footing down to the other (`scene/settled.ts` draws both).
    pub(crate) fn under(&self, x: f64, z: f64, half: f64) -> [f64; 2] {
        let sides = [-half, 0., half];
        let all = sides.into_iter().flat_map(|dx| sides.map(|dz| self.height(x + dx, z + dz)));
        all.fold([f64::INFINITY, f64::NEG_INFINITY], |[low, high], y| [min(low, y), max(high, y)])
    }

    /// The sample nearest a point, where a sample is, and the one a step off it, if that is still on the map.
    fn nearest(&self, x: f64, z: f64) -> usize {
        let nearest = |at: f64, count: usize| clamp(at / self.step + 0.5, 0., (count - 1) as f64) as usize;
        nearest(z - self.north, self.along) * self.across + nearest(x - self.west, self.across)
    }
    fn place(&self, at: usize) -> [f64; 2] {
        let metres = |count: usize| count as f64 * self.step;
        [self.west + metres(at % self.across), self.north + metres(at / self.across)]
    }
    fn step_from(&self, at: usize, dx: isize, dz: isize) -> Option<usize> {
        let column = (at % self.across).checked_add_signed(dx).filter(|&column| column < self.across)?;
        let row = (at / self.across).checked_add_signed(dz).filter(|&row| row < self.along)?;
        Some(row * self.across + column)
    }

    fn flagged(&self, x: f64, z: f64, flag: u8) -> bool {
        self.flags[self.nearest(x, z)] & flag != 0
    }

    /// Whether a blast leaves a crater here.
    pub(crate) fn digs(&self, x: f64, z: f64) -> bool {
        !self.flagged(x, z, PAVED)
    }

    /// How far a place is past the mission's edge, and the way back in.
    pub(crate) fn past(&self, x: f64, z: f64) -> Option<([f64; 2], f64)> {
        let over = |&[dx, dz, reach]: &[f64; 3]| ([-dx, -dz], x * dx + z * dz - reach);
        self.sides.iter().map(over).filter(|(_, over)| *over > 0.).max_by(|a, b| a.1.total_cmp(&b.1))
    }

    /// The way off closed ground, toward `home` where neither side of it is open.
    pub(crate) fn way_back(&self, x: f64, z: f64, home: [f64; 2], ceiling: f64) -> [f64; 2] {
        let open =
            |dx: f64, dz: f64| f64::from(u8::from(self.drivable(x + dx * self.step, z + dz * self.step, ceiling)));
        let mut way = [open(1., 0.) - open(-1., 0.), open(0., 1.) - open(0., -1.)];
        if way == [0.; 2] {
            way = [home[0] - x, home[1] - z];
        }
        let far = max(1e-9, hypot(&way));
        way.map(|part| part / far)
    }

    /// Slide along unwalkable ground. The mission line is a warning, independent of the terrain underfoot.
    pub(crate) fn walk(&self, from: [f64; 2], x: f64, z: f64, feet: f64) -> (f64, f64) {
        let [west, north, east, south] = self.corners();
        let (x, z) = (clamp(x, west, east), clamp(z, north, south));
        let [old_x, old_z] = from;
        let opens = |x: f64, z: f64| self.footstep(from, [x, z], feet) && self.bank_below(from, [x, z], feet);
        if opens(x, z) {
            return (x, z);
        }
        if opens(x, old_z) {
            (x, old_z)
        } else if opens(old_x, z) {
            (old_x, z)
        } else {
            (old_x, old_z)
        }
    }

    /// The surveyed cliff samples cover several square metres each. Test the actual rise
    /// at the feet, so that a level shoulder beside a cliff or a roof above it is usable.
    /// A sprint, a slow stick and a diagonal step get the same grade limit.
    fn footstep(&self, [ox, oz]: [f64; 2], [x, z]: [f64; 2], feet: f64) -> bool {
        let [west, north, east, south] = self.corners();
        if !(west..=east).contains(&x) || !(north..=south).contains(&z) {
            return false;
        }
        let bed = self.bed(x, z);
        // The nearest survey sample may still be dry where the actual triangle is
        // already below wading depth. A bridge or catwalk can carry the boots there.
        if bed < WADE {
            // One set down in such water, from a vehicle or in another's place, may wade to where it is no deeper.
            let wades = bed >= self.bed(ox, oz) && self.floor_at(ox, oz, feet, 0.) < WADE;
            return wades || self.floor_at(x, z, feet, 0.) >= WADE;
        }
        if self.opens(x, z, feet) || self.flagged(x, z, WATER) {
            return bed <= feet + STEP || bed <= self.bed(ox, oz);
        }
        // A slab, platform or bridge carries the soldier above a closed bed. Only a
        // surface already underfoot or within a step counts, never an overhead floor.
        let floor = self.floor_at(x, z, feet, 0.);
        if floor > bed && floor <= feet + STEP {
            return true;
        }
        if !self.flagged(x, z, GRADE) {
            return false;
        }
        let rise = bed - self.bed(ox, oz);
        bed <= feet || (bed <= feet + STEP && rise <= SCRAMBLE * hypot(&[x - ox, z - oz]) + 1e-9)
    }

    /// The highest top under a body of radius `pad`, of the solids that begin below its head.
    pub(crate) fn top(&self, x: f64, z: f64, pad: f64, head: f64) -> f64 {
        self.field
            .band(x, z, pad, f64::NEG_INFINITY, head)
            .filter(|part| part.section(x, z)[0] < head - 1e-6)
            .map(|part| part.support(x, z, pad))
            .fold(f64::NEG_INFINITY, max)
    }

    /// The lowest underside over a body whose soles are at `feet`.
    pub(crate) fn ceiling(&self, x: f64, z: f64, pad: f64, feet: f64) -> f64 {
        self.field
            .band(x, z, pad, feet + 1., f64::INFINITY)
            .map(|part| part.section(x, z)[0])
            .filter(|&base| base > feet + 1.)
            .fold(f64::INFINITY, min)
    }

    /// Whether a creature of radius `pad` has room to stand here.
    pub(crate) fn free(&self, x: f64, z: f64, pad: f64) -> bool {
        self.stands(x, self.height(x, z), z, pad)
    }

    /// The same for a body whose soles are at `feet`, whatever it stands on.
    pub(crate) fn stands(&self, x: f64, feet: f64, z: f64, pad: f64) -> bool {
        self.opens(x, z, feet) && !self.field.blocked([x, feet + STEP, z], pad, BODY - STEP)
    }

    /// The same for one at a vehicle's door, whose hull may stand on a bank or shore that no route crosses.
    pub(crate) fn stands_by_door(&self, x: f64, feet: f64, z: f64, pad: f64) -> bool {
        (self.opens(x, z, feet) || self.drivable(x, z, feet))
            && !self.field.blocked([x, feet + STEP, z], pad, BODY - STEP)
    }

    /// Whether a creature's way may go here: as `free`, and through a mission's gates whether or not they are shut.
    pub(crate) fn passable(&self, x: f64, z: f64, pad: f64) -> bool {
        let shin = self.height(x, z) + STEP;
        self.open(x, z)
            && self.hoist.is_none_or(|lift| !lift.over(x, z, pad))
            && !self
                .field
                .band(x, z, pad, shin, shin + BODY - STEP)
                .any(|part| !part.gate() && part.spans_at(x, z, shin, BODY - STEP))
    }

    /// Whether a creature `pad` wide can walk straight from one point to another.
    pub(crate) fn straight(&self, from: [f64; 2], to: [f64; 2], pad: f64) -> bool {
        self.unbroken(from, to, pad, |x, z| self.open(x, z))
    }

    /// The same between a vehicle and its door.
    pub(crate) fn straight_to_door(&self, from: [f64; 2], to: [f64; 2]) -> bool {
        self.unbroken(from, to, 0.15, |x, z| self.open(x, z) || self.drivable(x, z, f64::INFINITY))
    }

    fn unbroken(&self, [x, z]: [f64; 2], [tx, tz]: [f64; 2], pad: f64, open: impl Fn(f64, f64) -> bool) -> bool {
        let span = hypot(&[tx - x, tz - z]);
        if span < 0.01 {
            return true;
        }
        let paces = max(1., libm::ceil(span / self.step));
        let (mut at, mut last) = (1., [x, z]);
        while at <= paces {
            let t = at / paces;
            let next = [x + (tx - x) * t, z + (tz - z) * t];
            if !open(next[0], next[1]) || !self.joins(last, next) {
                return false;
            }
            (at, last) = (at + 1., next);
        }
        let shin = |t: f64| self.height(x + (tx - x) * t, z + (tz - z) * t) + STEP;
        self.field.clear([x, z], [tx, tz], pad, BODY - STEP, shin)
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.open("land", "{");
        out.whole("print", self.print);
        self.field.write(out);
        out.close("}");
    }
}

impl Run {
    /// Puts the run on a mission's own ground. None of the opening's walls, panels, stores or craters are on it.
    pub fn stand_on(&mut self, land: Land) {
        self.damage = crate::destruction::Damage::bare();
        self.routing = None;
        self.land = Some(alloc::boxed::Box::new(land));
    }

    /// The floor under whoever walks, before any crater and leaving out every solid on it but a bridge's deck.
    pub(crate) fn floor(&self, x: f64, z: f64) -> f64 {
        self.land.as_ref().map_or_else(|| crate::maze::deck(x, z), |land| land.height(x, z))
    }

    /// The same for a body whose soles are at `feet`, which may be under a bridge.
    pub(crate) fn floor_from(&self, x: f64, z: f64, feet: f64) -> f64 {
        self.land.as_ref().map_or_else(|| crate::maze::deck(x, z), |land| land.floor_by(x, z, feet))
    }

    /// Where the open ground's own zero is: a mission's ground at a point, and nought in the opening's yard.
    pub(crate) fn grade(&self, x: f64, z: f64) -> f64 {
        self.land.as_ref().map_or(0., |land| land.height(x, z))
    }

    /// How far along a ray the ground is, in lengths of `dir`, craters and all.
    pub(crate) fn land_range(&self, land: &Land, from: [f64; 3], dir: [f64; 3]) -> f64 {
        self.land_reach(land, from, dir, FAR)
    }

    /// The same, as far as `reach` metres.
    pub(crate) fn land_reach(&self, land: &Land, from: [f64; 3], dir: [f64; 3], reach: f64) -> f64 {
        let unit = 1. / max(1e-9, hypot(&dir));
        let over = |metres: f64| {
            let [x, y, z]: [f64; 3] = core::array::from_fn(|i| from[i] + dir[i] * unit * metres);
            y - land.bed(x, z) + self.crater_depth(x, z)
        };
        let (mut near, mut gap) = (0., over(0.));
        while near < reach {
            // No ground anyone stands on rises faster than this closes on it. A cliff is met within a quarter metre.
            let far = near + clamp(gap / 3., 0.25, 4.);
            gap = over(far);
            if gap <= 0. {
                let (mut above, mut below) = (near, far);
                for _ in 0..12 {
                    let middle = (above + below) * 0.5;
                    if over(middle) > 0. {
                        above = middle;
                    } else {
                        below = middle;
                    }
                }
                return below * unit;
            }
            near = far;
        }
        f64::INFINITY
    }

    /// A round into the mission's own ground: where it met a breakable solid, if it did.
    pub(crate) fn shoot_land(&mut self, from: [f64; 3], dir: [f64; 3], end: f64, force: u8) -> Option<[f64; 3]> {
        let land = self.land.as_mut()?;
        let before = land.field.broken();
        let (hit, broke) = land.field.shoot(from, dir, end, force, self.t)?;
        if force != 0 {
            land.reopen(before);
            self.splinter(hit, broke);
        }
        Some(hit)
    }

    /// A vehicle goes through one of its solids.
    pub(crate) fn ram_land(&mut self, id: usize, at: [f64; 3], way: [f64; 2]) {
        let Some(land) = &mut self.land else { return };
        let before = land.field.broken();
        land.field.ram(id, at, way, self.t);
        land.reopen(before);
        self.splinter(at, true);
    }

    /// Heat and fragments can open a route just like a direct hit.
    pub(crate) fn melt_land(&mut self, at: [f64; 3], radius: f64) {
        let Some(land) = &mut self.land else { return };
        let before = land.field.broken();
        let hits = land.field.melt(at, radius, self.t);
        land.reopen(before);
        for (point, broke) in hits {
            self.splinter(point, broke);
        }
    }

    /// A blast on it.
    pub(crate) fn blast_land(&mut self, from: [f64; 3], radius: f64) {
        let Some(land) = &mut self.land else { return };
        let before = land.field.broken();
        let hits = land.field.blast(from, radius, self.t);
        land.reopen(before);
        for (at, broke) in hits {
            self.splinter(at, broke);
        }
    }
}
