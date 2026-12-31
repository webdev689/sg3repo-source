//! Crossings belong to travelled ground. All seats share the footprints, so an idle squad, a shuttle run or
//! a second commander walking the same stretch cannot conjure another band. Heard and seen targets still
//! belong to the normal band senses. Raids stay on their separate objective clock.
use super::placement::{hidden, outside};
use super::{Band, Exit, Land, RADIUS, RAID, Run, Sortie, apart};
use crate::json::Writer;
use crate::maths::{Random, clamp, max};
use crate::squad::SEATS;
use alloc::sync::Arc;
use alloc::vec::Vec;

type Point = [f64; 2];
const PARTED: f64 = 75.;
const MARK: f64 = 12.;
const REST: f64 = 20.;
const SAMPLE: f64 = 0.4;
/// Bound the memory of a commandeered vehicle driving all evening. Exhaustion leaves the ground clear.
const LIMIT: usize = 1024;

#[derive(Debug, Clone, Copy, PartialEq)]
pub(in crate::sortie) struct Flank {
    due: f64,
    eye: [f64; 3],
    toward: Point,
    pub(super) count: u32,
    offset: u32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub(super) struct Crossing {
    seat: usize,
    pub(super) until: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Walker {
    last: Option<(Point, f64)>,
    metres: f64,
    retries: u8,
}

#[derive(Clone, Debug, PartialEq)]
pub(in crate::sortie) struct Travel {
    walkers: [Walker; SEATS],
    marks: Arc<Vec<Point>>,
    sample: f64,
    pub(super) rest: f64,
    dice: Random,
    trace: u32,
}

impl Travel {
    pub(in crate::sortie) fn new(seed: u32) -> Self {
        let mut dice = Random { state: seed ^ 0xd873_e2a7 };
        dice.draw();
        // Dispatch the first band early enough to meet it on a 200 m leg.
        let first = Walker { last: None, metres: 65. + dice.draw() * 32., retries: 0 };
        Self { walkers: [first; SEATS], marks: Arc::default(), sample: 0., rest: 0., dice, trace: seed }
    }

    pub(in crate::sortie) fn pause(&mut self, until: f64) {
        self.rest = max(self.rest, until);
    }

    fn marked(&self, at: Point, reach: f64) -> bool {
        self.marks.iter().rev().any(|prior| {
            let (dx, dz) = (at[0] - prior[0], at[1] - prior[1]);
            dx * dx + dz * dz < reach * reach
        })
    }

    fn mark(&mut self, at: Point) -> bool {
        if self.marks.len() == LIMIT || self.marked(at, MARK) {
            return false;
        }
        Arc::make_mut(&mut self.marks).push(at);
        // Surveyed positions are append-only. Fold them once, not once per room fingerprint.
        for byte in at.into_iter().flat_map(f64::to_le_bytes) {
            self.trace = (self.trace ^ u32::from(byte)).wrapping_mul(16_777_619);
        }
        true
    }

    /// A fresh strip of ground, the direction of travel and the time needed to cover it. A change of
    /// soldier in Last Stand or a long absence cannot spend an entire leg in one tick.
    fn step(&mut self, seat: usize, at: Point, now: f64) -> Option<(Point, f64)> {
        let Some((prev, then)) = self.walkers[seat].last else {
            self.walkers[seat].last = Some((at, now));
            self.mark(at);
            return None;
        };
        let distance = apart(at, prev);
        if distance < MARK {
            return None;
        }
        self.walkers[seat].last = Some((at, now));
        if !self.mark(at) || distance > 36. || now <= then {
            return None;
        }
        // A fast vehicle can cover more than two mark radii between samples. Close that gap so
        // returning on foot does not earn the same ground again.
        if distance >= 2. * MARK {
            self.mark([(at[0] + prev[0]) * 0.5, (at[1] + prev[1]) * 0.5]);
        }
        let walker = &mut self.walkers[seat];
        walker.metres -= distance;
        if walker.metres > 0. {
            return None;
        }
        let ahead = [(at[0] - prev[0]) / distance, (at[1] - prev[1]) / distance];
        Some((ahead, distance / (now - then)))
    }

    fn spend(&mut self, seat: usize, spacing: f64, retry: bool) {
        let walker = &mut self.walkers[seat];
        // Check a little farther up the road if cover was poor. No polling from a stationary player.
        if retry && walker.retries < 4 {
            walker.metres = MARK;
            walker.retries += 1;
        } else {
            walker.metres = spacing;
            walker.retries = 0;
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Leg {
    at: Point,
    ahead: Point,
}

impl Leg {
    fn point(&self, along: f64, side: f64) -> Point {
        let [dx, dz] = self.ahead;
        [self.at[0] + dx * along - dz * side, self.at[1] + dz * along + dx * side]
    }

    /// One short dogleg around a boulder, fence or broken stretch of road. Never run a map-wide path
    /// search for a candidate crossing. The band finds its actual trail once the order is issued.
    fn reaches(&self, land: &Land, at: Point) -> bool {
        let [x, z] = self.at;
        let [dx, dz] = [at[0] - x, at[1] - z];
        let middle = [x + dx * 0.5, z + dz * 0.5];
        land.straight(self.at, at, RADIUS)
            || [0.14, -0.14].into_iter().any(|bend| {
                let past = [middle[0] - dz * bend, middle[1] + dx * bend];
                land.straight(self.at, past, RADIUS) && land.straight(past, at, RADIUS)
            })
    }

    /// Prefer a bend in the paved lane. The ground packet also marks hard ground off-road, so in a tie
    /// prefer a straight walk. A crossing around the back of an impassable ridge is no use.
    fn crossing(&self, land: &Land, speed: f64, travel: &Travel) -> Option<Self> {
        let lead = clamp(speed * 12., 49., 116.);
        let mut dirt = None;
        for distance in [lead, lead + 7., lead - 5.] {
            for side in [0., -4., 4., -9., 9.] {
                let [x, z] = self.point(distance, side);
                if !land.free(x, z, RADIUS)
                    || !land.reaches(x, z)
                    || travel.marked([x, z], 26.)
                    || !outside(land, [x, z])
                    || !self.reaches(land, [x, z])
                {
                    continue;
                }
                let lane = Self { at: [x, z], ..*self };
                if !land.digs(x, z) {
                    return Some(lane);
                }
                dirt.get_or_insert(lane);
            }
        }
        dirt
    }
}

impl Sortie {
    /// A second element pressures the opposite approach only if the squad had a spare pair of hands
    /// at the start of the raid. Neither moving away nor joining late changes the size of this wave.
    pub(super) fn split_raid(&mut self, run: &Run, count: u32, eye: [f64; 3], first: Point) -> u32 {
        if self.level != 1 || count < 9 || run.local_strength(eye[0], eye[2]) < 3 {
            return count;
        }
        let toward = [2. * eye[0] - first[0], 2. * eye[2] - first[1]];
        self.flanks.push(Flank { due: self.t + 4., eye, toward, count: 3, offset: count - 3 });
        count - 3
    }

    pub(super) fn send_flanks(&mut self, run: &mut Run) {
        while let Some(index) = self.flanks.iter().position(|group| self.t >= group.due) {
            let group = self.flanks.remove(index);
            let count = self.room(run).min(group.count);
            if count == 0 || self.breach.is_some() || self.call.is_some() || self.outcome.is_some() {
                continue;
            }
            if let Some(at) =
                run.cover_where(&mut self.random, group.eye, RAID, Some(group.toward), Some((RADIUS, RAID[0] * 0.6)))
            {
                self.muster_from(run, at, count, Band::called(at, self.t), group.offset);
            }
        }
    }

    fn break_needed(&self, run: &Run) -> bool {
        self.engaged()
            || !self.raids.is_empty()
            || !self.flanks.is_empty()
            || !matches!(self.exit.phase, Exit::Locked | Exit::Ready)
            || run
                .host
                .iter()
                .filter(|foe| foe.hp > 0. && self.hunting(foe) && run.guarded(foe.x, foe.z, 42.))
                .take(3)
                .count()
                == 3
    }

    pub(super) fn travel_tick(&mut self, run: &mut Run) {
        if self.t < self.travel.sample || self.outcome.is_some() {
            return;
        }
        self.travel.sample = self.t + SAMPLE;
        if self.break_needed(run) {
            self.travel.pause(self.t + REST);
        }
        let mut players = run.standing();
        players.retain(|(seat, _)| !run.squad.as_ref().is_some_and(|squad| squad.is_away(*seat)));
        players.sort_unstable_by_key(|(seat, _)| *seat);
        let mut groups = Vec::with_capacity(SEATS);
        let mut present = [false; SEATS];
        let mut positions = [None; SEATS];
        for (seat, body) in &players {
            positions[*seat] = Some([body.x, body.z]);
        }
        for (seat, body) in players {
            let at = [body.x, body.z];
            if groups.iter().any(|&other| apart(at, other) <= PARTED) {
                continue;
            }
            groups.push(at);
            present[seat] = true;
            if self.t < self.travel.rest || !run.land.as_deref().is_some_and(|land| outside(land, at)) {
                // Survey this ground without charging the next crossing for time spent under a roof,
                // on a forced carry, in a fight or resting. Resume from the next exposed sample.
                self.travel.mark(at);
                self.travel.walkers[seat].last = None;
                continue;
            }
            let Some((ahead, speed)) = self.travel.step(seat, at, self.t) else { continue };
            let mut active = self.bands.iter().filter(|band| band.count > 0 && band.crossing.is_some());
            if active.clone().count() >= 2
                || active.any(|band| {
                    // A reunited group still owns its other commander's order, even when mounted
                    // and the chosen crossing is well ahead of the squad.
                    band.crossing
                        .is_some_and(|order| positions[order.seat].is_some_and(|owner| apart(owner, at) <= PARTED))
                        || apart(band.bound, at) < PARTED
                })
            {
                self.travel.walkers[seat].metres = MARK;
                continue;
            }
            let scale = run.front.as_ref().map_or(1., |front| front.patrol_scale());
            // Even on a quiet front a band can be passing. Loud travel makes this more likely.
            let chance = clamp(0.88 + (scale - 1.) * 0.18 + (self.level as f64 - 1.) * 0.025, 0.68, 0.98);
            let rules = self.rules();
            if self.travel.walkers[seat].retries == 0 && self.travel.dice.draw() >= chance {
                self.travel.spend(seat, rules.spacing, false);
                continue;
            }
            let sent = self.cross(run, seat, Leg { at, ahead }, speed);
            self.travel.spend(seat, rules.spacing, !sent);
        }
        for (walker, here) in self.travel.walkers.iter_mut().zip(present) {
            if !here {
                walker.last = None;
            }
        }
    }

    /// Do not turn a defended job, a breach or a relief action into a travelling band.
    fn redirect(&mut self, run: &Run, land: &Land, lane: Leg, order: Crossing) -> bool {
        let spare = self.room(run).saturating_sub(self.rules().pack);
        let Some((id, onward)) = self.bands.iter().enumerate().skip(self.reserved()).find_map(|(id, band)| {
            if band.crossing.is_some()
                || !band.next.is_empty()
                || band.wary(self.t)
                || !(2..=spare).contains(&band.count)
                || band.tries == u8::MAX
            {
                return None;
            }
            // The first walking member supplies the band's trail in tend_bands. A detached follower
            // cannot promise a timely arrival on behalf of a distant leader or borrow a busy group.
            let mut live = run.host.iter().filter(|foe| foe.hp > 0. && foe.roam.is_some_and(|roam| roam.band == id));
            if live.clone().any(|foe| {
                foe.roam.is_some_and(|roam| roam.visit.is_some())
                    || run.front.as_ref().is_some_and(|front| front.in_contact(foe))
            }) {
                return None;
            }
            let leader = live.next()?;
            let at = [leader.x, leader.z];
            let far = apart(at, lane.at);
            if !(18.0..=34.).contains(&far) || !lane.reaches(land, at) {
                return None;
            }
            let side = lane.ahead[0] * (leader.z - lane.at[1]) - lane.ahead[1] * (leader.x - lane.at[0]);
            if side.abs() <= 12. {
                return None;
            }
            Some((id, onward(land, lane, side.signum())?))
        }) else {
            return false;
        };
        let band = &mut self.bands[id];
        band.crossing = Some(order);
        band.bound = lane.at;
        band.next.push(onward);
        band.planned = -99.;
        true
    }

    fn cross(&mut self, run: &mut Run, seat: usize, leg: Leg, speed: f64) -> bool {
        let Some(land) = run.land.as_deref() else { return false };
        let Some(lane) = leg.crossing(land, speed, &self.travel) else { return false };
        let nearest = self
            .camps
            .iter()
            .filter(|camp| !camp.nests.is_empty())
            .min_by(|a, b| apart([a.x, a.z], lane.at).total_cmp(&apart([b.x, b.z], lane.at)));
        if nearest.is_some_and(|camp| !camp.lives() && apart([camp.x, camp.z], lane.at) < 120.)
            || nearest.is_some() && !self.camps.iter().any(|camp| camp.lives())
        {
            return false;
        }
        let posts_only = nearest.is_none();
        let order = Crossing { seat, until: self.t + 24. };
        if !self.redirect(run, land, lane, order) {
            let Some(source) = self
                .camps
                .iter()
                .filter(|camp| camp.lives() || posts_only && camp.cleared.is_none())
                .map(|camp| [camp.x, camp.z])
                .filter(|&at| self.available(at) >= 3)
                .min_by(|&a, &b| apart(a, lane.at).total_cmp(&apart(b, lane.at)))
            else {
                return false;
            };
            let size = self.rules().crossing();
            // A lone soldier meets one fewer enemy from Normal up.
            let solo = self.level > 0 && run.local_strength(leg.at[0], leg.at[1]) == 1;
            let count = (size - u32::from(solo))
                .min(self.available(source))
                .min(self.room(run).saturating_sub(self.rules().pack));
            if count < 3 {
                return false;
            }
            let side = if self.travel.dice.draw() < 0.5 { -1. } else { 1. };
            let Some((spots, onward)) = concealed(run, land, lane, side, count as usize, self.rules()) else {
                return false;
            };
            let band = Band {
                count: spots.len() as u32,
                crossing: Some(order),
                next: alloc::vec![onward],
                ..Band::new(lane.at)
            };
            self.spend(source, spots.len() as u32);
            let id = self.form(band);
            for (n, spot) in spots.into_iter().enumerate() {
                self.recruit(run, id, spot, n as u32, 0.);
            }
        }
        self.travel.mark(lane.at);
        if let Some(front) = run.front.as_deref_mut() {
            front.approach(lane.at);
        }
        true
    }

    pub(in crate::sortie) fn write_travel(&self, out: &mut Writer<'_>, run: &Run) {
        out.whole("sortieSeed", self.random.state);
        out.list("raids", &self.raids);
        out.number("haul", self.haul);
        out.number("callWait", self.wait);
        out.whole("trailSeed", self.travel.dice.state);
        out.whole("trailTrace", self.travel.trace);
        out.number("trailCheck", self.travel.sample);
        out.number("trailRest", self.travel.rest);
        for walker in self.travel.walkers {
            out.number("trailMetres", walker.metres);
            out.whole("trailRetries", walker.retries.into());
            if let Some((at, time)) = walker.last {
                out.list("trailFrom", &at);
                out.number("trailAt", time);
            }
        }
        for (id, band) in self.bands.iter().enumerate() {
            if let Some(order) = band.crossing {
                out.whole("crossing", id as u32);
                out.whole("seat", order.seat as u32);
                out.number("until", order.until);
            }
            // Perception can diverge before any visible actor moves. Keep the current order and
            // which soldiers this band actually saw, without walking the navigation path.
            if band.count == 0 && band.crossing.is_none() && !band.wary(self.t) {
                continue;
            }
            out.whole("band", id as u32);
            out.whole("strength", band.count);
            out.list("bound", &band.bound);
            for to in &band.next {
                out.list("onward", to);
            }
            out.flag("sent", band.sent);
            out.whole("tries", band.tries.into());
            out.list(
                "aware",
                &[band.seen[0], band.seen[1], band.seen_height, band.seen_at, band.heard_at, band.roused, band.rallies],
            );
            if band.sightings != [-99.; SEATS] {
                out.list("sightings", &band.sightings);
            }
        }
        for foe in run.host.iter().filter(|foe| foe.hp > 0.) {
            if let Some(roam) = foe.roam {
                out.whole("scout", foe.id);
                out.whole("member", roam.band as u32);
                out.whole("prey", foe.prey);
                out.number("look", roam.looks);
            }
        }
        for group in &self.flanks {
            out.number("flankDue", group.due);
            out.list("flankEye", &group.eye);
            out.list("flankSide", &group.toward);
            out.whole("flankSize", group.count);
            out.whole("flankOffset", group.offset);
        }
    }
}

fn onward(land: &Land, lane: Leg, side: f64) -> Option<Point> {
    [42., 30., 20.]
        .into_iter()
        .flat_map(|distance| [0., -5., 5.].into_iter().map(move |along| lane.point(along, -side * distance)))
        .find(|&at| {
            let [x, z] = at;
            land.free(x, z, RADIUS) && land.reaches(x, z) && outside(land, at) && lane.reaches(land, at)
        })
}

/// Start the scouts 8–15 seconds from the road at their normal marching pace. Check every member
/// independently before committing anything, leave space between them, and accept a smaller patrol
/// if the cover only conceals part of one. Try a tighter formation before giving up on a narrow shadow.
fn concealed(
    run: &Run,
    land: &Land,
    lane: Leg,
    side: f64,
    count: usize,
    rules: &crate::sortie::level::Level,
) -> Option<(Vec<Point>, Point)> {
    for direction in [side, -side] {
        let Some(past) = onward(land, lane, direction) else { continue };
        let mut spots = Vec::with_capacity(count);
        for length in [27., 32., 22.] {
            for along in [0., -4., 4., -8., 8., -12., 12.] {
                let spot = lane.point(along, direction * length);
                let kind = rules.recruit(spots.len() as u32, 0.).0;
                if hidden(run, land, spot, kind) && lane.reaches(land, spot) {
                    spots.push(spot);
                    if spots.len() == count {
                        return Some((spots, past));
                    }
                }
            }
        }
        if spots.len() < 3
            && let Some(&at) = spots.first()
        {
            let shelter = Leg { at, ..lane };
            for (along, across) in [(1.6, 0.), (-1.6, 0.), (0., 1.6), (0., -1.6)] {
                let spot = shelter.point(along, across);
                let kind = rules.recruit(spots.len() as u32, 0.).0;
                if hidden(run, land, spot, kind) && lane.reaches(land, spot) {
                    spots.push(spot);
                    if spots.len() == count {
                        break;
                    }
                }
            }
        }
        if spots.len() >= 3 {
            return Some((spots, past));
        }
    }
    None
}

#[cfg(test)]
#[path = "travel_tests.rs"]
pub(super) mod tests;
