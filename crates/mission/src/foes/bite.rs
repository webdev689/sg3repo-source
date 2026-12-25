//! Whose turn it is to bite. A nest presses in from every side, but only a few of it strike one soldier at once.
use crate::maths::mix;
use crate::parts::{Enemy, Status};
use crate::run::Run;
use crate::tables::Kind;

/// Close-quarters attacks can clear a low ledge only if the feet have reached its top.
pub(super) fn blocked(run: &Run, foe: &Enemy) -> bool {
    let me = run.player;
    let height = foe.lift + 0.28;
    run.wall_hit([foe.x, height, foe.z], [me.x - foe.x, me.motion.height - foe.lift, me.z - foe.z], 1.).is_some()
}

/// The panel between them, or the one the player stands on, for one that is not up on it too.
pub(super) fn melee_panel(run: &Run, foe: &Enemy) -> Option<(f64, f64)> {
    let me = run.player;
    [0.25, 0.5, 0.75]
        .into_iter()
        .map(|t| (mix(me.x, foe.x, t), mix(me.z, foe.z, t)))
        .find(|&(x, z)| run.cover_at(x, z) > foe.lift)
        .or_else(|| run.supporting_panel().filter(|panel| panel.high > foe.lift).map(|panel| (panel.x, panel.z)))
}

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
