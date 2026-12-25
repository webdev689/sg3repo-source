//! The Honorblade a soldier draws when the player reaches him. The whole wind-up is a warning: he plants, raises it
//! and only then strikes, so a step back or aside always beats the blow.

use super::Rifle;
use super::movement::WALK_PACE;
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
/// How far over his feet the player's may be for his blade to reach them.
const HIGH: f64 = 1.2;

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
            || self.above(foe).is_some_and(|stand| stand - foe.lift >= HIGH)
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

    /// Climbs after a player who stands up on something within a blade's reach of him, and has them there.
    pub(super) fn goes_up(&self, foe: &mut Enemy, gun: &mut Rifle, dt: f64) -> bool {
        let me = self.player;
        let gap = self.near(foe.x, foe.z);
        let Some(stand) = self.above(foe).filter(|_| gap < DRAW_RANGE && gun.guard <= self.t) else { return false };
        let way = [(me.x - foe.x) / max(0.01, gap), (me.z - foe.z) / max(0.01, gap)];
        (gun.facing, gun.heading) = (libm::atan2(way[0], -way[1]), libm::atan2(way[0], -way[1]));
        if self.climbs_after(foe, way, stand) {
            return true;
        }
        let step = WALK_PACE * dt;
        self.steps_to(foe, gun, foe.x + way[0] * step, foe.z + way[1] * step)
    }

    /// Takes a step, where he can.
    fn steps_to(&self, foe: &mut Enemy, gun: &mut Rifle, x: f64, z: f64) -> bool {
        let lift = if self.perched(foe) {
            self.tread(foe.lift, x, z)
        } else {
            self.rifle_stands(x, z).then(|| self.footing(x, z))
        };
        let Some(lift) = lift else { return false };
        gun.step += hypot(&[x - foe.x, z - foe.z]);
        (foe.x, foe.z, foe.lift) = (x, z, lift);
        if foe.status == Status::Idle {
            (foe.status, foe.age) = (Status::Walk, 0.);
        }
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
                self.steps_to(foe, gun, foe.x + (me.x - foe.x) * step, foe.z + (me.z - foe.z) * step);
            }
        }
        if !foe.dealt && foe.age >= STRIKE {
            foe.dealt = true;
            foe.wind = false;
            // The arc is the half circle he faces. Jumping his blade means clearing his shoulders.
            let ahead = libm::sin(gun.facing) * (me.x - foe.x) - libm::cos(gun.facing) * (me.z - foe.z);
            if gap < REACH
                && ahead > 0.
                && me.motion.height - foe.lift < HIGH
                && self.rifle_sight([foe.x, 1.1 + self.rifle_origin(foe), foe.z], chest)
            {
                self.harm(Cause::Blade, foe.x, foe.z, DAMAGE * foe.rank.might());
            }
        }
    }
}
