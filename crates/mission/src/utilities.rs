//! Field actions for a room to apply to the controlled soldier. The room owns selection, contact and
//! cancellation. A consumable is checked again when it leaves the screen, even if it was available at draw.

use crate::Run;
use crate::maths::{max, min};
use crate::parts::Action;
use crate::tick::DT;

/// Both consumables clear the view half a second into use.
pub const USE_TICKS: u32 = rules::TICK_HZ / 2;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Medpatch {
    Common,
    Uncommon,
    Rare,
}

impl Run {
    pub(crate) fn utility_ready(&self) -> bool {
        self.stage.play
            && !self.stage.aboard
            && !self.paused
            && !self.dead
            && self.player.hp > 0.
            && !self.rescuing()
            && !self.player.motion.climbing()
            && !self.blade.active()
            && !matches!(self.action, Action::Throw | Action::Frag)
    }

    fn patch_bin(&self, grade: Medpatch, bionic_arm: bool) -> Option<usize> {
        if !self.utility_ready() || self.player.hp >= 100. || bionic_arm || self.profile.steel == Some(true) {
            return None;
        }
        // Older saves show the last three bins together. Spend from one actual bin, preserving the rest.
        let bins = match grade {
            Medpatch::Common => 0..1,
            Medpatch::Uncommon => 1..2,
            Medpatch::Rare => 2..self.profile.haul.field.medkit.len(),
        };
        bins.into_iter().find(|&bin| self.profile.haul.field.medkit[bin] > 0)
    }

    /// Arm eligibility comes from the deployed soldier, independently of any menu selection.
    #[must_use]
    pub fn can_use_medpatch(&self, grade: Medpatch, bionic_arm: bool) -> bool {
        self.patch_bin(grade, bionic_arm).is_some()
    }

    /// A confirmed use writes the same recovery clock and rounded readout as a medical cartridge.
    #[must_use]
    pub fn use_medpatch(&mut self, grade: Medpatch, bionic_arm: bool) -> bool {
        let Some(bin) = self.patch_bin(grade, bionic_arm) else { return false };
        let fraction = match grade {
            Medpatch::Common => 0.25,
            Medpatch::Uncommon => 0.50,
            Medpatch::Rare => 0.75,
        };
        let gain = min(100. * fraction, 100. - self.player.hp);
        self.profile.haul.field.medkit[bin] -= 1;
        self.player.hp += gain;
        self.player.lag = max(self.player.lag, self.player.hp);
        self.repair = self.t;
        self.amount = Some(libm::ceil(gain));
        self.save();
        true
    }
}

/// Category is part of the identity, since a vehicle and a mechanical deployment can share a local ID.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mechanical<Id> {
    Vehicle(Id),
    Ordnance(Id),
}

/// A held tool in reach of the named machine. The caller borrows condition from that machine for one tick.
#[derive(Debug)]
pub struct Contact<'a, Id> {
    pub target: Mechanical<Id>,
    pub hp: &'a mut f64,
    pub max_hp: f64,
}

/// Only continuous contact with the same machine counts towards engagement.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RepairTool<Id> {
    target: Option<Mechanical<Id>>,
    ticks: u32,
}

impl<Id> Default for RepairTool<Id> {
    fn default() -> Self {
        Self { target: None, ticks: 0 }
    }
}

impl<Id: Copy + Eq> RepairTool<Id> {
    #[must_use]
    pub const fn ticks(&self) -> u32 {
        self.ticks
    }

    /// Pass no contact on release, loss of reach or an ineligible target. Balance belongs to the equipped
    /// tool. Return true only for ticks that actually restored condition.
    #[must_use]
    pub fn tick(&mut self, actor: &Run, contact: Option<Contact<'_, Id>>, brace_ticks: u32, per_second: f64) -> bool {
        let Some(Contact { target, hp, max_hp }) = contact.filter(|contact| {
            actor.utility_ready()
                && per_second.is_finite()
                && per_second > 0.
                && contact.max_hp.is_finite()
                && *contact.hp > 0.
                && *contact.hp < contact.max_hp
        }) else {
            *self = Self::default();
            return false;
        };
        if self.target != Some(target) {
            self.target = Some(target);
            self.ticks = 0;
        }
        self.ticks = self.ticks.saturating_add(1);
        if self.ticks <= brace_ticks {
            return false;
        }
        let before = *hp;
        *hp = min(max_hp, before + per_second * DT);
        if *hp == max_hp {
            *self = Self::default();
        }
        *hp > before
    }
}

#[cfg(test)]
#[path = "utilities_tests.rs"]
mod tests;
