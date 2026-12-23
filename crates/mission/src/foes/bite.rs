//! Whose turn it is to bite. A nest presses in from every side, but only a few of it strike at once.
use crate::parts::{Enemy, Status};
use crate::run::Run;
use crate::tables::Kind;

impl Run {
    /// Start the bite of a Lattice enemy within reach, or leave it standing there until a turn is free: three at once,
    /// or two in the story.
    pub(super) fn bite(&mut self, foe: &mut Enemy, bug: bool) {
        let biting = |foe: &&Enemy| matches!(foe.kind, Kind::Skitter | Kind::Husk) && foe.status == Status::Attack;
        if self.host.iter().filter(biting).count() >= if self.options.story { 2 } else { 3 } {
            return;
        }
        foe.status = Status::Attack;
        foe.dealt = false;
        foe.age = 0.0;
        self.enemy_sound(if bug { "skitter" } else { "husk" }, foe.x, foe.z);
    }
}
