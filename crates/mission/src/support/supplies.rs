//! The supplies a commander calls down: the crates that lie about, who has had their share, and what a share gives.

use super::Support;
use crate::run::Run;
use alloc::vec::Vec;

const REACH: f64 = 2.8;

impl Run {
    /// Furniture, loose finds and support drops all require a clear path from the same floor.
    pub(crate) fn can_reach_item(&self, [x, y, z]: [f64; 3]) -> bool {
        self.reaches_from(&self.player, [x, y, z])
    }

    pub(crate) fn reaches_from(&self, player: &crate::parts::Player, [x, y, z]: [f64; 3]) -> bool {
        let eye = self.feet_of(player) + 1.;
        (eye - y - 1.).abs() < 1.5
            && self.wall_hit([player.x, eye, player.z], [x - player.x, y + 0.65 - eye, z - player.z], 0.99).is_none()
    }

    /// Keep an inaccessible drop from taking precedence over one we can pick up.
    pub(crate) fn drop_range(&self, [x, z]: [f64; 2], reach: f64) -> f64 {
        let far = self.near(x, z);
        if far < reach && self.land.is_some() && !self.can_reach_item([x, self.soil(x, z), z]) {
            return f64::INFINITY;
        }
        far
    }

    /// Every commander's support, the player's first.
    pub(crate) fn every_support(&self) -> impl Iterator<Item = &Support> {
        let others = self.squad.iter().flat_map(|squad| squad.commanders());
        core::iter::once(&self.support).chain(others.map(|own| &own.support))
    }

    fn every_support_mut(&mut self) -> impl Iterator<Item = &mut Support> {
        let others = self.squad.iter_mut().flat_map(|squad| squad.commanders_mut());
        core::iter::once(&mut self.support).chain(others.map(|own| &mut own.support))
    }

    /// Where a commander still has a share of supplies to collect.
    pub(crate) fn shares(&self, seat: usize) -> impl Iterator<Item = [f64; 2]> {
        self.every_support().filter(move |support| !support.had(seat)).filter_map(|support| support.supplies)
    }

    /// The supply crates the player has not had their share of, whoever called them, the nearest first.
    pub(super) fn crates(&self) -> Vec<[f64; 2]> {
        let mut crates: Vec<_> = self.shares(self.seat).collect();
        let far = |at: &[f64; 2]| self.drop_range(*at, REACH);
        let nearest = (0..crates.len()).min_by(|&a, &b| far(&crates[a]).total_cmp(&far(&crates[b])));
        if let Some(nearest) = nearest {
            crates.swap(0, nearest);
        }
        crates
    }

    /// The supply crate, once the player can reach it to collect it.
    pub(crate) fn supplies_near(&self) -> Option<[f64; 2]> {
        // Every seat has one share of a crate. Whoever has none stands in a player's place just for a moment.
        if self.double().is_some() {
            return None;
        }
        self.crates().first().copied().filter(|&at| self.outside() && self.drop_range(at, REACH) < REACH)
    }

    /// Whether E takes supplies where the player stands, from a crate or a Panther's rack.
    pub(crate) fn at_supplies(&self) -> bool {
        self.supplies_near().is_some() || self.tail_near().is_some()
    }

    pub(crate) fn collect_supplies(&mut self) -> bool {
        let Some(at) = self.supplies_near() else { return false };
        let (seat, all) = (self.seat, (1 << self.seats()) - 1);
        let mine = |support: &&mut Support| support.supplies == Some(at) && !support.had(seat);
        let caller = self.every_support_mut().find(mine);
        if let Some(support) = caller {
            support.shared |= 1 << seat;
            if support.shared == all {
                (support.supplies, support.shared) = (None, 0);
            }
        }
        self.resupply(at[0], at[1]);
        true
    }

    /// Leaves supplies at a place on the ground, unless what every commander called still lies somewhere.
    pub(crate) fn leave_crate(&mut self, at: [f64; 2]) -> bool {
        let free = self.every_support_mut().find(|support| support.supplies.is_none());
        let left = free.is_some();
        if let Some(support) = free {
            (support.supplies, support.shared) = (Some(at), 0);
        }
        left
    }

    /// What a crate at a point holds: rounds, frags and a dressing.
    pub(crate) fn resupply(&mut self, x: f64, z: f64) {
        self.stock_up();
        self.sound_at("supply", x, z);
        if let Some(gun) = self.gun.filter(|gun| gun.ordnance() && self.brings()) {
            self.advise(&["Ammo crates don't fit the ", gun.name(), "."].concat());
        }
    }

    /// Whether a share of supplies would give the player anything.
    pub(crate) fn short_of_supplies(&self) -> bool {
        let held = self.profile.haul.field.medkit[self.profile.supplies.patch as usize];
        self.short_of_rounds()
            || self.frags < self.issued_frags()
            || self.wounded()
            || self.stage.lent && self.soldier.medkit() && held < self.issued_patches()
    }

    pub(crate) fn stock_up(&mut self) {
        if self.stock_mate() {
            return;
        }
        self.resupply_primary(crate::armory::SUPPLY);
        self.frags = self.issued_frags();
        if self.wounded() {
            self.restore(self.soldier.cartridge());
        }
        if self.stage.lent {
            self.issue_patches();
            self.share_patches();
        }
    }
}
