//! Whose turn it is to bite. A nest presses in from every side, but only a few of it strike one soldier at once.
use crate::parts::{Enemy, Status};
use crate::run::Run;
use crate::tables::Kind;

impl Run {
    /// Start the bite of a Lattice enemy within reach, or leave it standing there until a turn is free: three at once
    /// at each soldier, or two in the story and out of a mission's horde.
    pub(super) fn bite(&mut self, foe: &mut Enemy, bug: bool) {
        let (prey, after) = (foe.prey, foe.after);
        let biting = |foe: &&Enemy| {
            let bites = matches!(foe.kind, Kind::Skitter | Kind::Husk) && foe.status == Status::Attack;
            bites && foe.prey == prey && foe.after == after
        };
        if self.host.iter().filter(biting).count() >= if self.options.story || self.land.is_some() { 2 } else { 3 } {
            return;
        }
        foe.status = Status::Attack;
        foe.dealt = false;
        foe.age = 0.0;
        self.enemy_sound(if bug { "skitter" } else { "husk" }, foe.x, foe.z);
    }
}
