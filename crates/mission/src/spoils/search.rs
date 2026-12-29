//! The room generates each searched object's contents once. Unopened furniture costs no inventory.
//! A separate stream per site means neither opening order nor gunfire changes a roll.
use super::Find;
use super::cargo::{Grid, Slot, rows};
use crate::json::Value;
use crate::loot::Kind;
use crate::squad::SEATS;
use alloc::format;
use alloc::string::String;
use alloc::vec::Vec;

/// How the ids of what lies beside a loose pile begin (`flightCargo.ts`).
pub(super) const LOT: &str = "field-l";
pub(super) const CONTAINERS: [&str; 6] = ["locker", "desk", "cabinet", "crate", "satchel", "safe"];

// Keep in lockstep with shared/missionPay.ts. Old finds omit this word entirely.
pub(super) const CACHES: [&str; 7] = ["medical", "engineering", "survey", "stores", "watch", "vault", "hold"];

#[derive(Clone, Debug, PartialEq, Default)]
pub(super) struct Stock {
    supplies: Vec<Slot>,
    weapons: Vec<Slot>,
    /// What lies beside each loose pile of Alloy, Shards or a gun, by commander.
    lots: Vec<[Vec<Vec<Slot>>; 3]>,
    per_seat: usize,
}

impl Stock {
    pub fn load(&mut self, raw: &Value) -> Option<()> {
        let list = |name| rows(raw, name)?.iter().map(Slot::read).collect::<Option<Vec<_>>>();
        self.supplies = list("supplies")?;
        self.weapons = list("weapons")?;
        let lot = |raw: &Value| match raw {
            Value::Array(items) => items.iter().map(Slot::read).collect::<Option<Vec<_>>>(),
            _ => None,
        };
        let piles = |raw: &Value, kind: Kind| rows(raw, kind.name())?.iter().map(lot).collect::<Option<Vec<_>>>();
        let seat = |raw: &Value| Some([piles(raw, Kind::Alloy)?, piles(raw, Kind::Shards)?, piles(raw, Kind::Weapon)?]);
        self.lots = rows(raw, "lots").unwrap_or_default().iter().map(seat).collect::<Option<Vec<_>>>()?;
        self.per_seat = crate::events::whole(raw.get("perSeat"), 4).unwrap_or(1) as usize;
        (self.weapons.len() <= SEATS * self.per_seat).then_some(())
    }

    pub fn weapon(&self, seat: usize, ordinal: usize) -> Option<&Slot> {
        if ordinal >= self.per_seat {
            return None;
        }
        self.weapons.get(seat * self.per_seat + ordinal)
    }

    pub fn one(&self, kind: &str, id: String, count: u32, tier: u32) -> Option<Slot> {
        let mut slot = self.supplies.iter().find(|one| one.kind == kind)?.clone();
        slot.id = id;
        slot.resize(count);
        slot.tier = tier;
        Some(slot)
    }

    pub fn search(&self, find: &Find, id: usize, seat: usize, seed: u32) -> Option<Grid> {
        let Some(which) = find.container else {
            let mut grid = Grid::empty(5, if find.kind == Kind::Weapon { 3 } else { 2 });
            let item = if find.kind == Kind::Weapon {
                self.weapon(seat, find.ordinal)?.clone()
            } else {
                let mut item = self.one(find.kind.name(), format!("field-{seat}-{id}"), find.count, 0)?;
                // Find IDs fit in 16 bits. The same loose unit can appear in several commanders' packs.
                item.shared = (0..find.count).map(|unit| ((id as u32) << 16) | unit).collect();
                item
            };
            if !grid.stow(item) {
                return None;
            }
            let which = match find.kind {
                Kind::Weapon => 2,
                Kind::Shards => 1,
                _ => 0,
            };
            // The Shards are at one of their places and have one lot, wherever that is.
            let lots = self.lots.get(seat).map_or(&[][..], |lots| &lots[which]);
            if !lots.is_empty() {
                for item in &lots[find.ordinal % lots.len()] {
                    grid.stow(item.clone());
                }
            }
            return Some(grid);
        };
        // Size, maximum number of items and weighted piles. Shards keep their own rare ground roll. Alloy is in crates
        // alone: a mission has about eight of those anywhere, and some have hundreds of safes.
        let (width, height, limit, pool): (u32, u32, u32, &[&str]) = match CONTAINERS[which] {
            "locker" => (5, 4, 4, &["frag", "repairTool", "medkit", "material", "frag"]),
            "desk" => (3, 2, 2, &["credits", "material", "credits", "medkit"]),
            "cabinet" => (4, 3, 3, &["medkit", "medkit", "material", "medkit", "credits"]),
            "crate" => (6, 4, 5, &["material", "repairTool", "frag", "alloy", "material"]),
            "satchel" => (3, 3, 3, &["frag", "medkit", "credits"]),
            _ => (4, 2, 3, &["credits", "material"]),
        };
        let mut grid = Grid::empty(width, height);
        let mut state =
            seed ^ ((id as u32 + 1).wrapping_mul(0x9e37_79b9)) ^ ((seat as u32 + 1).wrapping_mul(0x85eb_ca6b));
        let mut roll = |ceiling: u32| {
            state = state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (state >> 8) % ceiling
        };
        // The first compartment reflects the room. This replaces a roll, so adding a
        // label never pays for another stack. Only the two optional caches have a minimum haul.
        let rolls = roll(limit);
        let stock = match find.cache {
            Some("vault") => rolls.max(2),
            Some("hold") => rolls.max(1),
            _ => rolls,
        };
        for lane in 0..=stock {
            let base = pool[roll(pool.len() as u32) as usize];
            let chosen = match (find.cache, lane) {
                (Some("medical"), 0) => "medkit",
                (Some("engineering"), 0) => ["wire", "coil", "regulator", "repairTool"][roll(4) as usize],
                (Some("survey"), 0) => ["lens", "wire", "credits"][roll(3) as usize],
                (Some("stores"), 0) => ["alloy", "material", "repairTool"][roll(3) as usize],
                (Some("watch"), 0) => ["frag", "medkit", "frag"][roll(3) as usize],
                (Some("vault"), 0) if roll(8) == 0 => "relic",
                (Some("vault"), 0) => "archive",
                (Some("vault"), 1) => "highGrade",
                (Some("hold"), 0) => ["coil", "regulator", "lens", "prism", "archive"][roll(5) as usize],
                _ => base,
            };
            // A manifest may lack a particular salvage blank. Fall back to
            // its own furniture pool instead of abandoning a completed search.
            let kind = if self.supplies.iter().any(|blank| blank.kind == chosen) { chosen } else { base };
            // Half of what there is to throw is frags.
            let kind = if kind == "frag" { ["frag", "inferno", "frag", "vortex"][roll(4) as usize] } else { kind };
            let count = match kind {
                "credits" => 2 + roll(6),
                "material" => 1 + roll(3),
                _ => 1,
            };
            let tier = if matches!(kind, "medkit" | "frag" | "inferno" | "vortex") {
                match roll(10) {
                    0 => 2,
                    1..=3 => 1,
                    _ => 0,
                }
            } else {
                0
            };
            grid.stow(self.one(kind, format!("field-{seat}-{id}-{lane}"), count, tier)?);
        }
        Some(grid)
    }
}

impl super::Finds {
    /// Only connected, loose ground loot. A soldier cannot appear inside a fitted container.
    pub(crate) fn outlying(&self, run: &crate::run::Run) -> Vec<[f64; 2]> {
        self.all
            .iter()
            .filter(|site| site.container.is_none() && site.kind != Kind::Shards && run.near(site.x, site.z) > 35.)
            .map(|site| [site.x, site.z])
            .collect()
    }
}
