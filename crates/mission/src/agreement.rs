//! What the mission agrees on wherever it runs: the reference's own scripted pilot (`tests/play.cjs` at 60 Hz on path
//! 3, aim assistance on) flies the campaign from the title to the debrief through the run's public doors alone. Its
//! fingerprint, over the state after every tick and every event said, is pinned in `crates/mission/agreed.txt`,
//! checked by the mission's own test and through its WebAssembly door by the page's.

use crate::events::{Act, Command, Held, Input};
use crate::json::{Fingerprint, Writer};
use crate::maths::{angle, clamp, hypot};
use crate::parts::{Action, Options};
use crate::profile::Profile;
use crate::run::Run;
use crate::tables::{BULWARK_ASPECT, BULWARK_FOOT, Gun, Kind, LOOK_OPTIONS, POINTS, Step};

/// The pilot's alias, as play.cjs names it at 60 Hz on path 3.
pub const ALIAS: &str = "Test_6000_3";
/// The history's path, and its origin.
pub const PATH: u32 = 3;
/// The seed of the run's generators: the one play.cjs gives `Math.random`.
pub const SEED: u32 = 1847;
/// The settings play.cjs flies path 3 with.
pub const OPTIONS: Options = Options { assist: true, story: false, steady: false };
/// The most iterations the pilot gets, play.cjs's 210 seconds.
pub const TURNS: u32 = 60 * 210;

/// `clip(v)`: between -1 and 1.
fn clip(high: f64) -> f64 {
    clamp(high, -1.0, 1.0)
}

/// play.cjs's pilot, an iteration of its loop at a time.
#[derive(Clone, Debug)]
pub struct Pilot {
    pub run: Run,
    /// The iterations flown.
    pub turns: u32,
    /// The starter the history issued.
    pub first: Option<Gun>,
    pub first_shot: bool,
    pub training_reload: bool,
    pub heavy_switch: bool,
    pub swapped_back: bool,
    /// The Bulwark's armour struck on purpose, which moves the aim on to its organs.
    pub guarded: u32,
    /// At the Bulwark, the organ last aimed at and whether it was the armour test.
    pub aimed: Option<(usize, bool)>,
}

impl Default for Pilot {
    fn default() -> Self {
        Self::new()
    }
}

impl Pilot {
    /// At the title of a fresh run, with nothing saved.
    #[must_use]
    pub fn new() -> Self {
        Self {
            run: Run::new(Profile::new_file(), None, OPTIONS, SEED),
            turns: 0,
            first: None,
            first_shot: false,
            training_reload: false,
            heavy_switch: false,
            swapped_back: false,
            guarded: 0,
            aimed: None,
        }
    }

    /// `drive(r, x, z, dt, sprint)`: turn towards `(x, z)`, level the look, and go when facing it.
    fn drive(&self, x: f64, z: f64, sprint: bool) -> Held {
        let me = &self.run.player;
        let a = angle(libm::atan2(x - me.x, me.z - z) - me.yaw);
        let dt = crate::tick::DT;
        Held {
            turn: clip(a / (dt * 2.2)),
            tilt: clip(-me.pitch / (dt * 1.62)),
            z: if a.abs() < 0.15 { 1.0 } else { 0.0 },
            sprint,
            ..Held::default()
        }
    }

    /// `aim(r, dx, dz, y, dt, offset)`: turn onto a point `offset` to the side, and fire once on it.
    fn aim(&self, dx: f64, dz: f64, y: f64, offset: f64) -> Held {
        let me = &self.run.player;
        let dist = hypot(&[dx, dz]);
        let yaw = libm::atan2(dx, -dz) + libm::asin(offset / dist);
        let pitch = libm::atan2(y - me.y, libm::sqrt(dist * dist - offset * offset));
        let (a, b) = (angle(yaw - me.yaw), pitch - me.pitch);
        let dt = crate::tick::DT;
        Held {
            turn: clip(a / (dt * 2.2)),
            tilt: clip(b / (dt * 1.62)),
            aim: true,
            fire: a.abs() < 0.013 && b.abs() < 0.013,
            ..Held::default()
        }
    }

    /// One iteration: at a form, its entry and no tick; anywhere else the pilot's commands and then a tick with what
    /// it holds. False once the debrief is up or the time is spent.
    pub fn fly(&mut self) -> bool {
        if self.run.debriefed() || self.turns >= TURNS {
            return false;
        }
        self.turns += 1;
        if self.run.step == Step::Title {
            self.run.act(&Act::Begin);
        }
        let step = self.run.step;
        let mut held = Held::default();
        self.aimed = None;
        match step {
            Step::Account => return self.form(&Act::Account { alias: ALIAS.into() }),
            Step::Create => return self.form(&Act::Look { look: LOOK_OPTIONS.map(|(_, count)| count - 1) }),
            Step::History => {
                self.form(&Act::History { origin: PATH, path: PATH });
                self.first = self.run.profile.starter;
                return true;
            }
            Step::Search => {
                if self.run.age == 0.0 {
                    self.command(Command::Use);
                    self.command(Command::Ordnance);
                }
                if self.run.near(0.0, -6.0) < 1.2 {
                    self.command(Command::Use);
                } else {
                    held = self.drive(0.0, -6.0, false);
                }
            }
            Step::Throw => {
                if !self.first_shot {
                    if self.run.action == Action::Idle {
                        held.fire = true;
                        self.first_shot = true;
                    }
                } else if !self.training_reload {
                    if self.run.action == Action::Fire {
                        self.command(Command::Reload);
                        self.training_reload = true;
                    }
                } else if self.run.action == Action::Idle {
                    self.command(Command::Ordnance);
                    self.command(Command::Ordnance);
                }
            }
            Step::Heavy => {
                let thrown = self.run.thrown.map_or((f64::NAN, f64::NAN), |thrown| (thrown.x, thrown.z));
                if self.run.near(thrown.0, thrown.1) < 1.2 {
                    self.command(Command::Use);
                    self.command(Command::Ordnance);
                } else {
                    held = self.drive(thrown.0, thrown.1, false);
                }
            }
            Step::Breach | Step::Survivors | Step::Siege => held = self.hunt(step),
            Step::Vault => {
                if !self.swapped_back {
                    self.command(Command::Secondary);
                    self.swapped_back = true;
                }
                held = self.drive(0.0, -57.0, true);
            }
            Step::Boss => held = self.duel(),
            Step::Exit => held = self.drive(0.0, -86.0, true),
            Step::Pad => {
                if self.run.age == 0.0 {
                    self.command(Command::Use);
                }
                if self.run.near(0.0, -101.0) < 2.9 {
                    self.command(Command::Use);
                } else {
                    held = self.drive(0.0, -101.0, false);
                }
            }
            Step::Extract => {
                if self.run.near(0.0, -101.0) < 1.3 {
                    self.command(Command::Use);
                } else {
                    held = self.drive(0.0, -101.0, false);
                }
            }
            _ => {}
        }
        let rounds = self.run.gun.and_then(|gun| self.run.rounds(gun));
        self.run.tick(&Input { held, look: None, acts: alloc::vec::Vec::new() });
        if let Some((_, true)) = self.aimed
            && self.run.gun.and_then(|gun| self.run.rounds(gun)) != rounds
        {
            self.guarded += 1;
        }
        true
    }

    fn command(&mut self, command: Command) {
        self.run.act(&Act::Command(command));
    }

    fn form(&mut self, act: &Act) -> bool {
        self.run.act(act);
        true
    }

    /// The breach, the survivors and the siege: the nearest enemy that has come, aimed at, or on to the room's end
    /// once it is clear; at the siege's last wave, the pilot holds still for the Fletcher.
    fn hunt(&mut self, step: Step) -> Held {
        let run = &self.run;
        // play.cjs sorts the living by distance, stably, and takes the first that has come: the nearest of those,
        // the earliest on a tie.
        let mut target: Option<(f64, &crate::parts::Enemy)> = None;
        for foe in run.host.iter().filter(|foe| foe.hp > 0.0 && foe.t >= 0.0) {
            let dist = run.near(foe.x, foe.z);
            if target.is_none_or(|(best, _)| dist < best) {
                target = Some((dist, foe));
            }
        }
        let target = target.map(|(_, foe)| (foe.x, foe.z, foe.kind));
        let none = !run.host.iter().any(|foe| foe.hp > 0.0);
        if step == Step::Survivors && !self.heavy_switch {
            self.command(Command::Primary);
            self.heavy_switch = true;
        }
        let me = self.run.player;
        match target {
            Some((x, z, kind)) if !(step == Step::Siege && self.run.wave == 3) => {
                self.aim(x - me.x, z - me.z, if kind == Kind::Husk { 0.99 } else { 0.40 }, 0.0)
            }
            _ if none && step != Step::Siege => self.drive(0.0, if step == Step::Breach { -26.0 } else { -48.0 }, true),
            _ => Held::default(),
        }
    }

    /// The Bulwark: its armour twice, then each shoulder and the opened chest.
    fn duel(&mut self) -> Held {
        let Some(boss) = self.run.host.iter().find(|foe| foe.kind == Kind::Bulwark) else { return Held::default() };
        let tall = Kind::Bulwark.size();
        let shield_test = self.guarded == 0 || self.guarded == 1 && boss.mask != 0;
        let part = if shield_test {
            2
        } else if boss.mask & 1 == 0 {
            0
        } else if boss.mask & 2 == 0 {
            1
        } else {
            2
        };
        let [across, high, _] = POINTS[part];
        let me = self.run.player;
        let held = self.aim(
            boss.x - me.x,
            boss.z - me.z,
            (high - BULWARK_FOOT) * tall,
            (across - 0.5) * BULWARK_ASPECT * tall,
        );
        if held.fire {
            self.aimed = Some((part, shield_test));
        }
        held
    }
}

/// The campaign flown, and its fingerprint: the state after each iteration, then the events it said, all folded in.
#[must_use]
pub fn fingerprint() -> u64 {
    let mut pilot = Pilot::new();
    let mut print = Fingerprint::default();
    while pilot.fly() {
        let mut out = Writer::new(&mut print);
        pilot.run.write(&mut out);
        for event in pilot.run.drain() {
            event.write(&mut out);
        }
    }
    print.0
}
