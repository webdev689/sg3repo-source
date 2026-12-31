//! A patrol can send another to a place, never give it a target. All reports go through
//! ordinary hearing and expire with it. Only the messenger gets a separate walking order.
use super::placement::outside;
use super::{Band, Exit, Kind, LOOKS, RADIUS, RECALLS, Run, SEARCHES, Sortie, Status, apart};
use crate::json::Writer;
use crate::maths::clamp;
use alloc::vec::Vec;

type Point = [f64; 2];
type Place = [f64; 3];
const SAMPLE: f64 = 0.5;
const MAX_MISSING: usize = 4;
const CHECK_IN: f64 = 5.;
const SHOUT: f64 = 8.;
const REACH: f64 = 46.;

#[derive(Clone, Copy, Debug, PartialEq)]
enum Order {
    Investigate,
    Warned,
    Intercept,
}

impl Order {
    fn name(self) -> &'static str {
        match self {
            Self::Investigate => "investigate",
            Self::Warned => "warned",
            Self::Intercept => "intercept",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Sight {
    slot: usize,
    at: Point,
    when: f64,
}

impl Sight {
    /// Hearing overwrites the point. Two seats seen in the same look cannot be
    /// distinguished from the times alone, so neither supplies a heading.
    fn recent(band: &Band, now: f64) -> Option<Self> {
        if band.seen_at <= band.heard_at || now - band.seen_at > LOOKS * 2. {
            return None;
        }
        let mut seats = band.sightings.iter().enumerate().filter(|&(_, &when)| when == band.seen_at);
        let (slot, _) = seats.next()?;
        seats.next().is_none().then_some(Self { slot, at: band.seen, when: band.seen_at })
    }

    fn escape(self, before: Self, observer: Point) -> Option<Flight> {
        let dt = self.when - before.when;
        if self.slot != before.slot || !(0.2..=1.2).contains(&dt) {
            return None;
        }
        let distance = apart(self.at, before.at);
        let speed = distance / dt;
        if !(2.0..=16.).contains(&speed) || apart(observer, self.at) - apart(observer, before.at) < distance * 0.5 {
            return None;
        }
        let dx = (self.at[0] - before.at[0]) / distance;
        let dz = (self.at[1] - before.at[1]) / distance;
        let lead = clamp(speed * 5., 12., 32.);
        Some(Flight { start: self.at, heading: [dx, dz], ahead: [self.at[0] + lead * dx, self.at[1] + lead * dz] })
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Flight {
    start: Point,
    heading: Point,
    ahead: Point,
}

impl Flight {
    fn beside(self, at: Point) -> bool {
        let (dx, dz) = (at[0] - self.start[0], at[1] - self.start[1]);
        let [x, z] = self.heading;
        dx * x + dz * z > 4. && (dx * z - dz * x).abs() > SHOUT
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Runner {
    from: usize,
    to: usize,
    goal: Place,
    report: Place,
    until: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Missing {
    at: Place,
    due: f64,
}

#[derive(Clone, Copy, Default, Debug, PartialEq)]
struct Record {
    leader: Option<u32>,
    peak: u32,
    sight: Option<Sight>,
    order: Option<(Order, f64)>,
    ran: bool,
    flank_again: f64,
}

/// Rebuilt in one pass over the host on each survey. No per-enemy timers or copies of player state.
#[derive(Clone, Copy, Default, Debug, PartialEq)]
struct Group {
    count: u32,
    leader: Option<u32>,
    place: Place,
    engaged: bool,
    wounded: bool,
    fallen: Option<Place>,
}

impl Group {
    fn at(&self) -> Point {
        [self.place[0], self.place[2]]
    }
}

#[derive(Clone, Default, Debug, PartialEq)]
pub(in crate::sortie) struct Intelligence {
    sample: f64,
    rest: f64,
    // Give each eligible witness a turn even when the first one has nobody to tell.
    next_warning: usize,
    next_flight: usize,
    records: Vec<Record>,
    missing: Vec<Missing>,
    runner: Option<Runner>,
    /// Cleared before returning to the room. Capacity is reused and never enters rollback copies.
    scratch: Vec<Group>,
}

impl Intelligence {
    /// A band slot can be reused even while bodies from the old band remain.
    /// Trail revisions, in contrast, must not discard the band's memory.
    pub(super) fn reset(&mut self, id: usize) {
        if let Some(record) = self.records.get_mut(id) {
            *record = Record::default();
        }
        if self.runner.is_some_and(|runner| runner.from == id || runner.to == id) {
            self.runner = None;
        }
        self.sample = 0.;
    }

    /// A wiped band can be reassigned this very tick, before the next survey.
    /// Confirm the loss with the ordinary group count while the old leader still belongs to it.
    pub(super) fn casualty(&mut self, band: usize, actor: u32) {
        if self.records.get(band).is_some_and(|record| record.leader == Some(actor)) {
            self.sample = 0.;
        }
    }

    pub(super) fn retreat(&self, band: usize) -> Option<Place> {
        self.runner.filter(|runner| runner.from == band).map(|runner| runner.goal)
    }

    #[cfg(any(test, feature = "director"))]
    pub(in crate::sortie) fn order_of(&self, id: usize, band: &Band, now: f64) -> &'static str {
        if self.retreat(id).is_some() {
            return "retreat";
        }
        self.records
            .get(id)
            .and_then(|record| record.order)
            .filter(|&(_, at)| band.heard_at == at && band.seen_at < at && band.wary(now))
            .map_or("", |(order, _)| order.name())
    }
}

impl Sortie {
    fn groups(&mut self, run: &Run) -> Vec<Group> {
        let mut groups = core::mem::take(&mut self.intelligence.scratch);
        groups.resize(self.bands.len(), Group::default());
        let start = self.reserved();
        for foe in &run.host {
            let Some(roam) = foe.roam else { continue };
            let id = roam.band;
            if id < start || foe.kind == Kind::Nest || self.bands[id].sent || self.bands[id].tries == u8::MAX {
                continue;
            }
            let group = &mut groups[id];
            let place = [foe.x, foe.lift, foe.z];
            if foe.hp <= 0. {
                if self.intelligence.records[id].leader == Some(foe.id) {
                    group.fallen = Some(place);
                }
                continue;
            }
            group.count += 1;
            if group.leader.is_none() {
                group.leader = Some(foe.id);
                group.place = place;
                group.wounded = foe.hp < foe.full * 0.4;
            }
            group.engaged |= roam.visit.is_some()
                || foe.t < 0.
                || foe.status == Status::Attack
                || foe.stagger.is_some_and(|at| run.t - at < 0.48)
                || foe.flicker.as_ref().is_some_and(crate::flicker::Flicker::busy)
                || foe.intent.cast.is_some()
                || foe.climb.is_some()
                || foe.scavenger.is_some()
                || self.call.is_some_and(|call| call.id == foe.id)
                || run.front.as_ref().is_some_and(|front| front.in_contact(foe));
        }
        groups
    }

    fn available_patrol(&self, id: usize, group: &Group, spare: u32) -> bool {
        let band = &self.bands[id];
        group.count > 0
            && !group.engaged
            && band.crossing.is_none()
            && !band.wary(self.t)
            && band.tries != u8::MAX
            && (band.field.is_some() || (band.next.is_empty() && group.count <= spare))
    }

    /// Select one uncommitted patrol, breaking distance ties by band slot. Field groups
    /// already count against the active budget. Preserve an entire raid for other orders.
    fn listener(&self, spare: u32, groups: &[Group], at: Point, accepts: impl Fn(Point) -> bool) -> Option<usize> {
        let mut best = REACH;
        let mut found = None;
        for (id, group) in groups.iter().enumerate().skip(self.reserved()) {
            if self.available_patrol(id, group, spare) && accepts(group.at()) {
                let distance = apart(group.at(), at);
                if distance < best {
                    best = distance;
                    found = Some(id);
                }
            }
        }
        found
    }

    fn report(&mut self, id: usize, order: Order, place: Place) {
        let band = &mut self.bands[id];
        band.hear(self.t, place);
        band.planned = -99.;
        self.intelligence.records[id].order = Some((order, self.t));
        self.intelligence.rest = self.t + CHECK_IN;
    }

    fn messenger(&mut self, run: &Run, groups: &[Group], mut runner: Runner) {
        let source = &groups[runner.from];
        let target = &groups[runner.to];
        let band = &self.bands[runner.from];
        if self.t >= runner.until
            || source.count != 1
            || source.engaged
            || source.leader != self.intelligence.records[runner.from].leader
            || (band.hunts(self.t) && apart(source.at(), band.seen) < 4.)
            || !self.available_patrol(runner.to, target, u32::MAX)
        {
            return;
        }
        let [x, y, z] = source.place;
        if crate::maths::hypot(&[x - target.place[0], y - target.place[1], z - target.place[2]]) <= SHOUT {
            if self.available_patrol(runner.to, target, self.room(run).saturating_sub(self.rules().pack)) {
                self.report(runner.to, Order::Warned, runner.report);
            }
        } else {
            runner.goal = target.place;
            self.intelligence.runner = Some(runner);
        }
    }

    /// Keep the existing sight, hearing, breach and route clocks. One messenger or
    /// dispatch at a time, with no extra spawns, map-wide route searches or random draws.
    pub(in crate::sortie) fn intelligence_tick(&mut self, run: &Run) {
        let now = self.t;
        let start = self.reserved();
        if now < self.intelligence.sample || self.bands.len() <= start || self.outcome.is_some() {
            return;
        }
        self.intelligence.sample = now + SAMPLE;
        self.intelligence.records.resize(self.bands.len(), Record::default());
        let mut groups = self.groups(run);
        self.dispatch_reports(run, &groups);
        groups.clear();
        self.intelligence.scratch = groups;
    }

    fn dispatch_reports(&mut self, run: &Run, groups: &[Group]) {
        let now = self.t;
        let start = self.reserved();
        let leaving = matches!(self.exit.phase, Exit::Arriving | Exit::Closing | Exit::Gone);
        if let Some(runner) = self.intelligence.runner.take()
            && !leaving
        {
            self.messenger(run, groups, runner);
        }
        let mut survivor = None;
        let mut flight = None;
        let plan = &mut self.intelligence;
        plan.missing.retain(|lost| now < lost.due + SEARCHES);
        for (id, group) in groups.iter().enumerate().skip(start) {
            let band = &self.bands[id];
            if band.sent || band.tries == u8::MAX {
                continue;
            }
            let record = &mut plan.records[id];
            if group.count == 0 {
                if let Some(at) = group.fallen
                    && plan.missing.len() < MAX_MISSING
                {
                    plan.missing.push(Missing { at, due: now + CHECK_IN });
                }
                *record = Record::default();
                continue;
            }
            record.leader = group.leader;
            record.peak = record.peak.max(group.count).max(band.count);
            if record.order.is_some_and(|(_, at)| band.heard_at != at || band.seen_at >= at || !band.wary(now)) {
                record.order = None;
            }
            let before = record.sight;
            record.sight = Sight::recent(band, now);
            if group.engaged
                || band.crossing.is_some()
                || band.seen_at <= band.heard_at
                || now - band.seen_at >= RECALLS
            {
                continue;
            }
            if group.count == 1
                && (record.peak > 1 || group.wounded)
                && !record.ran
                && apart(group.at(), band.seen) > 6.
            {
                if survivor.is_none_or(|first| first < plan.next_warning && id >= plan.next_warning) {
                    survivor = Some(id);
                }
            } else if now >= record.flank_again
                && let (Some(first), Some(last)) = (before, record.sight)
                && flight.is_none_or(|(prior, _)| prior < plan.next_flight && id >= plan.next_flight)
                && let Some(route) = last.escape(first, group.at())
            {
                flight = Some((id, route));
            }
        }
        let due = plan.missing.first().is_some_and(|lost| now >= lost.due);
        if leaving || now < plan.rest || plan.runner.is_some() || (!due && survivor.is_none() && flight.is_none()) {
            return;
        }
        let spare = self.room(run).saturating_sub(self.rules().pack);
        if let Some(from) = survivor {
            self.intelligence.next_warning = from + 1;
            let band = &self.bands[from];
            let at = groups[from].at();
            let away = |point| apart(point, band.seen) > apart(at, band.seen) && apart(point, at) < 30.;
            if let Some(to) = self.listener(spare, groups, at, away) {
                self.intelligence.records[from].ran = true;
                self.intelligence.runner = Some(Runner {
                    from,
                    to,
                    goal: groups[to].place,
                    report: [band.seen[0], band.seen_height, band.seen[1]],
                    until: now + 12.,
                });
                return;
            }
        }
        // An unanswered check-in on one road cannot silence the other half of a split squad.
        for index in 0..self.intelligence.missing.len() {
            let lost = self.intelligence.missing[index];
            if now < lost.due {
                break;
            }
            if let Some(id) = self.listener(spare, groups, [lost.at[0], lost.at[2]], |_| true) {
                self.intelligence.missing.remove(index);
                self.report(id, Order::Investigate, lost.at);
                return;
            }
        }
        let Some((from, route)) = flight else { return };
        self.intelligence.next_flight = from + 1;
        if let Some(to) =
            self.listener(spare, groups, route.ahead, |at| route.beside(at) && apart(groups[from].at(), at) < 90.)
            && let Some(land) = run.land.as_deref()
        {
            let [x, z] = route.ahead;
            if land.free(x, z, RADIUS) && land.reaches(x, z) && outside(land, route.ahead) {
                self.intelligence.records[from].flank_again = now + SEARCHES;
                self.report(to, Order::Intercept, [x, land.height(x, z), z]);
            }
        }
    }

    pub(in crate::sortie) fn write_intelligence(&self, out: &mut Writer<'_>) {
        let plan = &self.intelligence;
        out.number("intelSample", plan.sample);
        out.number("intelRest", plan.rest);
        out.whole("warnTurn", plan.next_warning as u32);
        out.whole("flankTurn", plan.next_flight as u32);
        for (id, record) in plan.records.iter().enumerate() {
            let Some(leader) = record.leader else { continue };
            out.whole("watchBand", id as u32);
            out.whole("watchLeader", leader);
            out.whole("watchPeak", record.peak);
            out.flag("sentRunner", record.ran);
            out.number("nextFlank", record.flank_again);
            if let Some(sight) = record.sight {
                out.whole("watchSeat", sight.slot as u32);
                out.list("watchAt", &sight.at);
                out.number("watchTime", sight.when);
            }
            if let Some((order, at)) = record.order {
                out.text("response", order.name());
                out.number("responseAt", at);
            }
        }
        for lost in &plan.missing {
            out.list("missingAt", &lost.at);
            out.number("missingDue", lost.due);
        }
        if let Some(runner) = plan.runner {
            out.whole("runner", runner.from as u32);
            out.whole("relay", runner.to as u32);
            out.list("retreat", &runner.goal);
            out.list("warning", &runner.report);
            out.number("warnBy", runner.until);
        }
    }
}

#[cfg(test)]
#[path = "intelligence_tests.rs"]
mod tests;
