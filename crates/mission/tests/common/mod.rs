//! What the reference's Node tests share, as the run's public doors give it: a run made as their `createRun` makes
//! one, and a log of its hooks, each sound stamped with the run's clock when it was said.
#![allow(dead_code, reason = "each test file uses some of these")]

pub mod country;
pub mod deployed;
pub mod field;
pub mod ground;
pub mod party;

use mission::json::parse;
use mission::profile::normalize;
use mission::tables::{Gun, Step};
use mission::{Act, Command, Event, Held, Input, Options, Profile, Run};

/// The seed play.cjs gives `Math.random`.
pub const SEED: u32 = 1847;

/// What the hooks were told, oldest first.
#[derive(Debug, Default)]
pub struct Log {
    /// Each sound, its pan and the run's clock when it was said.
    pub fx: Vec<(&'static str, f64, f64)>,
    /// Each sound's voice, none for a cue the mixer only marks.
    pub voices: Vec<Option<&'static str>>,
    pub scenes: Vec<Step>,
    /// Each save, as the JSON it was written as.
    pub saves: Vec<String>,
    pub damage: Vec<(u32, f64, &'static str)>,
    /// What pieces of ordnance did, each with its place and when.
    pub ordnance: Vec<(&'static str, [f64; 3], f64)>,
    pub finished: u32,
    pub defeats: u32,
}

impl Log {
    /// Takes what the run said since the last take.
    pub fn take(&mut self, run: &mut Run) {
        for event in run.drain() {
            match event {
                Event::Fx { name, pan, voice, .. } => {
                    self.fx.push((name, pan, run.t));
                    self.voices.push(voice);
                }
                Event::Scene { step, .. } => self.scenes.push(step),
                Event::Save { profile } => self.saves.push(profile),
                Event::Finish => self.finished += 1,
                Event::Defeat => self.defeats += 1,
                Event::Damage { id, amount, result, .. } => self.damage.push((id, amount, result)),
                Event::Ordnance { what, at, born, .. } => self.ordnance.push((what, at, born)),
                Event::Announce { .. } | Event::Cross | Event::Burst { .. } | Event::Clear => {}
            }
        }
    }

    /// How many times `name` sounded.
    pub fn count(&self, name: &str) -> usize {
        self.fx.iter().filter(|(said, ..)| *said == name).count()
    }

    /// The last save, normalized as the reference's tests normalize it.
    pub fn last_save(&self) -> Profile {
        normalize(&parse(self.saves.last().expect("a save")).expect("JSON")).expect("a file")
    }
}

/// Project the authored point as the Expedition mesh does (guardianNodes.ts).
/// Independent of Run::organ, so a change of axis, height or depth breaks a ray test.
pub fn socket(boss: &mission::parts::Enemy, j: usize, [normalized_x, normalized_y, _]: [f64; 3]) -> [f64; 3] {
    let yaw = boss.gait.expect("vault guardian").bearing;
    let (cos, sin) = (libm::cos(yaw), libm::sin(yaw));
    let scale = 4.6 / 172.;
    let x = (normalized_x - 0.5) * 208.;
    let y = 164. - (1. - normalized_y) * 172. + if j == 2 { 4. } else { 3. };
    let z = if j == 2 { 35. } else { 29. };
    [boss.x + scale * (cos * x + sin * z), boss.lift + scale * y, boss.z + scale * (cos * z - sin * x)]
}

/// A run and its log.
#[derive(Debug)]
pub struct Rig {
    pub run: Run,
    pub log: Log,
}

impl Rig {
    pub fn aim_at(&mut self, [x, y, z]: [f64; 3]) {
        let me = &mut self.run.player;
        me.yaw = libm::atan2(x - me.x, me.z - z);
        me.pitch = libm::atan2(y - me.y, libm::hypot(x - me.x, me.z - z));
    }

    pub fn aim_at_socket(&mut self, j: usize) {
        let boss = &self.run.host[0];
        self.aim_at(socket(boss, j, mission::foes::bulwark_sites(boss, self.run.t)[j]));
    }

    /// `createRun(profile, {options})`, at the title.
    pub fn new(profile: Profile, options: Options) -> Self {
        Self { run: Run::new(profile, None, options, SEED), log: Log::default() }
    }

    /// The tests' usual pilot: Kestrel, with the Crimson.
    pub fn kestrel(options: Options) -> Self {
        Self::new(file("Kestrel", Some(Gun::Crimson)), options)
    }

    pub fn start(&mut self, step: Step) {
        self.run.start(step);
        self.log.take(&mut self.run);
    }

    /// Reach the archive from its checkpoint. Its sentries remain dormant on the long approach.
    pub fn at_archive(&mut self) {
        assert_eq!(self.run.step, Step::Survivors);
        (self.run.player.x, self.run.player.z) = (0., 80.);
        self.tick(IDLE);
    }

    pub fn enter(&mut self, step: Step) {
        self.run.enter(step);
        self.log.take(&mut self.run);
    }

    pub fn command(&mut self, command: Command) {
        self.run.command(command);
        self.log.take(&mut self.run);
    }

    pub fn act(&mut self, act: &Act) {
        self.run.act(act);
        self.log.take(&mut self.run);
    }

    /// A tick of 1/60 s holding `held`.
    pub fn tick(&mut self, held: Held) {
        self.run.tick(&Input { held, look: None, acts: Vec::new() });
        self.log.take(&mut self.run);
    }

    pub fn ticks(&mut self, count: usize, held: Held) {
        for _ in 0..count {
            self.tick(held);
        }
    }

    /// `tickUntil`: ticks holding `held` until `done`, at most `seconds`.
    pub fn until(&mut self, seconds: f64, held: Held, done: impl Fn(&Run) -> bool) {
        for _ in 0..ticks(seconds) {
            if done(&self.run) {
                return;
            }
            self.tick(held);
        }
        assert!(done(&self.run), "timed out at {:?}", self.run.step);
    }

    /// `r.paused=true; r.tick(...); r.command(...); r.paused=false`, which must change nothing.
    pub fn paused_tick(&mut self, command: Command) {
        let before = self.run.clone();
        self.run.paused = true;
        self.tick(Held { z: 1.0, fire: true, ..Held::default() });
        self.command(command);
        self.run.paused = false;
        assert_eq!(self.run, before, "a paused run moved");
    }
}

/// A fresh file with an alias and a starter.
pub fn file(alias: &str, starter: Option<Gun>) -> Profile {
    let mut file = Profile::new_file();
    alias.clone_into(&mut file.alias);
    file.starter = starter;
    file
}

/// The ticks of 1/60 s that `seconds` take, the last one cut short counted whole.
pub fn ticks(seconds: f64) -> usize {
    let count = (seconds * 60.0 - 1e-8).ceil();
    assert!((0.0..1e7).contains(&count));
    count as usize
}

pub const IDLE: Held = Held {
    x: 0.0,
    z: 0.0,
    turn: 0.0,
    tilt: 0.0,
    sprint: false,
    aim: false,
    fire: false,
    interact: false,
    brake: false,
    mend: false,
    orbitals: false,
};

pub const FIRE: Held = Held { fire: true, ..IDLE };

/// The numbers `tools/stargrim/bulwark-events.tsv` gives the row whose event begins with `event`.
pub fn event(event: &str) -> Vec<f64> {
    let table = include_str!("../../../../tools/stargrim/bulwark-events.tsv");
    let row = table.lines().map(|line| line.split('\t').collect::<Vec<_>>()).find(|row| row[2].starts_with(event));
    row.expect(event)[1].split(',').map(|value| value.parse().expect("a number")).collect()
}

/// Settings with nothing on.
pub const PLAIN: Options = Options { assist: false, story: false, steady: false };
