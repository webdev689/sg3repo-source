//! The Honorblade a soldier draws when the player reaches him. The whole wind-up is a warning: he plants, raises it
//! and only then strikes, so a step back or aside always beats the blow.

use super::Rifle;
use crate::maths::{hypot, max};
use crate::parts::{Enemy, Status};
use crate::rank::Rank;
use crate::run::Run;
use crate::squad::Cause;
use crate::tables::Kind;

const DRAW_RANGE: f64 = 3.4;
const STRIKE: f64 = 0.85;
const END: f64 = 1.35;
const REACH: f64 = 2.3;
const DAMAGE: f64 = 14.;
const REST: f64 = 1.4;
/// He closes the last step while the blade is still going up, and holds his ground from there.
const STEP: f64 = 2.2;
const CLOSE: f64 = 1.5;

impl Run {
    /// Two may swing at once, one in the story, and the second starts well after the first.
    fn blade_open(&self) -> bool {
        let mut blades = 0;
        for peer in self.host.iter().filter(|peer| peer.kind == Kind::Soldier && peer.hp > 0.) {
            if peer.status == Status::Attack && peer.rifle.is_some_and(|gun| gun.blade) {
                blades += 1;
                if self.options.story || blades == 2 || peer.age < STRIKE / 2. {
                    return false;
                }
            }
        }
        true
    }

    pub(super) fn draw_blade(&self, foe: &mut Enemy, gun: &mut Rifle, chest: [f64; 3]) -> bool {
        let me = self.player;
        if self.rides_in().is_some()
            || self.near(foe.x, foe.z) > DRAW_RANGE
            || gun.guard > self.t
            || !self.blade_open()
            || !self.rifle_sight([foe.x, 1.1 + self.rifle_origin(foe), foe.z], chest)
        {
            return false;
        }
        gun.blade = true;
        gun.facing = libm::atan2(me.x - foe.x, foe.z - me.z);
        foe.status = Status::Attack;
        foe.round += 1;
        foe.wind = true;
        foe.dealt = false;
        foe.age = 0.;
        true
    }

    fn sheathe(&self, foe: &mut Enemy, gun: &mut Rifle) {
        gun.guard = self.t + REST;
        gun.lower(foe, max(foe.cool, 0.5));
    }

    pub(super) fn swing(&mut self, foe: &mut Enemy, gun: &mut Rifle, chest: [f64; 3], dt: f64) {
        // A hit knocks the blow aside, unless a Major throws it.
        if foe.hurt > 0. && foe.wind && foe.rank < Rank::Major || foe.age >= END {
            return self.sheathe(foe, gun);
        }
        let me = self.player;
        let gap = self.near(foe.x, foe.z);
        if foe.age < STRIKE * 0.7 {
            gun.facing = libm::atan2(me.x - foe.x, foe.z - me.z);
            if gap > CLOSE {
                let step = STEP * dt / gap;
                let (x, z) = (foe.x + (me.x - foe.x) * step, foe.z + (me.z - foe.z) * step);
                if self.rifle_stands(x, z) {
                    gun.step += hypot(&[x - foe.x, z - foe.z]);
                    (foe.x, foe.z) = (x, z);
                    foe.lift = if self.land.is_some() { self.footing(x, z) } else { foe.lift };
                }
            }
        }
        if !foe.dealt && foe.age >= STRIKE {
            foe.dealt = true;
            foe.wind = false;
            // The arc is the half circle he faces. Jumping his blade means clearing his shoulders.
            let ahead = libm::sin(gun.facing) * (me.x - foe.x) - libm::cos(gun.facing) * (me.z - foe.z);
            if gap < REACH
                && ahead > 0.
                && me.motion.height < 1.2
                && self.rifle_sight([foe.x, 1.1 + self.rifle_origin(foe), foe.z], chest)
            {
                self.harm(Cause::Blade, foe.x, foe.z, DAMAGE * foe.rank.might());
            }
        }
    }
}
