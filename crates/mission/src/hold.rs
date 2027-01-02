//! A mission to hold a place: a minute to set up, a machine to keep standing until it has finished, then the way out.
//! It runs on its own ground (`land.rs`) with every shared system as the intro has it, and its script is all here.

mod engineering;
mod state;
use crate::destruction::field::Kind as Solid;
use crate::extraction::{CIRCLE, Phase as Exit, Transmitter};
use crate::foes::siege::Quarry;
use crate::land::Land;
use crate::maths::{Random, hypot, max, mix};
use crate::operation::{Hands, Outcome};
use crate::parts::Status;
use crate::run::Run;
use crate::sortie::level::LEVELS as HORDE;
use crate::spoils::{Finds, TAKES};
use crate::squad::SEATS;
use crate::whole::Reader;
use alloc::vec::Vec;
use core::f64::consts::TAU;
use engineering::{Fort, Work};

/// The form `Hold::read` takes.
pub const FORM: i32 = 1;

// Stand-ins, every one the owner's to decide.
/// Seconds to set up, and that the machine runs after them.
const READY: f64 = 60.;
const RUNS: f64 = 300.;
/// What the machine and a gate take before they fall.
const MACHINE: f64 = 1500.;
const GATE: f64 = 420.;
/// How many come first and last, and the seconds from a wave to the next, first and last.
const COUNTS: [f64; 2] = [11., 27.];
const GAPS: [f64; 2] = [24., 15.];
/// What each difficulty makes of those counts, Easy to Grim, and the most creatures alive at once.
const LEVELS: [(f64, usize); 5] = [(0.6, 34), (1.05, 48), (1.5, 60), (1.95, 68), (2.3, 72)];
/// How many strike the machine at once, and how many one gate. The rest press in behind them.
const STRIKERS: [usize; 2] = [5, 4];
/// How far apart those of a wave start, metres, and the seconds until any there was no room for try again.
const WIDE: f64 = 12.;
const AGAIN: f64 = 2.;
/// How many times the squad can bring one of its own back, by difficulty.
pub(crate) const REVIVES: [u32; 5] = [3, 3, 2, 2, 2];
/// Seconds a wave is called before it is there.
const WARNING: f64 = 5.;
/// Once the machine has finished: how many come at a time, and the seconds between.
const PRESS: f64 = 10.;
const PRESS_GAP: f64 = 10.;
/// How far beyond its gate a wave starts, metres, and how much further it may.
const OUT: f64 = 50.;
const OUT_MORE: f64 = 12.;

/// Half the machine's width, how high it stands, half a gate's opening and depth, and how high its bars do.
const CORE: f64 = 1.6;
const CORE_HIGH: f64 = 3.2;
const OPENING: f64 = 6.;
const THICK: f64 = 0.3;
const BARS: f64 = 7.8;
/// From how near a gate and the transmitter are worked, metres.
const REACH: f64 = 3.;
/// How far from a gate squadmates wait, and the furthest one stands from the player they follow, metres.
const BACK: f64 = 2.4;
const FOLLOW: f64 = 5.4;
/// Seconds that E is held to open a gate, to shut one, and to call the way out.
const OPENS: f64 = 0.6;
const SHUTS: f64 = 1.2;
const CALLS: f64 = 1.;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Phase {
    Ready,
    Held,
    Done,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Bars {
    Open,
    Shut,
    Broken,
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Gate {
    x: f64,
    z: f64,
    /// The way out through it, `[x, z]`.
    out: [f64; 2],
    inner: bool,
    /// Its place among the land's solids.
    solid: usize,
    bars: Bars,
    braced: bool,
    hp: f64,
    struck: Option<f64>,
    called: Option<f64>,
}

impl Gate {
    /// Metres beyond its bars, or on this side of them where it is less than none.
    fn beyond(&self, [x, z]: [f64; 2]) -> f64 {
        (x - self.x) * self.out[0] + (z - self.z) * self.out[1]
    }

    // A gate end is a service panel, even during an outage or with the last kit spent.
    fn panel(&self, x: f64, z: f64) -> bool {
        let along = ((x - self.x) * self.out[1] - (z - self.z) * self.out[0]).abs();
        (4.0..=6.35).contains(&along)
    }

    /// Metres from a point to its bars.
    fn gap(&self, x: f64, z: f64) -> f64 {
        let ([ox, oz], [dx, dz]) = (self.out, [x - self.x, z - self.z]);
        let along = max(0., (dx * oz - dz * ox).abs() - OPENING);
        hypot(&[along, max(0., (dx * ox + dz * oz).abs() - THICK)])
    }
}

/// A wave: when it is there, at which gates, and how many come.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Wave {
    at: f64,
    gates: [Option<usize>; 2],
    count: u32,
    called: bool,
}

/// What the player can do where they stand, held for a moment.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Use {
    Open(usize),
    Shut(usize),
    Take(usize),
    Work(Work),
    Call,
}

impl Use {
    const fn seconds(self) -> f64 {
        match self {
            Self::Open(_) => OPENS,
            Self::Shut(_) => SHUTS,
            Self::Take(_) => TAKES,
            Self::Call => CALLS,
            Self::Work(work) => work.seconds(),
        }
    }
    const fn name(self) -> &'static str {
        match self {
            Self::Open(_) => "open",
            Self::Shut(_) => "shut",
            Self::Take(_) => "take",
            Self::Call => "call",
            Self::Work(work) => work.name(),
        }
    }
}

/// The mission as it stands.
#[derive(Clone, Debug, PartialEq)]
pub struct Hold {
    phase: Phase,
    /// Seconds into the mission, and left of the phase.
    t: f64,
    clock: f64,
    core: [f64; 2],
    machine: f64,
    fort: Option<Fort>,
    trip: Option<f64>,
    machine_struck: Option<f64>,
    gates: Vec<Gate>,
    pub(crate) finds: Finds,
    pub(crate) exit: Transmitter,
    pub(crate) landing: [f64; 3],
    /// Easy to Grim, 0 to 4.
    pub(crate) level: usize,
    pub(crate) survey: Option<crate::front::Survey>,
    waves: Vec<Wave>,
    random: Random,
    /// Each commander's, by seat.
    pub(crate) hands: [Hands<Use>; SEATS],
    pub(crate) outcome: Option<Outcome>,
}

impl Hold {
    /// The mission `bytes` describe on this ground, with its machine and its gates put there, or nothing where they
    /// do not fit it. Whole numbers of four bytes: the form, the seed, the seconds the way out takes to arrive and
    /// the difficulty; then points in millimetres and turns in millionths of a radian, a turn clockwise from north:
    /// the landing with the way it faces, the machine, the way out, and the count of gates, each with the way out
    /// through it and whether it is an inner one. Last come the finds (`Finds::read`).
    #[must_use]
    pub fn read(bytes: &[u8], land: &mut Land) -> Option<Self> {
        let mut from = Reader(bytes);
        if from.whole()? != FORM {
            return None;
        }
        let seed = from.whole()?.cast_unsigned();
        let arrival = f64::from(from.count(1, 600)?);
        let level = from.count(0, 4)? as usize;
        let landing = [from.metres()?, from.metres()?, from.turn()?];
        let core = [from.metres()?, from.metres()?];
        let exit = [from.metres()?, from.metres()?];
        let mut stand = |[x, z]: [f64; 2], size: [f64; 3], turn: f64, kind: Solid| {
            let y = land.height(x, z) + size[1] * 0.5;
            let solid = land.field.count();
            (land.open(x, z) && land.field.register([x, y, z], size, turn, kind)).then_some(solid)
        };
        stand(core, [CORE * 2., CORE_HIGH, CORE * 2.], 0., Solid::Shell)?;
        let mut gates = Vec::new();
        for _ in 0..from.count(1, 16)? {
            let (x, z, bearing) = (from.metres()?, from.metres()?, from.turn()?);
            let inner = from.count(0, 1)? == 1;
            let solid = stand([x, z], [OPENING * 2., BARS, THICK * 2.], -bearing, Solid::Gate)?;
            let out = [libm::sin(bearing), -libm::cos(bearing)];
            gates.push(Gate {
                x,
                z,
                out,
                inner,
                solid,
                bars: Bars::Open,
                braced: false,
                hp: GATE,
                struck: None,
                called: None,
            });
        }
        for gate in &gates {
            land.field.bar(gate.solid, false);
        }
        let finds = Finds::read(&mut from)?;
        let survey = crate::front::Survey::read(&mut from, seed)?;
        if !from.0.is_empty() || gates.iter().filter(|gate| !gate.inner).count() < 2 {
            return None;
        }
        // Wide enough that a sample of the ground falls beside the machine wherever it stands between them.
        land.lead(core[0], core[1], CORE + 1. + land.step);
        let reached = |[x, z]: [f64; 2]| land.free(x, z, 0.38) && land.reaches(x, z);
        if !reached([landing[0], landing[1]]) || !reached(exit) || !finds.within(land, reached) {
            return None;
        }
        let mut hold = Self {
            phase: Phase::Ready,
            t: 0.,
            clock: READY,
            core,
            machine: MACHINE,
            fort: Fort::from(survey.as_ref()),
            trip: None,
            machine_struck: None,
            gates,
            finds,
            exit: Transmitter::new(exit[0], exit[1], arrival),
            landing,
            level,
            survey,
            waves: Vec::new(),
            random: Random { state: seed },
            hands: [Hands::empty(); SEATS],
            outcome: None,
        };
        hold.install();
        hold.plan();
        Some(hold)
    }

    /// The waves: never the same gate twice running, and from halfway on every other one at two gates.
    fn plan(&mut self) {
        let mut at = READY;
        let mut last = None;
        while at < READY + RUNS - 10. {
            let part = (at - READY) / RUNS;
            let one = self.outer(last);
            let two = (part > 0.5 && self.waves.len() % 2 == 1).then(|| self.outer(Some(one)));
            last = Some(one);
            let count = self.sized(mix(COUNTS[0], COUNTS[1], part));
            self.waves.push(Wave { at, gates: [last, two], count, called: false });
            at += mix(GAPS[0], GAPS[1], part);
        }
    }

    /// A count on Normal at this mission's difficulty.
    fn sized(&self, count: f64) -> u32 {
        libm::floor(count * LEVELS[self.level].0 + 0.5) as u32
    }

    /// One of the outer gates, other than `but`.
    fn outer(&mut self, but: Option<usize>) -> usize {
        let pick = self.random.draw();
        let rest = || (0..self.gates.len()).filter(|&id| !self.gates[id].inner && Some(id) != but);
        rest().nth((pick * rest().count() as f64) as usize).unwrap_or_default()
    }

    pub(crate) const fn finished(&self) -> bool {
        matches!(self.phase, Phase::Done)
    }

    /// The shut gate a creature here has come up against.
    pub(crate) fn barring(&self, x: f64, z: f64) -> Option<usize> {
        self.gates.iter().position(|gate| gate.bars == Bars::Shut && gate.gap(x, z) < REACH / 2.)
    }

    /// Metres from a point to what a creature goes for. Once there is nothing left to break there, never in reach.
    pub(crate) fn gap(&self, after: Quarry, x: f64, z: f64) -> f64 {
        match after {
            Quarry::Gate(id) if self.gates[id].bars == Bars::Shut => self.gates[id].gap(x, z),
            Quarry::Core if !self.finished() => {
                let side = |at: f64, middle: f64| max(0., (at - middle).abs() - CORE);
                hypot(&[side(x, self.core[0]), side(z, self.core[1])])
            }
            _ => f64::INFINITY,
        }
    }

    /// Whether one more can strike at it.
    pub(crate) fn opening(&self, run: &Run, after: Quarry) -> bool {
        let striking = |foe: &&crate::parts::Enemy| foe.after == after && foe.status == Status::Attack && foe.hp > 0.;
        run.host.iter().filter(striking).count() < STRIKERS[usize::from(after != Quarry::Core)]
    }

    pub(crate) const fn core(&self) -> [f64; 2] {
        self.core
    }

    /// Where a creature heads for it.
    pub(crate) fn toward(&self, run: &Run, after: Quarry, x: f64, z: f64) -> [f64; 2] {
        match (after, &run.land) {
            (Quarry::Gate(id), _) => {
                // Straight at the bars in front of it, not at their middle.
                let gate = &self.gates[id];
                let ([ox, oz], [dx, dz]) = (gate.out, [x - gate.x, z - gate.z]);
                let along = (dx * oz - dz * ox).clamp(0.5 - OPENING, OPENING - 0.5);
                [gate.x + along * oz, gate.z - along * ox]
            }
            (_, Some(land)) => land.toward(x, z).unwrap_or(self.core),
            _ => self.core,
        }
    }

    /// A creature's strike on it lands.
    pub(crate) fn struck(&mut self, run: &mut Run, after: Quarry, harm: f64) {
        match after {
            Quarry::Core if self.outcome.is_none() => {
                let harm = if self.outage() > 0. { harm * 1.3 } else { harm };
                self.machine = max(0., self.machine - harm);
                self.machine_struck = Some(self.t);
                run.sound_at("ricochet", self.core[0], self.core[1]);
                if self.machine == 0. {
                    self.outcome = Some(Outcome::Lost);
                }
            }
            Quarry::Gate(id) => {
                let gate = &mut self.gates[id];
                gate.hp = max(0., gate.hp - harm);
                gate.struck = Some(self.t);
                let (x, z, broke) = (gate.x, gate.z, gate.hp == 0.);
                if broke {
                    if self.fort.is_some() && self.phase == Phase::Held && self.trip.is_none() {
                        self.trip = Some(self.t + 30.);
                        run.sound_at("crack", self.core[0], self.core[1]);
                    }
                    gate.bars = Bars::Broken;
                    let solid = gate.solid;
                    if let Some(land) = &mut run.land {
                        land.field.bar(solid, false);
                    }
                }
                run.sound_at(if broke { "crack" } else { "ricochet" }, x, z);
            }
            _ => {}
        }
    }

    /// Where a squadmate waits instead of at `spot`, for the player at `me` to have the gate there shut and neither of
    /// them on its other side: nowhere where no gate that works is by it.
    pub(crate) fn aside(&self, me: [f64; 2], spot: [f64; 2]) -> Option<[f64; 2]> {
        let gate = self.gates.iter().filter(|gate| gate.bars != Bars::Broken).find(|gate| {
            let far = gate.gap(spot[0], spot[1]);
            let parts = gate.beyond(me) * gate.beyond(spot) < 0. && gate.gap(me[0], me[1]) < FOLLOW;
            far < BACK || parts && far < FOLLOW
        })?;
        let off = BACK.copysign(gate.beyond(me)) - gate.beyond(spot);
        Some([spot[0] + gate.out[0] * off, spot[1] + gate.out[1] * off])
    }

    /// Squadmates open a shut gate that stops them on their way to somebody, as the player would. The ways lead through
    /// one, shut or not.
    fn admit(&mut self, run: &mut Run) {
        let closes = self.exit.phase == Exit::Closing;
        let stopped: Vec<_> = run.squad.iter().flat_map(|squad| squad.stopped(closes)).collect();
        for [x, z] in stopped {
            let gate = self.gates.iter().position(|gate| gate.bars == Bars::Shut && gate.gap(x, z) < REACH);
            if let Some(id) = gate {
                self.act(run, Use::Open(id));
            }
        }
    }

    /// What E does where the player stands.
    pub(crate) fn offers(&self, run: &Run) -> Option<Use> {
        let me = &run.player;
        if self.outcome.is_some() || run.occupied() || run.attends() {
            return None;
        }
        if self.exit.phase == Exit::Ready && run.near(self.exit.x, self.exit.z) < REACH {
            return Some(Use::Call);
        }
        if let Some(id) = self.finds.near(run) {
            return Some(Use::Take(id));
        }
        if let Some(work) = self.engineering(run) {
            return Some(Use::Work(work));
        }
        let id = self.gates.iter().position(|gate| gate.bars != Bars::Broken && gate.gap(me.x, me.z) < REACH)?;
        let gate = &self.gates[id];
        // Losing access to engineering mid-press must never lower or raise the bars.
        if self.fort.is_some() && gate.panel(me.x, me.z) {
            return None;
        }
        if gate.bars == Bars::Shut {
            return Some(Use::Open(id));
        }
        // Nobody may be standing where the bars come down.
        let living = run.host.iter().filter(|foe| foe.hp > 0. && foe.t > 0.).map(|foe| [foe.x, foe.z]);
        let clear = living.map(|[x, z]| gate.gap(x, z)).all(|gap| gap > 0.6) && run.vacant(0.6, |x, z| gate.gap(x, z));
        let unobstructed = self.fort.is_none()
            || (run.front.iter().flat_map(|line| line.line()).all(|ally| gate.gap(ally.x, ally.z) > 0.6)
                && !run.vehicles.iter().any(|car| {
                    car.alive()
                        && (-12..=12).any(|step| {
                            let along = f64::from(step) * 0.5;
                            car.covers(gate.x + along * gate.out[1], gate.z - along * gate.out[0], THICK + 0.25)
                        })
                }));
        (clear && unobstructed).then_some(Use::Shut(id))
    }

    fn act(&mut self, run: &mut Run, what: Use) {
        match what {
            Use::Open(id) | Use::Shut(id) => {
                let shut = matches!(what, Use::Shut(_));
                let gate = &mut self.gates[id];
                gate.bars = if shut { Bars::Shut } else { Bars::Open };
                if let Some(land) = &mut run.land {
                    land.field.bar(gate.solid, shut);
                }
                run.sound_at("gate", gate.x, gate.z);
            }
            Use::Work(work) => self.build(run, work),
            Use::Take(id) => self.finds.take(run, id),
            Use::Call => {
                self.exit.call();
                // More come for as long as it takes.
                self.press((self.exit.wait() / PRESS_GAP) as u32);
            }
        }
    }

    /// Small waves at one gate after another, `count` of them.
    fn press(&mut self, count: u32) {
        for n in 0..count {
            let gate = self.outer(None);
            let at = self.t + 10. + f64::from(n) * PRESS_GAP;
            self.waves.push(Wave { at, gates: [Some(gate), None], count: self.sized(PRESS), called: false });
        }
    }

    pub(crate) fn work(&mut self, run: &mut Run, held: bool, dt: f64) {
        let mut hands = self.hands[run.seat];
        let dt = dt / run.soldier.repair_time();
        if let Some(what) = hands.work(held, || self.offers(run).map(|what| (what, what.seconds())), dt) {
            self.act(run, what);
        }
        self.hands[run.seat] = hands;
    }

    /// Whether a wave is called, or one was called to a gate not long ago.
    pub(crate) fn assault(&self) -> bool {
        self.waves.iter().any(|w| w.called)
            || self.gates.iter().any(|gate| gate.called.is_some_and(|when| self.t - when < WARNING + 12.))
    }

    /// The waves due, called and sent.
    fn send(&mut self, run: &mut Run) {
        let early = self.survey.as_ref().is_some_and(|survey| survey.has(crate::aftermath::INTEL));
        let warning = if early { WARNING + 4. } else { WARNING };
        let extra = self.survey.as_ref().is_some_and(|survey| survey.has(crate::aftermath::INFESTED));
        for wave in self.waves.iter_mut().filter(|wave| !wave.called && wave.at - warning <= self.t) {
            if self.level > 0 && self.phase == Phase::Held {
                // This wave is frozen at its warning. Never scale a retry or the repair window.
                let company = run.standing_within(self.core[0], self.core[1], 75.);
                wave.count += u32::from(company.saturating_sub(1));
            }
            if extra && self.phase == Phase::Held {
                wave.count += 2;
            }
            if let Some(front) = &run.front {
                if matches!(self.exit.phase, Exit::Arriving | Exit::Closing) {
                    wave.count = wave.count.saturating_add_signed(front.arrival_force()).max(2);
                }
                // A defended city draws a screening force alongside the original assault.
                // Count it once at the warning, never on the retries for an already full wave.
                if matches!(self.phase, Phase::Held) {
                    wave.count += front.screen(wave.count);
                }
                if self.level >= 1
                    && (wave.gates[1].is_some()
                        || (matches!(self.phase, Phase::Held)
                            && self.t > READY + 40.
                            && (self.t / 24.) as u32 % 2 == 1))
                    && let Some((weak, _)) = self
                        .gates
                        .iter()
                        .enumerate()
                        .filter(|(i, gate)| !gate.inner && Some(*i) != wave.gates[0])
                        .min_by_key(|(_, gate)| (gate.bars == Bars::Shut, run.standing_within(gate.x, gate.z, 16.)))
                {
                    wave.gates[1] = Some(weak);
                }
            }
            wave.called = true;
            for id in wave.gates.into_iter().flatten() {
                let gate = &mut self.gates[id];
                gate.called = Some(self.t);
                if let Some(front) = &mut run.front {
                    front.approach([gate.x, gate.z]);
                }
            }
        }
        while let Some(due) = self.waves.iter().position(|wave| wave.at <= self.t) {
            let wave = self.waves.remove(due);
            let gates = wave.gates.into_iter().flatten().count() as u32;
            for (wing, id) in wave.gates.into_iter().flatten().enumerate() {
                // Give the first gate the odd attacker once. Earlier surveys rounded up both wings.
                let whole =
                    if wing == 0 || self.fort.is_none() { wave.count.div_ceil(gates) } else { wave.count / gates };
                let rest = whole - self.come(run, id, whole);
                if rest > 0 {
                    let gates = [Some(id), None];
                    self.waves.push(Wave { at: self.t + AGAIN, gates, count: rest, called: true });
                }
            }
        }
    }

    /// A group beyond a gate, as far as there is room for them: how many came.
    fn come(&mut self, run: &mut Run, id: usize, count: u32) -> u32 {
        let alive = run.host.iter().filter(|foe| foe.hp > 0.).count() as u32;
        let count = count.min((LEVELS[self.level].1 as u32).saturating_sub(alive));
        let gate = self.gates[id];
        let off = OUT + self.random.draw() * OUT_MORE;
        let (x, z) = (gate.x + gate.out[0] * off, gate.z + gate.out[1] * off);
        let mut made = 0;
        for _ in 0..200 {
            if made == count {
                break;
            }
            let (turn, far) = (self.random.draw() * TAU, 1. + self.random.draw() * WIDE);
            let (x, z) = (x + far * libm::sin(turn), z + far * libm::cos(turn));
            if !run.land.as_ref().is_some_and(|land| land.free(x, z, 0.4) && land.reaches(x, z)) {
                continue;
            }
            let (kind, rank) = HORDE[self.level].recruit(made, self.random.draw());
            run.hatch(kind, rank, x, z, 0.);
            if let Some(foe) = run.host.last_mut() {
                // Nobody has seen a soldier yet.
                foe.lost = 99.;
            }
            made += 1;
        }
        made
    }

    pub(crate) fn tick(&mut self, run: &mut Run, dt: f64) {
        self.t += dt;
        self.admit(run);
        self.clock = max(0., self.clock - dt);
        if self.outcome.is_none() && self.clock == 0. {
            match self.phase {
                Phase::Ready => (self.phase, self.clock) = (Phase::Held, RUNS),
                Phase::Held => {
                    self.phase = Phase::Done;
                    self.exit.unlock();
                    self.press(1);
                }
                Phase::Done => {}
            }
        }
        self.send(run);
        if self.exit.tick(dt) {
            let inside = run.board(self.exit.x, self.exit.z, CIRCLE);
            self.outcome = Some(if inside { Outcome::Out } else { Outcome::Left });
        }
    }
}
