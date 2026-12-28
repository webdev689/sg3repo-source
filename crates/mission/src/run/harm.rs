//! What a blow does to the player: the health it takes, where it came from, and what the run and its record keep of it.

use super::Run;
use crate::maths::{angle, max};
use crate::squad::Cause;

/// A recent impact, with the health actually lost after story mode and overkill.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Injury {
    pub(crate) born: f64,
    pub(crate) bearing: f64,
    pub(crate) loss: f64,
}

impl Run {
    /// Shows the player where a blow came from, and how much it took.
    pub(crate) fn felt(&mut self, [x, z]: [f64; 2], loss: f64) {
        let me = self.player;
        // Keep the strike's world bearing so that it still points at the source after a rapid turn.
        let bearing = libm::atan2(x - me.x, me.z - z);
        self.from = Some(angle(bearing - me.yaw));
        self.incoming.retain(|injury| self.t - injury.born < 0.65);
        if self.incoming.len() == 6 {
            self.incoming.remove(0);
        }
        self.incoming.push(Injury { born: self.t, bearing, loss });
    }

    /// `hurt(e, amt)`: damage from something at `(x, z)`, with the direction it came from.
    pub(crate) fn harm(&mut self, cause: Cause, x: f64, z: f64, amt: f64) {
        // A vehicle's hull takes what hits whoever is in it.
        if self.player.hp <= 0.0 {
            return;
        }
        if self.rides_in().is_some() {
            return self.hull_takes(cause, [x, z], amt);
        }
        if self.harm_mate(cause, amt) {
            return;
        }
        let me = self.player;
        let before = me.hp;
        self.player.hp = max(0.0, me.hp - amt * if self.options.story { 0.45 } else { 1.0 });
        self.wind.stir();
        self.hurt = 1.0;
        self.shake = max(self.shake, 0.14);
        let loss = before - self.player.hp;
        // Ground contact has no attacker bearing. Preserve the normal flash and injury feedback.
        if cause != Cause::Fall {
            self.felt([x, z], loss);
        }
        self.panned("hit", self.pan(x, z));
        if !self.badly_hurt(before) && self.badly_hurt(self.player.hp) {
            self.sound("trauma");
        }
        self.record_loss(loss, cause);
    }

    /// Health actually lost, after armour and difficulty, and the squad's usual recovery rules.
    pub(crate) fn record_loss(&mut self, loss: f64, cause: Cause) {
        self.service.damage += loss;
        self.count_harm(None, loss, cause);
        if self.player.hp == 0.0 {
            self.service.downs += 1;
            self.drop_player();
        }
    }
}

#[cfg(test)]
mod tests {
    use crate::squad::Cause;
    use crate::{Options, Profile, Run};

    #[test]
    fn overlapping_injuries_keep_world_bearings_and_actual_loss() {
        let mut run = Run::new(Profile::new_file(), None, Options { story: true, ..Default::default() }, 17);
        run.player.yaw = 0.61;
        run.harm(Cause::Claws, run.player.x, run.player.z - 2., 10.);
        run.player.yaw = -1.;
        run.harm(Cause::Claws, run.player.x + 1., run.player.z, 20.);
        assert_eq!(run.incoming.len(), 2);
        assert_eq!(run.incoming[0].bearing, 0.);
        assert_eq!(run.incoming[0].loss, 4.5);
        assert_eq!(run.incoming[1].bearing, core::f64::consts::FRAC_PI_2);
        assert_eq!(run.incoming[1].loss, 9.);
        run.player.hp = 2.;
        run.t += 0.75;
        run.harm(Cause::Claws, 0., 1., 32.);
        assert_eq!(run.incoming.len(), 1);
        assert_eq!(run.incoming[0].loss, 2.);
        run.reset_player(0., 0.);
        assert!(run.incoming.is_empty());
    }
}
