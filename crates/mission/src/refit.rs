//! What Alloy buys a vessel in service at its large screen: a level of one of its three modules, and a piece of
//! ordnance or its next rank. A module's levels open the ranks of its own kind of ordnance.

use crate::json::{Value, Writer};
use crate::ordnance::{ARTILLERY, ISSUED, PACK};
use crate::profile::Intro;
use crate::run::Run;
use crate::support::{BOOST, STRIKE};

/// The modules, in the order of their digits in a file: the bays, the drives and the bridge.
pub const MODULES: usize = 3;
/// The Alloy each level of a module costs, bought in order.
pub const LEVEL_ALLOY: [u64; 3] = [20, 60, 150];
/// Alloy for ranks 2, 3 and 4. The rank 1 unlock belongs to the piece itself.
pub const RANK_ALLOY: [u64; 3] = [30, 50, 80];
pub const MAX_RANK: u32 = RANK_ALLOY.len() as u32 + 1;

/// A piece of ordnance the vessel can send down.
#[derive(Debug)]
pub struct Ordnance {
    /// Its name in a file.
    pub id: &'static str,
    /// The module whose levels open its ranks: rank 2 needs its first level.
    pub module: usize,
    /// The rank every commander has it at, 0 for one to be unlocked.
    pub issued: u32,
    /// The highest rank on sale. The intro's own strike, which no vessel has, has none.
    pub top: u32,
    /// Alloy to unlock rank 1. Zero for issued gear and the intro's strike, which cannot be bought.
    pub unlock: u64,
}

/// Every piece of ordnance the rules know, in the order of the wrist's slots and then of `ordnance.rs`'s numbers.
pub const ORDNANCE: [Ordnance; 22] = [
    Ordnance { id: "gatling", module: 0, issued: 1, top: 4, unlock: 0 },
    Ordnance { id: "supply", module: 1, issued: 1, top: 4, unlock: 0 },
    Ordnance { id: "strike", module: 2, issued: 0, top: 0, unlock: 0 },
    Ordnance { id: "boost", module: 0, issued: 1, top: 4, unlock: 0 },
    Ordnance { id: "artillery", module: 2, issued: 1, top: 4, unlock: 0 },
    Ordnance { id: "strafe", module: 2, issued: 0, top: 4, unlock: 20 },
    Ordnance { id: "beam", module: 2, issued: 0, top: 4, unlock: 30 },
    Ordnance { id: "barrage", module: 2, issued: 0, top: 4, unlock: 25 },
    Ordnance { id: "walking", module: 2, issued: 0, top: 4, unlock: 30 },
    Ordnance { id: "railcannon", module: 2, issued: 0, top: 4, unlock: 30 },
    Ordnance { id: "flamethrower", module: 0, issued: 0, top: 4, unlock: 15 },
    Ordnance { id: "lobber", module: 0, issued: 0, top: 4, unlock: 20 },
    Ordnance { id: "pack", module: 0, issued: 0, top: 4, unlock: 10 },
    Ordnance { id: "panther", module: 0, issued: 0, top: 4, unlock: 20 },
    Ordnance { id: "meerkatAuto", module: 0, issued: 0, top: 4, unlock: 25 },
    Ordnance { id: "meerkatCannon", module: 0, issued: 0, top: 4, unlock: 25 },
    Ordnance { id: "meerkatLauncher", module: 0, issued: 0, top: 4, unlock: 25 },
    Ordnance { id: "pantherSupply", module: 0, issued: 0, top: 4, unlock: 15 },
    Ordnance { id: "mastiff", module: 0, issued: 0, top: 4, unlock: 25 },
    Ordnance { id: "mastiffAuto", module: 0, issued: 0, top: 4, unlock: 25 },
    Ordnance { id: "mastiffCannon", module: 0, issued: 0, top: 4, unlock: 25 },
    Ordnance { id: "mastiffLauncher", module: 0, issued: 0, top: 4, unlock: 25 },
];
/// The seconds between two calls of the supplies on a mission, by rank from the first. What the other pieces' ranks
/// give is in `ordnance/ranks.rs`.
pub const SUPPLY_WAIT: [f64; 4] = [150., 135., 120., 105.];

/// Both packs use one back. Choosing the other one replaces the call in its current place.
pub(crate) fn other_pack(brought: &[u32], piece: u32) -> Option<usize> {
    let other = match piece {
        BOOST => PACK,
        PACK => BOOST,
        _ => return None,
    };
    brought.iter().position(|&one| one == other)
}

impl Ordnance {
    /// The Alloy its rank after `rank` costs with its module at `level`, if it is on sale there.
    #[must_use]
    pub fn price(&self, rank: u32, level: u32) -> Option<u64> {
        if rank < self.issued || rank >= self.top || rank > level {
            return None;
        }
        if rank == 0 {
            return Some(self.unlock);
        }
        RANK_ALLOY.get(rank as usize - 1).copied()
    }
}

/// The levels and ranks one vessel has.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Refit {
    pub levels: [u32; MODULES],
    pub ranks: [u32; ORDNANCE.len()],
}

impl Default for Refit {
    fn default() -> Self {
        Self { levels: [0; MODULES], ranks: ORDNANCE.map(|ordnance| ordnance.issued) }
    }
}

impl Refit {
    /// The levels as one number, two bits each, as a file and the messages carry them.
    #[must_use]
    pub fn modules(&self) -> u32 {
        self.levels.iter().rev().fold(0, |all, level| all << 2 | level)
    }

    /// What a vessel's file says it has. A rank there is no such thing as is the nearest there is.
    pub(crate) fn read(file: &Value) -> Option<Self> {
        let mut refit = Self::default();
        if let Some(modules) = file.get("modules") {
            let modules = crate::events::whole(Some(modules), (1 << (2 * MODULES)) - 1)?;
            for (module, level) in refit.levels.iter_mut().enumerate() {
                *level = modules >> (2 * module) & 3;
            }
        }
        for (ordnance, rank) in ORDNANCE.iter().zip(&mut refit.ranks) {
            *rank = bought(file, ordnance.id).unwrap_or(*rank).clamp(ordnance.issued, ordnance.top);
        }
        // The ranks of the strike that missions once had were bought for the one they have now.
        let bombs = &mut refit.ranks[ARTILLERY as usize - 1];
        *bombs = (*bombs).max(bought(file, ORDNANCE[STRIKE as usize - 1].id).unwrap_or(0));
        Some(refit)
    }

    /// The four pieces a file says are brought to a mission: the issued ones unless it names four different ones the
    /// vessel has. A file from when missions had the intro's own strike has the Artillery Strike in its place, or, with
    /// that beside it, the first of the issued it does not name.
    pub(crate) fn read_brought(&self, file: Option<&Value>) -> [u32; 4] {
        let mut brought = [0; 4];
        let Some(Value::Array(ids)) = file.filter(|ids| matches!(ids, Value::Array(ids) if ids.len() == 4)) else {
            return ISSUED;
        };
        let row = |piece: u32| &ORDNANCE[piece as usize - 1];
        let unnamed = |piece: &u32| ids.iter().all(|id| id.text() != Some(row(*piece).id));
        let instead = [ARTILLERY].into_iter().chain(ISSUED).find(unnamed);
        for (place, id) in ids.iter().enumerate() {
            let piece = (1..=ORDNANCE.len() as u32).find(|&piece| id.text() == Some(row(piece).id));
            let piece = if piece == Some(STRIKE) { instead } else { piece };
            let Some(piece) = piece.filter(|&piece| self.ranks[piece as usize - 1] > 0) else { return ISSUED };
            if brought.contains(&piece) {
                return ISSUED;
            }
            brought[place] = piece;
        }
        // Older vessels could bring both packs. Keep the first and preserve the other two calls in place.
        if let Some(place) = (1..brought.len()).find(|&i| other_pack(&brought[..i], brought[i]).is_some()) {
            let Some(spare) = ISSUED.into_iter().find(|piece| !brought.contains(piece)) else { return ISSUED };
            brought[place] = spare;
        }
        brought
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        if self.levels != [0; MODULES] {
            out.whole("modules", self.modules());
        }
        if self.ranks == Self::default().ranks {
            return;
        }
        out.open("ordnance", "{");
        for (ordnance, rank) in ORDNANCE.iter().zip(self.ranks) {
            if rank != ordnance.issued {
                out.whole(ordnance.id, rank);
            }
        }
        out.close("}");
    }
}

/// The rank of a piece that a file says was bought.
pub(crate) fn bought(file: &Value, id: &str) -> Option<u32> {
    file.get("ordnance").and_then(|ranks| ranks.get(id)).and_then(|kept| crate::events::whole(Some(kept), MAX_RANK))
}

impl Run {
    /// Buys a module's `level`, the one after the level it has.
    pub(crate) fn buy_level(&mut self, module: usize, level: u32) {
        self.buy("lock", |intro| {
            let have = intro.refit.levels.get_mut(module).filter(|have| **have + 1 == level)?;
            let price = LEVEL_ALLOY.get(*have as usize)?;
            *have = level;
            Some(*price)
        });
    }

    /// Unlocks a piece of ordnance, or buys the `rank` after the one it has. One just unlocked goes on missions at
    /// once, in place of what the vessel was issued from the same module.
    pub(crate) fn buy_rank(&mut self, ordnance: usize, rank: u32) {
        self.buy("equip", |intro| {
            let refit = &mut intro.refit;
            let have = refit.ranks.get_mut(ordnance).filter(|have| **have + 1 == rank)?;
            let row = ORDNANCE.get(ordnance)?;
            let price = row.price(*have, refit.levels[row.module])?;
            *have = rank;
            let of = |piece: &u32| &ORDNANCE[*piece as usize - 1];
            let piece = ordnance as u32 + 1;
            let place = other_pack(&intro.brought, piece).or_else(|| {
                intro.brought.iter().position(|piece| of(piece).issued > 0 && of(piece).module == row.module)
            });
            if let Some(place) = place.filter(|_| rank == 1) {
                intro.brought[place] = piece;
            }
            Some(price)
        });
    }

    /// Brings a piece of ordnance the vessel has to missions, in one of the four places. One brought already changes
    /// places with it.
    pub(crate) fn bring(&mut self, place: usize, ordnance: usize) {
        if !self.serving() {
            return;
        }
        let Some(intro) = &mut self.profile.intro else { return };
        let piece = ordnance as u32 + 1;
        if place >= intro.brought.len()
            || intro.refit.ranks[ordnance] == 0
            || intro.brought[place] == piece
            || other_pack(&intro.brought, piece).is_some_and(|other| other != place)
        {
            return;
        }
        if let Some(other) = intro.brought.iter().position(|brought| *brought == piece) {
            intro.brought[other] = intro.brought[place];
        }
        intro.brought[place] = piece;
        self.sound("equip");
        self.save();
    }

    /// Fits what `choose` makes of the vessel in service, for the Alloy it answers, if the commander has banked it.
    fn buy(&mut self, sound: &'static str, choose: impl FnOnce(&mut Intro) -> Option<u64>) {
        if !self.serving() {
            return;
        }
        let Some(mut fitted) = self.profile.intro.clone() else { return };
        let Some(price) = choose(&mut fitted) else { return };
        let Some(left) = self.profile.haul.bank.alloy.checked_sub(price) else { return };
        self.profile.intro = Some(fitted);
        self.profile.haul.bank.alloy = left;
        self.sound(sound);
        self.save();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ordnance::ranks::BOMBS;

    #[test]
    fn ordnance_to_be_unlocked_needs_no_module_and_each_rank_after_needs_the_next_level() {
        let locked = &ORDNANCE[13];
        assert_eq!(locked.id, "panther");
        assert_eq!([0, 1, 2, 3].map(|rank| locked.price(rank, 0)), [Some(20), None, None, None]);
        assert_eq!([0, 1, 2, 3].map(|rank| locked.price(rank, 2)), [Some(20), Some(30), Some(50), None]);
        assert_eq!([3, 4].map(|rank| locked.price(rank, 3)), [Some(80), None]);
    }

    #[test]
    fn only_unissued_pieces_for_sale_charge_for_the_first_rank() {
        let mut total = 0;
        for piece in ORDNANCE {
            let sold = piece.issued == 0 && piece.top > 0;
            assert_eq!(piece.price(0, 0), sold.then_some(piece.unlock), "{}", piece.id);
            assert_eq!(piece.unlock > 0, sold, "{}", piece.id);
            total += piece.unlock;
        }
        assert_eq!(total, 390);
    }

    #[test]
    fn a_mission_starts_with_the_bombs_of_its_rank() {
        let mut run = Run::new(crate::Profile::new_file(), None, crate::Options::default(), 1);
        let mut intro = crate::profile::Intro::new(1);
        for (rank, bombs) in (1..).zip(BOMBS) {
            (intro.refit.ranks[1], intro.refit.ranks[4]) = (rank, rank);
            run.profile.intro = Some(intro.clone());
            run.start(crate::Step::Operation);
            assert_eq!(run.support.calls.left(ARTILLERY), Some(bombs));
            let waits = [1, 2, 3, 4].map(|slot| run.wait_after(slot));
            assert_eq!(waits, [0., 18., 20., 0.], "the opening's own come as fast at any rank");
        }
    }
}
