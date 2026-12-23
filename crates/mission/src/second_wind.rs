//! Second Wind, the one trait that gives health back on its own. Every other Starfarer is healed by a cartridge, a
//! Medpatch or the mission.
use crate::maths::min;
use crate::parts::Action;
use crate::profile::Profile;
use crate::run::Run;
use alloc::format;
use alloc::string::String;

/// The health it works below and up to.
const CEILING: f64 = 50.0;
/// The seconds without damage, an attack or a sprint before it begins.
const QUIET: f64 = 8.0;
/// The health it gives a second.
const RATE: f64 = 2.0;
/// The most it gives in a deployment.
const MOST: f64 = 20.0;

/// The seconds of quiet below the ceiling, and the health given since the deployment or its last checkpoint began.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct SecondWind {
    quiet: f64,
    given: f64,
}

impl SecondWind {
    /// Damage, an attack or a sprint: the quiet starts again.
    pub(crate) const fn stir(&mut self) {
        self.quiet = 0.0;
    }
}

/// The page's own `roll(...)` (`shared/crew/recruitIdentity.ts`), before it divides by 2³².
fn roll(key: &str) -> u32 {
    let mut hash = 2_166_136_261_u32;
    for byte in key.bytes() {
        hash = (hash ^ u32::from(byte)).wrapping_mul(16_777_619);
    }
    hash = (hash ^ (hash >> 16)).wrapping_mul(0x7feb_352d);
    hash = (hash ^ (hash >> 15)).wrapping_mul(0x846c_a68b);
    hash ^ (hash >> 16)
}

/// Whether the opening recruit of `seed` rolled Second Wind, `C6`, as the page's `openingRecruit` draws their traits.
fn rolled(seed: u32) -> bool {
    let part = |rest: &str| -> String { format!(r#"["[\"The Hollow Orbit\",{seed}]",{rest}]"#) };
    let among = |rest: &str, count: u64| (u64::from(roll(&part(rest))) * count) >> 32;
    let own = roll(&part(r#""trait","C""#));
    let before = [r#""trait","H""#, r#""trait","F""#, r#""trait","T""#];
    let place = before.into_iter().filter(|kind| roll(&part(kind)) <= own).count() as u64;
    place <= among(r#""traits""#, 4) && among(r#""C""#, 6) == 5
}

/// Whether the soldier this file deploys has Second Wind. A practice deploys no recruit.
fn holds(profile: &Profile) -> bool {
    !profile.practice && !profile.drill && profile.intro.as_ref().is_some_and(|intro| rolled(intro.seed))
}

impl Run {
    /// Below 50 HP, after 8 seconds of quiet, 2 HP a second up to 50, and at most 20 a deployment.
    pub(crate) fn catch_wind(&mut self, dt: f64) {
        let attacking = matches!(self.action, Action::Fire | Action::Throw | Action::Frag) || self.blade.striking();
        if self.player.hp >= CEILING || self.sprint || attacking {
            self.wind.stir();
            return;
        }
        self.wind.quiet += dt;
        if self.wind.quiet < QUIET || self.wind.given >= MOST || !holds(&self.profile) {
            return;
        }
        let gain = min(dt * RATE, min(CEILING - self.player.hp, MOST - self.wind.given));
        self.player.hp += gain;
        self.wind.given += gain;
    }
}

#[cfg(test)]
#[path = "second_wind_tests.rs"]
mod tests;
