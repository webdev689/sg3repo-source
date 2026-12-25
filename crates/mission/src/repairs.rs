//! The Repair Tool in the field: whoever carries it holds Interact beside a damaged machine, and it mends while the
//! hold lasts. The page's hand, sparks and motor follow the clocks here.

use crate::events::Held;
use crate::json::Writer;
use crate::maths::{clamp, ease, max, unit};
use crate::parts::Action;
use crate::run::Run;
use crate::tick::DT;
use crate::utilities::{Contact, Mechanical, RepairTool};

/// From how near a hull it reaches, metres.
pub(crate) const REACH: f64 = 2.1;
/// Seconds the cutter spins up before it mends.
const BRACE: f64 = 0.35;
/// The share of a hull it mends in a second.
const RATE: f64 = 0.055;
/// Seconds it stays in the hand once the hold ends.
const LOWERS: f64 = 0.5;

/// The tool a soldier carries.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Carried {
    grade: u32,
    tool: RepairTool<u32>,
    /// The machine it is held to, and whether it is running there.
    target: Option<u32>,
    pub(crate) working: bool,
    advance: f64,
    rest: f64,
    spin: f64,
    braced: f64,
}

impl Carried {
    pub(crate) fn new(grade: u32) -> Self {
        Self {
            grade,
            tool: RepairTool::default(),
            target: None,
            working: false,
            advance: 0.,
            rest: 1.,
            spin: 0.,
            braced: 0.,
        }
    }

    /// The hand holds it: it is running, or was a moment ago.
    pub(crate) fn raised(&self) -> bool {
        self.working || self.rest < LOWERS
    }

    /// A tick of the hand, `brace` seconds of which it takes to spin up.
    fn turn(&mut self, working: bool, brace: f64) {
        if working {
            self.advance = if self.working { self.advance + DT } else { DT };
            self.rest = 0.;
            self.spin += DT * (0.35 + 2.17 * ease(self.advance / 0.33));
            self.braced = unit(self.braced + DT / brace);
        } else {
            self.rest = if self.working { DT } else { self.rest + DT };
            let left = max(0., 1. - self.rest / 0.36);
            self.spin += DT * 2.52 * left * left;
            self.advance = 0.;
            self.braced = unit(self.braced - DT / 0.3);
        }
        self.working = working;
    }
}

impl Run {
    /// The damaged machine the tool would mend from here: the nearest in reach.
    #[must_use]
    pub fn mendable(&self) -> Option<u32> {
        let me = self.player;
        self.tool?;
        self.vehicles
            .iter()
            .filter(|car| car.alive() && car.hp < car.frame.hull() && car.gap(me.x, me.z) < REACH)
            .min_by(|a, b| a.gap(me.x, me.z).total_cmp(&b.gap(me.x, me.z)))
            .map(|car| car.id)
    }

    /// A tick of the tool: it mends the machine in reach while Interact is held and nothing else has the hands.
    pub(crate) fn mend(&mut self, held: &Held) {
        let Some(mut carried) = self.tool else { return };
        let busy = held.fire || held.aim || matches!(self.action, Action::Reload | Action::Fill);
        let free = held.interact && !busy && self.patch.is_none();
        let target = if free && self.utility_ready() { self.mendable() } else { None };
        let mut cars = core::mem::take(&mut self.vehicles);
        let contact = target.and_then(|id| cars.iter_mut().find(|car| car.id == id)).map(|car| {
            let max_hp = car.frame.hull();
            Contact { target: Mechanical::Vehicle(car.id), hp: &mut car.hp, max_hp }
        });
        let full = contact.as_ref().map_or(0., |contact| contact.max_hp);
        let brace = BRACE * self.soldier.utility_time();
        let ticks = libm::round(brace / DT) as u32;
        let _ = carried.tool.tick(self, contact, ticks, full * RATE / self.soldier.repair_time());
        self.vehicles = cars;
        let was = carried.working;
        if target.is_some() {
            carried.target = target;
        }
        carried.turn(target.is_some(), brace);
        if was != carried.working {
            self.sound(if was { "utility.stop" } else { "utility.start" });
        }
        if carried.working {
            self.sprint = false;
        }
        self.tool = Some(carried);
    }

    /// The tool as the utility slot shows it, in the hand or put by. A patch that would heal goes before one put by.
    /// True when it wrote.
    pub(crate) fn write_tool(&self, out: &mut Writer<'_>) -> bool {
        let Some(carried) = self.tool else { return false };
        let heals = self.wounded() && !self.steel() && self.profile.haul.field.medkit.iter().any(|&count| count > 0);
        if !carried.raised() && (heals || self.patch.is_some()) {
            return false;
        }
        out.open("utility", "{");
        out.flag("held", carried.raised());
        out.whole("stock", 1);
        out.open("item", "{");
        out.text("kind", "repairTool");
        out.whole("grade", carried.grade);
        match carried.target.and_then(|id| self.vehicle(id)) {
            Some(car) => {
                out.open("target", "{");
                out.flag("mechanical", true);
                out.text("category", "vehicle");
                out.number("hp", clamp(car.hp, 0., car.frame.hull()));
                out.number("max", car.frame.hull());
                out.close("}");
            }
            None => out.null("target"),
        }
        out.flag("approved", carried.working);
        for (key, value) in
            [("advance", carried.advance), ("rest", carried.rest), ("spin", carried.spin), ("braced", carried.braced)]
        {
            out.number(key, value);
        }
        out.close("}");
        out.close("}");
        true
    }
}

#[cfg(test)]
#[path = "repairs_tests.rs"]
mod tests;
