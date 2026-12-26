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

pub(super) const CONTAINERS: [&str; 6] = ["locker", "desk", "cabinet", "crate", "satchel", "safe"];

#[derive(Clone, Debug, PartialEq, Default)]
pub(super) struct Stock {
    supplies: Vec<Slot>,
    weapons: Vec<Slot>,
    per_seat: usize,
}

impl Stock {
    pub fn load(&mut self, raw: &Value) -> Option<()> {
        let list = |name| rows(raw, name)?.iter().map(Slot::read).collect::<Option<Vec<_>>>();
        self.supplies = list("supplies")?;
        self.weapons = list("weapons")?;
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
        slot.count = count;
        slot.tier = tier;
        if matches!(kind, "frag" | "medkit") {
            slot.gain *= count;
        }
        Some(slot)
    }

    pub fn search(&self, find: &Find, id: usize, seat: usize, seed: u32) -> Option<Grid> {
        let Some(which) = find.container else {
            let mut grid = Grid::empty(5, 2);
            let item = if find.kind == Kind::Weapon {
                self.weapon(seat, find.ordinal)?.clone()
            } else {
                self.one(find.kind.name(), format!("field-{seat}-{id}"), find.count, 0)?
            };
            return grid.stow(item).then_some(grid);
        };
        // Size, maximum number of items and weighted piles. Shards keep their own rare ground roll.
        let (width, height, limit, pool): (u32, u32, u32, &[&str]) = match CONTAINERS[which] {
            "locker" => (5, 4, 4, &["frag", "repairTool", "medkit", "parts", "frag"]),
            "desk" => (3, 2, 2, &["credits", "parts", "credits", "medkit"]),
            "cabinet" => (4, 3, 3, &["medkit", "medkit", "parts", "medkit", "credits"]),
            "crate" => (6, 4, 5, &["parts", "repairTool", "frag", "alloy", "parts"]),
            "satchel" => (3, 3, 3, &["frag", "medkit", "credits"]),
            _ => (4, 2, 3, &["credits", "credits", "alloy", "parts"]),
        };
        let mut grid = Grid::empty(width, height);
        let mut state =
            seed ^ ((id as u32 + 1).wrapping_mul(0x9e37_79b9)) ^ ((seat as u32 + 1).wrapping_mul(0x85eb_ca6b));
        let mut roll = |ceiling: u32| {
            state = state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (state >> 8) % ceiling
        };
        for lane in 0..=roll(limit) {
            let kind = pool[roll(pool.len() as u32) as usize];
            let count = match kind {
                "credits" => 2 + roll(6),
                "parts" => 1 + roll(3),
                _ => 1,
            };
            let tier = if matches!(kind, "medkit" | "frag") {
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
