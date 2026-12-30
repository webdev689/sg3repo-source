//! The Repair Tool in the field: whoever carries it takes it in the hand as they would a gun, and it mends the damaged
//! machine beside them for as long as the trigger is held. The page's hand, sparks and motor follow the clocks here.

use crate::events::{Command, Held};
use crate::json::Writer;
use crate::maths::{clamp, ease, max, unit};
use crate::operation::Operation;
use crate::parts::Action;
use crate::run::Run;
use crate::soldier::Soldier;
use crate::tick::DT;
use crate::utilities::{Contact, RepairTool};
use crate::vehicle::Vehicle;

/// From how near a hull it reaches, metres.
pub(crate) const REACH: f64 = 2.1;
/// Seconds the cutter spins up before it mends.
const BRACE: f64 = 0.35;
/// The share of a hull it mends in a second.
const RATE: f64 = 0.055;
/// Seconds it takes to come up into the hand, before it can run.
const RAISES: f64 = 0.3;

fn brace_ticks(soldier: Soldier) -> u32 {
    libm::round(BRACE * soldier.utility_time() / DT) as u32
}

/// The tool a soldier carries.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Carried {
    grade: u32,
    /// Since when it is in the hand, while it is.
    up: Option<f64>,
    tool: RepairTool<u32>,
    /// The machine it is held to, and whether it is running there.
    target: Option<u32>,
    working: bool,
    advance: f64,
    rest: f64,
    spin: f64,
    braced: f64,
}

impl Carried {
    pub(crate) fn new(grade: u32) -> Self {
        Self {
            grade,
            up: None,
            tool: RepairTool::default(),
            target: None,
            working: false,
            advance: 0.,
            rest: 1.,
            spin: 0.,
            braced: 0.,
        }
    }

    /// The hand holds it, in place of the gun.
    pub(crate) const fn raised(&self) -> bool {
        self.up.is_some()
    }

    /// Seconds of actual cutting on this hull. The motor can keep spinning across a change of target.
    pub(crate) fn contact(self, soldier: Soldier) -> Option<f64> {
        let ticks = self.tool.ticks();
        let brace = brace_ticks(soldier);
        (self.working && ticks > brace).then(|| f64::from(ticks - brace) * DT)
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
    fn bent(&self, car: &Vehicle) -> bool {
        let gear = car.roam.as_ref().or_else(|| match self.operation.as_deref() {
            Some(Operation::Conquest(fight)) => fight.crew_gear(car.id),
            _ => None,
        });
        gear.is_some_and(|gear| gear.condition.needs_mending())
    }

    /// The damaged machine the tool would mend from here: the nearest in reach.
    #[must_use]
    pub fn mendable(&self) -> Option<u32> {
        let me = self.player;
        self.tool?;
        if self.gunner.is_some() || self.stage.mounted {
            return None;
        }
        self.vehicles
            .iter()
            .filter(|car| {
                car.intact() && !car.hostile && car.gap(me.x, me.z) < REACH && (car.hp < car.full || self.bent(car))
            })
            .filter(|car| {
                let from = [me.x, me.y, me.z];
                let to = [car.x, car.y + 1., car.z];
                let ray = core::array::from_fn(|i| to[i] - from[i]);
                (me.motion.height - car.y).abs() < 1.8
                    && self.land.as_deref().is_none_or(|land| land.sees(&self.damage, from, to))
                    && self.barrier_hit(from, ray, 1.).is_none()
                    && self.first_hull(Some(car.id), from, ray, 1.).is_none()
            })
            .min_by(|a, b| a.gap(me.x, me.z).total_cmp(&b.gap(me.x, me.z)))
            .map(|car| car.id)
    }

    /// Whether the tool is in the hand, where a gun would be.
    pub(crate) fn tool_up(&self) -> bool {
        self.tool.is_some_and(|carried| carried.raised())
    }

    /// Whether a tool or a patch has the hands, so that no gun in them fires, aims or loads.
    pub(crate) fn handling(&self) -> bool {
        self.patch.is_some() || self.tool_up()
    }

    /// The tool into the hand in place of whatever is there, or back for the gun.
    pub(crate) fn switch_tool(&mut self) {
        if self.tool_up() {
            return self.lower_tool();
        }
        if !self.utility_ready() || self.burdened_hands() {
            return;
        }
        self.disarm();
        self.cancel_burst();
        self.blade = crate::blade::Blade::default();
        self.service.owed = false;
        self.aim = 0.;
        self.pose(Action::Idle);
        self.sound("equip");
        let now = self.t;
        if let Some(carried) = &mut self.tool {
            carried.up = Some(now);
        }
    }

    /// The gun comes back up in the tool's place.
    pub(crate) fn lower_tool(&mut self) {
        self.put_by();
        if self.gun.is_some() {
            self.pose(Action::Equip);
            self.sound("equip");
        }
    }

    /// The tool leaves the hand at once, for something else that takes both.
    pub(crate) fn put_by(&mut self) {
        let Some(carried) = &mut self.tool else { return };
        carried.up = None;
        carried.tool = RepairTool::default();
        carried.target = None;
        if core::mem::take(&mut carried.working) {
            carried.rest = 0.;
            self.sound("utility.stop");
        }
    }

    /// What a command that needs the gun does first while the tool is up. True where the tool was all it moved.
    pub(crate) fn tool_gives_way(&mut self, command: Command) -> bool {
        let gun = matches!(command, Command::Primary | Command::Secondary | Command::Reload | Command::Refill);
        if self.tool_up() && (gun || command == Command::Switch) {
            self.lower_tool();
            return !gun;
        }
        false
    }

    /// Whether somebody or something else fills the player's hands.
    fn burdened_hands(&self) -> bool {
        self.gunner.is_some() || self.stage.mounted || self.fallen() || self.kneels() || self.hauls() || self.laden()
    }

    /// A tick of the tool: in the hand, it mends the machine in reach while the trigger is held.
    pub(crate) fn mend(&mut self, held: &Held) {
        if self.tool_up() && self.burdened_hands() {
            self.put_by();
        }
        let Some(mut carried) = self.tool else { return };
        let ready = carried.up.is_some_and(|at| self.t - at >= RAISES - 1e-9);
        let free = held.fire && ready && self.patch.is_none();
        let target = if free && self.utility_ready() { self.mendable() } else { None };
        let brace = BRACE * self.soldier.utility_time();
        if let Some(car) = target.and_then(|id| self.vehicles.iter_mut().find(|car| car.id == id)) {
            let gear = car.roam.as_mut().or_else(|| match self.operation.as_deref_mut() {
                Some(Operation::Conquest(fight)) => fight.crew_gear_mut(car.id),
                _ => None,
            });
            let wear = gear.map(|gear| &mut gear.condition);
            let contact = Contact { target: car.id, hp: &mut car.hp, max_hp: car.full };
            let ticks = brace_ticks(self.soldier);
            carried.tool.work(Some(contact), wear, ticks, car.full * RATE, DT / self.soldier.repair_time());
        } else {
            carried.tool = RepairTool::default();
        }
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

    /// Whether the slot of one who has both, as in the opening's yard, hands over a patch before the tool: while the
    /// tool is put by, when badly hurt or with nothing here to mend.
    pub(crate) fn patch_first(&self) -> bool {
        let patches = self.profile.haul.field.medkit.iter().any(|&count| count > 0);
        let needed = self.badly_hurt(self.player.hp) && !self.steel();
        patches && !self.tool_up() && (needed || self.mendable().is_none())
    }

    /// The tool as the utility slot shows it, in the hand or put by. True when it wrote.
    pub(crate) fn write_tool(&self, out: &mut Writer<'_>) -> bool {
        let Some(carried) = self.tool else { return false };
        if self.patch.is_some() || self.patch_first() {
            return false;
        }
        out.open("utility", "{");
        out.flag("held", carried.raised());
        out.whole("stock", 1);
        out.open("item", "{");
        out.text("kind", "repairTool");
        out.whole("grade", carried.grade);
        // Only the room knows whether a wall or another storey blocks the nearest hull.
        match self.mendable() {
            Some(id) => out.whole("near", id),
            None => out.null("near"),
        }
        match carried.target.and_then(|id| self.vehicle(id)) {
            Some(car) => {
                out.open("target", "{");
                out.flag("mechanical", true);
                out.text("category", "vehicle");
                if self.bent(car) {
                    out.flag("bent", true);
                }
                out.number("hp", clamp(car.hp, 0., car.full));
                out.number("max", car.full);
                out.close("}");
            }
            None => out.null("target"),
        }
        out.flag("approved", carried.working);
        match carried.contact(self.soldier) {
            Some(seconds) => out.number("contact", seconds),
            None => out.null("contact"),
        }
        out.number("up", carried.up.map_or(0., |at| self.t - at));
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
