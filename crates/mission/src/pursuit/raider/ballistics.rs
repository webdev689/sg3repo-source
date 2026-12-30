//! Shots on the chase's own terrain. The camera, the gun and Dorset all see the same cover.
//! A round meets the first surface along its flight. The cannon commits to a lead before it fires.

use super::{FLIGHT, Pursuit, Raider, Shell, away};
use crate::maths::{clamp, max, min};
use crate::ordnance::sight::{along, unit_of};
use crate::run::Run;
use crate::vehicle::turret::REACH;
use crate::vehicle::{Contact, Vehicle};

impl Pursuit {
    /// Distance and whether a solid hazard stopped the shot. Only bisect the last metre
    /// and a half of ground. All sights and shots use the same result, including a falling span.
    pub(in crate::pursuit) fn cover(&self, from: [f64; 3], ray: [f64; 3], reach: f64) -> Option<(f64, bool)> {
        let object = self.obstacle(from, ray, reach);
        let limit = object.unwrap_or(reach);
        let buried = |at| {
            let [x, y, z] = along(from, ray, at);
            y <= self.road.ground(x, z)
        };
        let mut low = 0.;
        while low < limit {
            let mut high = min(limit, low + 1.5);
            if buried(high) {
                for _ in 0..6 {
                    let mid = (low + high) * 0.5;
                    if buried(mid) {
                        high = mid;
                    } else {
                        low = mid;
                    }
                }
                return Some((high, false));
            }
            low = high;
        }
        object.map(|at| (at, true))
    }
}

impl Raider {
    /// Lead the Panther using its real lateral skid as well as its engine speed. Commit the last
    /// third of a second before firing. A switchback or a hard brake can now defeat the shot.
    pub(super) fn lead(&mut self, ride: &Vehicle, muzzle: [f64; 3], heart: [f64; 3]) -> [f64; 3] {
        if let Some(mark) = self.lock {
            return mark;
        }
        let left = if self.duty == super::Duty::Warn { max(0., self.warning() - self.age) } else { 0. };
        let velocity = ride.carries();
        let mut mark = heart;
        for _ in 0..2 {
            mark = along(heart, velocity, left + away(muzzle, mark) / FLIGHT);
        }
        if self.duty == super::Duty::Warn && left <= 0.34 {
            self.lock = Some(mark);
        }
        mark
    }
}

impl Shell {
    fn launch(by: u32, from: [f64; 3], ray: [f64; 3], born: f64, home: bool) -> Self {
        Self { by, from, to: along(from, ray, REACH), born, lands: born + REACH / FLIGHT, home, passed: 0. }
    }
}

impl Run {
    /// Chase rounds follow the pitch and roll of the hull and its turret.
    pub(in crate::pursuit) fn pursuit_hull(
        &self,
        by: u32,
        from: [f64; 3],
        ray: [f64; 3],
        reach: f64,
    ) -> Option<(u32, Contact)> {
        self.vehicles
            .iter()
            .filter(|car| car.id != by)
            .filter_map(|car| car.pursuit_contact(from, ray, reach).map(|contact| (car.id, contact)))
            .min_by(|(_, a), (_, b)| a.at.total_cmp(&b.at))
    }

    /// Advance one shell only through the portion of the line flown since the last tick. Wrecks,
    /// live escorts and new obstacles can take a round that was clear when the cannon fired.
    pub(in crate::pursuit) fn shell_impact(
        &mut self,
        chase: &mut Pursuit,
        shell: &mut Shell,
    ) -> Option<([f64; 3], bool)> {
        let ray = unit_of(core::array::from_fn(|i| shell.to[i] - shell.from[i]));
        let next = clamp((self.t - shell.born) * FLIGHT, shell.passed, REACH);
        let from = along(shell.from, ray, shell.passed);
        let length = next - shell.passed;
        shell.passed = next;
        let hull = self.pursuit_hull(shell.by, from, ray, length);
        if let Some((at, hazard)) = chase.cover(from, ray, hull.map_or(length, |(_, contact)| contact.at)) {
            let mark = along(from, ray, at);
            if hazard {
                self.hit_hazard(chase, mark);
            }
            return Some((mark, false));
        }
        hull.map(|(id, contact)| (along(from, ray, contact.at), shell.home && id == chase.ride))
    }

    pub(super) fn cannon(&mut self, chase: &mut Pursuit, raider: &mut Raider) {
        let now = self.t;
        let Some(car) = self.car(raider.id) else { return };
        let muzzle = car.muzzle();
        let (_, ray) = car.gun();
        car.turret.fired = Some(now);
        car.shove(-1.2, 0.);
        raider.bursts += 1;
        self.enemy_sound("cannon", muzzle[0], muzzle[2]);
        self.shake = max(self.shake, 0.12);
        chase.shells.push(Shell::launch(raider.id, muzzle, ray, now, true));
    }

    /// A spoiled shot is harmless. It still hits the land and leaves the same trail as a live one.
    pub(in crate::pursuit) fn wild_shot(&mut self, chase: &mut Pursuit, id: u32, from: [f64; 3], to: [f64; 3]) {
        let side = if self.random.draw() < 0.5 { -1. } else { 1. };
        let ray = unit_of([to[0] + side * 7.5 - from[0], to[1] - 1.3 - from[1], to[2] + 3. - from[2]]);
        chase.shells.push(Shell::launch(id, from, ray, self.t, false));
    }

    /// The tracers stop at a wreck or a bank, including when the gunner had a clear line at warning time.
    pub(super) fn raider_round(&mut self, chase: &mut Pursuit, raider: &mut Raider, muzzle: [f64; 3], heart: [f64; 3]) {
        raider.rounds += 1;
        let now = self.t;
        if let Some(car) = self.car(raider.id) {
            car.turret.fired = Some(now);
        }
        let far = max(0.1, away(muzzle, heart));
        let chance = clamp(1.02 - far / 62., 0.3, 0.8);
        let (luck, across, up) = (self.random.draw(), self.random.draw() - 0.5, self.random.draw());
        let hit = luck < chance;
        let side = across * if hit { 1.7 } else { 5.6 };
        let high = if hit { up * 0.9 - 0.5 } else { 1.5 + up * 1.8 };
        // Scatter around the gunner's view of the hull, independent of the player's look direction.
        let [dx, dy, dz] = core::array::from_fn(|i| heart[i] - muzzle[i]);
        let ray = unit_of([dx - dz * side / far, dy + high, dz + dx * side / far]);
        let past = far * if hit { 1.1 } else { 1.6 };
        let contact = self.pursuit_hull(raider.id, muzzle, ray, past);
        let reach = contact.map_or(past, |(_, hit)| hit.at);
        let cover = chase.cover(muzzle, ray, reach);
        let mark = along(muzzle, ray, cover.map_or(reach, |(at, _)| at));
        raider.tracer = Some(mark);
        self.enemy_sound("raiderShot", muzzle[0], muzzle[2]);
        if let Some((_, hazard)) = cover {
            if hazard {
                self.hit_hazard(chase, mark);
            } else {
                self.burst(mark, "#c7a884", 3, 1.8);
            }
        } else if contact.is_some_and(|(id, _)| id == chase.ride) {
            self.burst(mark, "#ffc26a", 4, 2.6);
            self.batter(chase, [muzzle[0], muzzle[2]], super::SCRATCH);
        }
    }
}
