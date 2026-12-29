//! What husks and skitterlings share wherever they go: their pace, their strike, the room they leave each other, and
//! the solids they keep out of.

use crate::maths::{hypot, max, min};
use crate::parts::Enemy;
use crate::run::Run;

/// Minimum spacing for a walking creature and for the end of a melee rush.
pub(crate) const SEPARATION: f64 = 0.91;
pub(super) const SKITTER_PACE: f64 = 2.14;
pub(super) const SKITTER_SURGE: f64 = 1.76;
pub(super) const HUSK_PACE: f64 = 1.39;
pub(super) const HUSK_SWAY: f64 = 0.19;
/// Seconds into a strike that it lands, and that it is over.
pub(crate) const CONTACT_CLOSE: f64 = 0.45;
pub(crate) const RECOVER_CLOSE: f64 = 0.87;

/// How far a strike reaches, what it does, and the seconds before the next: a skitterling's, or a husk's.
pub(crate) const fn reach(bug: bool) -> f64 {
    if bug { 1.7 } else { 2.18 }
}
pub(crate) const fn harm(bug: bool) -> f64 {
    if bug { 7. } else { 13. }
}
pub(crate) const fn rest(bug: bool) -> f64 {
    if bug { 0.76 } else { 1.1 }
}

impl Run {
    /// Metres a second. Skitterlings bunch, peel away and dash in short strides; husks advance in alternating
    /// footfalls.
    pub(crate) fn pace(&self, foe: &Enemy, bug: bool) -> f64 {
        let pace = if bug {
            let surge = max(0.0, libm::sin(foe.t * 4.12 + f64::from(foe.id)));
            SKITTER_PACE + libm::pow(surge, 4.0) * SKITTER_SURGE
        } else {
            HUSK_PACE + HUSK_SWAY * libm::sin(foe.t * 6.55)
        };
        let pace = pace * foe.ordeal.pace() * if foe.intent.rallied > self.t { 1.22 } else { 1. };
        if self.stage.brisk { pace * 2. } else { pace }
    }

    /// Take the same flights as the soldier it is pursuing. Wait within striking distance only on a clear lane.
    pub(super) fn follows_stairs(&self, index: usize, foe: &mut Enemy, bug: bool, dt: f64) -> bool {
        if self.gunner.is_some() || self.land.as_deref().is_none_or(|land| land.stairs().next().is_none()) {
            return false;
        }
        let me = self.player;
        let to = [me.x, me.motion.height, me.z];
        let close = (foe.lift - to[1]).abs() < 0.65 && self.near(foe.x, foe.z) < if bug { 0.78 } else { 1.05 };
        let step = if close && !super::bite::blocked(self, foe) { 0. } else { self.pace(foe, bug) * dt };
        self.takes_stairs(index, foe, to, step, dt)
    }

    /// A step by the stairs on its way to a place. False where there are none on it.
    pub(super) fn takes_stairs(&self, index: usize, foe: &mut Enemy, to: [f64; 3], step: f64, dt: f64) -> bool {
        let Some(land) = self.land.as_deref() else { return false };
        let (from, pad) = ([foe.x, foe.lift, foe.z], super::navigation::RADIUS);
        let Some(next) = foe.course.guide.walk(land, from, to, foe.prey, pad, step, self.t) else { return false };
        [foe.x, foe.lift, foe.z] = next;
        // Room for the others there too, as far as the floor leaves it.
        self.apart(index, foe, dt);
        let floor = land.floor_at(foe.x, foe.z, next[1], pad);
        if (floor - next[1]).abs() <= crate::land::STEP && land.clear_at(foe.x, foe.z, floor, pad) {
            foe.lift = floor;
        } else {
            (foe.x, foe.z) = (next[0], next[2]);
        }
        true
    }

    /// Room between it and each of the others.
    pub(super) fn apart(&self, index: usize, foe: &mut Enemy, dt: f64) {
        for (other, peer) in self.host.iter().enumerate() {
            // Most of a crowd is nowhere near, which is told first as it settles nearly all of them.
            if (foe.x - peer.x).abs() >= SEPARATION || (foe.z - peer.z).abs() >= SEPARATION {
                continue;
            }
            if other == index || peer.hp <= 0.0 || peer.t <= 0.0 {
                continue;
            }
            // Nor is one up on something in the way of one below.
            if (foe.lift - peer.lift).abs() > 1. {
                continue;
            }
            let gap = hypot(&[foe.x - peer.x, foe.z - peer.z]);
            if gap > 0.001 && gap < SEPARATION {
                let push = min(dt * 2.0, (SEPARATION - gap) / 2.0) / gap; // More bounces a pressing crowd every tick.
                (foe.x, foe.z) = (foe.x + (foe.x - peer.x) * push, foe.z + (foe.z - peer.z) * push);
            }
        }
    }

    /// Takes back whatever of its step went into a wall, and puts its feet on what is under it.
    pub(super) fn keep_clear(&self, index: usize, foe: &mut Enemy) {
        let old = &self.host[index];
        let ways = [(foe.x, foe.z), (old.x, foe.z), (foe.x, old.z)];
        let perched = self.perched(old);
        let tread = |x, z| {
            if perched {
                return self.tread(old.lift, x, z);
            }
            let joins = || self.land.as_ref().is_none_or(|land| land.joins([old.x, old.z], [x, z]));
            (self.clear(x, z) && joins()).then(|| self.footing(x, z))
        };
        let step = ways.into_iter().find_map(|(x, z)| tread(x, z).map(|lift| (x, z, lift)));
        let stays = || (old.x, old.z, if perched { old.lift } else { self.footing(old.x, old.z) });
        (foe.x, foe.z, foe.lift) = step.unwrap_or_else(stays);
    }
}
