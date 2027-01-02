//! A mission over open country, by the shape Helldivers 2 gives one: jobs in any order, then the way out, among
//! enemies who were there first. The briefing marks the posts and camps. Room nests are found on the ground.
//! `camps.rs` keeps marked sites, `dens.rs` occupied rooms, `bands.rs` everyone who walks, `breach.rs` whoever
//! answers a call, `level.rs` what a difficulty changes. Field assignments live in orders.rs.

use crate::destruction::field::Kind as Solid;
use crate::extraction::{CIRCLE, Phase as Exit, Transmitter};
use crate::json::Writer;
use crate::land::Land;
use crate::maths::{Random, hypot, max, mix};
use crate::operation::{Hands, Outcome, write_moment, write_outcome};
use crate::parts::Action;
use crate::run::Run;
use crate::spoils::{Finds, TAKES};
use crate::squad::SEATS;
use crate::whole::Reader;
use alloc::vec::Vec;

pub(crate) mod bands;
mod breach;
mod camps;
mod dens;
pub(crate) mod level;
#[cfg(test)]
mod order_tests;
mod orders;
use orders::{Detail, Order};

use bands::Band;
use bands::director::FieldDirector;
use bands::intelligence::Intelligence;
use bands::travel::{Flank, Travel};
pub(crate) use bands::{Lead, Roam};
use breach::{Breach, Call};
use camps::{Camp, Size};
use level::{LEVELS, Level};

/// The form `Sortie::read` takes.
pub const FORM: i32 = 2;

/// How many times the squad can bring one of its own back, by difficulty. A stand-in.
pub(crate) const REVIVES: [u32; 5] = [5, 4, 4, 3, 3];
/// Seconds a machine runs, and how near a soldier must stay for it to, metres.
const RUNS: f64 = 60.;
const BESIDE: f64 = 25.;
/// Seconds from one pack to the next that comes for whoever started one.
const RAID_GAP: f64 = 9.;
/// Seconds a cell is carried before the first pack comes for who has it, and from each pack to the next.
const HAULED: f64 = 3.;
const HAUL_GAP: f64 = 22.;
/// The same once the way out is called: at first, and by the time it is there.
const PRESS_GAPS: [f64; 2] = [12., 6.];
/// Half a machine's width, and how high it stands.
const CORE: f64 = 1.6;
const CORE_HIGH: f64 = 3.2;
/// From how near something is worked, metres.
const REACH: f64 = 3.6;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Task {
    /// A machine to start and stand by until it has finished.
    Machine,
    /// A camp whose nests are to be destroyed.
    Nest,
    /// A cell to carry from one place to another.
    Carry,
    Station,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum State {
    Open,
    Running,
    Done,
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Job {
    task: Task,
    x: f64,
    z: f64,
    /// Where its cell goes, and where that lies now.
    to: [f64; 2],
    cell: [f64; 2],
    /// Whose nests they are.
    camp: usize,
    state: State,
    /// Seconds its machine has still to run.
    left: f64,
}

/// Supplies someone left there, to be opened once.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Cache {
    x: f64,
    z: f64,
    opened: Option<f64>,
}

/// What the player can do where they stand, held for a moment.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Use {
    Start(usize),
    Station(usize),
    Lift(usize),
    Load(usize),
    Put,
    Open(usize),
    Take(usize),
    Call,
}

impl Use {
    const fn seconds(self) -> f64 {
        match self {
            Self::Start(_) | Self::Station(_) => 2.,
            Self::Load(_) => 1.5,
            Self::Call | Self::Open(_) => 1.,
            Self::Lift(_) => 0.6,
            Self::Take(_) => TAKES,
            Self::Put => 0.3,
        }
    }
    /// How fast this soldier goes about it.
    fn speed(self, soldier: crate::soldier::Soldier) -> f64 {
        match self {
            Self::Start(_) | Self::Load(_) | Self::Call => 1. / soldier.repair_time(),
            Self::Open(_) | Self::Take(_) | Self::Station(_) => soldier.search_speed(),
            Self::Lift(_) | Self::Put => 1.,
        }
    }
    const fn name(self) -> &'static str {
        match self {
            Self::Start(_) => "start",
            Self::Station(_) => "station",
            Self::Lift(_) => "lift",
            Self::Load(_) => "load",
            Self::Put => "put",
            Self::Open(_) => "open",
            Self::Take(_) => "take",
            Self::Call => "call",
        }
    }
}

/// The mission as it stands.
#[derive(Clone, Debug, PartialEq)]
pub struct Sortie {
    /// Seconds into it.
    t: f64,
    pub(crate) level: usize,
    pub(crate) survey: Option<crate::front::Survey>,
    pub(crate) landing: [f64; 3],
    jobs: Vec<Job>,
    order: Order,
    detail: Detail,
    camps: Vec<Camp>,
    quarters: dens::Quarters,
    caches: Vec<Cache>,
    pub(crate) finds: Finds,
    pub(crate) exit: Transmitter,
    /// Camps and room nests own stable band slots. Patrols and packs share the reusable slots after them.
    bands: Vec<Band>,
    random: Random,
    /// Each commander's, by seat.
    pub(crate) hands: [Hands<Use>; SEATS],
    /// Whose cell each has in their hands.
    carrying: [Option<usize>; SEATS],
    /// Where the commanders have already travelled, and when a band can cross their route.
    travel: alloc::boxed::Box<Travel>,
    director: alloc::boxed::Box<FieldDirector>,
    intelligence: alloc::boxed::Box<Intelligence>,
    /// Second elements of split raids. These share the raid's original head count.
    flanks: Vec<Flank>,
    /// When the packs to come for the player do, and the seconds a cell is still to be carried before the next.
    raids: Vec<f64>,
    haul: f64,
    call: Option<Call>,
    /// Seconds until another call can be made.
    wait: f64,
    breach: Option<Breach>,
    pub(crate) outcome: Option<Outcome>,
}

impl Sortie {
    /// The mission `bytes` describe on this ground, with its machines and nests put there, or nothing where they do
    /// not fit it. Whole numbers of four bytes: the form, the seed, the seconds the way out takes to arrive and the
    /// difficulty from 0 to 4; then points in millimetres: the landing, with the way it faces in millionths of a
    /// radian clockwise from north, and the way out. Then three lists, each its count first: the camps, each its size
    /// from 0, a post, to 3, its middle, and its nests as a count and a point each; the jobs, each 0 with a
    /// machine's place, 1 with a camp index, 2 with a cell and socket, or 3 with a station location. A tagged
    /// order can precede the job list, and a buried objective has a ramp point after it. Then come the
    /// caches, a point each, the finds (`Finds::read`) and an optional field survey.
    #[must_use]
    pub fn read(bytes: &[u8], land: &mut Land) -> Option<Self> {
        let mut from = Reader(bytes);
        if from.whole()? != FORM {
            return None;
        }
        let seed = from.whole()?.cast_unsigned();
        let arrival = f64::from(from.count(1, 600)?);
        let level = usize::from(from.count(0, 4)?);
        let landing = [from.metres()?, from.metres()?, from.turn()?];
        let exit = [from.metres()?, from.metres()?];
        let mut stand = |[x, z]: [f64; 2], [wide, high]: [f64; 2], kind: Solid| {
            // What is built stands level on a footing. What grew there follows the ground.
            let level = land.height(x, z);
            let [low, top] = if kind == Solid::Shell { land.under(x, z, wide * 0.5) } else { [level; 2] };
            let (tall, solid) = (top - low + high, land.field.count());
            let stands = land.field.register([x, low + tall * 0.5, z], [wide, tall, wide], 0., kind);
            (land.open(x, z) && stands).then_some(solid)
        };
        let mut camps = Vec::new();
        for _ in 0..from.count(0, 32)? {
            let size = Size::of(from.count(0, 3)?);
            let mut camp = Camp::new(size, from.metres()?, from.metres()?, LEVELS[level].guards[size as usize]);
            for _ in 0..from.count(0, 4)? {
                let at = [from.metres()?, from.metres()?];
                // It stops bodies and not rounds: those are for the nest itself.
                camp.nests.push(camps::Nest::new(at, stand(at, camps::NEST, Solid::Nest)?));
            }
            if (size == Size::Post) != camp.nests.is_empty() {
                return None;
            }
            camps.push(camp);
        }
        let mut jobs = Vec::new();
        let (order, count) = Order::read(&mut from)?;
        for _ in 0..count {
            let task = from.count(0, 3)?;
            let mut job = Job {
                task: Task::Machine,
                x: 0.,
                z: 0.,
                to: [0.; 2],
                cell: [0.; 2],
                camp: 0,
                state: State::Open,
                left: RUNS,
            };
            if task == 1 {
                let id = usize::from(from.count(0, 31)?);
                let camp = camps.get(id).filter(|camp| !camp.nests.is_empty())?;
                job = Job { task: Task::Nest, x: camp.x, z: camp.z, camp: id, ..job };
            } else {
                let at = [from.metres()?, from.metres()?];
                [job.x, job.z] = at;
                if task == 0 {
                    stand(at, [CORE * 2., CORE_HIGH], Solid::Shell)?;
                } else if task == 3 {
                    job.task = Task::Station;
                } else {
                    (job.task, job.cell, job.to) = (Task::Carry, at, [from.metres()?, from.metres()?]);
                }
            }
            // Whoever stands at the job's own place holds it.
            for camp in camps.iter_mut().filter(|camp| camp.nests.is_empty() && task != 1) {
                let near = |[x, z]: [f64; 2]| apart([camp.x, camp.z], [x, z]) < camp.radius();
                if near([job.x, job.z]) || (task == 2 && near(job.to)) {
                    camp.garrison(jobs.len(), LEVELS[level].garrison);
                }
            }
            jobs.push(job);
        }
        if !order.matches(&jobs) {
            return None;
        }
        let mut detail = Detail::default();
        if order == Order::Roots {
            detail.entry = Some([from.metres()?, from.metres()?]);
        }
        let mut caches = Vec::new();
        for _ in 0..from.count(0, 16)? {
            caches.push(Cache { x: from.metres()?, z: from.metres()?, opened: None });
        }
        let finds = Finds::read(&mut from)?;
        let survey = crate::front::Survey::read(&mut from, seed)?;
        if !from.0.is_empty() {
            return None;
        }
        land.lead(landing[0], landing[1], land.step * 1.5);
        let reached = |[x, z]: [f64; 2]| land.free(x, z, 0.38) && land.reaches(x, z);
        // A machine stands on its own sample: whether it is reached is asked beside it.
        let beside = |[x, z]: [f64; 2]| {
            let far = CORE + land.step;
            [[far, 0.], [-far, 0.], [0., far], [0., -far]].into_iter().any(|[dx, dz]| reached([x + dx, z + dz]))
        };
        let whole = reached([landing[0], landing[1]])
            && reached(exit)
            && detail.entry.is_none_or(reached)
            && jobs.iter().all(|job| beside([job.x, job.z]) && (job.task != Task::Carry || reached(job.to)))
            && camps.iter().all(|camp| beside([camp.x, camp.z]))
            && caches.iter().all(|cache| beside([cache.x, cache.z]))
            && finds.within(land, reached);
        if !whole {
            return None;
        }
        let quarters = dens::Quarters::plan(land, &finds, seed, [landing[0], landing[1]], exit, level);
        let mut bands: Vec<_> = camps.iter().map(|camp| Band::new([camp.x, camp.z])).collect();
        quarters.reserve(&mut bands);
        let mut sortie = Self {
            order,
            detail,
            t: 0.,
            level,
            survey,
            landing,
            bands,
            quarters,
            jobs,
            camps,
            caches,
            finds,
            exit: Transmitter::new(exit[0], exit[1], arrival),
            random: Random { state: seed },
            hands: [Hands::empty(); SEATS],
            carrying: [None; SEATS],
            travel: alloc::boxed::Box::new(Travel::new(seed)),
            director: alloc::boxed::Box::new(FieldDirector::new(seed)),
            intelligence: alloc::boxed::Box::default(),
            flanks: Vec::new(),
            raids: Vec::new(),
            haul: HAULED,
            call: None,
            wait: 0.,
            breach: None,
            outcome: None,
        };
        sortie.populate(land);
        let span = sortie.span();
        for job in &mut sortie.jobs {
            job.left = span;
        }
        Some(sortie)
    }

    const fn rules(&self) -> &'static Level {
        &LEVELS[self.level]
    }

    /// Whether a commander's hands are full: no running, and whatever else they do puts the cell down.
    pub(crate) const fn laden(&self, seat: usize) -> bool {
        self.carrying[seat].is_some()
    }

    /// What E does where the player stands.
    pub(crate) fn offers(&self, run: &Run) -> Option<Use> {
        let near = |x: f64, z: f64| run.near(x, z) < REACH;
        if self.outcome.is_some() || run.occupied() {
            return None;
        }
        if let Some(id) = self.carrying[run.seat] {
            let [x, z] = self.jobs[id].to;
            return Some(if near(x, z) { Use::Load(id) } else { Use::Put });
        }
        // Whoever is down in reach comes first.
        if run.attends() {
            return None;
        }
        let mut jobs = self.jobs.iter().enumerate();
        let job = jobs.position(|(id, job)| {
            let [x, z] = if job.task == Task::Carry { job.cell } else { [job.x, job.z] };
            let free = job.state == State::Open && !self.carrying.contains(&Some(id));
            free && job.task != Task::Nest && near(x, z) && self.can_work(id, run)
        });
        if let Some(id) = job {
            return match self.jobs[id].task {
                Task::Machine => Some(Use::Start(id)),
                Task::Station => Some(Use::Station(id)),
                Task::Carry => Some(Use::Lift(id)),
                Task::Nest => None,
            };
        }
        if let Some(id) = self.caches.iter().position(|cache| cache.opened.is_none() && near(cache.x, cache.z)) {
            return Some(Use::Open(id));
        }
        if let Some(id) = self.finds.near(run) {
            return Some(Use::Take(id));
        }
        (self.exit.phase == Exit::Ready && near(self.exit.x, self.exit.z)).then_some(Use::Call)
    }

    fn act(&mut self, run: &mut Run, what: Use) {
        match what {
            Use::Station(id) => self.station(id),
            Use::Start(id) => {
                self.jobs[id].state = State::Running;
                let packs = (self.span() / RAID_GAP) as u32;
                self.raids.extend((0..packs).map(|n| self.t + 2. + f64::from(n) * RAID_GAP));
            }
            Use::Lift(id) => {
                self.carrying[run.seat] = Some(id);
            }
            Use::Load(id) => {
                (self.carrying[run.seat], self.jobs[id].cell) = (None, self.jobs[id].to);
                self.finish(id);
            }
            Use::Put => self.put_down(run),
            Use::Open(id) => {
                self.caches[id].opened = Some(self.t);
                run.resupply(self.caches[id].x, self.caches[id].z);
            }
            Use::Take(id) => self.finds.take(run, id),
            Use::Call => {
                self.exit.call();
                // More come for as long as it takes, and faster all the while.
                let (whole, mut at) = (self.exit.wait(), 3.);
                while at < whole {
                    self.raids.push(self.t + at);
                    at += mix(PRESS_GAPS[0], PRESS_GAPS[1], at / whole);
                }
            }
        }
    }

    pub(crate) fn put_down(&mut self, run: &mut Run) {
        if let Some(id) = self.carrying[run.seat].take() {
            self.jobs[id].cell = run.inside_position().unwrap_or([run.player.x, run.player.z]);
        }
    }

    /// The controls held on what E does here. Hands that fight have let the cell go first.
    pub(crate) fn work(&mut self, run: &mut Run, held: bool, dt: f64) {
        if self.laden(run.seat)
            && (matches!(run.action, Action::Fire | Action::Throw | Action::Frag) || run.blade.active())
        {
            self.put_down(run);
        }
        let mut hands = self.hands[run.seat];
        let offered = held.then(|| self.offers(run)).flatten();
        let dt = dt * offered.map_or(1., |what| what.speed(run.soldier));
        if let Some(what) = hands.work(held, || offered.map(|what| (what, what.seconds())), dt) {
            self.act(run, what);
        }
        self.hands[run.seat] = hands;
    }

    /// A job is done, and with the last of them the way out is open.
    fn finish(&mut self, id: usize) {
        self.jobs[id].state = State::Done;
        if self.jobs.iter().all(|job| job.state == State::Done) {
            self.exit.unlock();
        }
    }

    pub(crate) fn tick(&mut self, run: &mut Run, dt: f64) {
        self.t += dt;
        self.tend_camps(run, dt);
        self.tend_dens(run, dt);
        self.assignment(run);
        for id in 0..self.jobs.len() {
            let contested = self.jobs[id].state == State::Running && self.contested(run, &self.jobs[id]);
            let job = &mut self.jobs[id];
            let done = match (job.task, job.state) {
                (Task::Nest, State::Open) => self.camps[job.camp].cleared.is_some(),
                (Task::Machine, State::Running) => {
                    // It waits for one of the squad to stay by it.
                    if !contested && run.guarded(job.x, job.z, BESIDE) {
                        job.left = max(0., job.left - dt);
                    }
                    job.left == 0.
                }
                (Task::Carry, State::Open) if self.carrying.contains(&Some(id)) => {
                    self.haul -= dt;
                    if self.haul <= 0. {
                        self.haul = HAUL_GAP;
                        self.raids.push(self.t);
                    }
                    false
                }
                _ => false,
            };
            if done {
                if self.order == Order::Battery
                    && id == 2
                    && let Some(front) = run.front.as_mut()
                {
                    front.battery_ready();
                }
                self.finish(id);
            }
        }
        self.intelligence_tick(run);
        self.tend_bands(run);
        self.tend_calls(run, dt);
        self.send(run);
        if self.exit.tick(dt) {
            let inside = run.board(self.exit.x, self.exit.z, CIRCLE);
            self.outcome = Some(if inside { Outcome::Out } else { Outcome::Left });
        }
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>, run: &Run) {
        fn point(out: &mut Writer<'_>, x: f64, z: f64) {
            out.number("x", x);
            out.number("z", z);
        }
        out.open("sortie", "{");
        out.number("t", self.t);
        out.whole("level", self.level as u32);
        if self.order != Order::Classic {
            out.whole("order", self.order as u32);
        }
        out.open("jobs", "[");
        for (id, job) in self.jobs.iter().enumerate() {
            out.open("", "{");
            let (task, state) = match job.task {
                Task::Station => ("station", job.state),
                Task::Machine => ("machine", job.state),
                Task::Nest => ("nest", job.state),
                Task::Carry => ("carry", job.state),
            };
            out.text("task", task);
            self.assignment_state(out, run, id, job);
            point(out, job.x, job.z);
            out.text(
                "state",
                match state {
                    State::Open => "open",
                    State::Running => "running",
                    State::Done => "done",
                },
            );
            if job.task == Task::Machine {
                out.number("left", job.left);
                out.number("span", self.span());
                out.number("beside", BESIDE);
            }
            if job.task == Task::Nest {
                out.whole("camp", job.camp as u32);
            }
            if job.task == Task::Carry {
                for (key, [x, z]) in [("to", job.to), ("cell", job.cell)] {
                    out.open(key, "{");
                    point(out, x, z);
                    out.close("}");
                }
                out.flag("held", self.carrying[run.seat] == Some(id));
                let other = (0..SEATS).find(|&seat| seat != run.seat && self.carrying[seat] == Some(id));
                if let Some(pad) = other.and_then(|seat| run.pad(seat)) {
                    out.whole("by", pad);
                }
            }
            out.close("}");
        }
        out.close("]");
        out.open("camps", "[");
        for camp in &self.camps {
            camp.write(out);
        }
        out.close("]");
        out.open("caches", "[");
        for cache in &self.caches {
            out.open("", "{");
            point(out, cache.x, cache.z);
            write_moment(out, "opened", cache.opened);
            out.close("}");
        }
        out.close("]");
        let offer = self.offers(run);
        if let Some(Use::Station(id) | Use::Start(id)) = offer
            && self.order != Order::Classic
        {
            out.whole("offered", id as u32);
        }
        let target = if let Some(Use::Take(id)) = offer { Some(id) } else { None };
        self.finds.write(out, run, target);
        self.exit.write(out);
        // Whether anyone is after the player, for the music.
        out.flag("hunted", self.bands.iter().any(|band| band.count > 0 && band.wary(self.t)));
        self.write_calls(out);
        out.unseen(|out| {
            self.write_travel(out, run);
            self.write_director(out);
            self.write_intelligence(out);
        });
        self.write_trace(out);
        self.hands[run.seat].write(out, offer.map(|what| (what, what.seconds())), Use::name);
        write_outcome(out, run.dead, self.outcome);
        out.close("}");
    }
}

fn apart([x, z]: [f64; 2], [tx, tz]: [f64; 2]) -> f64 {
    hypot(&[x - tx, z - tz])
}
