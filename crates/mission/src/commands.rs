//! logic.js's `command(k)`: a key's ask of the run, refused where the reference refuses it, and the frag's two gates
//! it shares with the tick, `liveFrag()` and `canFrag()`.

use crate::events::Command;
use crate::parts::Action;
use crate::run::Run;
use crate::tables::FRAG_FUSE;

impl Run {
    /// `command(k)`.
    pub fn command(&mut self, command: Command) {
        if self.paused || self.dead {
            return;
        }
        if command == Command::Skip && self.skip_film() {
            return;
        }
        if self.stage.play && self.vehicle_command(command) {
            return;
        }
        // Whoever has a vehicle's gun has only its trigger and its sight.
        if !self.stage.play || self.stage.mounted || self.gunner.is_some() {
            return;
        }
        if self.rescuing() {
            if command == Command::Use {
                self.rescue_use();
            }
            return;
        }
        // Nobody on the ground, or on one knee over another, does anything else.
        if self.fallen() || self.kneels() || self.squad_command(command) {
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
        if command == Command::Utility {
            self.start_patch();
            return;
        }
        // A patch in hand holds both hands until it is used or put away.
        if self.patch.is_some() {
            return;
        }
        if command == Command::Use && self.use_here() {
            return;
        }
        if command == Command::Tool {
            self.switch_tool();
            return;
        }
        if self.tool_gives_way(command) {
            return;
        }
        if command == Command::Refill {
            self.refill();
            return;
        }
        if command == Command::Fuse {
            self.set_fuse();
            return;
        }
        let Some(gun) = self.gun else { return };
        if self.action == Action::Throw {
            return;
        }
        if command == Command::Reload && self.armory_reload(gun) {
            return;
        }
        if command == Command::Reload && gun.ordnance() && self.brings() {
            self.change_magazine(gun);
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
        if let Some(heavy) = self.carried().filter(|_| switching) {
            let primary = command == Command::Primary || command == Command::Switch && gun == heavy;
            self.cancel_burst();
            self.gun = if primary { self.profile.starter } else { Some(heavy) };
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
        if self.take_landed() || self.collect_supplies() || self.take_from_tail() || self.use_station() {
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
        self.use_place();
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
            && (self.gun.is_some() || self.rack_closed())
            && !self.blade.active()
            && !self.paused
            && !self.dead
            && self.action == Action::Idle
            && self.support.flight.is_none()
            && !self.live_frag()
            && (self.profile.drill || self.frags > 0)
    }
}
