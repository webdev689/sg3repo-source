//! One working R5 kit per variant. The room rolls the rack from a private copy of the campaign seed.
//! Reloading a checkpoint or inspecting the display cannot reroll it or consume combat randomness.
use super::{Loadout, VARIANTS};
use crate::Run;
use crate::json::Writer;
use crate::maths::Random;
use crate::maze::{LOCKER, RACKS};
use crate::tables::FACTION_KEYS;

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
        Loadout { foundry, variant, sight }
    })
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

    fn near_mount(&self) -> Option<usize> {
        if self.t - self.rack_at? < DUST_CLEARS
            || self.gun.is_some()
            || self.live_frag()
            || self.player.motion.climbing()
        {
            return None;
        }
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
        nearest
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
        let closed = self.rack_closed();
        // A checkpoint inside the room resumes after the debris has settled.
        let broken = if closed { -1. } else { self.rack_at.map_or(60., |at| self.t - at) };
        out.open("rack", "{");
        out.number("broken", broken);
        out.number("near", self.near_mount().map_or(-1., |index| index as f64));
        out.number("taken", intro.rack.map_or(-1., f64::from));
        out.open("supply", "{");
        out.number("x", LOCKER.x);
        out.number("z", LOCKER.z);
        out.close("}");
        out.open("slots", "[");
        if !closed {
            for (index, kit) in stock(intro.seed).into_iter().enumerate() {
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
