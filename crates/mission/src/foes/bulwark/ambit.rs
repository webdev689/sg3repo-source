//! Guardian-specific reactions to actual cover and grades in a recorder chamber.
//! All decisions are made at a lock or a recovery boundary, not every render frame.
use super::{REACH, SHOULDERS, distance};
use crate::foes::spoor::Tactic;
use crate::maths::{hypot, max};
use crate::parts::{Enemy, Spot, Status};
use crate::run::Run;
use crate::tables::Kind;
use core::f64::consts::FRAC_PI_6;

impl Run {
    /// After a rush or return cut the Ravager tries to break sight. A blind
    /// corner wins over an exposed slope. Two approaches with equal cover
    /// favour a new level, then a cross-cut across the line of fire.
    pub(super) fn withdraw(&self, foe: &mut Enemy) {
        let Some(trail) = foe.spoor else { return };
        if foe.round == 0 || !foe.round.is_multiple_of(2) {
            return;
        }
        let Some(land) = self.land.as_deref() else { return };
        let [px, py, pz] = trail.goal;
        let gap = distance(foe, [px, pz]);
        let origin = [foe.x, foe.z];
        let angle = libm::atan2(foe.x - px, foe.z - pz);
        let mut score = f64::NEG_INFINITY;
        let mut best = None;
        for i in [3, -3, 2, -2, 4, -4, 1, -1, 0] {
            let yaw = angle + f64::from(i) * FRAC_PI_6;
            for span in [7., 4.4] {
                let x = foe.x + span * libm::sin(yaw);
                let z = foe.z + span * libm::cos(yaw);
                let distance = hypot(&[x - px, z - pz]);
                if distance < 5.
                    || distance > max(REACH, gap)
                    || land.past(x, z).is_some()
                    || !land.free(x, z, SHOULDERS)
                    || !land.straight(origin, [x, z], SHOULDERS)
                {
                    continue;
                }
                let floor = land.height(x, z);
                if land.ceiling(x, z, SHOULDERS, floor) < floor + Kind::Bulwark.size() {
                    continue;
                }
                let hidden = !land.sees(&self.damage, [px, py + 1.6, pz], [x, floor + 1.2, z]);
                let rank = (if hidden { 8. } else { 0. }) + (floor - foe.lift).abs() + 0.18 * span
                    - 0.09 * (distance - 9.).abs();
                if rank > score {
                    score = rank;
                    best = Some([x, floor, z]);
                }
            }
        }
        if let Some(point) = best
            && let Some(trail) = foe.spoor.as_mut()
        {
            trail.tactic = Tactic::Retire(point, foe.t + 1.32);
        }
    }

    /// Keep the whole body at the local elevation on the way into cover.
    /// No lock while retreating. Stopping it with a hit restores the normal
    /// hunt and the next attack still has its full windup.
    pub(super) fn hide(&self, foe: &mut Enemy, dt: f64) -> bool {
        let Some(Tactic::Retire(point, until)) = foe.spoor.map(|trail| trail.tactic) else {
            return false;
        };
        let [x, _, z] = point;
        let span = distance(foe, [x, z]);
        if foe.t < until && span > 0.3 && foe.hurt <= 0. {
            let pace = dt * (5.45 + f64::from((foe.mask & 3).count_ones()) * 0.39) / span;
            let step = [(x - foe.x) * pace, (z - foe.z) * pace];
            if self.plant(foe, step) {
                if let Some(gait) = foe.gait.as_mut() {
                    gait.turn(step[0], step[1], dt);
                    gait.walk(step);
                }
                if foe.status != Status::Walk {
                    (foe.status, foe.age) = (Status::Walk, 0.);
                }
                return true;
            }
        }
        if let Some(trail) = foe.spoor.as_mut() {
            trail.tactic = Tactic::None;
        }
        false
    }

    /// A Tyrant can spend one tine on an adjacent defensive screen.
    /// The face must be exposed both to the guardian and the lane's start.
    /// A supporting wall, closed shutter or screen in another room wins.
    pub(super) fn adjacent_screen(&self, foe: &Enemy, here: Spot) -> Option<Spot> {
        let land = self.land.as_ref()?;
        let origin = [foe.x, foe.lift + 0.75, foe.z];
        let start = [here.x, self.floor(here.x, here.z) + 0.75, here.z];
        let mut best = None;
        let mut near = 7.;
        for (id, part) in land.field.near(here.x, here.z, near) {
            if !land.field.sacrificial(id) || !super::pressure::panel(part) || !part.spans(origin[1], 0.02) {
                continue;
            }
            let (_, [x, z], _) = part.face();
            let ray = [x - here.x, 0., z - here.z];
            let Some((first, along)) = land.field.nearest(start, ray, 1.) else {
                continue;
            };
            if first != id || along <= 0. {
                continue;
            }
            let gap = along * hypot(&ray);
            if gap >= near || gap < 0.8 {
                continue;
            }
            if !matches!(land.field.nearest(origin,[x-foe.x,0.,z-foe.z],1.),Some((hit,_)) if hit==id) {
                continue;
            }
            let mark = Spot { x: here.x + ray[0] * along, z: here.z + ray[2] * along };
            if self.guard_reaches(foe, [mark.x - 0.05 * ray[0], mark.z - 0.05 * ray[2]]) {
                near = gap;
                best = Some(mark);
            }
        }
        best
    }
}
