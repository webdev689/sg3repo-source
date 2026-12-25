//! A mission over open country, by the shape Helldivers 2 gives one: jobs in any order, then the way out, among
//! enemies who were there first. Every place they guard is in the orders, so the map the squad picks its landing on
//! shows exactly what stands there. `camps.rs` keeps those places, `bands.rs` everyone who walks, `breach.rs` whoever
//! answers a call, `level.rs` what a difficulty changes. The three jobs are stand-ins, the owner's to decide.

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
pub(crate) mod level;

use bands::Band;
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
enum Use {
    Start(usize),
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
            Self::Start(_) => 2.,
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
            Self::Open(_) | Self::Take(_) => soldier.search_speed(),
            Self::Lift(_) | Self::Put => 1.,
        }
    }
    const fn name(self) -> &'static str {
        match self {
            Self::Start(_) => "start",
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
    pub(crate) landing: [f64; 3],
    jobs: Vec<Job>,
    camps: Vec<Camp>,
    caches: Vec<Cache>,
    pub(crate) finds: Finds,
    pub(crate) exit: Transmitter,
    /// Everyone who walks: each camp's own, by its place among them, then the patrols and the packs.
    bands: Vec<Band>,
    random: Random,
    /// Each commander's, by seat.
    hands: [Hands<Use>; SEATS],
    /// Whose cell each has in their hands.
    carrying: [Option<usize>; SEATS],
    /// The share of the wait for the next patrol still to go.
    patrol: f64,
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
    /// machine's place, 1 with a camp's by its place in the list, or 2 with a cell's place and where it goes; and the
    /// caches, a point each. Last come the finds (`Finds::read`).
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
            let (y, solid) = (land.height(x, z) + high * 0.5, land.field.count());
            (land.open(x, z) && land.field.register([x, y, z], [wide, high, wide], 0., kind)).then_some(solid)
        };
        let mut camps = Vec::new();
        for _ in 0..from.count(0, 32)? {
            let size = Size::of(from.count(0, 3)?);
            let mut camp = Camp::new(size, from.metres()?, from.metres()?, LEVELS[level].guards[size as usize]);
            for _ in 0..from.count(0, 4)? {
                let at = [from.metres()?, from.metres()?];
                // Like a gate's bars, it stops bodies and not rounds: those are for the nest itself.
                camp.nests.push(camps::Nest::new(at, stand(at, camps::NEST, Solid::Gate)?));
            }
            if (size == Size::Post) != camp.nests.is_empty() {
                return None;
            }
            camps.push(camp);
        }
        let mut jobs = Vec::new();
        for _ in 0..from.count(1, 6)? {
            let task = from.count(0, 2)?;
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
        let mut caches = Vec::new();
        for _ in 0..from.count(0, 16)? {
            caches.push(Cache { x: from.metres()?, z: from.metres()?, opened: None });
        }
        let finds = Finds::read(&mut from)?;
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
            && jobs.iter().all(|job| beside([job.x, job.z]) && (job.task != Task::Carry || reached(job.to)))
            && camps.iter().all(|camp| beside([camp.x, camp.z]))
            && caches.iter().all(|cache| beside([cache.x, cache.z]))
            && finds.within(reached);
        whole.then(|| Self {
            t: 0.,
            level,
            landing,
            bands: camps.iter().map(|camp| Band::new([camp.x, camp.z])).collect(),
            jobs,
            camps,
            caches,
            finds,
            exit: Transmitter::new(exit[0], exit[1], arrival),
            random: Random { state: seed },
            hands: [Hands::empty(); SEATS],
            carrying: [None; SEATS],
            patrol: 0.4,
            raids: Vec::new(),
            haul: HAULED,
            call: None,
            wait: 0.,
            breach: None,
            outcome: None,
        })
    }

    const fn rules(&self) -> &'static Level {
        &LEVELS[self.level]
    }

    /// Whether a commander's hands are full: no running, and whatever else they do puts the cell down.
    pub(crate) const fn laden(&self, seat: usize) -> bool {
        self.carrying[seat].is_some()
    }

    /// What E does where the player stands.
    fn offers(&self, run: &Run) -> Option<Use> {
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
            free && job.task != Task::Nest && near(x, z)
        });
        if let Some(id) = job {
            return Some(if self.jobs[id].task == Task::Machine { Use::Start(id) } else { Use::Lift(id) });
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
            Use::Start(id) => {
                self.jobs[id].state = State::Running;
                run.cue("signal");
                let packs = (RUNS / RAID_GAP) as u32;
                self.raids.extend((0..packs).map(|n| self.t + 2. + f64::from(n) * RAID_GAP));
            }
            Use::Lift(id) => {
                self.carrying[run.seat] = Some(id);
                run.sound("equip");
            }
            Use::Load(id) => {
                (self.carrying[run.seat], self.jobs[id].cell) = (None, self.jobs[id].to);
                self.finish(run, id);
            }
            Use::Put => self.put_down(run),
            Use::Open(id) => {
                self.caches[id].opened = Some(self.t);
                run.resupply(self.caches[id].x, self.caches[id].z);
            }
            Use::Take(id) => self.finds.take(run, id, self.t),
            Use::Call => {
                self.exit.call();
                run.cue("signal");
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
            self.jobs[id].cell = [run.player.x, run.player.z];
            run.sound("equip");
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
    fn finish(&mut self, run: &mut Run, id: usize) {
        self.jobs[id].state = State::Done;
        run.cue("heal");
        if self.jobs.iter().all(|job| job.state == State::Done) {
            self.exit.unlock();
        }
    }

    pub(crate) fn tick(&mut self, run: &mut Run, dt: f64) {
        self.t += dt;
        self.tend_camps(run, dt);
        for id in 0..self.jobs.len() {
            let job = &mut self.jobs[id];
            let done = match (job.task, job.state) {
                (Task::Nest, State::Open) => self.camps[job.camp].cleared.is_some(),
                (Task::Machine, State::Running) => {
                    // It waits for one of the squad to stay by it.
                    if run.guarded(job.x, job.z, BESIDE) {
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
                self.finish(run, id);
            }
        }
        self.tend_bands(run);
        self.tend_calls(run, dt);
        self.send(run, dt);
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
        out.open("jobs", "[");
        for (id, job) in self.jobs.iter().enumerate() {
            out.open("", "{");
            let (task, state) = match job.task {
                Task::Machine => ("machine", job.state),
                Task::Nest => ("nest", job.state),
                Task::Carry => ("carry", job.state),
            };
            out.text("task", task);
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
                out.number("span", RUNS);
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
        self.finds.write(out, run.seat);
        self.exit.write(out);
        // Whether anyone is after the player, for the music.
        out.flag("hunted", self.bands.iter().any(|band| band.count > 0 && band.wary(self.t)));
        self.write_calls(out);
        self.hands[run.seat].write(out, self.offers(run).map(|what| (what, what.seconds())), Use::name);
        write_outcome(out, run.dead, self.outcome);
        out.close("}");
    }

    /// Ground between `near` and `far` metres from a soldier for `width` metres of them to come up on, out of sight
    /// if there is any: a dozen looks for that, then the furthest there was. `toward` keeps them to one side.
    fn cover(&mut self, run: &Run, me: [f64; 3], [near, far]: [f64; 2], toward: Option<[f64; 2]>) -> Option<[f64; 2]> {
        let land = run.land.as_ref()?;
        let ahead = toward.map(|[x, z]| libm::atan2(x - me[0], z - me[2]));
        let (mut best, mut most, mut looks) = (None, 0., 0);
        for _ in 0..90 {
            let turn = (self.random.draw() - 0.5) * core::f64::consts::TAU;
            // Half a turn either way, or a quarter of one about the side they come from.
            let bearing = ahead.map_or(turn, |ahead| ahead + turn * 0.25);
            let out = near + (far - near) * self.random.draw();
            let (x, z) = (me[0] + out * libm::sin(bearing), me[2] + out * libm::cos(bearing));
            let free = land.free(x, z, 0.6) && land.reaches(x, z);
            if !free || !run.vacant(near * 0.6, |by, on| apart([by, on], [x, z])) {
                continue;
            }
            if !land.sees(me, [x, land.height(x, z) + 1.6, z]) {
                return Some([x, z]);
            }
            if out > most {
                (best, most) = (Some([x, z]), out);
            }
            looks += 1;
            if looks > 12 {
                break;
            }
        }
        best
    }

    /// Ground within `far` metres of a place that a creature can stand on, and get to.
    fn beside(&mut self, land: &Land, [x, z]: [f64; 2], near: f64, far: f64) -> Option<[f64; 2]> {
        (0..40).find_map(|_| {
            let (turn, out) = (self.random.draw() * core::f64::consts::TAU, near + (far - near) * self.random.draw());
            let at = [x + out * libm::sin(turn), z + out * libm::cos(turn)];
            (land.free(at[0], at[1], 0.4) && land.reaches(at[0], at[1])).then_some(at)
        })
    }
}

fn apart([x, z]: [f64; 2], [tx, tz]: [f64; 2]) -> f64 {
    hypot(&[x - tx, z - tz])
}
