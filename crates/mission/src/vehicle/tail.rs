//! The supplies on the tail of a Panther that came down without a turret: whoever stands behind it takes one at a time,
//! each worth a share of Field Supplies, until the rack is bare. Nothing in the field fills it again.

use super::Vehicle;
use super::arms::Arms;
use crate::json::Writer;
use crate::operation::Operation;
use crate::run::Run;

/// How far behind the hull, and past either side of it, the rack can be reached from.
const BEHIND: f64 = 1.7;
const ASIDE: f64 = 0.3;

impl Vehicle {
    /// Whether it has supplies on its tail and no turret, which leaves it lighter on its wheels.
    pub(crate) fn racked(&self) -> bool {
        self.arms() == Some(Arms::Rack)
    }

    fn behind(&self, x: f64, z: f64) -> bool {
        let ([half, _, long], [across, ahead]) = (self.frame.size(), self.local(x, z));
        across.abs() < half + ASIDE && (-long - BEHIND..-long * 0.8).contains(&ahead)
    }
}

impl Run {
    /// The rack the player stands at and has a use for.
    pub(crate) fn tail_near(&self) -> Option<&Vehicle> {
        if self.gunner.is_some() || self.fallen() || !self.brings() || !self.short_of_supplies() {
            return None;
        }
        let me = &self.player;
        self.vehicles.iter().find(|car| {
            let level = (me.motion.height - car.y).abs() < 1.8;
            !car.hostile && car.racked() && car.intact() && car.rounds()[0] > 0 && level && car.behind(me.x, me.z)
                && (car.stands_by() || matches!(self.operation.as_deref(), Some(Operation::Conquest(fight)) if car.fielded && fight.supply_stop(car)))
        })
    }

    /// Takes one of the supplies on the rack within reach.
    pub(crate) fn take_from_tail(&mut self) -> bool {
        let Some(id) = self.tail_near().map(|car| car.id) else { return false };
        let Some(car) = self.car(id) else { return false };
        car.turret.spent += 1;
        let (at, left) = ([car.x, car.z], car.rounds()[0]);
        // The same press, still held, does not open a door as well.
        self.hatch.spend();
        self.resupply(at[0], at[1]);
        if left == 0 {
            self.advise("The Panther's rack is empty.");
        }
        true
    }

    pub(crate) fn write_tail(&self, out: &mut Writer<'_>) {
        let Some(car) = self.tail_near() else { return };
        out.open("tail", "{");
        out.whole("id", car.id);
        out.whole("left", car.rounds()[0]);
        out.close("}");
    }
}
