//! The pilot's field inventory. A checkpoint restores its contents and the source of each pickup together.
//! Extraction moves those contents into the commander's bank in the same save that unlocks orbit.

use crate::json::{Value, Writer};
use crate::loot::Kind;
use crate::parts::GrenadeKind;
use crate::profile::Profile;
use alloc::vec::Vec;

/// Each encounter owns this many pickup IDs. An ID is independent of kill order or time.
pub(crate) const SLOTS: u32 = 512;
/// The encounters a mission may number its drops in: one for each of its checkpoints.
pub(crate) const ENCOUNTERS: usize = 32;
const WORDS: usize = ENCOUNTERS * SLOTS as usize / u32::BITS as usize;

/// Equipment stacks by kind and acquisition rarity, in Common through Isotope order.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Stock {
    pub credits: u32,
    pub alloy: u32,
    /// Legacy v3 save data only. No active pickup can address this stack.
    pub plate: [u32; 5],
    pub medkit: [u32; 5],
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Haul {
    pub bank: Stock,
    /// The Credits and Alloy missions ever paid into the bank. The accounts pay in what they have paid since
    /// (`server/accounts/earnings.ts`): a file saved over a newer one then loses none of it.
    paid: [u32; 2],
    pub field: Stock,
    /// One bit per collected drop. Retain earlier encounters too, as a pickup can outlast a checkpoint.
    claims: Vec<u32>,
    /// The mission the claims were made in.
    mission: u32,
}

fn count(value: &Value) -> Option<u32> {
    let number = value.number()?;
    if !(0.0..=f64::from(u32::MAX)).contains(&number) || libm::trunc(number) != number {
        return None;
    }
    Some(number as u32)
}

/// As many counts as are asked for, 0 for any that `value` does not say.
fn counts<const MANY: usize>(value: Option<&Value>) -> [u32; MANY] {
    let Some(Value::Array(items)) = value else { return [0; MANY] };
    core::array::from_fn(|index| items.get(index).and_then(count).unwrap_or(0))
}

fn write_counts(out: &mut Writer<'_>, key: &str, counts: &[u32]) {
    out.open(key, "[");
    for value in counts {
        out.whole("", *value);
    }
    out.close("]");
}

impl Stock {
    fn read(value: Option<&Value>) -> Self {
        let Some(value) = value else { return Self::default() };
        let scalar = |key| value.get(key).and_then(count).unwrap_or(0);
        Self {
            credits: scalar("credits"),
            alloy: scalar("alloy"),
            plate: counts(value.get("plate")),
            medkit: counts(value.get("medkit")),
        }
    }

    fn write(self, out: &mut Writer<'_>, key: &str) {
        out.open(key, "{");
        out.whole("credits", self.credits);
        out.whole("alloy", self.alloy);
        write_counts(out, "plate", &self.plate);
        write_counts(out, "medkit", &self.medkit);
        out.close("}");
    }

    fn stack(&mut self, kind: Kind, tier: u32) -> Option<&mut u32> {
        match kind {
            Kind::Credits => Some(&mut self.credits),
            Kind::Alloy => Some(&mut self.alloy),
            Kind::Medkit => self.medkit.get_mut(tier as usize),
            // Ammo goes into the gun and what the ground had to whoever gets out, never the pack.
            Kind::Ammo | Kind::Shards | Kind::Weapon => None,
        }
    }

    fn add(&mut self, other: Self) {
        self.credits = self.credits.saturating_add(other.credits);
        self.alloy = self.alloy.saturating_add(other.alloy);
        for (held, taken) in
            self.plate.iter_mut().chain(&mut self.medkit).zip(other.plate.into_iter().chain(other.medkit))
        {
            *held = held.saturating_add(taken);
        }
    }
}

/// What a commander bought once for every mission: each of their soldiers goes down with it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Supplies {
    /// The bigger pouch.
    pub pouch: bool,
    /// A sling carries one extra frag, independently of the pouch.
    pub sling: bool,
    /// One additional Medpatch of the commander's current grade.
    pub case: bool,
    /// The grade of the Medpatches, by the bin they lie in: 0 Common, 1 Uncommon, 2 Rare.
    pub patch: u32,
    /// The best grade bought of the Inferno and of the Vortex, none for one never bought.
    pub grenades: [Option<u32>; 2],
}

/// A supply's grade: 0 Common, 1 Uncommon or 2 Rare.
pub(crate) fn grade(value: &Value) -> Option<u32> {
    count(value).filter(|&grade| grade < 3)
}

impl Supplies {
    pub(crate) fn read(value: &Value) -> Self {
        let patch = value.get("patch").and_then(count).unwrap_or(0).min(2);
        let bought = |key| value.get(key) == Some(&Value::Bool(true));
        let grenades = [GrenadeKind::Inferno, GrenadeKind::Vortex].map(|kind| value.get(kind.name()).and_then(grade));
        Self { pouch: bought("pouch"), sling: bought("sling"), case: bought("case"), patch, grenades }
    }

    pub(crate) fn write(self, out: &mut Writer<'_>) {
        if self != Self::default() {
            out.open("supplies", "{");
            out.flag("pouch", self.pouch);
            out.whole("patch", self.patch);
            if self.sling {
                out.flag("sling", true);
            }
            if self.case {
                out.flag("case", true);
            }
            for (kind, bought) in [GrenadeKind::Inferno, GrenadeKind::Vortex].into_iter().zip(self.grenades) {
                if let Some(grade) = bought {
                    out.whole(kind.name(), grade);
                }
            }
            out.close("}");
        }
    }

    pub(crate) const fn grade(self, kind: GrenadeKind) -> Option<u32> {
        match kind {
            GrenadeKind::Frag => Some(0),
            GrenadeKind::Inferno => self.grenades[0],
            GrenadeKind::Vortex => self.grenades[1],
        }
    }

    /// The grenades a soldier carries when their pouch is full, whichever kind they throw.
    #[must_use]
    pub const fn frags(self) -> u32 {
        (if self.pouch { 4 } else { 2 }) + self.sling as u32
    }
}

impl Haul {
    pub(crate) fn read(value: &Value, in_field: bool) -> Self {
        let mut haul =
            Self { bank: Stock::read(value.get("bank")), paid: counts(value.get("paid")), ..Self::default() };
        // A cleared file has already paid out. A partial checkpoint must never restore balances without receipts.
        if in_field
            && let Some(Value::Array(words)) = value.get("claims")
            && words.len() <= WORDS
            && let Some(claims) = words.iter().map(count).collect::<Option<Vec<_>>>()
            && claims.last().is_some_and(|word| *word != 0)
        {
            haul.field = Stock::read(value.get("field"));
            haul.claims = claims;
            haul.mission = value.get("mission").and_then(count).unwrap_or(0);
        }
        haul
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        if *self == Self::default() {
            return;
        }
        out.open("haul", "{");
        self.bank.write(out, "bank");
        if self.paid != [0; 2] {
            write_counts(out, "paid", &self.paid);
        }
        self.field.write(out, "field");
        if !self.claims.is_empty() {
            write_counts(out, "claims", &self.claims);
            if self.mission != 0 {
                out.whole("mission", self.mission);
            }
        }
        out.close("}");
    }
}

impl Profile {
    /// The claims are `mission`'s from here on: another mission's are let go, as its IDs mean other drops.
    pub(crate) fn claims_for(&mut self, mission: u32) {
        if self.haul.mission != mission {
            self.haul.claims.clear();
            self.haul.mission = mission;
        }
    }

    pub(crate) fn claimed(&self, id: u32) -> bool {
        let index = (id / u32::BITS) as usize;
        self.haul.claims.get(index).is_some_and(|word| word & (1 << (id % u32::BITS)) != 0)
    }

    /// The only path from a physical drop to a pickup receipt. A full stack leaves the drop in place.
    pub(crate) fn collect(&mut self, id: u32, kind: Kind, tier: u32, count: u32) -> bool {
        let index = (id / u32::BITS) as usize;
        if self.practice
            || self.drill
            || self.cleared
            || self.alias.is_empty()
            || index >= WORDS
            || count == 0
            || self.claimed(id)
        {
            return false;
        }
        let Some(held) = self.haul.field.stack(kind, tier) else { return false };
        let Some(sum) = held.checked_add(count) else { return false };
        if self.haul.bank.stack(kind, tier).is_none_or(|bank| bank.checked_add(sum).is_none()) {
            return false;
        }
        *held = sum;
        let claims = &mut self.haul.claims;
        if claims.len() <= index {
            claims.resize(index + 1, 0);
        }
        claims[index] |= 1 << (id % u32::BITS);
        true
    }

    pub(crate) fn secure_haul(&mut self) {
        if !self.practice && !self.drill && !self.cleared {
            self.haul.bank.add(core::mem::take(&mut self.haul.field));
            self.haul.claims.clear();
        }
    }
}

#[cfg(test)]
#[path = "haul_tests.rs"]
mod tests;
