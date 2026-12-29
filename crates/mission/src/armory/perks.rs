//! The perks a gun has active, which its rarity gave it and its level woke, and what each does to a shot. The words a
//! player reads for each are in `shared/crew/marketWeapon.ts`; the numbers are the Studio armory's own
//! (`weapon-engine.ts`). What the player reads of one in the field, the page works out of what this writes.

use super::Loadout;
use crate::json::{Value, Writer};
use crate::maths::{max, unit};
use crate::run::Run;
use crate::tables::Gun;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Perk {
    Deadeye,
    Desperation,
    Scavenger,
    Entrenched,
    Executioner,
    Momentum,
    LastReserve,
    FieldMedic,
    Withdrawal,
    ColdBlooded,
    RedPlanet,
}

const PERKS: [(&str, Perk); 11] = [
    ("Deadeye", Perk::Deadeye),
    ("Desperation", Perk::Desperation),
    ("Scavenger", Perk::Scavenger),
    ("Entrenched", Perk::Entrenched),
    ("Executioner", Perk::Executioner),
    ("Momentum", Perk::Momentum),
    ("Last Reserve", Perk::LastReserve),
    ("Field Medic", Perk::FieldMedic),
    ("Withdrawal", Perk::Withdrawal),
    ("Cold Blooded", Perk::ColdBlooded),
    ("Red Planet", Perk::RedPlanet),
];

/// The perks a gun has, a bit each.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct Perks(u32);

impl Perks {
    /// Those `raw` names, in a list; none for no list, and an unknown name counts for nothing.
    pub(super) fn read(raw: Option<&Value>, foundry: Gun) -> Self {
        let Some(Value::Array(names)) = raw else { return Self::default() };
        let known = |name: &Value| PERKS.iter().find(|(key, _)| Some(*key) == name.text());
        let mut bits = 0u32;
        let mut special = foundry == Gun::Crimson;
        for &(_, perk) in names.iter().filter_map(known) {
            if matches!(perk, Perk::Withdrawal | Perk::ColdBlooded | Perk::RedPlanet) {
                if !special {
                    continue;
                }
                special = false;
            }
            bits |= 1 << perk as u32;
            if bits.count_ones() == 4 {
                break;
            }
        }
        Self(bits)
    }

    const fn has(self, perk: Perk) -> bool {
        self.0 & 1 << perk as u32 != 0
    }

    pub(super) fn write(self, out: &mut Writer<'_>) {
        if self.0 == 0 {
            return;
        }
        out.open("perks", "[");
        for (name, _) in PERKS.iter().filter(|&&(_, perk)| self.has(perk)) {
            out.text("", name);
        }
        out.close("]");
    }
}

/// Seconds that a direct kill steadies the gun, that kills stay warm, and that a revive hurries the hands.
const MOMENTUM: f64 = 3.;
const COLD: f64 = 4.;
const MEDIC: f64 = 6.;
/// Red Planet: how many direct kills within how many seconds open a well, and the seconds before the next.
const CHAIN: usize = 3;
const CHAINED: f64 = 4.;
const RESTS: f64 = 15.;
/// The health Desperation wakes below, whatever the Starfarer's most.
const DESPERATE: f64 = 35.;
/// How hot the gun has to be for Withdrawal.
const HOT: f64 = 0.75;

/// What the perks of the gun in hand have going.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Edge {
    /// Hits in a row on a weak point, up to four.
    pub(super) precise: u32,
    stacks: u32,
    killed: Option<f64>,
    /// The last direct kills of a chain, oldest first.
    chain: [Option<f64>; CHAIN - 1],
    /// When a well may open again, and when the hurry of a revive ends.
    ready: f64,
    medic: f64,
}

impl super::Firearm {
    pub(crate) fn aided(&mut self, now: f64, revived: bool) {
        self.edge.aided(now, revived);
    }
}

impl Loadout {
    pub(crate) fn heat(self, rounds: u32) -> f64 {
        if self.foundry != Gun::Crimson {
            return 0.;
        }
        1. - f64::from(rounds) / f64::from(self.stats().mag)
    }

    pub(crate) fn rate(self, heat: f64) -> f64 {
        if self.perks.has(Perk::Withdrawal) { 0.9 + 0.1 * unit(heat / HOT) } else { 1. }
    }

    pub(crate) fn executes(self, hp: f64, full: f64) -> f64 {
        if self.perks.has(Perk::Executioner) && hp < full * 0.3 { 1.15 } else { 1. }
    }
}

impl Edge {
    fn since(&self, now: f64) -> f64 {
        self.killed.map_or(f64::INFINITY, |at| now - at)
    }

    fn cold(&self, now: f64) -> u32 {
        if self.since(now) < COLD { self.stacks } else { 0 }
    }

    fn chained(&self, now: f64) -> impl Iterator<Item = f64> {
        self.chain.into_iter().flatten().filter(move |&at| now - at <= CHAINED)
    }

    pub(crate) fn aided(&mut self, now: f64, revived: bool) {
        if revived {
            self.medic = now + MEDIC;
        }
    }

    pub(crate) fn hurry(&self, kit: Loadout, now: f64, hp: f64) -> f64 {
        let desperate = kit.perks.has(Perk::Desperation) && hp < DESPERATE;
        let medic = kit.perks.has(Perk::FieldMedic) && now < self.medic;
        (if desperate { 0.25 } else { 0. }) + if medic { 0.25 } else { 0. }
    }

    /// Resolve damage before spending the shot. Unlimited squad reserves never run low.
    pub(crate) fn power(&self, kit: Loadout, now: f64, heat: f64, total: Option<u32>) -> f64 {
        let hot = kit.perks.has(Perk::Withdrawal) && heat >= HOT - 1e-9;
        let last = kit.perks.has(Perk::LastReserve) && total.is_some_and(|left| left * 5 < kit.stats().capacity);
        let stacks = if kit.perks.has(Perk::ColdBlooded) { self.cold(now) } else { 0 };
        1. + (if hot { 0.15 } else { 0. }) + (if last { 0.1 } else { 0. }) + 0.04 * f64::from(stacks)
    }

    /// The rules of the copy apply to either carrier. The squad uses spread as an aim modifier.
    pub(crate) fn poise(&self, kit: Loadout, now: f64, low: bool) -> [f64; 2] {
        let quick = kit.perks.has(Perk::Momentum) && self.since(now) < MOMENTUM;
        let [spread, recoil] = if quick { [0.8, 0.75] } else { [1.; 2] };
        let entrenched = kit.perks.has(Perk::Entrenched) && low;
        let precise = if kit.perks.has(Perk::Deadeye) { self.precise } else { 0 };
        let sharp = 1. - 0.08 * f64::from(precise);
        [spread * sharp * kit.spread(), recoil * kit.recoil() * if entrenched { 0.65 } else { 1. }]
    }

    pub(crate) fn aimed(&mut self, kit: Loadout, weak: bool) {
        self.precise = if weak && kit.perks.has(Perk::Deadeye) { (self.precise + 1).min(4) } else { 0 };
    }

    /// The kill belongs to this copy alone. Returns true when it opens a well.
    pub(crate) fn kill(&mut self, kit: Loadout, now: f64) -> bool {
        self.stacks = if kit.perks.has(Perk::ColdBlooded) { (self.cold(now) + 1).min(5) } else { 0 };
        self.killed = Some(now);
        if !kit.perks.has(Perk::RedPlanet) || now < self.ready {
            return false;
        }
        let mut chain = [None; CHAIN - 1];
        let kept = self.chained(now).count();
        for (held, at) in chain.iter_mut().zip(self.chained(now)) {
            *held = Some(at);
        }
        if kept < chain.len() {
            chain[kept] = Some(now);
            self.chain = chain;
            return false;
        }
        self.chain = [None; CHAIN - 1];
        self.ready = now + RESTS;
        true
    }

    pub(super) fn write(&self, kit: Loadout, now: f64, rate: f64, out: &mut Writer<'_>) {
        kit.perks.write(out);
        if kit.perks == Perks::default() {
            return;
        }
        out.open("edge", "{");
        out.whole("precise", self.precise);
        out.whole("stacks", self.cold(now));
        if let Some(at) = self.killed {
            out.number("killed", now - at);
        }
        out.open("chain", "[");
        for at in self.chained(now) {
            out.number("", now - at);
        }
        out.close("]");
        out.number("ready", max(0., self.ready - now));
        out.number("medic", max(0., self.medic - now));
        out.number("rate", rate);
        out.close("}");
    }
}

impl Run {
    pub(super) fn heat(&self, kit: Loadout) -> f64 {
        kit.heat(self.firearm.rounds(kit))
    }

    pub(super) fn rate(&self, kit: Loadout) -> f64 {
        kit.rate(self.heat(kit))
    }

    pub(super) fn power(&self, kit: Loadout) -> f64 {
        self.firearm.edge.power(kit, self.t, self.heat(kit), Some(self.firearm.total(kit)))
    }

    pub(super) fn poise(&self, kit: Loadout) -> [f64; 2] {
        self.firearm.edge.poise(kit, self.t, self.player.motion.low)
    }

    fn active_kit(&self) -> Option<Loadout> {
        self.gun.and_then(|gun| self.equipped(gun))
    }

    pub(crate) fn hurry(&self) -> f64 {
        self.active_kit().map_or(0., |kit| self.firearm.edge.hurry(kit, self.t, self.player.hp))
    }

    /// What a dropped share of ammunition is worth to the fitted primary, in hand or not.
    pub(crate) fn scavenged(&self, share: u32) -> u32 {
        let stowed = self.other.filter(|_| self.firearm.supply == super::SUPPLY);
        let receiving = stowed.map(|other| other.kit).or(self.profile.armory);
        let more = receiving.is_some_and(|kit| kit.perks.has(Perk::Scavenger));
        if more { share * 5 / 4 } else { share }
    }

    pub(super) fn executes(&self, index: usize) -> f64 {
        let foe = &self.host[index];
        self.active_kit().map_or(1., |kit| kit.executes(foe.hp, foe.full))
    }

    pub(super) fn direct_kill(&mut self, at: [f64; 3]) {
        if self.active_kit().is_some_and(|kit| self.firearm.edge.kill(kit, self.t)) {
            self.open_well(at);
        }
    }
}

#[cfg(test)]
#[path = "perks_tests.rs"]
mod tests;
