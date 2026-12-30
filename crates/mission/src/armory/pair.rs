//! Cross-Trained gives the soldier a second conventional weapon. Only the selected one is mirrored
//! into the legacy foundry-keyed magazine list. Two copies from one foundry still have separate clocks,
//! charges and magazines. The ordnance weapon stays in its existing independent slot.
use super::{Firearm, Loadout};
use crate::events::Command;
use crate::parts::Action;
use crate::run::Run;
use crate::tables::Gun;
use core::mem::swap;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Other {
    pub(super) kit: Loadout,
    pub(super) firearm: Firearm,
    /// True while the primary is stowed, even when an ordnance weapon is drawn.
    pub(crate) secondary_active: bool,
}

impl Run {
    /// Issue both copies together. A cross-trained recruit carrying just one gets the normal supply.
    pub(crate) fn issue_pair(&mut self) {
        let (Some(first), Some(mut second)) = (&mut self.profile.armory, self.soldier.secondary) else { return };
        first.paired = true;
        second.paired = true;
        self.other = Some(Other { kit: second, firearm: Firearm::default(), secondary_active: false });
    }

    /// The ordinary equipment record always names the gun whose actions the simulation runs.
    fn exchange_pair(&mut self) {
        let (Some(current), Some(other)) = (&mut self.profile.armory, &mut self.other) else { return };
        swap(current, &mut other.kit);
        swap(&mut self.firearm, &mut other.firearm);
        other.secondary_active = !other.secondary_active;
        let kit = *current;
        self.profile.starter = Some(kit.foundry);
        self.ammo.retain(|(gun, _)| gun.ordnance());
        self.load(kit.foundry, self.firearm.rounds(kit));
        self.gun = Some(kit.foundry);
    }

    pub(crate) fn select_primary(&mut self) {
        if self.other.is_some_and(|other| other.secondary_active) {
            self.exchange_pair();
        }
    }

    pub(crate) fn clear_pair(&mut self) {
        if let Some(other) = self.other.take() {
            if other.secondary_active {
                self.profile.armory = Some(other.kit);
                self.profile.starter = Some(other.kit.foundry);
            }
            if let Some(kit) = &mut self.profile.armory {
                kit.paired = false;
            }
        }
    }

    /// Cycle through the two guns, then any support weapon. The secondary key can also reach
    /// support by pressing it again with the secondary in hand. No swap cancels a committed action.
    pub(crate) fn select_paired(&mut self, command: Command, gun: Gun) {
        let Some(other) = &self.other else { return };
        if !self.hands_free_to_switch() {
            return;
        }
        let secondary = other.secondary_active;
        let heavy = self.carried();
        if let Some(support) = heavy.filter(|_| !gun.ordnance() && secondary && command != Command::Primary) {
            self.gun = Some(support);
        } else {
            let want_secondary =
                command == Command::Secondary || (command == Command::Switch && !gun.ordnance() && !secondary);
            if secondary != want_secondary {
                self.exchange_pair();
            } else if gun.ordnance() {
                self.gun = self.profile.starter;
            } else {
                return;
            }
        }
        self.pose(Action::Equip);
        self.sound("equip");
    }
}

#[cfg(test)]
#[path = "pair_tests.rs"]
mod tests;
