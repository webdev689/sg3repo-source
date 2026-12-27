//! A commander's time to turn back is counted by the room. A seat change, an open map or
//! a different camera never buys more time. The mission polygon also guides the return.
use super::Land;
use super::way::Patch;
use crate::json::Writer;
use crate::run::Run;
use crate::squad::{Cause, Squad};
use crate::traversal::{Motion, RADIUS};

/// Ten seconds of continuous absence, including the tick that crosses the line.
const LIMIT: u32 = 10 * rules::TICK_HZ;

impl Land {
    /// Aim a couple of steps inside the nearest edge. At a corner clear both sides.
    fn back_inside(&self, x: f64, z: f64) -> Option<[f64; 2]> {
        let ([dx, dz], over) = self.past(x, z)?;
        let (mut x, mut z) = (x + dx * (over + 2.), z + dz * (over + 2.));
        for _ in 0..self.sides.len() {
            let Some(([dx, dz], over)) = self.past(x, z) else { return Some([x, z]) };
            x += dx * (over + 2.);
            z += dz * (over + 2.);
        }
        None
    }

    /// Cross the nearest edge on open ground. Around obstacles use the field's existing
    /// route toward the landing or hold point, with the clearance a soldier needs.
    pub(crate) fn return_target(&self, at: [f64; 2]) -> Option<[f64; 2]> {
        self.guide_inside(at, None)
    }

    fn guide_inside(&self, at: [f64; 2], crossing: Option<[f64; 2]>) -> Option<[f64; 2]> {
        let direct = self.back_inside(at[0], at[1])?;
        if self.straight(at, direct, RADIUS) {
            return Some(direct);
        }
        // A boost or dismount can put someone on a ledge outside the walking network.
        // Retain the last actual crossing even when no way connects to it from here.
        if self.charted()
            && let Some(next) = self.along_way(&self.way, at, RADIUS)
        {
            return Some(next);
        }
        crossing.or(Some(direct))
    }
}

impl Run {
    /// Every rider crosses with the hull, regardless of the seat's offset or who played their turn first.
    fn field_position(&self) -> [f64; 2] {
        let car = self.rides_in().and_then(|id| self.vehicle(id));
        car.map_or([self.player.x, self.player.z], |car| [car.x, car.z])
    }

    pub(crate) fn check_perimeter(&mut self) {
        let Some(land) = &self.land else { return };
        let [x, z] = self.field_position();
        if self.dead || self.fallen() || self.player.hp <= 0. {
            self.service.beyond = 0;
            self.service.crossing = None;
            return;
        }
        let Some([tx, tz]) = land.guide_inside([x, z], self.service.crossing) else {
            self.service.beyond = 0;
            self.service.crossing = Some([x, z]);
            return;
        };
        self.service.return_bearing = libm::atan2(tx - x, z - tz);
        self.service.beyond += 1;
        if self.service.beyond == LIMIT {
            // The soldier goes down even in story mode. A vehicle's armour cannot absorb this.
            self.leave_gun();
            let lost = core::mem::replace(&mut self.player.hp, 0.);
            self.record_loss(lost, Cause::Boundary);
        }
    }

    pub(crate) fn write_perimeter(&self, out: &mut Writer<'_>) {
        let ticks = self.service.beyond;
        if ticks == 0 || self.dead || self.stage.stand_down || self.player.hp <= 0. {
            return;
        }
        out.open("returnToArea", "{");
        out.number("left", f64::from(LIMIT - ticks) * rules::TICK_SECONDS);
        out.number("span", f64::from(LIMIT) * rules::TICK_SECONDS);
        out.number("bearing", self.service.return_bearing);
        out.close("}");
    }

    /// Do not strand a casualty or the mission's cell over the line. Find reachable, unoccupied
    /// ground near the crossing, widening the search only if water, rocks or hulls cover it.
    pub(crate) fn inside_position(&self) -> Option<[f64; 2]> {
        self.inside_position_at([self.player.x, self.player.z], self.squad.as_deref())
    }

    pub(crate) fn inside_position_at(&self, [x, z]: [f64; 2], squad: Option<&Squad>) -> Option<[f64; 2]> {
        let land = self.land.as_ref()?;
        let [tx, tz] = land.back_inside(x, z)?;
        let routed = land.charted();
        let clear = |[x, z]: [f64; 2]| {
            land.past(x, z).is_none()
                && land.free(x, z, RADIUS)
                && (!routed || land.reaches(x, z))
                && self.hull_at(x, z, RADIUS, self.soil(x, z)) == 0.
                && self.vacant_with(squad, [x, z])
        };
        if clear([tx, tz]) {
            return Some([tx, tz]);
        }
        for reach in [8., 32., 128., f64::INFINITY] {
            let mut best = None;
            let mut least = f64::INFINITY;
            for at in Patch::about(land, [tx, tz, reach]).samples(land) {
                let [x, z] = land.place(at);
                let cost = (x - tx) * (x - tx) + (z - tz) * (z - tz);
                if cost < least && clear([x, z]) {
                    best = Some([x, z]);
                    least = cost;
                }
            }
            if best.is_some() {
                return best;
            }
        }
        None
    }

    pub(crate) fn recover_inside(&mut self) {
        self.service.beyond = 0;
        self.service.crossing = None;
        let Some([x, z]) = self.inside_position() else { return };
        let y = self.soil(x, z);
        let me = &mut self.player;
        (me.x, me.y, me.z, me.motion) = (x, y + 1.61, z, Motion::standing(y));
        (me.vx, me.vz) = (0., 0.);
    }
}
