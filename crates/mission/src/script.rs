//! The intro's script as the tick and the keys meet it: the films and calls before the player has the controls and
//! a skipped film, the places a press of `use` moves the story on, and the moves the tick makes at its end (the
//! corridor cleared, the vault reached, the door opened, the waves, the strafe and the extraction).

use crate::maths::{max, min, unit};
use crate::parts::{Action, Ordnance};
use crate::run::Run;
use crate::tables::{Gun, Kind, LOST_TEAM, SKULL, Step};
use alloc::format;

/// `stampMask(n)`: how many tags are recovered.
const fn stamp_mask(n: u32) -> u32 {
    (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1)
}

impl Run {
    /// The tick before the player has the controls: the crossing, the transit, the debrief, Venn's radio and the
    /// vault's awakening, and the end of each film. True when the tick ends here.
    pub(crate) fn script_start(&mut self, dt: f64, prev: f64) -> bool {
        let (t, step) = (self.age, self.step);
        if step == Step::Crossing && t >= if self.options.steady { 0.38 } else { 2.42 } {
            self.cross();
            return true;
        }
        if step == Step::Transit && t >= 2.35 {
            self.enter(if self.profile.intro.is_some() { Step::Commission } else { Step::Meeting });
            return true;
        }
        if step == Step::Meeting && prev < 4.3 && t >= 4.3 {
            self.debrief();
        }
        if step == Step::Radio {
            if prev < 0.65 && t >= 0.65 {
                let line = if self.profile.intro.is_some() {
                    "Search Four, this is Command. Your suit just came back online. Can you hear me?".into()
                } else {
                    format!("Search Four, this is Venn. {}, come in. Give me a signal.", self.profile.alias)
                };
                self.com(line, 4.65, "Venn");
            }
            if prev < 5.5 && t >= 5.5 {
                self.venn("I’m over the wreck. I’ve lost the others. Any signs of life?", 4.6);
            }
            if prev < 10.25 && t >= 10.25 {
                self.com("No voices. Just that low hum the salvage crews talk about.".into(), 2.72, "Sound");
            }
        }
        if step == Step::Axis {
            self.axis_lines(t, prev);
        }
        if step == Step::Awaken {
            // Any smoke left ages on as the entrance camera takes over.
            if self.frag.is_some() {
                self.update_frag();
            }
            if prev < 1.12 && t >= 1.12 {
                self.sound("roar");
            }
            self.reloading(false);
            if self.action != Action::Reload || self.gun.is_some_and(|gun| self.act >= self.arms(gun).reload) {
                self.pose(Action::Idle);
            }
            self.player.stam = min(self.soldier.max_stamina(), self.player.stam + dt * self.breath(false));
            if self.player.stam > 21.0 {
                self.player.tired = false;
            }
        }
        let nudge = if step == Step::Awaken { 1e-8 } else { 0.0 };
        if step.reel().is_some_and(|reel| t + nudge >= reel) {
            if step == Step::Meeting {
                self.finish()
            } else {
                self.advance()
            }
            return true;
        }
        false
    }

    /// The skip key in a film: the film ends as its last frame would end it. True when there was a film to skip.
    pub(crate) fn skip_film(&mut self) -> bool {
        if self.step.reel().is_none() {
            return false;
        }
        match self.step {
            Step::Awaken => {
                self.sound("awakeCut");
                self.advance();
            }
            Step::Radio => {
                self.note = None;
                self.enter(Step::Search);
            }
            Step::Meeting => self.finish(),
            _ => self.advance(),
        }
        true
    }

    /// The places a press of `use` moves the story on: the starting weapon, the Gatling's drop, the pad and the
    /// Panther.
    pub(crate) fn use_place(&mut self) {
        let thrown = self.thrown.map(|thrown| self.near(thrown.x, thrown.z));
        if self.step == Step::Search {
            let taken = if self.has_rack() { self.take_from_rack() } else { self.near(0.0, 294.0) < 2.65 };
            if !taken {
                return;
            }
            self.gun = self.profile.starter;
            if let Some(starter) = self.profile.starter {
                self.issue_primary(starter);
            }
            self.sound("equip");
            self.pose(Action::Equip);
            self.enter(Step::Breach);
        } else if self.has_rack() {
            self.swap_at_rack();
        } else if self.step == Step::Heavy && thrown.is_some_and(|near| near < 2.8) {
            self.blade = crate::blade::Blade::default();
            self.cancel_burst();
            self.gun = Some(Gun::Gatling);
            self.load(Gun::Gatling, 72);
            self.ordnance = Ordnance::Spent;
            self.pose(Action::Equip);
            self.sound("equip");
            self.thrown = None;
            self.enter(if self.profile.drill { Step::Throw } else { Step::Vault });
        } else if self.step == Step::Pad && self.route_clear() && self.near(0.0, -101.0) < 3.45 {
            self.enter(Step::Siege);
        } else if self.step == Step::Repair {
            self.use_in_yard();
        }
    }

    /// The end of a tick that began at `step`, `t` seconds into it: the moves the script makes there.
    pub(crate) fn script_end(&mut self, step: Step, t: f64, prev: f64) {
        let clear = self.route_clear();
        let z = self.player.z;
        if step == Step::Breach && clear && z <= 191.0 && self.player.x.abs() <= 2.7 {
            self.enter(Step::Survivors);
        }
        if step == Step::Survivors && clear && z <= -48.0 && !self.live_frag() {
            self.enter(Step::Throw);
        }
        if step == Step::Vault && z <= -53.2 {
            // A film must not swallow a live throw, nor carry it into another room.
            if self.live_frag() {
                self.player.z = -53.2;
            } else {
                self.enter(if self.profile.seen_vault { Step::Boss } else { Step::Awaken });
            }
        }
        if step == Step::Exit {
            let fallen = self.host.iter().any(|enemy| enemy.kind == Kind::Bulwark && enemy.hp <= 0.0);
            let hold = if fallen { SKULL } else { 0.0 };
            if prev < hold && t >= hold {
                self.sound("gate");
            }
            self.door = max(self.door, unit((t - hold) * 0.52));
            if self.player.z < -85.1 {
                self.enter(Step::Emerge);
            }
        }
        if step == Step::Siege {
            if self.wave == 1 && t >= 10.0 || self.wave == 2 && t >= 21.0 {
                self.wave += 1;
                self.wave(self.wave);
                self.sound("alarm");
            }
            if t >= 23.0 {
                self.enter(Step::Strafe);
            }
        }
        if step == Step::Strafe {
            self.advance_fletcher(t);
            if t >= 6.3 {
                self.enter(Step::Repair);
            }
        }
        self.finale_end(step, t, prev);
    }

    /// Venn's question at the debrief, by how many tags came home.
    fn debrief(&mut self) {
        let tags = self.profile.tags;
        let one = LOST_TEAM.iter().find(|member| tags & 1 << (member.id - 1) != 0);
        let name = one.map_or_else(alloc::string::String::new, |member| {
            [&member.name[3..4], &member.name[4..].to_ascii_lowercase()].concat()
        });
        let line = match stamp_mask(tags) {
            0 => "I sent a whole search team down there. Where are the others?".into(),
            1 => format!("That’s {name}’s tag. Tell me what happened down there."),
            2 => "Two tags. There were four of you. Who are we missing?".into(),
            _ => "Iles. Okafor. Reyes. I’ll tell their families myself.".into(),
        };
        self.com(line, 5.65, "Venn");
    }
}
