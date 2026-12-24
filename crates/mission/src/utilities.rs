//! Field actions for a room to apply to the controlled soldier. The room owns selection, contact and
//! cancellation. A consumable is checked again when it leaves the screen, even if it was available at draw.

use crate::Run;
use crate::json::Writer;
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

impl Medpatch {
    const GRADES: [Self; 3] = [Self::Common, Self::Uncommon, Self::Rare];

    /// The share of maximum HP it restores.
    const fn share(self) -> f64 {
        match self {
            Self::Common => 0.25,
            Self::Uncommon => 0.50,
            Self::Rare => 0.75,
        }
    }
}

/// The patch the slot raises: the enter clip, then the use clip, healing `USE_TICKS` into the use.
const RAISE: f64 = 0.54;
const USED: f64 = 0.60;
/// The page's healing film lasts this long after a heal.
const FILM: f64 = 0.68;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PatchUse {
    grade: Medpatch,
    since: f64,
    healed: bool,
}

impl PatchUse {
    /// Seconds it has been in hand.
    pub(crate) fn age(self, t: f64) -> f64 {
        t - self.since
    }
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
            && !self.blade.moving()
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
        let gain = min(100. * grade.share(), 100. - self.player.hp);
        self.profile.haul.field.medkit[bin] -= 1;
        self.player.hp += gain;
        self.player.lag = max(self.player.lag, self.player.hp);
        self.repair = self.t;
        self.amount = Some(libm::ceil(gain));
        self.save();
        true
    }

    /// The smallest carried patch that fills the missing HP, else the largest one carried.
    fn next_patch(&self) -> Option<Medpatch> {
        let carried = Medpatch::GRADES.into_iter().filter(|&grade| self.can_use_medpatch(grade, false));
        let mut largest = None;
        for grade in carried {
            largest = Some(grade);
            if 100. * grade.share() >= 100. - self.player.hp {
                break;
            }
        }
        largest
    }

    /// The utility slot's press: raise the patch the moment calls for. The rules know no bionic arm but the drill's.
    pub(crate) fn start_patch(&mut self) {
        // A reload holds both hands, as the patch does.
        if self.patch.is_some() || self.action == Action::Reload {
            return;
        }
        let Some(grade) = self.next_patch() else { return };
        self.cancel_burst();
        self.patch = Some(PatchUse { grade, since: self.t, healed: false });
    }

    /// A patch in hand heals once, half a second into its use, and is put away if the soldier can no longer use it.
    pub(crate) fn advance_patch(&mut self) {
        let Some(patch) = self.patch else { return };
        if !self.utility_ready() {
            self.patch = None;
            return;
        }
        let age = self.t - patch.since;
        if !patch.healed && age >= RAISE + f64::from(USE_TICKS) * DT {
            if !self.use_medpatch(patch.grade, false) {
                self.patch = None;
                return;
            }
            self.patch = Some(PatchUse { healed: true, ..patch });
            self.patched = self.t;
        }
        if age >= RAISE + USED {
            self.patch = None;
        }
    }

    /// The controlled soldier's slot, as the page's field HUD reads it, and the heal it confirmed.
    pub(crate) fn write_utility(&self, out: &mut Writer<'_>) {
        let taken = self.write_tool(out);
        let bins = &self.profile.haul.field.medkit;
        let stock = bins.iter().sum::<u32>();
        if !taken && (stock > 0 || self.patch.is_some()) {
            out.open("utility", "{");
            out.flag("held", self.patch.is_some());
            out.whole("stock", stock);
            out.open("item", "{");
            out.text("kind", "medkit");
            // At rest, the patch the press would raise; at full health, the lowest carried.
            let lowest = bins.iter().position(|&count| count > 0).unwrap_or(0);
            let next = self.patch.map(|patch| patch.grade).or_else(|| self.next_patch());
            let grade = next.map_or(lowest, |grade| grade as usize);
            out.whole("grade", u32::try_from(grade).unwrap_or(0));
            let (phase, ms) = match self.patch {
                Some(patch) if self.t - patch.since < RAISE => ("enter", self.t - patch.since),
                Some(patch) => ("use", self.t - patch.since - RAISE),
                None => ("idle", 0.),
            };
            out.text("phase", phase);
            out.number("ms", ms * 1000.);
            out.close("}");
            out.close("}");
        }
        if self.t - self.patched < FILM {
            out.open("utilityConfirmation", "{");
            out.text("kind", "medkit");
            out.number("at", self.patched);
            out.close("}");
        }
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
