//! One working R5 kit per variant. The room rolls the rack from a private copy of the campaign seed.
//! Reloading a checkpoint or inspecting the display cannot reroll it or consume combat randomness.
use super::{Loadout, VARIANTS};
use crate::Run;
use crate::events::whole;
use crate::json::{Value, Writer};
use crate::maths::Random;
use crate::maze::{LOCKER, RACKS};
use crate::parts::Action;
use crate::profile::Intro;
use crate::tables::{FACTION_KEYS, Gun};

#[cfg(test)]
#[path = "rack_tests.rs"]
mod tests;

const SLOTS: usize = VARIANTS.len();
// Match the smoke in scene/intake.ts. One room clock drives the call and every Use prompt.
const DUST_CLEARS: f64 = 1.2;

/// Deal shuffled sets of starters. Every foundry is represented and each pair of variants is
/// made by two different foundries. Optics come from the same validated ranges as the fitting menu.
fn stock(seed: u32) -> [Loadout; SLOTS] {
    let mut random = Random { state: seed ^ 0x5241_434b };
    let mut makers = FACTION_KEYS;
    core::array::from_fn(|index| {
        let left = makers.len() - index % makers.len();
        let pick = (random.draw() * left as f64) as usize;
        makers.swap(pick, left - 1);
        let foundry = makers[left - 1];
        let variant = index as u32;
        let sight = (random.draw() * f64::from(Loadout::sight_count(foundry, variant))) as u32;
        Loadout::new(foundry, variant, sight).expect("a rack variant with a compatible sight")
    })
}

impl Intro {
    /// Before exchanges, a menu refit left the first mount vacant. Move that vacancy
    /// to the carried variant without changing the seed or inventing a second gun.
    pub(crate) fn restore_rack(&mut self, fits: Option<&Value>, held: Option<Loadout>) -> Option<()> {
        if let (Some(slot), Some(held)) = (&mut self.rack, held) {
            *slot = held.variant;
        }
        let Some(fits) = fits else { return Some(()) };
        let Value::Array(entries) = fits else { return None };
        let vacant = self.rack?;
        if entries.len() >= SLOTS {
            return None;
        }
        let original = stock(self.seed);
        let mut seen = [false; SLOTS];
        for entry in entries {
            let foundry = Gun::starter(entry.get("foundry")?.text()?)?;
            let variant = whole(entry.get("variant"), 9)?;
            let sight = whole(entry.get("sight"), 3)?;
            // Longwatch had a fourth sight, the scope that is now its first.
            let scope = foundry == Gun::Dorset && matches!(variant, 4 | 5) && sight == 3;
            let kit = Loadout::new(foundry, variant, if scope { 0 } else { sight })?;
            let slot = variant as usize;
            if variant == vacant || seen[slot] {
                return None;
            }
            seen[slot] = true;
            if kit != original[slot] {
                self.rack_fits.push(kit);
            }
        }
        self.rack_fits.sort_unstable_by_key(|kit| kit.variant);
        Some(())
    }

    fn mounts(&self) -> [Loadout; SLOTS] {
        let mut kits = stock(self.seed);
        for &kit in &self.rack_fits {
            kits[kit.variant as usize] = kit;
        }
        kits
    }

    /// Every variant has one labelled home. Taking a refitted kit removes its saved wall copy.
    pub(super) fn exchange(&mut self, held: Loadout, selected: Loadout) {
        if self.rack.is_none() || held.variant == selected.variant {
            return;
        }
        self.rack = Some(selected.variant);
        self.rack_fits.retain(|kit| kit.variant != selected.variant);
        if stock(self.seed)[held.variant as usize] != held {
            let index = self.rack_fits.partition_point(|kit| kit.variant < held.variant);
            self.rack_fits.insert(index, held);
        }
    }
}

/// Opposing mounts share a bay. Use the same face for the rendered gun and the interaction.
fn mount(index: usize) -> (f64, f64) {
    let wall = RACKS[index % 2];
    let pitch = wall.depth / (SLOTS / 2) as f64;
    let x = wall.x - wall.x.signum() * wall.w * 0.5;
    (x, wall.z + wall.depth * 0.5 - pitch * ((index / 2) as f64 + 0.5))
}

impl Run {
    /// Announce once, even when the recruit waits outside the hatch. A resumed
    /// Search starts with settled dust and never replays the blast announcement.
    pub(crate) fn reveal_mounts(&mut self, dt: f64) {
        if let Some(opened) = self.rack_at {
            let age = self.t - opened;
            if age >= DUST_CLEARS && age - dt < DUST_CLEARS {
                self.com("Armory. Take one weapon from either wall.".into(), 2., "Visor");
            }
        }
    }

    /// An armed checkpoint has no live blast clock. Its dust has already settled.
    fn rack_age(&self) -> f64 {
        if self.rack_closed() { -1. } else { self.rack_at.map_or(60., |at| self.t - at) }
    }

    fn near_mount(&self) -> Option<usize> {
        if self.paused || self.action != Action::Idle || self.rack_age() < DUST_CLEARS || !self.hands_free_for_primary()
        {
            return None;
        }
        let vacant = self.profile.intro.as_ref()?.rack;
        let me = &self.player;
        let (east, north) = (libm::sin(me.yaw), libm::cos(me.yaw));
        let mut best = f64::INFINITY;
        let mut nearest = None;
        for index in 0..SLOTS {
            let (x, z) = mount(index);
            let distance = self.near(x, z);
            // The mounts are close enough to reach two at once. Prefer the
            // sighted one within that overlap, keeping a little latitude for
            // players looking down the aisle. A gun behind them stays put.
            let forward = (x - me.x) * east + (me.z - z) * north;
            if distance >= 1.6 || forward < -0.2 * distance || east * x.signum() < -0.2 {
                continue;
            }
            let score = distance - 0.35 * forward;
            if score < best {
                nearest = Some(index);
                best = score;
            }
        }
        // A second press aimed at the empty hook must not take the next gun in reach.
        nearest.filter(|&index| vacant != Some(index as u32))
    }

    /// Leave the original encounter, checkpoint progress, grenades and heavy weapon alone.
    pub(crate) fn swap_at_rack(&mut self) {
        let Some(index) = self.near_mount() else { return };
        let Some(intro) = &self.profile.intro else { return };
        self.change_primary(intro.mounts()[index]);
    }

    /// Commit the inspected frame before the normal pickup issues ammunition and saves the checkpoint.
    pub(crate) fn take_from_rack(&mut self) -> bool {
        let Some(index) = self.near_mount() else { return false };
        let Some(intro) = &mut self.profile.intro else { return false };
        let kit = stock(intro.seed)[index];
        intro.intake_open = false;
        intro.rack = Some(kit.variant);
        self.profile.starter = Some(kit.foundry);
        self.profile.armory = Some(kit);
        true
    }

    pub(crate) fn write_rack(&self, out: &mut Writer<'_>) {
        if !self.has_rack() || self.player.z < 245. {
            return;
        }
        let Some(intro) = &self.profile.intro else { return };
        let broken = self.rack_age();
        out.open("rack", "{");
        out.number("broken", broken);
        if broken >= 0. {
            self.cuts[0].write(out);
        }
        out.number("near", self.near_mount().map_or(-1., |index| index as f64));
        out.number("taken", intro.rack.map_or(-1., f64::from));
        out.open("supply", "{");
        out.number("x", LOCKER.x);
        out.number("z", LOCKER.z);
        out.close("}");
        out.open("slots", "[");
        if broken >= 0. {
            for (index, kit) in intro.mounts().into_iter().enumerate() {
                let (x, z) = mount(index);
                out.open("", "{");
                kit.write(out);
                out.text("weapon", kit.model().name);
                out.number("x", x);
                out.number("z", z);
                out.close("}");
            }
        }
        out.close("]");
        out.close("}");
    }
}
