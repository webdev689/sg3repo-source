//! The perks a gun has active, which its rarity gave it and its level woke, and what each does to a shot. The words a
//! player reads for each are in `shared/crew/marketWeapon.ts`; the numbers are the Studio armory's own
//! (`weapon-engine.ts`). What the player reads of one in the field, the page works out of what this writes.

use super::{Loadout, SUPPLY};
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
    pub(super) fn read(raw: Option<&Value>) -> Self {
        let Some(Value::Array(names)) = raw else { return Self::default() };
        let known = |name: &Value| PERKS.iter().find(|(key, _)| Some(*key) == name.text());
        Self(names.iter().filter_map(known).fold(0, |bits, &(_, perk)| bits | 1 << perk as u32))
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
    /// Its carrier has seen to a squadmate.
    pub(crate) fn aided(&mut self, now: f64, revived: bool) {
        if revived {
            self.edge.medic = now + MEDIC;
        }
    }
}

impl Edge {
    fn since(&self, now: f64) -> f64 {
        self.killed.map_or(f64::INFINITY, |at| now - at)
    }

    fn quick(&self, now: f64) -> bool {
        self.since(now) < MOMENTUM
    }

    fn cold(&self, now: f64) -> u32 {
        if self.since(now) < COLD { self.stacks } else { 0 }
    }

    fn chained(&self, now: f64) -> impl Iterator<Item = f64> {
        self.chain.into_iter().flatten().filter(move |&at| now - at <= CHAINED)
    }
}

impl Run {
    pub(crate) fn perk(&self, perk: Perk) -> bool {
        self.gun.and_then(|gun| self.equipped(gun)).is_some_and(|kit| kit.perks.has(perk))
    }

    /// The share of a vent's heat the gun has built up; none but Crimson's builds any.
    pub(super) fn heat(&self, kit: Loadout) -> f64 {
        if kit.foundry != Gun::Crimson {
            return 0.;
        }
        1. - f64::from(self.firearm.rounds(kit)) / f64::from(kit.arms().mag)
    }

    /// How fast the gun fires against its frame's own rate.
    pub(super) fn rate(&self, kit: Loadout) -> f64 {
        if kit.perks.has(Perk::Withdrawal) { 0.9 + 0.1 * unit(self.heat(kit) / HOT) } else { 1. }
    }

    /// What a round fired now does against the frame's own damage.
    pub(super) fn power(&self, kit: Loadout) -> f64 {
        let hot = kit.perks.has(Perk::Withdrawal) && self.heat(kit) >= HOT - 1e-9;
        let last = kit.perks.has(Perk::LastReserve) && self.firearm.supply * 5 < SUPPLY;
        let hot = if hot { 0.15 } else { 0. };
        let last = if last { 0.1 } else { 0. };
        1. + hot + last + 0.04 * f64::from(self.firearm.edge.cold(self.t))
    }

    /// What the perks do to a round's spread, and to the recoil it adds.
    pub(super) fn poise(&self, kit: Loadout) -> [f64; 2] {
        let quick = kit.perks.has(Perk::Momentum) && self.firearm.edge.quick(self.t);
        let [spread, recoil] = if quick { [0.8, 0.75] } else { [1.; 2] };
        let entrenched = kit.perks.has(Perk::Entrenched) && self.player.motion.low;
        let sharp = 1. - 0.08 * f64::from(self.firearm.edge.precise);
        [spread * sharp, if entrenched { recoil * 0.65 } else { recoil }]
    }

    /// What the perks add to the speed of a reload or a vent.
    pub(crate) fn hurry(&self) -> f64 {
        let desperate = self.perk(Perk::Desperation) && self.player.hp < DESPERATE;
        let medic = self.perk(Perk::FieldMedic) && self.t < self.firearm.edge.medic;
        (if desperate { 0.25 } else { 0. }) + if medic { 0.25 } else { 0. }
    }

    /// What a dropped `share` of ammunition is worth to the fitted primary, whose reserve it fills, in hand or not.
    pub(crate) fn scavenged(&self, share: u32) -> u32 {
        let more = self.profile.armory.is_some_and(|kit| kit.perks.has(Perk::Scavenger));
        if more { share * 5 / 4 } else { share }
    }

    /// Whether a round finishes off a target that has little left.
    pub(super) fn executes(&self, index: usize) -> f64 {
        let foe = &self.host[index];
        if self.perk(Perk::Executioner) && foe.hp < foe.full * 0.3 { 1.15 } else { 1. }
    }

    /// A round of the gun in hand has killed what stood at `(x, z)`.
    pub(super) fn direct_kill(&mut self, x: f64, z: f64) {
        let now = self.t;
        let cold = if self.perk(Perk::ColdBlooded) { (self.firearm.edge.cold(now) + 1).min(5) } else { 0 };
        let planet = self.perk(Perk::RedPlanet);
        let edge = &mut self.firearm.edge;
        edge.stacks = cold;
        edge.killed = Some(now);
        if !planet || now < edge.ready {
            return;
        }
        let mut chain = [None; CHAIN - 1];
        let kept = edge.chained(now).count();
        for (held, at) in chain.iter_mut().zip(edge.chained(now)) {
            *held = Some(at);
        }
        if kept < chain.len() {
            chain[kept] = Some(now);
            edge.chain = chain;
            return;
        }
        edge.chain = [None; CHAIN - 1];
        edge.ready = now + RESTS;
        self.open_well(x, z);
    }

    pub(super) fn write_edge(&self, kit: Loadout, out: &mut Writer<'_>) {
        kit.perks.write(out);
        if kit.perks == Perks::default() {
            return;
        }
        let edge = &self.firearm.edge;
        out.open("edge", "{");
        out.whole("precise", edge.precise);
        out.whole("stacks", edge.cold(self.t));
        if let Some(at) = edge.killed {
            out.number("killed", self.t - at);
        }
        out.open("chain", "[");
        for at in edge.chained(self.t) {
            out.number("", self.t - at);
        }
        out.close("]");
        out.number("ready", max(0., edge.ready - self.t));
        out.number("medic", max(0., edge.medic - self.t));
        out.number("rate", self.rate(kit));
        out.close("}");
    }
}

#[cfg(test)]
#[path = "perks_tests.rs"]
mod tests;
