//! logic.js's `command(k)`: a key's ask of the run, refused where the reference refuses it, and the frag's two gates
//! it shares with the tick, `liveFrag()` and `canFrag()`.

use crate::events::Command;
use crate::parts::{Action, Ordnance};
use crate::run::Run;
use crate::tables::{FRAG_FUSE, Gun, Step};

impl Run {
    /// `command(k)`.
    pub fn command(&mut self, command: Command) {
        if self.paused || self.dead {
            return;
        }
        if command == Command::Skip && self.step.reel().is_some() {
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
            return;
        }
        if !self.step.manual() {
            return;
        }
        if self.rescuing() {
            if command == Command::Use {
                self.rescue_use();
            }
            return;
        }
        if self.blade_command(command) || self.orbital_command(command) || self.player.motion.climbing() {
            return;
        }
        if matches!(command, Command::Jump | Command::Crouch) {
            self.request_traversal(command);
            return;
        }
        if command == Command::Frag {
            if !self.can_frag() {
                return;
            }
            self.frag = None;
            self.sprint = false;
            self.cancel_burst();
            self.pose(Action::Frag);
            self.panned("fragDraw", 0.15);
            return;
        }
        if self.action == Action::Frag || command == Command::Use && self.stage.heavy_landed && self.live_frag() {
            return;
        }
        if command == Command::Use && self.use_here() {
            return;
        }
        let Some(gun) = self.gun else { return };
        if self.action == Action::Throw {
            return;
        }
        if command == Command::Reload && self.armory_reload(gun) {
            return;
        }
        if command == Command::Reload
            && self.action != Action::Reload
            && self.rounds(gun).is_some_and(|rounds| rounds < gun.arms().mag)
        {
            self.pose(Action::Reload);
            self.sound(if gun.split_reload_sound() { "magout" } else { gun.arms().reload_fx });
        }
        let switching = matches!(command, Command::Switch | Command::Primary | Command::Secondary);
        if switching && self.rounds(Gun::Gatling).is_some() {
            let primary = command == Command::Primary || command == Command::Switch && gun == Gun::Gatling;
            self.cancel_burst();
            self.gun = if primary { self.profile.starter } else { Some(Gun::Gatling) };
            self.pose(Action::Equip);
            self.sound("equip");
        }
    }

    /// Never let a voice recording follow its listener back to any of the fallen.
    pub(crate) fn check_playback(&mut self) {
        if self.note.as_ref().is_some_and(|note| note.tag.is_some())
            && crate::tables::LOST_TEAM.iter().any(|member| self.near(member.x, member.z) < 5.0)
        {
            self.note = None;
        }
    }

    /// The `use` key: a tag in reach is read and the command ends there; otherwise the weapon, the Gatling, the ring.
    fn use_here(&mut self) -> bool {
        if self.collect_supplies() || self.use_station() {
            return true;
        }
        if let Some(member) = self.read_tag() {
            if self.last_tag == member.id && self.note.as_ref().is_some_and(|note| note.tag.is_some()) {
                return true;
            }
            let flag = 1 << (member.id - 1);
            self.last_tag = member.id;
            if self.profile.tags & flag == 0 {
                self.profile.tags |= flag;
                self.save();
                self.com(alloc::format!("{} · Tag saved. Step away to play the recording.", member.name), 3.4, "Visor");
                return true;
            }
            let name = ["tag1", "tag2", "tag3"][member.id as usize - 1];
            self.panned(name, self.pan(member.x, member.z));
            self.com(member.line.into(), 4.6, member.name);
            if let Some(note) = &mut self.note {
                note.tag = Some(member.id);
            }
            return true;
        }
        let thrown = self.thrown.map(|thrown| self.near(thrown.x, thrown.z));
        if self.step == Step::Search && self.near(0.0, 294.0) < 2.65 {
            self.gun = self.profile.starter;
            if let Some(starter) = self.profile.starter {
                self.issue_primary(starter);
            }
            self.sound("equip");
            self.pose(Action::Equip);
            self.enter(Step::Breach);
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
        } else if self.step == Step::Extract && self.near(0.0, -101.0) < 2.38 {
            self.enter(Step::Transit);
        }
        false
    }

    /// `liveFrag()`: a frag in the hand, or thrown and not yet burst.
    #[must_use]
    pub fn live_frag(&self) -> bool {
        self.action == Action::Frag || self.frag.as_ref().is_some_and(|frag| frag.age < FRAG_FUSE)
    }

    /// `canFrag()`: a frag may be drawn now.
    #[must_use]
    pub fn can_frag(&self) -> bool {
        // The practice range hands out frags while the heavy weapon's drop is offered or waits to be taken.
        let valid = self.stage.frags || self.profile.drill && (self.stage.heavy || self.stage.heavy_landed);
        valid
            && self.gun.is_some()
            && !self.blade.active()
            && !self.paused
            && !self.dead
            && self.action == Action::Idle
            && self.support.flight.is_none()
            && !self.live_frag()
            && (self.profile.drill || self.frags > 0)
    }
}
