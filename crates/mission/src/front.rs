//! On a Lattice front the garrison has its own route, casualties, vehicles and ammunition.
//! All decisions run once on the shared mission clock. Orders missing the optional survey trailer
//! retain their old behaviour, including replay and test missions. Conquest keeps its two armies.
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
mod contact;
mod infantry;
mod pulse;
#[cfg(test)]
mod tests;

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
    region: usize,
    ours: Gun,
    seed: u32,
    places: Vec<Point>,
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
        Some(Some(Self { region, ours, seed, places }))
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
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Front {
    t: f64,
    region: usize,
    ours: Gun,
    level: usize,
    defense: bool,
    random: Random,
    sites: Vec<Site>,
    routes: Vec<Route>,
    exit: Point,
    friends: Vec<Enemy>,
    details: Vec<infantry::Detail>,
    contacts: Vec<contact::Contact>,
    pub(crate) motors: MotorPool,
    deployment: usize,
    next_car: f64,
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
    blue_losses: u32,
    rallied: bool,
}
impl Front {
    pub(crate) fn deploy(operation: &Operation, land: &Land) -> Option<Self> {
        let (survey, level, defense) = match operation {
            Operation::Sortie(sortie) => (sortie.survey.as_ref()?, sortie.level, false),
            Operation::Hold(h) => (h.survey.as_ref()?, h.level, true),
            Operation::Conquest(_) | Operation::Expedition(_) => return None,
        };
        let exit = [operation.exit().x, operation.exit().z];
        let mut random = Random { state: survey.seed ^ 0x7d45_2209 };
        let mut routes = Vec::new();
        for &spot in &survey.places {
            let valid = |[x, z]: Point| land.open(x, z) && land.reaches(x, z) && land.free(x, z, 0.45);
            let Some(at) = Some(spot)
                .filter(|&pt| valid(pt))
                .or_else(|| land.beside(&mut random, spot, 1., 8.).filter(|&pt| valid(pt)))
            else {
                continue;
            };
            if routes.iter().all(|route: &Route| gap(route.at, at) > 12.) && gap(at, exit) > 8. {
                routes.push(Route { at, road: land.road(at, 2.5) });
            }
        }
        let mut sites = Vec::new();
        for (i, route) in routes.iter().enumerate() {
            let task = if !defense && i == 1 { Task::Rescue } else { Task::Post };
            sites.push(Site::at(route.at, task));
        }
        routes.push(Route { at: exit, road: land.road(exit, 3.) });
        let motors = MotorPool::with_roads(routes.iter().map(|route| (route.at, route.road.clone())));
        Some(Self {
            t: 0.,
            region: survey.region,
            ours: survey.ours,
            level,
            defense,
            random,
            sites,
            routes,
            exit,
            friends: Vec::new(),
            details: Vec::new(),
            contacts: Vec::new(),
            motors,
            deployment: 0,
            next_car: 0.,
            hands: [Hands::empty(); SEATS],
            pulse: pulse::Pulse::new(survey.seed, defense),
            strike: None,
            next_strike: 18.,
            radio: None,
            pending: Vec::new(),
            next_update: 0.,
            next_raid: 1.,
            raid: 0,
            evac: false,
            blue_losses: 0,
            rallied: false,
        })
    }
    fn announce(&mut self, text: &'static str) {
        self.radio = Some((text, 4.5, None));
    }
    fn report(&mut self, text: &'static str, at: Point) {
        if self.radio.is_none() {
            self.radio = Some((text, 4.5, Some(at)));
        }
    }
    /// Intelligence can thin an incoming wave, but only a surviving unit can physically respond.
    fn relief(&self) -> bool {
        self.sites
            .iter()
            .any(|site| site.state == State::Held && matches!(site.task, Task::Post | Task::Escort | Task::Recover))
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
            if let Operation::Sortie(sortie) = &*operation
                && let Some(at) = sortie.satellite()
            {
                self.sites.push(Site::at(at, Task::Nest));
                if self.region == 4
                    && self.level >= 2
                    && !run.host.iter().any(|actor| actor.kind == Kind::Bulwark)
                    && let Some(land) = &run.land
                    && let Some([x, z]) = (0..24).find_map(|_| {
                        let [x, z] = land.beside(&mut self.random, at, 9., 21.)?;
                        (land.free(x, z, 2.4)
                            && land.ceiling(x, z, 2.4, run.grade(x, z)) > run.grade(x, z) + 5.
                            && run.vacant(70., |a, b| gap([x, z], [a, b])))
                        .then_some([x, z])
                    })
                {
                    run.spawn(Kind::Bulwark, x, z, 0.75);
                }
            }
        }
        if calling && !self.evac {
            self.evac = true;
            self.announce(if self.relief() { "Relief moving to extraction" } else { "Extraction has no relief" });
        }
        if self.t >= self.next_update {
            self.next_update += 0.25;
            self.update_sites(run, operation);
            self.command(run, operation);
            self.dispatch(run, operation);
            self.acquire(run);
        }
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
