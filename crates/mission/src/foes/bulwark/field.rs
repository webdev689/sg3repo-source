//! Nest sentry on open ground. The lock, vulnerable organs and cel timings match the vault.
//! Roads, walls and the ground around the nest replace its fixed deck and arena boundaries.

use super::{PULSE, RUSH};
use crate::foes::{area_dist, bulwark_sites};
use crate::maths::{clamp, ease, hypot, max, mix, unit};
use crate::parts::{Enemy, HitKind, Spot, Stain, Status, Volley};
use crate::run::Run;
use crate::squad::Cause;
use crate::tables::{CONTACT, Gun, Kind, LOCK, RECOVER};
use crate::vehicle::Vehicle;
use alloc::vec::Vec;

#[path = "ambit.rs"]
mod ambit;
#[path = "colony.rs"]
mod colony;
#[path = "forms.rs"]
mod forms;
#[path = "pressure.rs"]
mod pressure;

const REACH: f64 = 24.;
const NOTICE: f64 = 36.;
const ROOM: f64 = 1.5;
/// Keep the same full shoulder clearance throughout an indoor swing as when
/// the breach opened, even when the hunting guide suggests a shorter route.
const SHOULDERS: f64 = crate::foes::mesh::Body::Bulwark.agent().radius;

fn distance(foe: &Enemy, [x, z]: [f64; 2]) -> f64 {
    hypot(&[x - foe.x, z - foe.z])
}

impl Volley {
    pub(crate) fn warns(&self, [x, z]: [f64; 2], pad: f64) -> bool {
        on_lane(self, x, z, pad)
    }
}

fn on_lane(volley: &Volley, x: f64, z: f64, pad: f64) -> bool {
    volley.tracks.iter().any(|[a, b]| area_dist(x, z, *a, *b) <= volley.radius + pad)
}

/// A long hull can straddle the edge of a warning. Test discs along it, not just its centre.
fn catches(volley: &Volley, car: &Vehicle) -> bool {
    let [half, _, long] = car.frame.size();
    let nose = max(0., long - half);
    [-nose, 0., nose].iter().any(|&along| {
        let [x, _, z] = car.point([0., 0., along]);
        on_lane(volley, x, z, half)
    })
}

impl Run {
    /// Hands and feet are on the local ground. A warning lane must stop at a wall or cliff edge.
    pub(super) fn end_lane(&self, from: [f64; 2], goal: [f64; 2]) -> Spot {
        let mut end = Spot { x: from[0], z: from[1] };
        let Some(land) = self.land.as_deref() else { return end };
        let steps = libm::ceil(hypot(&[goal[0] - from[0], goal[1] - from[1]]) / 0.45) as usize;
        for n in 1..=steps {
            let share = n as f64 / steps as f64;
            let [x, z] = core::array::from_fn(|i| mix(from[i], goal[i], share));
            if land.past(x, z).is_some()
                || !land.free(x, z, 0.12)
                || !land.straight([end.x, end.z], [x, z], 0.12)
                || (land.height(x, z) - land.height(end.x, end.z)).abs() > 0.6
            {
                break;
            }
            end = Spot { x, z };
        }
        end
    }

    /// A shock follows the ground, so a closed gate blocks it even after the windup has started.
    pub(crate) fn guard_reaches(&self, foe: &Enemy, [x, z]: [f64; 2]) -> bool {
        self.land.as_deref().is_some_and(|land| {
            land.straight([foe.x, foe.z], [x, z], 0.08)
                && land.sees(&self.damage, [foe.x, self.soles(foe) + 0.75, foe.z], [x, self.floor(x, z) + 0.65, z])
        })
    }

    pub(crate) fn guard_mark(&self, foe: &Enemy) -> Option<[f64; 2]> {
        let quiet = self.front.as_deref().is_some_and(|front| front.quiet_near(self, [foe.x, foe.z]));
        let mut best = None;
        let mut score = f64::INFINITY;
        let mut consider = |[x, y, z]: [f64; 3], bias: f64| {
            let dist = distance(foe, [x, z]);
            // The Tyrant punishes a distant firing line, but never gives up an attack in reach
            // to chase someone farther away. Alternate with the closest threat on the next cast.
            let priority = if foe.form == forms::TYRANT && foe.round.is_multiple_of(2) && dist <= REACH {
                -dist
            } else {
                dist * bias
            };
            // Within striking range the standard protects its patch of floor.
            // Targets behind walls and the upper deck remain ineligible.
            let claimed = dist <= REACH
                && foe
                    .spoor
                    .and_then(crate::foes::spoor::Spoor::territory)
                    .is_some_and(|([center_x, center_z], radius)| hypot(&[x - center_x, z - center_z]) <= radius);
            let priority = if claimed { priority - 2. * NOTICE } else { priority };
            if dist > if quiet { 8. } else { NOTICE }
                || priority >= score
                || (y - self.floor(x, z)).abs() > 1.2
                || !self.guard_reaches(foe, [x, z])
            {
                return;
            }
            score = priority;
            best = Some([x, z]);
        };
        for (_, [x, eye, z]) in self.afoot() {
            consider([x, eye - 1.6, z], 1.);
        }
        for car in self.vehicles.iter().filter(|car| car.running && !car.hostile && car.alive() && car.hp > 0.) {
            consider([car.x, car.y, car.z], 0.77);
        }
        if !quiet && let Some(front) = self.front.as_deref() {
            for other in front.line() {
                consider([other.x, self.soles(other), other.z], 1.35);
            }
        }
        best
    }

    /// A planted step has room for the whole creature, including when a rush meets a vehicle
    /// that drove onto the recorded path. Never snap to the far end after being blocked.
    fn plant(&self, foe: &mut Enemy, [dx, dz]: [f64; 2]) -> bool {
        let Some(land) = self.land.as_deref() else { return false };
        let (x, z) = (foe.x + dx, foe.z + dz);
        let lift = land.height(x, z);
        let body = if foe.spoor.is_some() { SHOULDERS } else { ROOM };
        if (lift - foe.lift).abs() > 0.48
            || land.past(x, z).is_some()
            || !land.free(x, z, body)
            || land.ceiling(x, z, body, lift) < lift + Kind::Bulwark.size()
            || self.vehicles.iter().any(|car| car.gap(x, z) < ROOM)
            || !self.vacant(ROOM, |px, pz| hypot(&[px - x, pz - z]))
        {
            return false;
        }
        (foe.x, foe.lift, foe.z) = (x, lift, z);
        true
    }

    /// Lose sight and return to the nearest live nest. Once a lane is marked, finish it as promised.
    pub(crate) fn guard(&mut self, foe: &mut Enemy, dt: f64) {
        if foe.status == Status::Attack {
            self.guard_slam(foe, dt);
            return;
        }
        if foe.wind {
            foe.cool -= dt;
            if foe.cool <= 1e-9 {
                // Carry the fractional tick over from the lock. Starting the swing on the next
                // frame and rounding its duration again used to land two ticks after the warning.
                (foe.status, foe.age, foe.wind, foe.dealt) = (Status::Attack, max(0., -foe.cool), false, false);
                self.guard_slam(foe, dt);
            }
            return;
        }

        if foe.form == forms::TYRANT
            && let Some(trail) = foe.spoor.as_mut()
            && let crate::foes::spoor::Maneuver::Claim(_, plates) = trail.maneuver
            && plates != foe.mask & 3
        {
            trail.claim([foe.x, foe.z], foe.mask);
            self.sound_at("roar", foe.x, foe.z);
        }
        let mark = self.guard_mark(foe);
        if foe.spoor.is_some() {
            if foe.form == forms::AMALGAMATION && self.cultivate(foe) {
                return;
            }
            if foe.form == 0
                && mark.is_some()
                && foe.round % 3 == 1
                && foe.cool <= LOCK + dt
                && let Some(at) = self.partition(foe)
            {
                self.hit_screen(foe, at, dt);
                return;
            }
            if foe.form == forms::RAVAGER && (self.hide(foe, dt) || self.stalk(foe, mark, dt)) {
                return;
            }
            if matches!(foe.form, 0 | forms::TYRANT)
                && mark.is_none()
                && let Some(at) = self.screen(foe)
            {
                self.hit_screen(foe, at, dt);
                return;
            }
        }
        // A wandering guardian keeps to the surveyed route. Only a fixed guardian
        // needs to search the active population for a surviving nest.
        let route = self.front.as_ref().and_then(|front| front.guard_route(foe));
        let nest = if route.is_some() {
            None
        } else {
            self.host
                .iter()
                .filter(|actor| actor.kind == Kind::Nest && actor.hp > 0. && actor.t >= 0.)
                .map(|actor| [actor.x, actor.z])
                .filter(|&at| distance(foe, at) < NOTICE)
                .min_by(|&a, &b| distance(foe, a).total_cmp(&distance(foe, b)))
        };
        let mut status = Status::Idle;
        if let Some(goal) = mark.or(route).or(nest) {
            let dist = max(0.01, distance(foe, goal));
            let (vx, vz) = ((goal[0] - foe.x) / dist, (goal[1] - foe.z) / dist);
            let aligned = foe.gait.as_mut().is_none_or(|gait| gait.turn(vx, vz, dt));
            if mark.is_some() && dist <= REACH {
                foe.cool -= dt;
                if foe.cool <= LOCK && !aligned {
                    // Finish turning before drawing the lines. Never shorten a warning to catch up.
                    foe.cool = LOCK;
                } else if foe.cool <= LOCK {
                    if self.boss_special(foe, goal) {
                        return;
                    }
                    self.lock_guardian(foe, dist, [vx, vz], goal);
                    self.strain_lanes(foe, [vx, vz], goal);
                    if foe.form == forms::TYRANT && foe.spoor.is_some() {
                        self.direct_escorts(foe, goal);
                    }
                    return;
                }
            }
            // A sentry protects its nest. A wanderer protects the whole surveyed leg.
            // Passing a nest must not pin it just outside striking range of a target.
            let guard = mark.is_none()
                || match self.front.as_ref().and_then(|front| front.guard_lane(foe)) {
                    Some(ends) => {
                        let [from, to] = ends.map(|[x, z]| Spot { x, z });
                        area_dist(foe.x, foe.z, from, to) < 16.
                    }
                    None => nest.is_none_or(|post| distance(foe, post) < 16.),
                };
            if guard && let Some((pace, [drive, swing])) = forms::stride(foe, dist, mark.is_some(), dt) {
                let side = if foe.round.is_multiple_of(2) { 1. } else { -1. };
                let step = if drive < 0. { -0.6 } else { 0.6 };
                for (forward, across) in [(drive, swing), (step, 0.8 * side), (step, -0.8 * side)] {
                    let step = [pace * (forward * vx - across * vz), pace * (forward * vz + across * vx)];
                    if self.plant(foe, step) {
                        if let Some(gait) = foe.gait.as_mut() {
                            gait.walk(step);
                        }
                        status = Status::Walk;
                        break;
                    }
                }
            }
        }
        if status != foe.status {
            (foe.status, foe.age) = (status, 0.);
        }
    }

    fn guard_slam(&mut self, foe: &mut Enemy, dt: f64) {
        if !foe.dealt
            && let Some(locked) = &foe.volley
            && locked.phase == RUSH
        {
            let [a, b] = locked.tracks[0];
            let span = max(0.01, hypot(&[b.x - a.x, b.z - a.z]));
            let drive = |age: f64| ease(age / (CONTACT - 0.055));
            let reach = if foe.form == forms::RAVAGER { 9.35 } else { 6.8 };
            let share = clamp(span - 3.65, 0., reach) * (drive(foe.age) - drive(foe.age - dt)) / span;
            self.plant(foe, [(b.x - a.x) * share, (b.z - a.z) * share]);
        }
        if !foe.dealt
            && foe.age + 1e-9 >= CONTACT
            && let Some(volley) = &foe.volley
        {
            foe.dealt = true;
            self.guard_impact(foe, volley);
            self.change_ground(foe);
        }
        if foe.age > RECOVER {
            (foe.status, foe.age, foe.volley) = (Status::Walk, 0., None);
            foe.cool = forms::recovery(foe);
            if foe.form == forms::RAVAGER && foe.spoor.is_some() {
                self.withdraw(foe);
            }
        }
    }

    fn guard_impact(&mut self, foe: &Enemy, volley: &Volley) {
        self.alarm = 0.;
        self.sound_at("bwSlam", foe.x, foe.z);
        let (x, z) = (foe.x, foe.z);
        let shakes = |run: &mut Self| run.shake = max(run.shake, 0.25 * unit(1. - run.near(x, z) / NOTICE));
        shakes(self);
        self.others_too(shakes);
        self.guardian_shock(foe, volley);
        for [a, b] in &volley.tracks {
            let (x, z) = (mix(a.x, b.x, 0.56), mix(a.z, b.z, 0.56));
            self.burst([x, self.floor(x, z) + 0.27, z], "#fc6b32", 16, 4.4);
            self.stain(x, z, Stain::Fracture, 1.46);
        }
        for (pad, [x, _, z]) in self.afoot() {
            if !on_lane(volley, x, z, 0.) || !self.guard_reaches(foe, [x, z]) {
                continue;
            }
            self.stand_in(pad);
            let rise = self.player.motion.height - self.floor(x, z);
            // A soldier can duck under the deck that carries the shock. Their negative rise
            // alone would count as grounded, even when an entire floor separates the two.
            if rise >= -1.2 && rise < if volley.phase == PULSE { 0.25 } else { 1.55 } {
                self.harm(Cause::Shockwave, foe.x, foe.z, volley.power);
            }
            self.stand_back();
        }
        let hulls: Vec<_> = self
            .vehicles
            .iter()
            .filter(|car| {
                car.alive()
                    && car.hp > 0.
                    && !car.hostile
                    && catches(volley, car)
                    && (car.y - self.floor(car.x, car.z)).abs() < 1.25
                    && self.guard_reaches(foe, [car.x, car.z])
            })
            .map(|car| car.id)
            .collect();
        for id in hulls {
            self.batter_hull(id, 2.4 * volley.power, [foe.x, foe.z], false);
        }
        if let Some(mut front) = self.front.take() {
            let men: Vec<_> = front
                .line()
                .filter(|actor| {
                    on_lane(volley, actor.x, actor.z, 0.)
                        && self.guard_reaches(foe, [actor.x, actor.z])
                        && (self.soles(actor) - self.floor(actor.x, actor.z)).abs() < 1.2
                })
                .map(|actor| actor.id)
                .collect();
            for id in men {
                front.strike_line(self, id, volley.power * 0.13);
            }
            self.front = Some(front);
        }
    }

    /// A round through the armour volume only wounds an exposed organ on its actual trajectory.
    /// The hit test uses the same projected pose and chest gate as a soldier's sight.
    pub(crate) fn guard_round(&mut self, index: usize, at: [f64; 3], ray: [f64; 3], harm: f64) {
        let foe = &self.host[index];
        let yaw = libm::atan2(ray[0], -ray[2]);
        let struck = if foe.gait.is_some() {
            self.socket_on(foe, at, ray, 1.35).filter(|hit| !hit.shield).and_then(|hit| hit.part.zip(hit.point))
        } else {
            let mut struck = None;
            for (part, site) in bulwark_sites(foe, self.t).into_iter().enumerate() {
                if foe.mask & (1 << part) != 0 || part == 2 && foe.mask & 3 != 3 {
                    continue;
                }
                let organ = self.organ(foe, part, site, yaw);
                let offset: [f64; 3] = core::array::from_fn(|i| organ[i] - at[i]);
                let along = crate::ordnance::sight::dot(ray, offset);
                let miss: [f64; 3] = core::array::from_fn(|i| offset[i] - ray[i] * along);
                if hypot(&miss) < site[2] * foe.size() * 1.35 {
                    struck = Some((part, organ));
                    break;
                }
            }
            struck
        };
        self.hit = 1.;
        if let Some((part, organ)) = struck {
            self.hit_kind = HitKind::Hit;
            self.bullet_hit(index, Gun::Gatling, harm, Some(part), organ);
        } else {
            self.hit_kind = HitKind::Guard;
            self.enemy_sound("crack", at[0], at[2]);
            self.burst(at, "#e3c49a", 8, 3.);
        }
    }
}

#[cfg(test)]
#[path = "field_tests.rs"]
mod tests;
