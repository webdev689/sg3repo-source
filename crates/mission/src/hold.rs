//! A mission to hold a place: a minute to set up, a machine to keep standing until it has finished, then the way out.
//! It runs on its own ground (`land.rs`) with every shared system as the intro has it, and its script is all here.
//! What a soldier alone may do is the design's: the first time they go down, the mission is over.

use crate::destruction::field::Kind as Solid;
use crate::extraction::{CIRCLE, Phase as Exit, Transmitter};
use crate::foes::siege::Quarry;
use crate::json::Writer;
use crate::land::Land;
use crate::land::way::Way;
use crate::maths::{Random, hypot, max, mix};
use crate::run::Run;
use crate::tables::Kind;
use crate::whole::Reader;
use alloc::boxed::Box;
use alloc::sync::Arc;
use alloc::vec::Vec;
use core::f64::consts::TAU;

/// The form `Hold::read` takes.
pub const FORM: i32 = 1;

// Stand-ins, every one the owner's to decide.
/// Seconds to set up, and that the machine runs after them.
const READY: f64 = 60.;
const RUNS: f64 = 300.;
/// What the machine and a gate take before they fall.
const MACHINE: f64 = 1000.;
const GATE: f64 = 420.;
/// How many come first and last, and the seconds from a wave to the next, first and last.
const COUNTS: [f64; 2] = [6., 16.];
const GAPS: [f64; 2] = [24., 15.];
/// Seconds a wave is called before it is there.
const WARNING: f64 = 5.;
/// The most creatures alive at once.
const MOST: usize = 34;
/// Once the machine has finished: how many come at a time, and the seconds between.
const PRESS: u32 = 6;
const PRESS_GAP: f64 = 13.;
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
/// Seconds that E is held to open a gate, to shut one, and to call the way out.
const OPENS: f64 = 0.6;
const SHUTS: f64 = 1.2;
const CALLS: f64 = 1.;
/// Seconds a body lies before it is gone.
const LIES: f64 = 12.;
/// How long one burnt black lies before it is ash on the wind.
const ASH: f64 = 7.;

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
    hp: f64,
    struck: Option<f64>,
    called: Option<f64>,
}

impl Gate {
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
enum Use {
    Open(usize),
    Shut(usize),
    Call,
}

impl Use {
    const fn seconds(self) -> f64 {
        match self {
            Self::Open(_) => OPENS,
            Self::Shut(_) => SHUTS,
            Self::Call => CALLS,
        }
    }
    const fn name(self) -> &'static str {
        match self {
            Self::Open(_) => "open",
            Self::Shut(_) => "shut",
            Self::Call => "call",
        }
    }
}

/// How it ended: out with the machine finished, finished but left behind, or the machine broken.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Outcome {
    Out,
    Left,
    Lost,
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
    machine_struck: Option<f64>,
    gates: Vec<Gate>,
    exit: Transmitter,
    /// Where the squad lands, and the way they face.
    landing: [f64; 3],
    waves: Vec<Wave>,
    way: Arc<Way>,
    random: Random,
    using: Option<(Use, f64)>,
    /// Whether E has been let go since it last did something.
    let_go: bool,
    outcome: Option<Outcome>,
}

impl Hold {
    /// The mission `bytes` describe on this ground, with its machine and its gates put there, or nothing where they
    /// do not fit it. Whole numbers of four bytes: the form, the seed and the seconds the way out takes to arrive;
    /// then points in millimetres and turns in millionths of a radian, a turn clockwise from north: the landing with
    /// the way it faces, the machine, the way out, and the count of gates, each with the way out through it and
    /// whether it is an inner one.
    #[must_use]
    pub fn read(bytes: &[u8], land: &mut Land) -> Option<Self> {
        let mut from = Reader(bytes);
        if from.whole()? != FORM {
            return None;
        }
        let seed = from.whole()?.cast_unsigned();
        let arrival = f64::from(from.count(1, 600)?);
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
            gates.push(Gate { x, z, out, inner, solid, bars: Bars::Open, hp: GATE, struck: None, called: None });
        }
        for gate in &gates {
            land.field.bar(gate.solid, false);
        }
        if !from.0.is_empty() || gates.iter().filter(|gate| !gate.inner).count() < 2 {
            return None;
        }
        // Wide enough that a sample of the ground falls beside the machine wherever it stands between them.
        let way = Way::to(land, core[0], core[1], CORE + 1. + land.step);
        let reached = |[x, z]: [f64; 2]| land.free(x, z, 0.38) && way.reaches(land, x, z);
        if !reached([landing[0], landing[1]]) || !reached(exit) {
            return None;
        }
        let mut hold = Self {
            phase: Phase::Ready,
            t: 0.,
            clock: READY,
            core,
            machine: MACHINE,
            machine_struck: None,
            gates,
            exit: Transmitter::new(exit[0], exit[1], arrival),
            landing,
            waves: Vec::new(),
            way: Arc::new(way),
            random: Random { state: seed },
            using: None,
            let_go: true,
            outcome: None,
        };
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
            let count = libm::floor(mix(COUNTS[0], COUNTS[1], part) + 0.5) as u32;
            self.waves.push(Wave { at, gates: [last, two], count, called: false });
            at += mix(GAPS[0], GAPS[1], part);
        }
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
            (_, Some(land)) => self.way.ahead(land, x, z).unwrap_or(self.core),
            _ => self.core,
        }
    }

    /// A creature's strike on it lands.
    pub(crate) fn struck(&mut self, run: &mut Run, after: Quarry, harm: f64) {
        match after {
            Quarry::Core if self.outcome.is_none() => {
                self.machine = max(0., self.machine - harm);
                self.machine_struck = Some(self.t);
                run.panned("ricochet", run.pan(self.core[0], self.core[1]));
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
                    gate.bars = Bars::Broken;
                    let solid = gate.solid;
                    if let Some(land) = &mut run.land {
                        land.field.bar(solid, false);
                    }
                }
                run.panned(if broke { "crack" } else { "ricochet" }, run.pan(x, z));
            }
            _ => {}
        }
    }

    /// What E does where the player stands.
    fn offers(&self, run: &Run) -> Option<Use> {
        let me = &run.player;
        if self.outcome.is_some() || me.motion.climbing() || run.supplies_near().is_some() {
            return None;
        }
        if self.exit.phase == Exit::Ready && run.near(self.exit.x, self.exit.z) < REACH {
            return Some(Use::Call);
        }
        let id = self.gates.iter().position(|gate| gate.bars != Bars::Broken && gate.gap(me.x, me.z) < REACH)?;
        let gate = &self.gates[id];
        if gate.bars == Bars::Shut {
            return Some(Use::Open(id));
        }
        // Nobody may be standing where the bars come down.
        let living = run.host.iter().filter(|foe| foe.hp > 0. && foe.t > 0.).map(|foe| [foe.x, foe.z]);
        let clear = living.chain([[me.x, me.z]]).all(|[x, z]| gate.gap(x, z) > 0.6);
        clear.then_some(Use::Shut(id))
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
                run.panned("gate", run.pan(gate.x, gate.z));
            }
            Use::Call => {
                self.exit.call();
                run.sound("signal");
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
            self.waves.push(Wave { at, gates: [Some(gate), None], count: PRESS, called: false });
        }
    }

    /// The controls held on what E does here.
    fn work(&mut self, run: &mut Run, held: bool, dt: f64) {
        if !held {
            (self.using, self.let_go) = (None, true);
            return;
        }
        let Some(what) = self.offers(run).filter(|_| self.let_go) else {
            self.using = None;
            return;
        };
        let spent = self.using.filter(|(before, _)| *before == what).map_or(0., |(_, spent)| spent)
            + dt / run.soldier.repair_time();
        if spent < what.seconds() {
            self.using = Some((what, spent));
            return;
        }
        (self.using, self.let_go) = (None, false);
        self.act(run, what);
    }

    /// The waves due, called and sent.
    fn send(&mut self, run: &mut Run) {
        for wave in self.waves.iter_mut().filter(|wave| !wave.called && wave.at - WARNING <= self.t) {
            wave.called = true;
            for id in wave.gates.into_iter().flatten() {
                self.gates[id].called = Some(self.t);
            }
            run.sound("alarm");
        }
        while let Some(due) = self.waves.iter().position(|wave| wave.at <= self.t) {
            let wave = self.waves.remove(due);
            let gates = wave.gates.into_iter().flatten().count() as u32;
            for id in wave.gates.into_iter().flatten() {
                self.come(run, id, wave.count.div_ceil(gates));
            }
        }
    }

    /// A group beyond a gate, one husk to two skitterlings.
    fn come(&mut self, run: &mut Run, id: usize, count: u32) {
        let alive = run.host.iter().filter(|foe| foe.hp > 0.).count();
        let count = (count as usize).min(MOST.saturating_sub(alive));
        let gate = self.gates[id];
        let off = OUT + self.random.draw() * OUT_MORE;
        let (x, z) = (gate.x + gate.out[0] * off, gate.z + gate.out[1] * off);
        let mut made = 0;
        for _ in 0..200 {
            if made == count {
                break;
            }
            let (turn, far) = (self.random.draw() * TAU, 1. + self.random.draw() * 8.);
            let (x, z) = (x + far * libm::sin(turn), z + far * libm::cos(turn));
            if !run.land.as_ref().is_some_and(|land| land.free(x, z, 0.4) && self.way.reaches(land, x, z)) {
                continue;
            }
            let at = run.spawn(if made % 3 == 0 { Kind::Husk } else { Kind::Skitter }, x, z, 0.);
            // Nobody has seen a soldier yet.
            run.host[at].lost = 99.;
            made += 1;
        }
    }

    fn tick(&mut self, run: &mut Run, dt: f64) {
        self.t += dt;
        self.clock = max(0., self.clock - dt);
        if self.outcome.is_none() && self.clock == 0. {
            match self.phase {
                Phase::Ready => (self.phase, self.clock) = (Phase::Held, RUNS),
                Phase::Held => {
                    self.phase = Phase::Done;
                    self.exit.unlock();
                    run.sound("heal");
                    self.press(1);
                }
                Phase::Done => {}
            }
        }
        self.send(run);
        if self.exit.tick(dt) {
            let inside = run.near(self.exit.x, self.exit.z) <= CIRCLE;
            self.outcome = Some(if inside { Outcome::Out } else { Outcome::Left });
        }
        if self.outcome.is_some() && !run.stage.stand_down {
            run.stage.play = false;
            run.stage.stand_down = true;
            run.finish();
        }
        run.host.retain(|foe| {
            let lies = if foe.ordeal.char > 0.5 { ASH } else { LIES };
            foe.hp > 0. || foe.down_at.is_none_or(|at| run.t - at < lies)
        });
    }

    fn write(&self, out: &mut Writer<'_>, dead: bool, offer: Option<Use>) {
        out.open("hold", "{");
        out.text(
            "phase",
            match self.phase {
                Phase::Ready => "ready",
                Phase::Held => "held",
                Phase::Done => "done",
            },
        );
        out.number("t", self.t);
        out.number("clock", self.clock);
        out.number("span", if self.phase == Phase::Ready { READY } else { RUNS });
        let struck = |out: &mut Writer<'_>, key: &str, at: Option<f64>| match at {
            Some(at) => out.number(key, at),
            None => out.null(key),
        };
        out.open("core", "{");
        out.number("x", self.core[0]);
        out.number("z", self.core[1]);
        out.number("hp", self.machine);
        out.number("full", MACHINE);
        struck(out, "struck", self.machine_struck);
        out.close("}");
        out.open("gates", "[");
        for gate in &self.gates {
            out.open("", "{");
            for (key, value) in [("x", gate.x), ("z", gate.z), ("outX", gate.out[0]), ("outZ", gate.out[1])] {
                out.number(key, value);
            }
            out.flag("inner", gate.inner);
            out.text(
                "bars",
                match gate.bars {
                    Bars::Open => "open",
                    Bars::Shut => "shut",
                    Bars::Broken => "broken",
                },
            );
            out.number("hp", gate.hp);
            out.number("full", GATE);
            struck(out, "struck", gate.struck);
            struck(out, "called", gate.called);
            out.close("}");
        }
        out.close("]");
        self.exit.write(out);
        out.whole("waves", self.waves.len() as u32);
        if let Some(offer) = offer {
            out.open("use", "{");
            out.text("does", offer.name());
            out.number("held", self.using.filter(|(what, _)| *what == offer).map_or(0., |(_, spent)| spent));
            out.number("seconds", offer.seconds());
            out.close("}");
        } else {
            out.null("use");
        }
        match (dead, self.outcome) {
            // A soldier alone who goes down has nobody to bring them back.
            (true, _) => out.text("outcome", "down"),
            (_, Some(Outcome::Out)) => out.text("outcome", "out"),
            (_, Some(Outcome::Left)) => out.text("outcome", "left"),
            (_, Some(Outcome::Lost)) => out.text("outcome", "lost"),
            _ => out.null("outcome"),
        }
        out.close("}");
    }
}

impl Run {
    /// Puts the player down on a hold, with the kit their file gives them.
    pub fn deploy(&mut self, land: Land, hold: Hold) {
        self.start_operation();
        self.stand_on(land);
        let [x, z, yaw] = hold.landing;
        self.reset_player(z, x);
        self.player.yaw = yaw;
        self.player.motion.height = self.floor(x, z);
        self.player.y += self.player.motion.height;
        self.furthest_z = z;
        self.frags = 2;
        self.gun = self.profile.starter;
        if let Some(starter) = self.profile.starter {
            self.issue_primary(starter);
        }
        self.hold = Some(Box::new(hold));
    }

    pub(crate) fn work_hold(&mut self, held: bool, dt: f64) {
        if let Some(mut hold) = self.hold.take() {
            hold.work(self, held, dt);
            self.hold = Some(hold);
        }
    }

    pub(crate) fn tick_hold(&mut self, dt: f64) {
        if let Some(mut hold) = self.hold.take() {
            hold.tick(self, dt);
            self.hold = Some(hold);
        }
    }

    pub(crate) fn write_hold(&self, out: &mut Writer<'_>) {
        if let Some(hold) = &self.hold {
            hold.write(out, self.dead, hold.offers(self));
        }
    }
}
