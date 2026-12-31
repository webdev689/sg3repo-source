//! Recoil belongs to a live weapon. The room keeps the player's input at rest and offsets the bore only
//! while resolving an accepted round or a sighted order. New look input cannot erase climb.
use super::handling::Shot;
use super::{Archetype, Loadout};
use crate::json::Writer;
use crate::maths::{angle, clamp, ease};
use crate::run::Run;
use crate::tables::Gun;

const DEG: f64 = core::f64::consts::PI / 180.;
const HOLD: f64 = 0.085;

// Each element is the next impulse, not random spread. Paired with the frame's rise and lateral travel,
// the four foundries pull in distinct directions. The opening rounds are easier to control.
const CRIMSON: [f64; 12] = [0.06, 0.24, 0.53, 0.79, 0.58, 0.21, -0.36, -0.71, -0.90, -0.35, 0.25, 0.48];
const DORSET: [f64; 12] = [-0.16, -0.52, -0.77, -0.43, 0.23, 0.85, 1., 0.73, 0.28, -0.21, -0.84, -0.54];
const JOVIAN: [f64; 12] = [-0.10, 0.34, 0.62, 0.32, -0.20, -0.65, -0.78, -0.29, 0.31, 0.76, 0.36, -0.18];
const SATURN: [f64; 12] = [0.04, -0.21, -0.44, -0.62, -0.25, 0.32, 0.75, 0.89, 0.41, -0.32, -0.55, 0.18];
const GATLING: [f64; 12] = [0.15, 0.47, -0.14, 0.64, 0.35, -0.46, -0.86, -0.48, 0.16, 0.43, -0.20, -0.25];

/// Degrees per round, then seconds to return after the impulse. Cadence changes the actual spacing and
/// recovery between rounds. A burst's individual rounds still kick at the ticks they leave the muzzle.
fn profile(gun: Gun, kit: Option<Loadout>) -> (f64, f64, f64) {
    if gun == Gun::Gatling {
        return (0.39, 0.29, 0.35);
    }
    let Some(kit) = kit else { return (0.86, 0.52, 0.46) };
    let (rise, drift, release) = match kit.variant / 2 {
        0 => (0.54, 0.33, 0.33),
        1 => (0.63, 0.43, 0.46),
        2 => (2.18, 0.48, 0.49),
        3 => (2.56, 0.98, 0.53),
        _ => (1.55, 0.66, 0.43),
    };
    let scale = match kit.archetype {
        Archetype::Low => 1.22,
        Archetype::Medium => 1.03,
        Archetype::High => 0.87,
        Archetype::Burst => 0.79,
    };
    (rise * scale, drift * scale, release)
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Kick {
    gun: Gun,
    at: f64,
    index: u32,
    release: f64,
    yaw: f64,
    pitch: f64,
    shot_yaw: f64,
    shot_pitch: f64,
    power: f64,
}

impl Kick {
    fn left(self, now: f64) -> f64 {
        1. - ease((now - self.at - HOLD) / self.release)
    }

    pub(crate) fn offsets(self, now: f64) -> (f64, f64) {
        let left = self.left(now);
        (self.yaw * left, self.pitch * left)
    }

    /// The exact pre-impulse bore is used by the range. The two presentation angles are offsets from
    /// the unmodified live look, including any mouse movement since this snapshot.
    fn write(self, out: &mut Writer<'_>, now: f64) {
        let (yaw, pitch) = self.offsets(now);
        out.open("kick", "{");
        out.number("yaw", yaw);
        out.number("pitch", pitch);
        out.number("shotYaw", self.shot_yaw);
        out.number("shotPitch", self.shot_pitch);
        out.number("power", self.power);
        out.unseen(|out| {
            out.whole("index", self.index);
            out.number("at", self.at);
            out.number("release", self.release);
            out.number("fullYaw", self.yaw);
            out.number("fullPitch", self.pitch);
        });
        out.close("}");
    }
}

impl super::Firearm {
    fn recovering(&self, now: f64) -> Option<Kick> {
        self.kick.filter(|k| now >= k.at && now < k.at + HOLD + k.release)
    }

    /// A stowed copy and another commander's weapon still affect their next shot. Keep these in the
    /// room's agreement even when the local view has no reason to draw a sight for either one.
    pub(crate) fn write_recovery(&self, out: &mut Writer<'_>, now: f64, key: &str) {
        if let Some(kick) = self.recovering(now) {
            out.text(key, kick.gun.name());
            kick.write(out, now);
        }
    }
}

impl Run {
    fn live_kick(&self) -> Option<Kick> {
        self.firearm.recovering(self.t).filter(|k| {
            self.gun == Some(k.gun)
                && self.action != crate::parts::Action::Equip
                && !self.dead
                && self.gunner.is_none()
                && !self.blade.active()
        })
    }

    pub(crate) fn write_kick(&self, out: &mut Writer<'_>) {
        if let Some(kick) = self.live_kick() {
            kick.write(out, self.t);
        } else {
            out.unseen(|out| self.firearm.write_recovery(out, self.t, "selectedKick"));
        }
    }

    pub(crate) fn kick_offset(&self) -> (f64, f64) {
        self.live_kick().map_or((0., 0.), |k| k.offsets(self.t))
    }

    /// Sighted orders and the next bullet use the same ray, even at the limits of the player's look.
    pub(crate) fn bore_angles(&self) -> (f64, f64) {
        self.displaced(self.kick_offset())
    }

    fn displaced(&self, (yaw, pitch): (f64, f64)) -> (f64, f64) {
        (
            if yaw == 0. { self.player.yaw } else { angle(self.player.yaw + yaw) },
            if pitch == 0. { self.player.pitch } else { clamp(self.player.pitch + pitch, -1.28, 1.26) },
        )
    }

    pub(crate) fn along_bore(&mut self, bore: (f64, f64), resolve: impl FnOnce(&mut Self)) {
        let raw = (self.player.yaw, self.player.pitch);
        (self.player.yaw, self.player.pitch) = bore;
        resolve(self);
        (self.player.yaw, self.player.pitch) = raw;
    }

    pub(crate) fn fire_bore(&mut self, gun: Gun, shot: Option<Shot>) {
        let prior = self.live_kick();
        let (yaw, pitch) = prior.map_or((0., 0.), |k| k.offsets(self.t));
        let (shot_yaw, shot_pitch) = self.displaced((yaw, pitch));
        let (rise, drift, release) = profile(gun, self.equipped(gun));
        let (path, weight) = match gun {
            Gun::Crimson => (&CRIMSON, 0.94),
            Gun::Dorset => (&DORSET, 1.12),
            Gun::Jovian => (&JOVIAN, 1.),
            Gun::Saturnian => (&SATURN, 0.90),
            Gun::Gatling => (&GATLING, 1.),
            Gun::Flamethrower | Gun::Lobber => unreachable!(),
        };
        let index = prior.map_or(0, |k| (k.index + 1) % 12);
        // Use the uncapped recoil cost snapshotted before this shot. A kill may change the next shot's
        // perks. The spread calculation already uses this cost and must not apply it twice.
        let power = shot.as_ref().map_or_else(|| self.soldier.recoil(), |round| round.kick);
        let stance = if self.player.motion.low { 0.80 } else { 1. };
        let moving = self.player.vx.abs() + self.player.vz.abs() > 0.05;
        let hold = stance * if moving { 1.16 } else { 1. } * (1. - 0.39 * self.aim);
        let force = DEG * power * weight * hold;
        let lift = if index == 0 {
            1.
        } else if index < 4 {
            1.08
        } else {
            0.93
        };
        let horizontal = 0.92 * yaw + force * drift * path[index as usize];
        let vertical = 0.91 * pitch + force * rise * lift;
        self.firearm.kick = Some(Kick {
            at: self.t,
            gun,
            index,
            release,
            shot_yaw,
            shot_pitch,
            power,
            yaw: clamp(horizontal, -2.2 * DEG, 2.2 * DEG),
            pitch: clamp(vertical, 0., clamp(1.26 - self.player.pitch, 0., 6.4 * DEG)),
        });
        self.along_bore((shot_yaw, shot_pitch), |run| run.resolve_round(gun, shot));
    }
}

#[cfg(test)]
#[path = "pattern_tests.rs"]
mod tests;
