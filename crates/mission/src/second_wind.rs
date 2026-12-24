//! Second Wind, the one trait that gives health back on its own. Every other Starfarer is healed by a cartridge, a
//! Medpatch or the mission.
use crate::json::Writer;
use crate::maths::min;
use crate::parts::Action;
use crate::run::Run;
use crate::soldier::Mark;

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

    /// The seconds before it begins, and the health it has left to give.
    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.open("wind", "{");
        out.number("wait", crate::maths::max(0., QUIET - self.quiet));
        out.number("left", MOST - self.given);
        out.close("}");
    }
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
        if self.wind.quiet < QUIET || self.wind.given >= MOST || !self.soldier.has(Mark::C6) {
            return;
        }
        let gain = min(dt * RATE, min(CEILING - self.player.hp, MOST - self.wind.given));
        self.player.hp += gain;
        self.wind.given += gain;
        self.service.healed += gain;
    }
}

#[cfg(test)]
#[path = "second_wind_tests.rs"]
mod tests;
