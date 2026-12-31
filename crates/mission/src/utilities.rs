//! Field actions for a room to apply to the controlled soldier. The room owns selection, contact and
//! cancellation. A consumable is checked again when it leaves the screen, even if it was available at draw.

use crate::Run;
use crate::json::{Value, Writer};
use crate::maths::min;
use crate::parts::{Action, Grenade, GrenadeKind};
use crate::tick::DT;
use crate::vehicle::condition::Condition;

mod drone;
pub(crate) use drone::Drone;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Device {
    Ammo,
    Med,
    Support,
}

impl Device {
    const fn name(self) -> &'static str {
        match self {
            Self::Ammo => "ammoCrate",
            Self::Med => "medDrone",
            Self::Support => "supportDrone",
        }
    }
}

/// The room's manifest determines the issue. Stock belongs to the body until extraction.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Issue {
    kind: Device,
    grade: u32,
    stock: u32,
}

impl Issue {
    pub(crate) fn read(raw: &Value) -> Option<Option<Self>> {
        let kind = match raw.get("utility").and_then(Value::text) {
            Some("ammoCrate") => Device::Ammo,
            Some("medDrone") => Device::Med,
            Some("supportDrone") => Device::Support,
            _ => return Some(None),
        };
        let grade = match raw.get("utilityTier") {
            None => 0,
            Some(value) => crate::haul::grade(value)?,
        };
        let stock = if kind == Device::Ammo { 1 + grade } else { 1 };
        Some(Some(Self { kind, grade, stock }))
    }

    pub(crate) fn write_stock(self, out: &mut Writer<'_>) {
        out.text("device", self.kind.name());
        out.whole("grade", self.grade);
        out.whole("stock", self.stock);
    }

    pub(crate) const fn name(self) -> &'static str {
        self.kind.name()
    }
}

/// All consumables clear the view half a second into use.
pub const USE_TICKS: u32 = rules::TICK_HZ / 2;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Medpatch {
    Common,
    Uncommon,
    Rare,
}

impl Medpatch {
    const GRADES: [Self; 3] = [Self::Common, Self::Uncommon, Self::Rare];

    /// The share of maximum HP it restores.
    const fn share(self) -> f64 {
        match self {
            Self::Common => 0.25,
            Self::Uncommon => 0.50,
            Self::Rare => 0.75,
        }
    }
}

/// The carry film: the enter clip, then the use clip, committing `USE_TICKS` into the use.
const RAISE: f64 = 0.54;
const USED: f64 = 0.60;
/// The page's healing film lasts this long after a heal.
const FILM: f64 = 0.68;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PatchUse {
    /// None for a device. The room reads the device from the equipped soldier at contact.
    patch: Option<Medpatch>,
    since: f64,
    committed: bool,
}

impl PatchUse {
    /// The seconds of its clips it is through at `t`, which one who drilled with it goes through sooner.
    pub(crate) fn age(self, soldier: crate::soldier::Soldier, t: f64) -> f64 {
        (t - self.since) / soldier.utility_time()
    }
}

impl Run {
    pub(crate) fn utility_ready(&self) -> bool {
        self.stage.play
            && !self.stage.aboard
            && !self.paused
            && !self.dead
            && self.player.hp > 0.
            && self.gunner.is_none()
            && !self.fallen()
            && !self.rescuing()
            && !self.player.motion.climbing()
            && !self.blade.moving()
            && !matches!(self.action, Action::Throw | Action::Frag | Action::Orbitals)
    }

    /// Only the controlled soldier's own unlocked pack can extend the field supplies.
    fn spares(&self, kind: &str) -> [u32; 3] {
        let Some(operation) = self.operation.as_deref() else { return [0; 3] };
        let Some(pad) = self.pack_pad() else { return [0; 3] };
        operation.finds().spares(pad, kind)
    }

    pub(crate) fn consume_spare(&mut self, kind: &str, grade: Option<u32>) -> Option<u32> {
        let pad = self.pack_pad()?;
        self.operation.as_deref_mut()?.finds_mut().consume(self.seat, pad, kind, grade)
    }

    /// What is left to throw, whatever kind each is.
    pub(crate) fn frag_count(&self) -> u32 {
        self.frags + GrenadeKind::ALL.iter().flat_map(|kind| self.spares(kind.name())).sum::<u32>()
    }

    /// What the soldier's throwing slot is issued with: the better of what their commander bought of its kind and what
    /// they brought along, and frags where neither is so.
    pub(crate) fn issued_grenade(&self) -> Grenade {
        self.soldier
            .throws()
            .and_then(|(kind, brought)| {
                let grade = brought.max(self.profile.supplies.grade(kind))?;
                Some(Grenade { kind, grade })
            })
            .unwrap_or_default()
    }

    /// The next to be thrown: those issued, then the pack's unlocked ones, of the same kind first and the lowest grade.
    fn next_grenade(&self) -> Grenade {
        let issued = self.issued_grenade();
        if self.frags > 0 {
            return issued;
        }
        let packed = |kind: GrenadeKind| {
            let grade = self.spares(kind.name()).iter().position(|&count| count > 0)?;
            Some(Grenade { kind, grade: grade as u32 })
        };
        core::iter::once(issued.kind).chain(GrenadeKind::ALL).find_map(packed).unwrap_or(issued)
    }

    /// Spends the next one. A drill never runs out.
    pub(crate) fn take_grenade(&mut self) -> Option<Grenade> {
        let next = self.next_grenade();
        if self.frags > 0 {
            self.frags -= u32::from(!self.profile.drill);
        } else if !self.profile.drill {
            self.consume_spare(next.kind.name(), Some(next.grade))?;
        }
        Some(next)
    }

    /// Which one the hand holds or would draw. A Common Frag retains its original representation.
    pub(crate) fn write_grenade(&self, out: &mut Writer<'_>) {
        let held = match &self.frag {
            Some(flying) if self.action == Action::Frag => flying.grenade,
            _ => self.next_grenade(),
        };
        if held != Grenade::default() {
            out.open("grenade", "{");
            out.text("kind", held.kind.name());
            out.whole("grade", held.grade);
            out.close("}");
        }
    }

    fn spare_patches(&self) -> [u32; 3] {
        if self.soldier.medkit() { self.spares("medkit") } else { [0; 3] }
    }

    /// Issued patches go first. The pack's next usable grade is checked again on contact.
    fn packed_patch(&self, grade: Medpatch) -> bool {
        self.utility_ready()
            && self.wounded()
            && !self.steel()
            && self.profile.haul.field.medkit.iter().all(|&count| count == 0)
            && self.spare_patches()[grade as usize] > 0
    }

    fn patch_bin(&self, grade: Medpatch) -> Option<usize> {
        if self.soldier.empty_utility()
            || self.soldier.issue().is_some()
            || !self.utility_ready()
            || !self.wounded()
            || self.steel()
        {
            return None;
        }
        // Older saves show the last three bins together. Spend from one actual bin, preserving the rest.
        let bins = match grade {
            Medpatch::Common => 0..1,
            Medpatch::Uncommon => 1..2,
            Medpatch::Rare => 2..self.profile.haul.field.medkit.len(),
        };
        bins.into_iter().find(|&bin| self.profile.haul.field.medkit[bin] > 0)
    }

    /// Whether the arm takes one, and there is one to take, is the deployed soldier's, whatever a menu has chosen.
    #[must_use]
    pub fn can_use_medpatch(&self, grade: Medpatch) -> bool {
        self.patch_bin(grade).is_some() || self.packed_patch(grade)
    }

    /// A confirmed use writes the same recovery clock and rounded readout as a medical cartridge.
    #[must_use]
    pub fn use_medpatch(&mut self, grade: Medpatch) -> bool {
        if let Some(bin) = self.patch_bin(grade) {
            self.profile.haul.field.medkit[bin] -= 1;
        } else if !self.packed_patch(grade) || self.consume_spare("medkit", Some(grade as u32)).is_none() {
            return false;
        }
        self.restore(self.soldier.max_hp() * grade.share());
        self.save();
        true
    }

    /// The smallest carried patch that fills the missing HP, else the largest one carried.
    fn next_patch(&self) -> Option<Medpatch> {
        let full = self.soldier.max_hp();
        let mut largest = None;
        for grade in Medpatch::GRADES.into_iter().filter(|&grade| self.can_use_medpatch(grade)) {
            largest = Some(grade);
            if full * grade.share() >= full - self.player.hp {
                break;
            }
        }
        largest
    }

    /// The same key and carry clock for every issued item. Raising an item never spends it.
    pub(crate) fn use_slot(&mut self) {
        // A reload holds both hands, as the patch does.
        if self.patch.is_some() || matches!(self.action, Action::Reload | Action::Fill) {
            return;
        }
        if self.tool.is_some() && !self.patch_first() {
            return self.switch_tool();
        }
        let patch = if let Some(issue) = self.soldier.issue() {
            if !self.utility_ready() || issue.stock == 0 {
                return;
            }
            if issue.kind == Device::Ammo && !self.can_use_ammo_crate(issue.stock) {
                self.advise("Ammo full.");
                return;
            }
            self.sound("utility.unclip");
            None
        } else {
            let Some(grade) = self.next_patch() else { return };
            Some(grade)
        };
        self.cancel_burst();
        self.patch = Some(PatchUse { patch, since: self.t, committed: false });
    }

    /// Recheck at the last visible frame. In particular a resupply may have arrived during the use.
    fn commit_utility(&mut self, patch: Option<Medpatch>) -> bool {
        if let Some(grade) = patch {
            return self.use_medpatch(grade);
        }
        let Some(mut issue) = self.soldier.issue().filter(|item| item.stock > 0) else { return false };
        match issue.kind {
            Device::Ammo => {
                if !self.use_ammo_crate(&mut issue.stock) {
                    return false;
                }
                self.sound("utility.supply");
            }
            Device::Med | Device::Support => {
                if self.drone.is_some() {
                    return false;
                }
                self.drone = Some(Drone::launch(self, issue));
                self.sound("utility.ready");
                issue.stock -= 1;
            }
        }
        self.soldier.update_issue(issue);
        true
    }

    /// A consumable that loses either hand before contact goes back into the slot unspent.
    pub(crate) fn advance_patch(&mut self) {
        let Some(patch) = self.patch else { return };
        if !self.utility_ready() {
            self.patch = None;
            return;
        }
        let age = patch.age(self.soldier, self.t);
        if !patch.committed && age >= RAISE + f64::from(USE_TICKS) * DT {
            if !self.commit_utility(patch.patch) {
                self.patch = None;
                return;
            }
            self.patch = Some(PatchUse { committed: true, ..patch });
            if patch.patch.is_some() || self.soldier.issue().is_some_and(|issue| issue.kind == Device::Ammo) {
                self.patched = self.t;
            }
        }
        if age >= RAISE + USED {
            self.patch = None;
        }
    }

    /// The controlled soldier's slot, as the page's field HUD reads it, and the heal it confirmed.
    pub(crate) fn write_utility(&self, out: &mut Writer<'_>) {
        if self.soldier.empty_utility() {
            out.flag("utilityEmpty", true);
            return;
        }
        let taken = self.write_tool(out);
        let bins = &self.profile.haul.field.medkit;
        let spares = self.spare_patches();
        let stock = bins.iter().chain(&spares).sum::<u32>();
        if let Some(drone) = self.drone {
            drone.write(out, self.t);
        }
        let issue = self.soldier.issue();
        if !taken && (issue.is_some() || stock > 0 || self.patch.is_some()) {
            out.open("utility", "{");
            out.flag("held", self.patch.is_some());
            out.whole("stock", issue.map_or(stock, |item| item.stock));
            out.open("item", "{");
            out.text("kind", issue.map_or("medkit", |item| item.kind.name()));
            // At rest, the patch the press would raise; at full health, the lowest carried.
            let lowest = bins
                .iter()
                .position(|&count| count > 0)
                .or_else(|| spares.iter().position(|&count| count > 0))
                .unwrap_or(0)
                .min(2);
            let next = self.patch.and_then(|patch| patch.patch).or_else(|| self.next_patch());
            let grade = next.map_or(lowest, |grade| grade as usize);
            out.whole("grade", issue.map_or_else(|| u32::try_from(grade).unwrap_or(0), |item| item.grade));
            let (phase, ms) = match self.patch {
                Some(patch) => match patch.age(self.soldier, self.t) {
                    age if age < RAISE => ("enter", age),
                    age => ("use", age - RAISE),
                },
                None => ("idle", 0.),
            };
            out.text("phase", phase);
            out.number("ms", ms * 1000.);
            out.close("}");
            out.close("}");
        }
        if self.t - self.patched < FILM {
            out.open("utilityConfirmation", "{");
            out.text("kind", issue.map_or("medkit", |item| item.kind.name()));
            out.number("at", self.patched);
            out.close("}");
        }
    }
}

/// A held tool in reach of the named machine. The caller borrows condition from that machine for one tick.
#[derive(Debug)]
pub struct Contact<'a, Id> {
    pub target: Id,
    pub hp: &'a mut f64,
    pub max_hp: f64,
}

/// Only continuous contact with the same machine counts towards engagement.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RepairTool<Id> {
    target: Option<Id>,
    ticks: u32,
}

impl<Id> Default for RepairTool<Id> {
    fn default() -> Self {
        Self { target: None, ticks: 0 }
    }
}

impl<Id: Copy + Eq> RepairTool<Id> {
    #[must_use]
    pub const fn ticks(&self) -> u32 {
        self.ticks
    }

    /// Pass no contact on release, loss of reach or an ineligible target. Balance belongs to the equipped
    /// tool. Return true only for ticks that actually restored condition.
    #[must_use]
    pub fn tick(&mut self, actor: &Run, contact: Option<Contact<'_, Id>>, brace_ticks: u32, per_second: f64) -> bool {
        self.work(contact.filter(|_| actor.utility_ready()), None, brace_ticks, per_second, DT)
    }

    /// Hull and drivetrain share one engagement. The room supplies both from the same eligible vehicle.
    pub(crate) fn work(
        &mut self,
        contact: Option<Contact<'_, Id>>,
        mut wear: Option<&mut Condition>,
        brace_ticks: u32,
        per_second: f64,
        dt: f64,
    ) -> bool {
        let bent = wear.as_deref().is_some_and(Condition::needs_mending);
        let Some(Contact { target, hp, max_hp }) = contact.filter(|contact| {
            per_second.is_finite()
                && per_second > 0.
                && contact.max_hp.is_finite()
                && *contact.hp > 0.
                && (*contact.hp < contact.max_hp || (bent && *contact.hp == contact.max_hp))
        }) else {
            *self = Self::default();
            return false;
        };
        if self.target != Some(target) {
            self.target = Some(target);
            self.ticks = 0;
        }
        self.ticks = self.ticks.saturating_add(1);
        if self.ticks <= brace_ticks {
            return false;
        }
        let before = *hp;
        *hp = min(max_hp, before + per_second * dt);
        if let Some(gear) = wear.as_deref_mut() {
            gear.mend(dt);
        }
        if *hp == max_hp && !wear.is_some_and(|gear| gear.needs_mending()) {
            *self = Self::default();
        }
        *hp > before || bent
    }
}

#[cfg(test)]
#[path = "utilities_tests.rs"]
mod tests;
