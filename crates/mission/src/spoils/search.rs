//! The room generates each searched object's contents once. Unopened furniture costs no inventory.
//! A separate stream per site means neither opening order nor gunfire changes a roll.
use super::Find;
use super::cargo::{Grid, Slot, rows};
use super::containers::{GUNS, PARTS};
use crate::json::{Value, Writer};
use crate::loot::Kind;
use crate::squad::SEATS;
use alloc::format;
use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;

/// How the ids of what lies beside a loose pile begin (`flightCargo.ts`).
pub(super) const LOT: &str = "field-l";
pub(super) const CONTAINERS: [&str; 6] = ["locker", "desk", "cabinet", "crate", "satchel", "safe"];

// Keep in lockstep with shared/missionPay.ts. Old finds omit this word entirely.
pub(super) const CACHES: [&str; 7] = ["medical", "engineering", "survey", "stores", "watch", "vault", "hold"];

#[derive(Clone, Debug, PartialEq, Default)]
pub(super) struct Stock {
    supplies: Arc<[Slot]>,
    guns: Arc<[Slot]>,
    weapons: Vec<Slot>,
    /// What lies beside each loose pile of Alloy, Shards or a gun, by commander.
    lots: Vec<[Vec<Vec<Slot>>; 3]>,
    per_seat: usize,
}

impl Stock {
    pub fn load(&mut self, raw: &Value, seats: usize) -> Option<()> {
        let list = |name| rows(raw, name)?.iter().map(Slot::read).collect::<Option<Vec<_>>>();
        self.supplies = list("supplies")?.into();
        if raw.get("containerGuns").is_some() {
            let guns = list("containerGuns")?;
            if guns.len() != seats * GUNS
                || seats == 0
                || guns.iter().enumerate().any(|(i, gun)| {
                    gun.kind != "weapon"
                        || !gun.id.starts_with("field-f")
                        || guns[..i].iter().any(|other| other.id == gun.id)
                })
            {
                return None;
            }
            self.guns = guns.into();
        }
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

    pub(super) fn modern(&self) -> bool {
        !self.guns.is_empty()
    }
    pub(super) fn container_gun(&self, seat: usize, ordinal: usize) -> Option<&Slot> {
        if ordinal >= GUNS {
            return None;
        }
        self.guns.get(seat * GUNS + ordinal)
    }

    pub fn weapon(&self, seat: usize, ordinal: usize) -> Option<&Slot> {
        if ordinal >= self.per_seat {
            return None;
        }
        self.weapons.get(seat * self.per_seat + ordinal)
    }

    pub fn one(&self, kind: &str, id: String, count: u32, tier: u32) -> Option<Slot> {
        let mut slot =
            self.supplies.iter().find(|one| one.kind == kind && (!PARTS.contains(&kind) || one.tier == tier))?.clone();
        slot.id = id;
        slot.resize(count);
        slot.tier = tier;
        Some(slot)
    }

    pub fn loose(&self, find: &Find, id: usize, seat: usize) -> Option<Grid> {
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
                if !grid.stow(item.clone()) {
                    // A reliquary or core now covers four cells. Keep every original parcel.
                    grid.expand();
                    if !grid.stow(item.clone()) {
                        return None;
                    }
                }
            }
        }
        Some(grid)
    }
}

impl super::Finds {
    /// What the squad's packs hold of the Alloy or the Shards, which everyone who went is paid once anyone gets out. A
    /// loose pile lies there for each commander, and counts once.
    pub(super) fn haul(&self, kind: Kind) -> u64 {
        let mut loose = Vec::new();
        let mut total = 0;
        for item in self.packs.iter().flat_map(|pack| &pack.items).filter(|item| item.kind == kind.name()) {
            // Ground and container units count only once, even in mixed stacks.
            total += u64::from(item.count) - item.shared.len() as u64;
            for &unit in &item.shared {
                if !loose.contains(&unit) {
                    loose.push(unit);
                }
            }
        }
        total + loose.len() as u64
    }

    pub(super) fn write_haul(&self, out: &mut Writer<'_>) {
        // Four packs of at most 64 piles, each at most u32::MAX, are exact in JSON.
        out.number("alloy", self.haul(Kind::Alloy) as f64);
        out.number("shards", self.haul(Kind::Shards) as f64);
    }

    /// Install only a complete manifest. A serial belongs to one soldier of its commander, though
    /// another commander can have the same serial in their own roster.
    pub(crate) fn load(&mut self, raw: &Value, owners: &[usize]) -> Option<()> {
        let packs = rows(raw, "packs")?;
        if packs.len() != owners.len() || packs.len() > SEATS {
            return None;
        }
        let mut loaded: [Grid; SEATS] = Default::default();
        for (pad, raw) in packs.iter().enumerate() {
            let grid = Grid::read(raw)?;
            for (other, before) in loaded[..pad].iter().enumerate() {
                if owners[other] == owners[pad] && before.items.iter().any(|a| grid.items.iter().any(|b| a.id == b.id))
                {
                    return None;
                }
            }
            loaded[pad] = grid;
        }
        let mut stock = Stock::default();
        let seats = owners.iter().max().map_or(0, |seat| seat.saturating_add(1));
        stock.load(raw, seats)?;
        self.stock = stock;
        self.deployed = loaded.each_ref().map(|grid| grid.items.iter().map(|item| item.id.clone()).collect());
        self.packs = loaded;
        Some(())
    }

    /// Dismantling pays one Material per pile. A container's shared units cannot remain in a
    /// second open view or in a source that has yet to be opened. A pile that another soldier
    /// already carries stays theirs, and each commander mines a deposit for themselves.
    pub(super) fn spend(&mut self, units: &[u32], now: f64) {
        let gone = |unit: &u32| {
            self.all.get((unit >> 16) as usize).is_some_and(|find| find.container.is_some())
                && !self.packs.iter().flat_map(|pack| &pack.items).any(|item| item.shared.contains(unit))
        };
        let units: Vec<u32> = units.iter().copied().filter(gone).collect();
        self.spent.extend_from_slice(&units);
        for seat in &mut self.seats {
            let mut invalidate = false;
            for entry in &mut seat.sources {
                if entry.grid.remove_shared(&units) {
                    if entry.grid.items.is_empty() {
                        entry.taken = Some(now);
                    }
                    invalidate |= seat.open.is_some_and(|(_, id)| id == entry.id);
                }
            }
            if invalidate {
                seat.revision += 1;
            }
        }
    }

    pub(super) fn order(&mut self, run: &mut crate::Run, pad: usize, word: u32) {
        let seat = run.seat;
        let source = self.source(run, pad);
        let search = &mut self.seats[seat];
        if word >> 30 != pad as u32 || ((word >> 17) & 8191) != (search.revision & 8191) {
            return;
        }
        let opened = source.and_then(|id| search.index(id).ok());
        // Action zero, operand two is Take what fits (shared/fieldCargo.ts). Resolve
        // every item against this one room snapshot, with the usual receipt and
        // provenance accounting. A stale word cannot pick up the next source.
        if word & 0x1_ffff == 2 {
            let Some(index) = opened else { return };
            self.take_fitting(pad, seat, index, run.t, Some(&mut run.loot));
        } else {
            self.one_order(pad, seat, opened, word, run.t, Some(&mut run.loot));
        }
    }

    /// Use the same priority, stacking and source accounting for every pack.
    /// Only the controlling player receives pickup notifications on their HUD.
    pub(super) fn take_fitting(
        &mut self,
        pad: usize,
        seat: usize,
        index: usize,
        now: f64,
        mut loot: Option<&mut crate::loot::Field>,
    ) {
        let mut order = self.seats[seat].sources[index].grid.quick_order();
        while let Some(at) = order.pop() {
            let origin = &self.seats[seat].sources[index].grid;
            let before = origin.items.len();
            let Some(move_word) = self.packs[pad].quick_move(origin, at) else { continue };
            self.one_order(pad, seat, Some(index), move_word, now, loot.as_deref_mut());
            if self.seats[seat].sources[index].grid.items.len() < before {
                for next in &mut order {
                    *next -= usize::from(*next > at);
                }
            }
        }
    }

    /// Only connected, loose ground loot. A soldier cannot appear inside a fitted container.
    pub(crate) fn outlying(&self, run: &crate::run::Run) -> Vec<[f64; 2]> {
        self.all
            .iter()
            .filter(|site| site.container.is_none() && site.kind != Kind::Shards && run.near(site.x, site.z) > 35.)
            .map(|site| [site.x, site.z])
            .collect()
    }
}
