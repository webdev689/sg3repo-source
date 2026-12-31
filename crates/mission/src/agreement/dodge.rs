//! The scripted pilot's answer to a ranged warning: out of the line once it holds still.
use super::Pilot;
use crate::flicker::Flicker;
use crate::maths::max;
use crate::parts::Enemy;
use crate::rank::Class;

/// A Scout, Flicker or Shrike’s line holding still, the moment to leave it.
pub(super) fn aimed_at_you(foe: &Enemy) -> bool {
    let scout = foe.rifle.filter(|gun| gun.class == Class::Scout && !gun.blade && foe.wind);
    foe.hp > 0.
        && (scout.is_some_and(|gun| gun.locked(foe.age))
            || foe.flicker.as_ref().is_some_and(Flicker::locked)
            || foe.shrike.is_some_and(crate::shrike::Shrike::locked))
}

impl Pilot {
    /// Straight out of `foe`'s line, to whichever side has the room.
    pub(super) fn sidestep(&self, foe: &Enemy) -> (f64, f64) {
        let me = self.run.player;
        let gap = max(self.run.near(foe.x, foe.z), 0.1);
        let (x, z) = ((foe.z - me.z) / gap, (me.x - foe.x) / gap);
        let open = |side: f64| {
            let clear = |step: &f64| {
                let (x, z) = (me.x + side * step * x, me.z + side * step * z);
                self.run.wall_at(x, z, 0.3) <= 0. && self.run.cover_at(x, z) <= 0.
            };
            [0.4, 0.8, 1.2, 1.6].iter().take_while(|step| clear(step)).count()
        };
        // A step already begun is finished.
        let going = me.vx * x + me.vz * z;
        let left = if going.abs() > 0.4 { going < 0. } else { open(1.) < open(-1.) };
        let side = if left { -1. } else { 1. };
        let (sin, cos) = (libm::sin(me.yaw), libm::cos(me.yaw));
        (side * (x * cos + z * sin), side * (x * sin - z * cos))
    }
}
