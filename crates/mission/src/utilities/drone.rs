//! One autonomous flight per equipped soldier. All decisions use the simulation clock and
//! the same terrain, sight lines, vulnerable parts and damage rules as the rest of the squad.
use super::{Device, Issue};
use crate::Run;
use crate::conquest::Side;
use crate::json::Writer;
use crate::maths::{hypot, max, min};
use crate::operation::Operation;
use crate::squad::Squad;
use crate::tables::{Gun, Kind};

type Point = [f64; 3];
const LIFE: f64 = 45.;
const RANGE: f64 = 22.;
const PERIOD: f64 = 0.25;
const HEAL: f64 = 3.;
const POWER: f64 = 10.;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Drone {
    kind: Device,
    grade: u32,
    at: Point,
    yaw: f64,
    remaining: f64,
    until: f64,
    next: f64,
    linked: bool,
    trace: Option<(Point, f64)>,
    spent: Option<f64>,
}

impl Drone {
    pub(super) fn launch(run: &Run, issue: Issue) -> Self {
        let me = run.player;
        let unit = if issue.kind == Device::Med { 50. } else { 30. };
        Self {
            kind: issue.kind,
            grade: issue.grade,
            at: [me.x, me.y - 0.25, me.z],
            yaw: me.yaw,
            remaining: unit * f64::from(1 + issue.grade),
            until: run.t + LIFE,
            next: run.t + PERIOD,
            linked: false,
            trace: None,
            spent: None,
        }
    }

    /// Keep a little inertia while orbiting the right shoulder: over the left one, its owner's health and squad
    /// panels hid it. Fold in at doorways and rejoin the owner on the near side of a corner rather than shooting
    /// through it.
    fn follow(&mut self, run: &Run, dt: f64) {
        let me = run.player;
        let (sin, cos) = (libm::sin(me.yaw), libm::cos(me.yaw));
        let eye = [me.x, me.y, me.z];
        let lift = if run.gunner.is_some() { 2.5 } else { 0.55 };
        let offset = [1.4 * sin + 1.08 * cos, lift, -1.4 * cos + 1.08 * sin];
        let open = |point: Point| {
            let ray = core::array::from_fn(|i| point[i] - eye[i]);
            let [x, y, z] = point;
            run.land
                .as_deref()
                .is_none_or(|land| land.bed(x, z) < y - 0.2 && !land.field.blocked([x, y - 0.18, z], 0.32, 0.36))
                && run.field_hit(eye, ray, 1.).is_none()
        };
        // By a wall it draws nearer on the same line, still in view; with no room there it folds in at the shoulder.
        let near = |share: f64| -> Point { core::array::from_fn(|i| eye[i] + offset[i] * share) };
        let close = [me.x + 0.42 * cos, me.y + 0.25, me.z + 0.42 * sin];
        let berth = [near(1.), near(0.75), near(0.5), close].into_iter().find(|at| open(*at));
        let berth = berth.unwrap_or([me.x, me.y + 0.22, me.z]);
        let gain = min(1., 12. * dt);
        let next: Point = core::array::from_fn(|i| self.at[i] + (berth[i] - self.at[i]) * gain);
        let line: Point = core::array::from_fn(|i| next[i] - eye[i]);
        self.at = if hypot(&line) <= 4. && open(next) { next } else { berth };
        if self.trace.is_none_or(|(_, born)| run.t - born > 0.42) {
            self.yaw = me.yaw;
        }
    }

    fn aim(&self, run: &Run) -> Option<(usize, Point, Option<usize>)> {
        let mut best = None;
        let mut nearest = RANGE * RANGE;
        for (index, foe) in run.host.iter().enumerate() {
            if foe.hp <= 0.
                || foe.t < 0.
                || foe.appearance <= 0.4
                || foe.phased()
                || foe.ordeal.gone.is_some()
                || foe.kind == Kind::Nest
                || foe.spoor.is_some_and(|trail| trail.sleeping())
            {
                continue;
            }
            let dx = foe.x - self.at[0];
            let dz = foe.z - self.at[2];
            if foe.kind != Kind::Bulwark && dx * dx + dz * dz > nearest {
                continue;
            }
            // Check every candidate socket, since the far shoulder may be exposed when the
            // preferred one is behind a squadmate, smoke or cover.
            let ray = |to: Point| -> Point { core::array::from_fn(|i| to[i] - self.at[i]) };
            let distance = |to| ray(to).iter().map(|axis| axis * axis).sum::<f64>();
            let clear = |to| {
                distance(to) <= nearest
                    && run.squad.as_ref().is_none_or(|squad| squad.lane(run, None, self.at, to))
                    && run.rifle_sight(self.at, to)
                    && !run.front.as_ref().is_some_and(|front| {
                        let line = ray(to);
                        front.line().any(|peer| run.blocks_round(peer, self.at, line, 1.))
                    })
                    && !matches!(run.operation.as_deref(), Some(Operation::Conquest(field))
                        if field.masked(run, Side::Ours, foe.id, self.at, to))
            };
            let Some((to, part)) = Squad::mark_from(run, self.at, foe, clear) else { continue };
            if part.is_none() && !clear(to) {
                continue;
            }
            best = Some((index, to, part));
            nearest = distance(to);
        }
        best
    }

    fn work(&mut self, run: &mut Run) {
        self.linked = false;
        if run.gunner.is_some() || run.guessed() {
            return;
        }
        if self.kind == Device::Med {
            let gain = min(min(self.remaining, HEAL), run.soldier.max_hp() - run.player.hp);
            if gain > 0. {
                run.heal(gain);
                self.remaining -= gain;
                self.linked = true;
            }
        } else if let Some((index, point, part)) = self.aim(run) {
            let foe = &run.host[index];
            let harm = crate::outgoing::mission_damage(foe, POWER);
            self.remaining -= 1.;
            self.trace = Some((point, run.t));
            self.yaw = libm::atan2(point[0] - self.at[0], self.at[2] - point[2]);
            run.sound_at("dorsetShot", self.at[0], self.at[2]);
            run.works.noises.push((self.at, crate::sortie::bands::SHOT));
            run.bullet_hit(index, Gun::Dorset, harm, part, point);
        }
    }

    pub(crate) fn write(self, out: &mut Writer<'_>, now: f64) {
        out.open("drone", "{");
        out.text("kind", self.kind.name());
        out.whole("grade", self.grade);
        let [x, y, z] = self.at;
        out.number("x", x);
        out.number("y", y);
        out.number("z", z);
        out.number("yaw", self.yaw);
        out.number("remaining", self.remaining);
        out.number("left", if self.spent.is_some() { 0. } else { max(0., self.until - now) });
        out.unseen(|out| out.number("next", self.next));
        if self.linked {
            out.flag("healing", true);
        }
        if let Some(([x, y, z], born)) = self.trace.filter(|(_, born)| now - born <= 0.42) {
            out.open("trace", "{");
            out.number("x", x);
            out.number("y", y);
            out.number("z", z);
            out.number("born", born);
            out.close("}");
        }
        if let Some(spent) = self.spent {
            out.number("spent", spent);
        }
        out.close("}");
    }
}

impl Run {
    pub(crate) fn advance_drone(&mut self, dt: f64) {
        let Some(mut drone) = self.drone.take() else { return };
        if let Some(spent) = drone.spent {
            self.drone = (self.t - spent < 0.5).then_some(drone);
            return;
        }
        if self.t + 1e-8 < drone.until && self.player.hp > 0. && !self.fallen() {
            drone.follow(self, dt);
            if self.gunner.is_some() {
                drone.linked = false;
            }
            if self.t + 1e-8 >= drone.next {
                drone.next += PERIOD;
                drone.work(self);
            }
            if drone.remaining > 1e-8 {
                self.drone = Some(drone);
                return;
            }
            drone.remaining = 0.;
        }
        drone.linked = false;
        drone.spent = Some(self.t);
        self.sound_at("beaconDrop", drone.at[0], drone.at[2]);
        self.drone = Some(drone);
    }
}

#[cfg(test)]
#[path = "drone_tests.rs"]
mod tests;
