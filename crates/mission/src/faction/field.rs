//! The weapons carried by a field section come from the same six long-gun frames as the armory.
//! Cache the armory values once on enlistment. No kit lookups in the sight or firing loops.
//! The warning and aim lock still belong to the class, including a Scout's full stationary warning.

use super::{Class, Enemy, Rifle};
use crate::armory::Loadout;
use crate::maths::{max, min};
use crate::rank::Issue;
use crate::run::Run;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Frame {
    pub(super) variant: u8,
    mag: u32,
    interval: f64,
    reload: f64,
    reach: f64,
    power: f64,
    shot: &'static str,
}

impl Rifle {
    pub(crate) fn equip(&mut self, variant: u8) {
        let Some(kit) = Loadout::new(self.faction, u32::from(variant), 0) else { return };
        let arms = kit.arms();
        self.frame = Some(Frame {
            variant,
            mag: arms.mag,
            interval: max(0.12, arms.interval),
            reload: arms.reload,
            reach: min(64., 10. + 0.8 * kit.reach()),
            power: kit.power(),
            shot: arms.fx,
        });
        self.rounds = arms.mag;
    }

    pub(crate) fn issued(&self) -> bool {
        self.frame.is_some()
    }

    /// Keep the faction event for soldier gain, with the actual frame's report at the muzzle.
    pub(crate) fn discharge(&self, run: &mut Run, from: [f64; 3]) {
        let name = self.report();
        run.enemy_voice(name, self.frame.map_or(name, |frame| frame.shot), from[0], from[2]);
    }

    /// Player health and soldier health have different scales. Use short controlled strings and
    /// a recovery between them, even on an automatic frame, so the opening always stays readable.
    pub(crate) fn issue(&self) -> Issue {
        let base = self.class.issue();
        let Some(frame) = self.frame else { return base };
        let (burst, spread, rest, scale) = match frame.variant {
            0 => (5, 1.15, 1.05, 0.28), // Automatic carbine
            1 => (3, 0.88, 1.22, 0.20), // Three-round burst
            2 => (3, 0.82, 1.65, 0.18), // Heavy rifle
            3 => (8, 1.25, 1.96, 0.23), // Suppressing fire
            4 => (1, 0., 2.60, 0.15),   // Precision rifle
            5 => (1, 0., 1.75, 0.16),   // Marksman's repeater
            _ => return base,
        };
        Issue {
            burst,
            mag: frame.mag,
            reload: frame.reload,
            interval: frame.interval,
            damage: frame.power * scale,
            range: frame.reach,
            sight: frame.reach + 11.,
            spread,
            rest,
            ..base
        }
    }

    pub(crate) fn field_damage(&self) -> f64 {
        let base = crate::conquest::round(self.class);
        if self.issued() { base * self.issue().damage / self.class.issue().damage } else { base }
    }

    /// Switching between two soldiers costs time to bring the muzzle around, especially
    /// through an optic. Time left on an empty magazine or the last burst still takes priority.
    pub(crate) fn retarget(&mut self, foe: &mut Enemy) {
        if self.reloading {
            return;
        }
        self.burst = 0;
        let settle = match self.class {
            Class::Light => 0.12,
            Class::Heavy => 0.18,
            Class::Scout => 0.48,
        };
        foe.cool = max(foe.cool, settle);
    }

    /// Voluntary reloads happen only between bursts. Never cancel an attack or refill early.
    pub(crate) fn needs_magazine(&self) -> bool {
        if !self.issued() || self.reloading || self.burst != 0 {
            return false;
        }
        let issue = self.issue();
        self.rounds <= issue.mag / 4 || self.rounds < issue.burst
    }

    pub(crate) fn change_magazine(&mut self, foe: &mut Enemy) {
        self.reloading = true;
        foe.cool = max(foe.cool, self.issue().reload);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tables::FACTION_KEYS;

    #[test]
    fn every_field_frame_uses_its_real_magazine_and_respects_the_class_warning() {
        for faction in FACTION_KEYS {
            for variant in 0..6_u8 {
                let class = [Class::Light, Class::Heavy, Class::Scout][usize::from(variant / 2)];
                let mut rifle = Rifle::new(11, class);
                rifle.faction = faction;
                let original = rifle.issue();
                assert_eq!(original.range, class.issue().range);
                assert!(!rifle.needs_magazine());
                rifle.equip(variant);
                let arms = Loadout::new(faction, u32::from(variant), 0).unwrap().arms();
                let issue = rifle.issue();
                assert_eq!(rifle.rounds, arms.mag);
                assert_eq!(rifle.frame.unwrap().shot, arms.fx);
                assert_eq!(issue.reload, arms.reload);
                assert_eq!((issue.ready, issue.lock), (original.ready, original.lock));
                assert!(issue.sight > issue.range && issue.range <= 64.);
                assert!(issue.interval >= arms.interval);
                assert!(issue.burst <= issue.mag);
                assert!(!rifle.needs_magazine());
                rifle.rounds = 1;
                assert!(rifle.needs_magazine());
                rifle.burst = 1;
                assert!(!rifle.needs_magazine());
            }
        }
    }
}
