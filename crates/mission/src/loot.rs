//! Room-owned recovery. The HUD reads the same drops the pilot can reach, and
//! only receives a receipt once the corresponding item is in the field inventory.

mod roll;
#[cfg(test)]
mod tests;

use crate::Run;
use crate::haul::{ENCOUNTERS, MAX_BALANCE, SLOTS};
use crate::json::Writer;
use crate::maths::{hypot, max};
use crate::rank::Rank;
use crate::squad::SEATS;
use crate::tables::{Kind as Enemy, STORES, Step};
use alloc::vec::Vec;

/// Flight and bounce finish before collection. Kept in sync with the world drawing.
const LAND: f64 = 0.55;
const REACH: f64 = 1.5;
const LIFETIME: f64 = 120.;
const RECEIPT_SECONDS: f64 = 6.;
const COMBINE: f64 = 4.5;
/// The share of a full reserve one ammo drop holds.
const AMMO: u32 = crate::armory::SUPPLY / 4;
// Even if every one of the yard's 22 defenders and all 46 siege attackers
// dropped a separate item, nobody could displace a prior reward.
const MAX_DROPS: usize = 72;
const MAX_RECEIPTS: usize = 24;

/// No kill leaves a weapon or support. In particular an orbital
/// Boost Pack can only come through the support system.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Kind {
    /// In the intro they go into the pack. On a mission they are kept with what else was found there (`spoils.rs`).
    Credits,
    /// These three are found on missions alone, by hand, and never on a kill (`spoils.rs`).
    Alloy,
    Shards,
    Weapon,
    Medkit,
    /// Rounds for the fitted primary, taken straight into its reserve.
    Ammo,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Item {
    id: u32,
    kind: Kind,
    tier: u32,
    count: u32,
}

impl Kind {
    pub(crate) const fn name(self) -> &'static str {
        match self {
            Self::Credits => "credits",
            Self::Alloy => "alloy",
            Self::Shards => "shards",
            Self::Weapon => "weapon",
            Self::Medkit => "medkit",
            Self::Ammo => "ammo",
        }
    }
}

impl Item {
    fn write(self, out: &mut Writer<'_>, count: u64) {
        out.whole("id", self.id);
        out.text("kind", self.kind.name());
        out.whole("tier", self.tier);
        out.number("count", count as f64);
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Pickup {
    item: Item,
    from: [f64; 2],
    at: [f64; 3],
    born: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Receipt {
    item: Item,
    /// A pickup chain can span several full stacks. The individual drop keeps its own count.
    total: u64,
    at: f64,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Field {
    drops: Vec<Pickup>,
    receipts: Vec<Receipt>,
    /// Enemies spawned before this checkpoint, excluded from its local reward IDs.
    offset: u32,
}

impl Field {
    /// Counts the enemies' reward slots from those `spawned` so far: a checkpoint's own count begins.
    pub(crate) fn recount(&mut self, spawned: u32) {
        self.offset = spawned;
    }

    /// The nearest drop that goes in a pack, within `far` metres of a place.
    pub(crate) fn nearest(&self, [x, z]: [f64; 2], far: f64, skips: impl Fn(u32) -> bool) -> Option<(u32, [f64; 3])> {
        let packed = self.drops.iter().filter(|drop| drop.item.kind != Kind::Ammo && !skips(drop.item.id));
        let gap = |at: &[f64; 3]| hypot(&[at[0] - x, at[2] - z]);
        let near = packed.map(|drop| (drop.item.id, drop.at)).filter(|(_, at)| gap(at) < far);
        near.min_by(|(_, a), (_, b)| gap(a).total_cmp(&gap(b)))
    }

    /// Clears the drops on the ground and the receipts not yet shown.
    pub(crate) fn clear(&mut self) {
        self.drops.clear();
        self.receipts.clear();
    }

    /// Where rounds lie on the ground.
    pub(crate) fn rounds(&self) -> impl Iterator<Item = [f64; 2]> {
        self.drops.iter().filter(|drop| drop.item.kind == Kind::Ammo).map(|drop| [drop.at[0], drop.at[2]])
    }

    /// Tells of something a mission's ground had, which is kept apart from the pack.
    pub(crate) fn found(&mut self, id: u32, kind: Kind, tier: u32, count: u32, at: f64) {
        self.receipt(Item { id, kind, tier, count }, at);
    }

    fn receipt(&mut self, item: Item, at: f64) {
        let mut total = u64::from(item.count);
        if matches!(item.kind, Kind::Credits | Kind::Alloy | Kind::Shards)
            && let Some(index) = self
                .receipts
                .iter()
                .rposition(|old| old.item.kind == item.kind && old.item.tier == item.tier && at - old.at <= COMBINE)
            && self.receipts[index].total <= MAX_BALANCE - total
        {
            total += self.receipts.remove(index).total;
        }
        if self.receipts.len() >= MAX_RECEIPTS {
            // Keep the latest credit total through a burst of gear. Leave the
            // receipts chronological for normal expiry, merging and pickup cues.
            let keep_first = item.kind != Kind::Credits
                && self.receipts.iter().rposition(|row| row.item.kind == Kind::Credits) == Some(0);
            self.receipts.remove(usize::from(keep_first));
        }
        self.receipts.push(Receipt { item, total, at });
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        if self.drops.is_empty() && self.receipts.is_empty() {
            return;
        }
        out.open("loot", "{");
        out.open("drops", "[");
        for drop in &self.drops {
            out.open("", "{");
            drop.item.write(out, u64::from(drop.item.count));
            let [x, y, z] = drop.at;
            out.number("x", x);
            out.number("y", y);
            out.number("z", z);
            out.number("fromX", drop.from[0]);
            out.number("fromZ", drop.from[1]);
            out.number("born", drop.born);
            out.close("}");
        }
        out.close("]");
        out.open("receipts", "[");
        for receipt in &self.receipts {
            out.open("", "{");
            receipt.item.write(out, receipt.total);
            out.number("at", receipt.at);
            out.close("}");
        }
        out.close("]");
        out.close("}");
    }
}

impl Run {
    /// What an enemy leaves the player. The intro's file says what is still to be found in it. A mission is played on a
    /// finished one, and leaves the same to everyone.
    pub(crate) fn drop_loot(&mut self, index: usize) {
        let foe = &self.host[index];
        if self.profile.practice || self.profile.drill || foe.rank == Rank::Lesser {
            return;
        }
        let (base, items) = if self.step == Step::Operation {
            // No two kills of a mission share this, nor two commanders one kill's.
            let word = self.scatter.state.wrapping_add(foe.id * SEATS as u32 + self.seat as u32);
            let base = foe.id * 4;
            (base, [roll::on_mission(&self.profile.alias, &self.stage, word, base), None, None, None])
        } else if let Some(base) = self.intro_slot(foe.id) {
            (base, roll::items(&self.profile.alias, &self.stage, base, foe.kind, foe.pays_light()))
        } else {
            return;
        };
        let from = [foe.x, foe.z];
        for mut item in items.into_iter().flatten() {
            let unfit = item.kind == Kind::Ammo && self.profile.armory.is_none();
            if unfit || self.loot.drops.len() >= MAX_DROPS || self.profile.claimed(item.id) {
                continue;
            }
            // A Major is worth two Minors, as in No Shores. The opening's Boss has an amount of its own.
            let boss = foe.rank == Rank::Boss && self.step != Step::Operation;
            if foe.rank >= Rank::Major && !boss && item.kind == Kind::Credits {
                item.count *= 2;
            }
            let side = if foe.kind == Enemy::Bulwark {
                [0., -1.08, 1.08][(item.id - base) as usize]
            } else {
                f64::from(item.id % 13) * 0.08 - 0.48
            };
            let at = self.landing(from, foe.lift, side);
            self.loot.drops.push(Pickup { item, from, at, born: self.t });
        }
    }

    /// Source IDs reserve four lanes per spawn. The source, amount and rarity
    /// survive retries independently of the order enemies were engaged.
    fn intro_slot(&self, id: u32) -> Option<u32> {
        if self.profile.cleared || self.profile.alias.is_empty() {
            return None;
        }
        let chapter = self.encounter()?;
        let sequence = id.checked_sub(self.loot.offset + 1)?;
        (sequence < SLOTS / 4 && chapter < ENCOUNTERS as u32).then_some(chapter * SLOTS + sequence * 4)
    }

    fn loot_floor(&self, x: f64, z: f64, feet: f64) -> f64 {
        if let Some(land) = &self.land {
            let surface = land.floor_at(x, z, feet, 0.);
            surface - self.ground_dig(x, z, surface)
        } else if !self.outside() {
            max(crate::maze::deck(x, z), self.wall_at(x, z, 0.))
        } else if hypot(&[x, z + 101.]) < 1.83 {
            0.122 // Upper face of the transmat disc, also used by support.ts.
        } else {
            -self.crater_depth(x, z)
        }
    }

    /// A low sight line catches thin shutters and undamaged portions of the
    /// breakable barriers, even when the pilot's camera can see over the top.
    fn reachable(&self, [x, y, z]: [f64; 3], end: [f64; 3]) -> bool {
        let origin = [x, y + 0.28, z];
        let line = [end[0] - x, end[1] - y, end[2] - z];
        let span = max(line[0] * line[0] + line[2] * line[2], 1e-8);
        self.wall_hit(origin, line, 1.).is_none()
            && self.damage.rails().all(|mut bounds| {
                // A kill against a rail can put either endpoint inside the
                // 8 cm seam guard. Let it move away on the same side of a
                // solid face. Keep the guard for paths around or through it.
                let ax = x - bounds.x;
                let az = z - bounds.z;
                let bx = end[0] - bounds.x;
                let bz = end[2] - bounds.z;
                let wx = bounds.wx;
                let wz = bounds.wz;
                bounds.wx += 0.08;
                bounds.wz += 0.08;
                let padded = |dx: f64, dz: f64| dx.abs() <= bounds.wx && dz.abs() <= bounds.wz;
                let same_side = |a: f64, b: f64, w: f64| (a > w && b > w) || (a < -w && b < -w);
                bounds.intercept(origin, line, 1.).is_none()
                    || ((padded(ax, az) || padded(bx, bz)) && (same_side(ax, bx, wx) || same_side(az, bz, wz)))
            })
            && STORES.iter().all(|store| {
                if !store.cell || !self.stocked(store) {
                    return true;
                }
                let (dx, dz) = (store.x - x, store.z - z);
                let along = ((dx * line[0] + dz * line[2]) / span).clamp(0., 1.);
                hypot(&[dx - along * line[0], dz - along * line[2]]) > 0.42
            })
    }

    /// Try a fan toward the pilot, narrowing and shortening until clear. Never
    /// cast a reward through cover, into the sealed yard, or over a deck edge.
    fn landing(&self, [x, z]: [f64; 2], feet: f64, side: f64) -> [f64; 3] {
        let origin = [x, self.loot_floor(x, z, feet), z];
        let (dx, dz) = (self.player.x - x, self.player.z - z);
        let dist = hypot(&[dx, dz]);
        let (ux, uz) = if dist > 0.001 { (dx / dist, dz / dist) } else { (0., 1.) };
        let forward = dist.clamp(0.85, 1.62);
        for (along, across) in [(forward, side), (forward, 0.), (forward * 0.5, side * 0.5), (0.38, 0.)] {
            let tx = x + ux * along + uz * across;
            let tz = z + uz * along - ux * across;
            let inside = if let Some(land) = &self.land {
                land.clear_at(tx, tz, land.floor_at(tx, tz, feet, 0.), 0.25)
            } else if self.outside() {
                tx.abs() <= crate::bounds::APRON_HALF_WIDTH
                    && (crate::bounds::APRON_FAR..=crate::bounds::apron_limit(tx)).contains(&tz)
            } else {
                let (low, high) = crate::passages::edges(tz, 0.25);
                (low..=high).contains(&tx) && (-79.2..=434.2).contains(&tz)
            };
            if !inside || self.cover_at(tx, tz) > 0. {
                continue;
            }
            let target = [tx, self.loot_floor(tx, tz, feet), tz];
            if (target[1] - origin[1]).abs() <= 0.55 && self.reachable(origin, target) {
                return target;
            }
        }
        origin
    }

    pub(crate) fn sweep_loot(&mut self) {
        self.loot.receipts.retain(|receipt| self.t - receipt.at < RECEIPT_SECONDS);
        if self.loot.drops.is_empty() {
            return;
        }
        let me = self.player;
        let mut changed = false;
        self.profile.claims_for(self.stage.mission);
        let mut drops = core::mem::take(&mut self.loot.drops);
        drops.retain_mut(|drop| {
            let age = self.t - drop.born;
            if age >= LIFETIME {
                return false;
            }
            let [x, _, z] = drop.at;
            // Craters and broken structures can change after the item lands.
            drop.at[1] = self.loot_floor(x, z, drop.at[1]);
            if age + 1e-8 < LAND || me.motion.climbing() || self.near(x, z) > REACH {
                return true;
            }
            let foot = self.feet();
            if (foot - drop.at[1]).abs() > 0.55 || !self.reachable([me.x, foot, me.z], drop.at) {
                return true;
            }
            let Item { id, kind, tier, count } = drop.item;
            if kind == Kind::Ammo {
                // A retry refills the gun, so ammo is neither claimed nor saved. A full reserve leaves it lying.
                let rounds = self.resupply_primary(self.scavenged(AMMO));
                if rounds == 0 {
                    return true;
                }
                drop.item.count = rounds;
            } else if self.operation.is_some() {
                let Some(pad) = self.loot_pad() else { return true };
                if !self.operation.as_mut().is_some_and(|mission| mission.finds_mut().pocket(self.seat, pad, count)) {
                    return true;
                }
            } else if self.profile.collect(id, kind, tier, count) {
                changed = true;
            } else {
                return true;
            }
            self.loot.receipt(drop.item, self.t);
            false
        });
        self.loot.drops = drops;
        if changed {
            self.save();
        }
    }
}
