//! Who the player goes down as: a Starfarer's traits, drills, what their last debrief left them with and their bionic
//! limbs, and what each does to the numbers the rules use. The words a player reads for each are in
//! `shared/crew/fieldSources.ts`, under the same names; the numbers are the Studio crew's own (`field.ts`).

mod field;
mod tactics;
pub(crate) use tactics::{Drill, Responder, Response, Signal, Style, Tactics};

use crate::json::{Value, Writer};
use crate::maths::clamp;
use crate::parts::GrenadeKind;
use crate::profile::Profile;
use alloc::format;
use alloc::string::String;
pub(crate) use field::Service;

/// Everything about a Starfarer that a fight can feel, by the name their file has it under.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[rustfmt::skip]
pub(crate) enum Mark {
    H1, H2, H3, H4, H5, H6, H7,
    F1, F2, F3, F4, F5, F6,
    T1, T2, T3, T4, T5, T6,
    C1, C2, C3, C4, C5, C6,
    Rescue, Equipment, Movement,
    E1, E2, E3, E5, E6,
    B1, B2, B3, B4, B5, B6, B7, B8,
}

#[rustfmt::skip]
const MARKS: [(&str, Mark); 41] = [
    ("H1", Mark::H1), ("H2", Mark::H2), ("H3", Mark::H3), ("H4", Mark::H4), ("H5", Mark::H5), ("H6", Mark::H6), ("H7", Mark::H7),
    ("F1", Mark::F1), ("F2", Mark::F2), ("F3", Mark::F3), ("F4", Mark::F4), ("F5", Mark::F5), ("F6", Mark::F6),
    ("T1", Mark::T1), ("T2", Mark::T2), ("T3", Mark::T3), ("T4", Mark::T4), ("T5", Mark::T5), ("T6", Mark::T6),
    ("C1", Mark::C1), ("C2", Mark::C2), ("C3", Mark::C3), ("C4", Mark::C4), ("C5", Mark::C5), ("C6", Mark::C6),
    ("Rescue", Mark::Rescue), ("Equipment", Mark::Equipment), ("Movement", Mark::Movement),
    ("E1", Mark::E1), ("E2", Mark::E2), ("E3", Mark::E3), ("E5", Mark::E5), ("E6", Mark::E6),
    ("B1", Mark::B1), ("B2", Mark::B2), ("B3", Mark::B3), ("B4", Mark::B4), ("B5", Mark::B5), ("B6", Mark::B6),
    ("B7", Mark::B7), ("B8", Mark::B8),
];

const LIMBS: [&str; 4] = ["left arm", "right arm", "left leg", "right leg"];

/// The most a Starfarer's marks move how a gun handles, and what stamina costs and comes back at, in hundredths.
const HANDLING: f64 = 30.;
const STAMINA: f64 = 25.;

/// How far anybody else on their feet is: the nearest squadmate standing, and the nearest standing or not.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Company {
    pub nearest: f64,
    pub anybody: f64,
}

impl Company {
    fn near(self) -> bool {
        self.nearest <= 8.
    }

    fn apart(self) -> bool {
        self.nearest > 12.
    }
}

/// Older manifests omit the slot and keep their standard issue.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
enum Utility {
    #[default]
    Medpatch,
    RepairTool,
    Device(crate::utilities::Issue),
    Empty,
}

/// Field assignment of a visiting commander's soldier. A player's own crew keeps its usual orders.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Role {
    Medic,
    Scout,
    Engineer,
    Gunner,
}

/// A Starfarer as they go down. `Default` is one with nothing to them, which is how practice plays.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Soldier {
    marks: u64,
    pub(crate) role: Option<Role>,
    pub(crate) tactics: Option<Tactics>,
    /// Whether the limb an injury left its mark on is an arm: for `B2` and `B7`, which arms and legs feel apart.
    arm: [Option<bool>; 2],
    bionic_arm: bool,
    /// A second issued weapon belongs to the soldier, including on a Last Stand handover.
    pub(crate) secondary: Option<crate::armory::Loadout>,
    /// Max HP and stamina from the room's two equipped pieces at launch. No appearance data.
    protection: [i8; 2],
    /// Only the pattern, grade and + follow this soldier. A missing legacy slot means Honorblade.
    pub(crate) melee: crate::blade::Melee,
    pub(crate) melee_tier: u32,
    pub(crate) melee_plus: u32,
    utility: Utility,
    /// What their throwing slot holds where it is not frags, and the grade of it they brought when they were hired.
    throws: Option<(GrenadeKind, Option<u32>)>,
}

/// The page's own `roll(...)` (`shared/crew/recruitIdentity.ts`), before it divides by 2³².
fn roll(key: &str) -> u32 {
    let mut hash = 2_166_136_261_u32;
    for byte in key.bytes() {
        hash = (hash ^ u32::from(byte)).wrapping_mul(16_777_619);
    }
    hash = (hash ^ (hash >> 16)).wrapping_mul(0x7feb_352d);
    hash = (hash ^ (hash >> 15)).wrapping_mul(0x846c_a68b);
    hash ^ (hash >> 16)
}

fn hundredths(points: f64, most: f64) -> f64 {
    (100. + clamp(points, -most, most)) / 100.
}

impl Soldier {
    /// The blade as the page draws and names it. A Common or new one says no grade or +.
    pub(crate) fn write_blade(&self, out: &mut Writer<'_>) {
        if let Some(role) = self.role {
            out.unseen(|out| {
                out.whole("role", role as u32);
                if let Some(tactics) = self.tactics {
                    tactics.write(out);
                }
            });
        }
        out.text("melee", self.melee.name());
        for (key, value) in [("meleeTier", self.melee_tier), ("meleePlus", self.melee_plus)] {
            if value != 0 {
                out.whole(key, value);
            }
        }
    }

    fn with(mut self, mark: Mark) -> Self {
        self.marks |= 1 << mark as u32;
        self
    }

    pub(crate) const fn has(self, mark: Mark) -> bool {
        self.marks & 1 << mark as u32 != 0
    }

    /// `points` where they have `mark`, else none.
    fn worth(self, mark: Mark, points: f64) -> f64 {
        if self.has(mark) { points } else { 0. }
    }

    fn named(self, name: &str) -> Self {
        MARKS.iter().find(|(key, _)| *key == name).map_or(self, |&(_, mark)| self.with(mark))
    }

    /// The Starfarer a crew's file describes, as `fieldSources.ts` has it (`FieldRecord`); nothing for anything else.
    #[must_use]
    pub fn read(raw: &Value) -> Option<Self> {
        let list = |key: &str| match raw.get(key) {
            Some(Value::Array(items)) => Some(items.as_slice()),
            _ => None,
        };
        let role = match raw.get("role").and_then(Value::text) {
            Some("Medic") => Some(Role::Medic),
            Some("Scout") => Some(Role::Scout),
            Some("Engineer") => Some(Role::Engineer),
            Some("Gunner") => Some(Role::Gunner),
            _ => None,
        };
        let tactics = role.and_then(|_| Tactics::read(raw.get("tactics")?));
        let mut soldier = Self { role, tactics, ..Self::default() };
        // Each source only grants its own kind of mark, matching the roster's fieldSources.
        for (kind, prefix) in [("handling", 'H'), ("skill", 'F'), ("habit", 'T'), ("conditioning", 'C')] {
            let id = raw.get(kind)?.text()?;
            if id.starts_with(prefix) {
                soldier = soldier.named(id);
            }
        }
        if let Some(worn) = raw.get("protection") {
            // Caps for the combined Isotope +10 pieces (shared/crew/protection.ts).
            let points = |name, low: i8, high: i8| {
                let value = worn.get(name)?.number()?;
                let n = value as i8;
                (f64::from(n) == value && (low..=high).contains(&n)).then_some(n)
            };
            soldier.protection = [points("hp", -3, 50)?, points("stamina", -12, 43)?];
        }
        if let Some(id) = raw.get("melee") {
            soldier.melee = crate::blade::Melee::read(id.text()?)?;
        }
        for (key, most, value) in
            [("meleeTier", 4, &mut soldier.melee_tier), ("meleePlus", 10, &mut soldier.melee_plus)]
        {
            if raw.get(key).is_some() {
                raw.get("melee")?;
                *value = crate::events::whole(raw.get(key), most)?;
            }
        }
        if let Some(kit) = raw.get("secondary") {
            if !soldier.has(Mark::H7) {
                return None;
            }
            soldier.secondary = Some(crate::armory::Loadout::parse(kit)?);
        }
        for drill in list("drills")? {
            let name = drill.text()?;
            if matches!(name, "Rescue" | "Equipment" | "Movement") {
                soldier = soldier.named(name);
            }
        }
        let mut bionics = 0_u32;
        for limb in list("bionics")? {
            bionics |= 1 << LIMBS.iter().position(|name| Some(*name) == limb.text())?;
        }
        soldier.bionic_arm = bionics & 0b11 != 0;
        soldier.utility = match raw.get("utility").and_then(Value::text) {
            Some("repairTool") => Utility::RepairTool,
            Some("none") => Utility::Empty,
            _ => crate::utilities::Issue::read(raw)?.map_or(Utility::Medpatch, Utility::Device),
        };
        let thrown = raw.get("throwable").and_then(Value::text);
        let kind = [GrenadeKind::Inferno, GrenadeKind::Vortex].into_iter().find(|kind| thrown == Some(kind.name()));
        soldier.throws = kind.map(|kind| (kind, raw.get("brought").and_then(crate::haul::grade)));
        for effect in list("effects")? {
            if effect.get("remaining")?.number()? <= 0. {
                continue;
            }
            let id = effect.get("id")?.text()?;
            if !matches!(id.as_bytes(), [b'B' | b'E', b'1'..=b'8']) {
                continue;
            }
            soldier = soldier.named(id);
            // The one limb it came with. A second fitting neither doubles it nor takes it over.
            let own = effect.get("limb").and_then(Value::text);
            let limb = match own {
                Some(own) => LIMBS.iter().position(|name| *name == own).filter(|&limb| bionics & 1 << limb != 0),
                None if bionics.is_power_of_two() => Some(bionics.trailing_zeros() as usize),
                None => None,
            };
            if let Some(place) = ["B2", "B7"].iter().position(|name| *name == id) {
                soldier.arm[place] = limb.map(|limb| limb < 2);
            }
        }
        Some(soldier)
    }

    /// The opening's own recruit, whose traits the page's `openingRecruit` draws from the same `seed`.
    fn opening(seed: u32) -> Self {
        let part = |rest: &str| -> String { format!(r#"["[\"The Hollow Orbit\",{seed}]",{rest}]"#) };
        let among = |rest: &str, count: u64| ((u64::from(roll(&part(rest))) * count) >> 32) as usize;
        let mut kinds = ["H", "F", "T", "C"].map(|kind| (roll(&part(&format!(r#""trait","{kind}""#))), kind));
        kinds.sort_by_key(|&(drawn, _)| drawn);
        let held = 1 + among(r#""traits""#, 4);
        kinds[..held].iter().fold(Self::default(), |soldier, (_, kind)| {
            soldier.named(&format!("{kind}{}", 1 + among(&format!(r#""{kind}""#), 6)))
        })
    }

    /// Who this file goes down as. A practice deploys nobody in particular.
    pub(crate) fn of(profile: &Profile) -> Self {
        let served = profile.intro.as_ref().filter(|_| !profile.practice && !profile.drill);
        served.map_or_else(Self::default, |intro| Self::opening(intro.seed))
    }

    pub(crate) const fn bionic_arm(self) -> bool {
        self.bionic_arm
    }

    pub(crate) const fn mends(self) -> bool {
        matches!(self.utility, Utility::RepairTool)
    }

    pub(crate) const fn medkit(self) -> bool {
        matches!(self.utility, Utility::Medpatch)
    }

    pub(crate) const fn empty_utility(self) -> bool {
        matches!(self.utility, Utility::Empty)
    }

    /// A device and its remaining stock belong to this soldier, including after a handover.
    pub(crate) const fn issue(self) -> Option<crate::utilities::Issue> {
        match self.utility {
            Utility::Device(issue) => Some(issue),
            _ => None,
        }
    }

    pub(crate) fn update_issue(&mut self, issue: crate::utilities::Issue) {
        self.utility = Utility::Device(issue);
    }

    pub(crate) const fn throws(self) -> Option<(GrenadeKind, Option<u32>)> {
        self.throws
    }

    pub(crate) fn max_hp(self) -> f64 {
        100. + f64::from(self.protection[0]) + self.worth(Mark::C1, 10.) - self.worth(Mark::C2, 5.)
    }

    pub(crate) fn max_stamina(self) -> f64 {
        let less = self.worth(Mark::C1, 5.) + self.worth(Mark::C3, 5.) + self.worth(Mark::C5, 5.);
        100. + f64::from(self.protection[1]) + self.worth(Mark::C2, 15.) - less
    }

    /// What a cartridge gives back.
    pub(crate) fn cartridge(self) -> f64 {
        40. + self.worth(Mark::C5, 10.)
    }

    /// What a second's sprint costs, `laden` with a support weapon or a pack.
    pub(crate) fn sprint_cost(self, laden: bool) -> f64 {
        let [adapted, guarded] = self.arm;
        let leg = |mark, limb: Option<bool>, points| if limb == Some(false) { self.worth(mark, points) } else { 0. };
        let light = if laden { 0. } else { self.worth(Mark::T5, -8.) };
        let points = self.worth(Mark::C4, -10.)
            + light
            + self.worth(Mark::E3, 6.)
            + self.worth(Mark::B8, 10.)
            + leg(Mark::B2, adapted, -6.)
            + leg(Mark::B7, guarded, 8.);
        13. * hundredths(points, STAMINA)
    }

    /// What a second without a sprint gives back.
    pub(crate) fn stamina_regen(self, company: Company) -> f64 {
        let mut points = self.worth(Mark::C3, 15.) - self.worth(Mark::C4, 5.);
        if company.near() {
            points += self.worth(Mark::T1, 10.) + self.worth(Mark::B6, 10.);
        }
        if company.apart() {
            points += self.worth(Mark::T2, 8.) + self.worth(Mark::B5, 10.);
        }
        if company.nearest == f64::INFINITY {
            points += self.worth(Mark::E6, 10.);
        }
        12. * hundredths(points, STAMINA)
    }

    /// How wide a shot goes, aimed or from the hip; `still` for the whole of the last second.
    pub(crate) fn spread(self, aimed: bool, still: bool) -> f64 {
        let points = if aimed {
            let steadied = if still { self.worth(Mark::B3, -8.) } else { 0. };
            self.worth(Mark::H2, -25.) + self.worth(Mark::H4, 10.) + steadied
        } else {
            self.worth(Mark::H3, 25.) + self.worth(Mark::H4, -15.)
        };
        hundredths(points, HANDLING)
    }

    /// How much recoil a shot adds.
    pub(crate) fn recoil(self) -> f64 {
        hundredths(self.worth(Mark::H1, -5.) + self.worth(Mark::H5, -15.) + self.worth(Mark::H6, 10.), HANDLING)
    }

    /// How fast a reload or a vent goes.
    pub(crate) fn reload_speed(self) -> f64 {
        hundredths(self.worth(Mark::H2, -10.) + self.worth(Mark::H3, 15.), HANDLING)
    }

    /// How long the sights take to come up, `checked` once the corners are.
    pub(crate) fn aim_time(self, checked: bool) -> f64 {
        let corner = if checked { self.worth(Mark::T4, -10.) } else { 0. };
        hundredths(self.worth(Mark::H5, 10.) + corner, HANDLING)
    }

    /// How long a gun takes to be ready after a sprint, and after a change of weapon.
    pub(crate) fn sprint_ready(self, company: Company) -> f64 {
        let [adapted, guarded] = self.arm;
        let arm = |mark, limb: Option<bool>, points| if limb == Some(true) { self.worth(mark, points) } else { 0. };
        let doubt = if company.anybody > 12. { self.worth(Mark::E2, 8.) } else { 0. };
        let points = self.worth(Mark::H6, -15.)
            + doubt
            + self.worth(Mark::B4, -10.)
            + arm(Mark::B2, adapted, -6.)
            + arm(Mark::B7, guarded, 8.);
        hundredths(points, HANDLING)
    }

    pub(crate) fn switch_ready(self) -> f64 {
        hundredths(self.worth(Mark::H6, -15.), HANDLING)
    }

    /// The same after seeing to a squadmate, `first` of the deployment.
    pub(crate) fn aid_ready(self, first: bool) -> f64 {
        if first { self.share(Mark::E5, 0.88) } else { 1. }
    }

    /// The share of a passenger's weight they feel, and of the time each of these takes anybody else.
    pub(crate) fn carry_penalty(self) -> f64 {
        self.share(Mark::F2, 0.75) * self.share(Mark::E1, 0.8) * self.share(Mark::B1, 0.8)
    }

    pub(crate) fn mantle_time(self) -> f64 {
        self.share(Mark::F3, 0.88)
    }

    pub(crate) fn throw_time(self) -> f64 {
        self.share(Mark::F4, 0.88)
    }

    pub(crate) fn repair_time(self) -> f64 {
        self.share(Mark::F6, 0.88)
    }

    pub(crate) fn utility_time(self) -> f64 {
        self.share(Mark::Equipment, 0.9)
    }

    pub(crate) fn landing_time(self) -> f64 {
        self.share(Mark::Movement, 0.9)
    }

    pub(crate) fn revive_time(self) -> f64 {
        self.share(Mark::F1, 0.9)
    }

    pub(crate) fn lift_time(self) -> f64 {
        self.share(Mark::Rescue, 0.9)
    }

    /// How fast they go through a container.
    pub(crate) fn search_speed(self) -> f64 {
        hundredths(self.worth(Mark::F5, 15.), HANDLING)
    }

    /// How near an enemy must be to hear them, against anybody else, as they walk in a crouch.
    pub(crate) fn heard(self) -> f64 {
        self.share(Mark::T3, 0.85) * self.share(Mark::E3, 0.9)
    }

    fn share(self, mark: Mark, share: f64) -> f64 {
        if self.has(mark) { share } else { 1. }
    }
}

#[cfg(test)]
#[path = "soldier_tests.rs"]
mod tests;
