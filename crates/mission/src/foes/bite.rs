//! Whose turn it is to bite. A nest presses in from every side, but only a few of it strike one soldier at once.
use crate::maths::{hypot, mix};
use crate::parts::{Enemy, Status};
use crate::run::Run;
use crate::tables::Kind;
use crate::vehicle::Frame;
use crate::vehicle::condition::Condition;

/// Close-quarters attacks can clear a low ledge only if the feet have reached its top.
pub(super) fn blocked(run: &Run, foe: &Enemy) -> bool {
    let me = run.player;
    let height = foe.lift + 0.28;
    let from = [foe.x, height, foe.z];
    let way = [me.x - foe.x, me.motion.height - foe.lift, me.z - foe.z];
    run.wall_hit(from, way, 1.).is_some() || run.barrier_hit(from, way, 1.).is_some()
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
        let car = self.occupied_hull().filter(|car| car.intact());
        let face = |other: &Enemy| car.map(|car| Condition::face(car.local(other.x, other.z), car.frame));
        let side = face(foe);
        let limit = match car {
            Some(car) if car.frame == Frame::Meerkat && !self.hull_story(car) => 2,
            Some(_) => 1,
            None if self.options.story || self.land.is_some() => 2,
            None => 3,
        };
        let biting = |other: &&Enemy| {
            if !matches!(other.kind, Kind::Skitter | Kind::Husk)
                || other.hp <= 0.
                || other.t < 0.
                || other.status != Status::Attack
                || other.claw_hull != car.map(|car| car.id)
                || other.after != after
                || self.front.as_ref().is_some_and(|front| front.engaging(other.id))
            {
                return false;
            }
            // A second passenger cannot give the swarm another set of attacks against the same face.
            match car {
                Some(car) => {
                    self.carrier_of(other.prey) == Some(car.id)
                        && face(other) == side
                        && self.at_hull(other.x, other.z).is_some_and(|[x, _, z]| {
                            hypot(&[other.x - x, other.z - z]) < super::reach(other.kind == Kind::Skitter)
                        })
                }
                None => other.prey == prey,
            }
        };
        if self.host.iter().filter(biting).nth(limit - 1).is_some() {
            return;
        }
        foe.claw_hull = car.map(|car| car.id);
        foe.status = Status::Attack;
        foe.dealt = false;
        foe.age = 0.0;
        foe.close_tell(self.t, self.player);
        self.enemy_sound(if bug { "skitter" } else { "husk" }, foe.x, foe.z);
    }
}
