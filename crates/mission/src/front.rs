//! On a Lattice front the garrison has its own route, casualties, vehicles and ammunition.
//! All decisions run once on the shared mission clock. Orders missing the optional survey trailer
//! retain their old behaviour, including replay and test missions. Conquest keeps its two armies.
use crate::aftermath::{ENGINEERS, INFESTED, INTEL};
use crate::conquest::MotorPool;
use crate::extraction::Phase as Exit;
use crate::json::Writer;
use crate::land::{Land, Road};
use crate::maths::{Random, clamp, hypot, max, min};
use crate::operation::{Hands, Operation};
use crate::parts::Enemy;
use crate::run::Run;
use crate::squad::SEATS;
use crate::tables::{FACTION_KEYS, Gun, Kind};
use crate::vehicle::Frame;
use crate::whole::Reader;
use alloc::vec::Vec;

mod action;
mod calls;
mod contact;
mod duties;
#[cfg(test)]
mod duty_tests;
mod events;
mod infantry;
mod pulse;
mod roster;
#[cfg(test)]
pub(crate) mod tests;
mod wreck;

type Point = [f64; 2];

const REGIONS: [&str; 5] = ["held", "contested", "lost", "overrun", "axis"];
fn gap(a: Point, b: Point) -> f64 {
    hypot(&[a[0] - b[0], a[1] - b[1]])
}
fn here(actor: &Enemy) -> Point {
    [actor.x, actor.z]
}
fn live(actor: &Enemy) -> bool {
    actor.hp > 0. && actor.t >= 0.
}
fn threat(actor: &Enemy) -> bool {
    live(actor) && matches!(actor.kind, Kind::Husk | Kind::Skitter | Kind::Bulwark)
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Survey {
    pub(crate) region: usize,
    ours: Gun,
    pub(crate) seed: u32,
    pub(crate) places: Vec<Point>,
    pub(crate) after: Option<u8>,
}

impl Survey {
    pub(crate) fn read(from: &mut Reader<'_>, seed: u32) -> Option<Option<Self>> {
        if from.0.is_empty() {
            return Some(None);
        }
        if from.whole()? != 0x4652_4e54 {
            return None;
        }
        let region = usize::from(from.count(0, 4)?);
        let ours = FACTION_KEYS[usize::from(from.count(0, 3)?)];
        let mut places = Vec::new();
        for _ in 0..from.count(0, 4)? {
            let at = [from.metres()?, from.metres()?];
            if at.iter().any(|value| value.abs() > 8000.) {
                return None;
            }
            places.push(at);
        }
        let after = if from.0.is_empty() { None } else { Some(crate::aftermath::read(from)?) };
        if !from.0.is_empty() {
            return None;
        }
        Some(Some(Self { region, ours, seed, places, after }))
    }

    fn pads(&self, land: &Land, exit: Point) -> (Vec<Point>, Random) {
        let mut random = Random { state: self.seed ^ 0x7d45_2209 };
        let mut pads = Vec::new();
        for &spot in &self.places {
            let valid = |[x, z]: Point| land.open(x, z) && land.reaches(x, z) && land.free(x, z, 0.45);
            let Some(at) = Some(spot)
                .filter(|&pt| valid(pt))
                .or_else(|| land.beside(&mut random, spot, 1., 8.).filter(|&pt| valid(pt)))
            else {
                continue;
            };
            if pads.iter().all(|&point| gap(point, at) > 12.) && gap(at, exit) > 8. {
                pads.push(at);
            }
        }
        (pads, random)
    }

    /// Plan the same staffed destinations the garrison will muster on. Road columns
    /// can use them at deployment without building another set of navigation fields.
    pub(crate) fn planned_posts(&self, land: &Land, mission: &crate::sortie::Sortie) -> Vec<Point> {
        let (pads, _) = self.pads(land, [mission.exit.x, mission.exit.z]);
        let roster = roster::Roster::plan(self, mission.level, Some(mission));
        pads.iter()
            .enumerate()
            .filter_map(|(id, &at)| (roster.task(id, pads.len()) == Some(Task::Post)).then_some(at))
            .collect()
    }

    pub(crate) const fn has(&self, flag: u8) -> bool {
        matches!(self.after, Some(bits) if bits & flag != 0)
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Task {
    Post,
    Rescue,
    Intel,
    Recover,
    Escort,
    Nest,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum State {
    Open,
    Moving,
    Held,
    Lost,
}

#[derive(Clone, Debug, PartialEq)]
struct Site {
    at: Point,
    task: Task,
    state: State,
    actor: Option<u32>,
    hull: Option<u32>,
    left: f64,
    progress: f64,
    alarm: bool,
    near: u32,
    covered: bool,
    contested: bool,
    escorted: bool,
    recorder: bool,
}
impl Site {
    const fn at(at: Point, task: Task) -> Self {
        Self {
            at,
            task,
            state: State::Open,
            actor: None,
            hull: None,
            left: 0.,
            progress: 0.,
            alarm: false,
            near: 0,
            covered: false,
            contested: false,
            escorted: false,
            recorder: false,
        }
    }
}
#[derive(Clone, Debug, PartialEq)]
struct Route {
    at: Point,
    road: Road,
}
#[derive(Clone, Copy, Debug, PartialEq)]
struct Strike {
    at: Point,
    left: f64,
    caller: u32,
}
/// One intervention per operation. The crew and the survivor are real, destructible actors.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Aid {
    Open,
    Escort(u32),
    Survivor { home: usize, until: f64 },
    Battery,
    Spent,
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Front {
    t: f64,
    region: usize,
    ours: Gun,
    defense: bool,
    after: Option<u8>,
    calls: calls::Calls,
    events: events::Events,
    wreck: Option<wreck::Loss>,
    random: Random,
    sites: Vec<Site>,
    routes: Vec<Route>,
    exit: Point,
    friends: Vec<Enemy>,
    details: Vec<infantry::Detail>,
    contacts: Vec<contact::Contact>,
    pub(crate) motors: MotorPool,
    roster: roster::Roster,
    pads: Vec<Point>,
    aid: Aid,
    intel: bool,
    approach: Option<(Point, f64)>,
    hands: [Hands<(usize, Task)>; SEATS],
    pulse: pulse::Pulse,
    strike: Option<Strike>,
    next_strike: f64,
    radio: Option<(&'static str, f64, Option<Point>)>,
    // The garrison acts after the bands have listened. These reports are heard on the following tick.
    pub(crate) pending: Vec<([f64; 3], f64)>,
    next_update: f64,
    next_raid: f64,
    raid: usize,
    evac: bool,
    rallied: bool,
}
impl Front {
    pub(crate) fn deploy(operation: &Operation, land: &Land) -> Option<Self> {
        let (survey, level, mission) = match operation {
            Operation::Sortie(sortie) => (sortie.survey.as_ref()?, sortie.level, Some(sortie)),
            Operation::Hold(h) => (h.survey.as_ref()?, h.level, None),
            Operation::Conquest(_) | Operation::Expedition(_) => return None,
        };
        let exit = [operation.exit().x, operation.exit().z];
        let (pads, random) = survey.pads(land, exit);
        let roster = roster::Roster::plan(survey, level, mission);
        let defense = mission.is_none();
        let mut routes = Vec::new();
        let mut sites = Vec::new();
        for (i, &at) in pads.iter().enumerate() {
            if let Some(task) = roster.task(i, pads.len()) {
                routes.push(Route { at, road: land.road(at, 2.5) });
                sites.push(Site::at(at, task));
            }
        }
        routes.push(Route { at: exit, road: land.road(exit, 3.) });
        let motors = if roster.hull(0).is_some() {
            MotorPool::with_roads(land, pads.iter().copied().chain([exit])).issued(survey.seed)
        } else {
            MotorPool::default()
        };
        Some(Self {
            t: 0.,
            region: survey.region,
            ours: survey.ours,
            defense,
            after: survey.after,
            calls: calls::Calls::default(),
            events: events::Events::new(survey.seed),
            wreck: None,
            random,
            sites,
            routes,
            exit,
            friends: Vec::new(),
            details: Vec::new(),
            contacts: Vec::new(),
            motors,
            roster,
            pads,
            aid: if matches!(operation, Operation::Sortie(mission) if mission.battery()) {
                Aid::Battery
            } else {
                Aid::Open
            },
            intel: survey.has(INTEL),
            approach: None,
            hands: [Hands::empty(); SEATS],
            pulse: pulse::Pulse::new(survey.seed, defense),
            strike: None,
            next_strike: f64::INFINITY,
            radio: None,
            pending: Vec::new(),
            next_update: 0.,
            next_raid: 1.,
            raid: 0,
            evac: false,
            rallied: false,
        })
    }
    /// Surveyed posts only. An empty pad or a section on the move cannot project friendly control.
    pub(crate) fn posts(&self) -> impl Iterator<Item = (Point, bool)> {
        // The casualty report can move to a fallen patroller. Territorial control stays
        // with the surveyed post, even if the last casualty died on a different road.
        self.sites[..self.base_count()]
            .iter()
            .zip(&self.routes)
            .filter(|(site, _)| site.task == Task::Post)
            .map(|(site, route)| (route.at, site.state != State::Lost))
    }

    pub(crate) fn sent_report(&self) -> bool {
        self.after.is_some()
            && self.sites.iter().any(|site| match site.task {
                Task::Post | Task::Intel => site.state == State::Held,
                Task::Escort => matches!(site.state, State::Moving | State::Held),
                _ => false,
            })
    }

    pub(crate) fn nest_call(&mut self, words: &'static str, at: Point) {
        if !self.evac {
            self.report(words, at);
        }
    }

    fn announce(&mut self, text: &'static str) {
        self.radio = Some((text, 4.5, None));
    }
    fn report(&mut self, text: &'static str, at: Point) {
        if self.radio.is_none() {
            self.radio = Some((text, 4.5, Some(at)));
        }
    }
    /// Award one advance warning on the next real approach. No position is predicted from player input.
    pub(crate) fn approach(&mut self, at: Point) {
        if self.intel && !self.evac && self.approach.is_none() {
            self.intel = false;
            self.approach = Some((at, self.t + 16.));
            self.announce("Intel. Lattice approach marked");
        }
    }

    /// Scale only the extra screen at a Defense gate. Unstaffed posts add nothing to the wave.
    pub(crate) fn screen(&self, size: u32) -> u32 {
        let guards = self
            .details
            .iter()
            .zip(&self.friends)
            .filter(|(detail, actor)| self.sites[detail.home].task == Task::Post && live(actor))
            .count() as u32;
        (size / 3).min(guards)
    }

    fn covering(&self, home: usize) -> bool {
        matches!(self.aid, Aid::Survivor { home: id, until } if home == id && self.evac && self.t < until)
    }
    pub(crate) fn release_field(&mut self, seat: usize) {
        self.hands[seat] = Hands::empty();
    }
    fn held(&self) -> usize {
        self.sites.iter().filter(|site| site.state == State::Held).count()
    }
    fn lost(&self) -> usize {
        self.sites.iter().filter(|site| site.state == State::Lost && site.task != Task::Intel).count()
    }
    fn base_count(&self) -> usize {
        self.routes.len() - 1
    }
    fn tick(&mut self, run: &mut Run, operation: &mut Operation, dt: f64) {
        self.t += dt;
        if let Some((_, left, _)) = &mut self.radio {
            *left -= dt;
            if *left <= 0. {
                self.radio = None;
            }
        }
        let calling = matches!(operation.exit().phase, Exit::Arriving | Exit::Closing | Exit::Gone);
        if !self.rallied {
            self.rallied = true;
            self.muster(run);
            self.stage_hulls(run);
            if let Operation::Sortie(sortie) = operation
                && let Some(at) = sortie.satellite()
            {
                self.sites.push(Site::at(at, Task::Nest));
                self.events.patrol = sortie.satellite_guard(run, at, self.region, self);
            }
        }
        if calling && !self.evac {
            self.evac = true;
            self.approach = None;
            if let Aid::Survivor { home, .. } = self.aid
                && self.sites[home].state == State::Held
                && self.line().any(|actor| Some(actor.id) == self.sites[home].actor)
            {
                self.aid = Aid::Survivor { home, until: self.t + 25. };
                self.announce("Survivors covering the pad. 25 seconds");
            } else if !self.friends.is_empty() {
                self.announce("Extraction. Hold your perimeter");
            }
        }
        if self.approach.is_some_and(|(_, until)| self.t >= until) {
            self.approach = None;
        }
        if self.evac
            && let Aid::Survivor { home, until } = self.aid
        {
            if !self.line().any(|actor| Some(actor.id) == self.sites[home].actor) {
                self.aid = Aid::Spent;
                self.announce("Survivor lost. Hold the pad");
            } else if until <= self.t {
                self.aid = Aid::Spent;
                self.announce("Cover ended. Survivors on watch");
            }
        }
        if self.t >= self.next_update {
            self.next_update += 0.25;
            self.update_sites(run, operation);
            self.command(run, operation);
            self.dispatch(run, operation);
            self.recon(run);
            self.distress(run, operation);
            self.acquire(run);
        } else if self.calling() {
            // A medic can finish on any simulation tick, including the last one before expiry.
            self.distress(run, operation);
        }
        self.falling(run);
        self.walkers(run, dt);
        self.fire_support(run, dt);
        self.drive(run, dt);
        if !self.defense {
            core::mem::swap(&mut self.pending, &mut run.works.noises);
        }
    }
}
impl Run {
    pub(crate) fn front_tick(&mut self, operation: &mut Operation, dt: f64) {
        if let Some(mut front) = self.front.take() {
            front.tick(self, operation, dt);
            self.front = Some(front);
        }
    }
}
