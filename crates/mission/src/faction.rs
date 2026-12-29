//! Soldiers in the field: rifle sections of any faction, by class. The page and the room agree on sight,
//! aim, suppression and each shot. Player movement after a lock can defeat a whole burst.

use crate::json::Writer;
use crate::maths::{hypot, max, min, unit};
use crate::operation::Operation;
use crate::parts::{Enemy, Status};
use crate::rank::{Class, Rank};
use crate::run::Run;
use crate::squad::Cause;
use crate::tables::{Gun, Kind};

mod deployment;
mod field;
mod movement;
mod strafe;
mod straggler;
mod swing;

pub(crate) use movement::{RADIUS, SPACING, STRAFE_PACE, WALK_PACE};

pub(crate) const MUZZLE: f64 = 1.42;
// A shoulder-fired rifle needs working space. Give the guard a wider margin to
// raise it again so crossing the inner limit cannot flicker the warning.
const BREAK_RANGE: f64 = 1.12;
const RAISE_RANGE: f64 = 1.85;
/// What a vehicle's hull takes of a round at whoever is in it.
const DENTS: f64 = 0.25;

/// Only actual contact throws sparks. A shot can also run out of range in open air.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Impact {
    Body,
    Surface,
}

/// The public fields drive the visible rifle, tracer and warning. Private fields
/// stay in the fingerprint too, even when two soldiers happen to have the same pose.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Rifle {
    pub class: Class,
    /// Whose colours, armour and helmets he wears.
    pub faction: Gun,
    /// A scavenger has a home instead of an army. The gun still knows its manufacturer.
    pub(crate) shelter: Option<[f64; 3]>,
    /// The Honorblade is out, from the first frame of its wind-up.
    pub blade: bool,
    pub aim: [f64; 3],
    pub tracer: [f64; 3],
    pub fired: Option<f64>,
    pub(crate) launch: [f64; 3],
    pub(crate) impact: Option<Impact>,
    pub reloading: bool,
    pub suppressed: f64,
    pub facing: f64,
    pub step: f64,
    pub heading: f64,
    /// Only present in theater Conquest. Every other deployment keeps its class weapon.
    frame: Option<field::Frame>,
    rounds: u32,
    burst: u32,
    think: f64,
    course: [f64; 2],
    trail: Option<[f64; 3]>,
    /// When he may draw the blade again.
    guard: f64,
}

impl Rifle {
    #[must_use]
    pub fn new(id: u32, class: Class) -> Self {
        Self {
            class,
            faction: Gun::Dorset,
            shelter: None,
            blade: false,
            aim: [0.; 3],
            tracer: [0.; 3],
            fired: None,
            launch: [0.; 3],
            impact: None,
            reloading: false,
            suppressed: 0.,
            facing: core::f64::consts::PI,
            step: 0.,
            heading: core::f64::consts::PI,
            frame: None,
            rounds: class.issue().mag,
            burst: 0,
            think: f64::from(id % 7) * 0.017,
            course: [0.; 2],
            trail: None,
            guard: 0.,
        }
    }

    /// The warning's line has stopped following the player, `age` seconds into it.
    #[must_use]
    pub fn locked(&self, age: f64) -> bool {
        age >= self.class.issue().lock
    }

    pub(crate) fn write(&self, foe: &Enemy, now: f64, out: &mut Writer<'_>) {
        fn point(out: &mut Writer<'_>, key: &str, at: &[f64]) {
            out.open(key, "[");
            for &value in at {
                out.number("", value);
            }
            out.close("]");
        }
        out.text("class", self.class.name());
        out.text("faction", self.faction.name());
        if let Some(post) = self.shelter {
            out.flag("straggler", true);
            out.unseen(|out| point(out, "shelter", &post));
        }
        if let Some(frame) = self.frame {
            let issue = self.issue();
            out.open("drill", "{");
            out.whole("variant", u32::from(frame.variant));
            out.whole("burst", issue.burst);
            out.number("interval", issue.interval);
            out.number("reload", issue.reload);
            out.number("spread", issue.spread);
            out.close("}");
        }
        out.flag("blade", self.blade);
        let aiming = foe.status == Status::Attack && !self.blade && !foe.committed();
        out.number("charge", if aiming { unit(foe.age / self.class.issue().ready) } else { 0. });
        out.flag("locked", aiming && self.locked(foe.age));
        point(out, "aim", &self.aim);
        point(out, "tracer", &self.tracer);
        if let Some(time) = self.fired {
            out.number("fired", time);
            // For the brief time a shot can be seen or heard. A moving firer no longer owns its origin.
            if foe.march.is_some() && now - time < 0.25 {
                point(out, "launch", &self.launch);
                if let Some(hit) = self.impact {
                    out.text(
                        "impact",
                        match hit {
                            Impact::Surface => "surface",
                            Impact::Body => "body",
                        },
                    );
                }
            }
        } else {
            out.null("fired");
        }
        out.flag("reloading", self.reloading);
        out.number("suppressed", self.suppressed);
        out.number("facing", self.facing);
        out.number("heading", self.heading);
        out.number("step", self.step);
        out.whole("rounds", self.rounds);
        out.whole("burst", self.burst);
        out.unseen(|out| {
            out.number("think", self.think);
            point(out, "course", &self.course);
            if let Some(mark) = self.trail {
                point(out, "trail", &mark);
            } else {
                out.null("trail");
            }
            out.number("guard", self.guard);
        });
    }

    /// What his gun sounds like from where he stands.
    pub(crate) const fn report(&self) -> &'static str {
        match self.faction {
            Gun::Crimson => "crimsonShot",
            Gun::Jovian => "jovianShot",
            Gun::Saturnian => "saturnianShot",
            _ => "dorsetShot",
        }
    }

    /// A round gone at a soldier of another army, and how long until the next. `luck` is 0 to 1.
    pub(crate) fn spend(&mut self, foe: &mut Enemy, luck: f64) {
        let issue = self.issue();
        self.rounds = self.rounds.saturating_sub(1);
        self.burst += 1;
        self.reloading = self.rounds == 0;
        foe.cool = if self.reloading {
            issue.reload + 0.14
        } else if self.burst >= issue.burst {
            issue.ready + issue.rest * (0.7 + 0.8 * luck)
        } else {
            issue.interval
        };
        if self.reloading || self.burst >= issue.burst {
            self.burst = 0;
        }
    }

    /// Whatever he was about to do is off, a raised blade with it: the next one gives its whole warning again.
    pub(crate) fn lower(&mut self, foe: &mut Enemy, recovery: f64) {
        self.blade = false;
        self.burst = 0;
        self.think = 0.;
        foe.status = Status::Idle;
        foe.age = 0.;
        foe.wind = false;
        foe.dealt = false;
        foe.cool = recovery;
    }
}

fn delta(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
}

// Nearest point on the actual ray segment. A player outside its ends
// or above the height of the shot does not get hit by an extended line.
fn along(from: [f64; 3], ray: [f64; 3], x: f64, z: f64) -> (f64, f64) {
    let (dx, dz) = (x - from[0], z - from[2]);
    let t = (dx * ray[0] + dz * ray[2]) / max(1e-8, ray[0] * ray[0] + ray[2] * ray[2]);
    let (ax, az) = (dx - ray[0] * t, dz - ray[2] * t);
    (t, ax * ax + az * az)
}

impl Run {
    /// Which part of the yard stops a rifle round. Destructible panels and permanent
    /// cover are tested separately so the same breaches used by the player open up AI sight.
    fn field_hit(&self, from: [f64; 3], ray: [f64; 3], end: f64) -> Option<f64> {
        let wall = self.wall_hit(from, ray, end);
        let first = self.damage.nearest(from, ray, wall.unwrap_or(end)).map(|(_, t)| t).or(wall);
        self.barrier_hit(from, ray, first.unwrap_or(end)).map(|(_, t)| t).or(first)
    }

    pub(crate) fn rifle_sight(&self, from: [f64; 3], to: [f64; 3]) -> bool {
        let open = self.land.as_ref().is_none_or(|land| land.sees(&self.damage, from, to));
        open && self.field_hit(from, delta(from, to), 1.).is_none() && !self.smoke_between(from, to)
    }

    /// Whether a rifleman can take a step to here.
    fn rifle_stands(&self, x: f64, z: f64) -> bool {
        self.land.as_ref().map_or_else(|| !self.apron_blocked(x, z, RADIUS), |land| land.free(x, z, RADIUS))
    }

    pub(crate) fn blocks_round(&self, peer: &Enemy, from: [f64; 3], ray: [f64; 3], end: f64) -> bool {
        let (t, gap) = along(from, ray, peer.x, peer.z);
        t > 0. && t < end && gap < 0.38 * 0.38 && (0.0..1.85).contains(&(from[1] + t * ray[1] - self.soles(peer)))
    }

    pub(crate) fn ally_in_lane(&self, id: u32, from: [f64; 3], ray: [f64; 3], end: f64) -> bool {
        self.host.iter().any(|peer| {
            if peer.id == id || peer.hp <= 0. || peer.t < 0. {
                return false;
            }
            self.blocks_round(peer, from, ray, end)
        })
    }

    /// An aimed round passing a shoulder buys space to reposition. Look only once,
    /// on its firing tick, and stop at the actual impact rather than piercing a wall.
    fn near_miss(&self, foe: &Enemy) -> bool {
        let Some(shot) = self.trace.filter(|shot| shot.born == self.t) else { return false };
        let me = self.player;
        let eye = [me.x, me.y, me.z];
        let ray = delta(eye, [shot.x, shot.y, shot.z]);
        let (t, gap) = along(eye, ray, foe.x, foe.z);
        t > 0. && t <= 1. && gap < 1.22 * 1.22 && (0.1..2.15).contains(&(me.y + t * ray[1] - self.soles(foe)))
    }

    /// Wingmen can move together, but should not all draw a bead on the player in one tick. A crowd presses with
    /// its numbers: two rifles for a section, three for the largest, and one Scout beside them.
    pub(crate) fn opening(&self, class: Class) -> bool {
        let soldiers = || self.host.iter().filter(|peer| peer.kind == Kind::Soldier && peer.hp > 0. && peer.t >= 0.);
        let most = match self.operation.as_deref() {
            _ if class == Class::Scout => 1,
            Some(Operation::Conquest(conquest)) => conquest.aims(),
            _ => (2 + soldiers().count() / 30).min(3),
        };
        let mut locks = 0;
        for peer in soldiers().filter(|peer| peer.status == Status::Attack) {
            let Some(gun) = peer.rifle.filter(|gun| !gun.blade) else { continue };
            if self.options.story {
                return false;
            }
            if (gun.class == Class::Scout) == (class == Class::Scout) {
                locks += 1;
                if locks == most || peer.age < gun.class.issue().ready * 2. / most as f64 {
                    return false;
                }
            }
        }
        true
    }

    fn rifle_shot(&mut self, foe: &mut Enemy, gun: &mut Rifle, muzzle: [f64; 3]) {
        let issue = gun.issue();
        let mut ray = delta(muzzle, gun.aim);
        let distance = max(0.1, hypot(&[ray[0], ray[2]]));
        // The lead shot ranges the target. One round of a burst crosses
        // the centre and the other two bracket it, less tightly at range.
        let sign = if foe.id.is_multiple_of(2) { 1. } else { -1. };
        let wobble = (foe.id * 7 + foe.round * 3) % 5;
        let beat = gun.burst % 3;
        let shift = issue.spread
            * match beat {
                0 => -sign * (0.40 + distance * 0.012),
                1 => (f64::from(wobble) - 2.) * (0.056 + distance * 0.004),
                _ => sign * (0.25 + distance * 0.017),
            };
        let (dx, dz) = (ray[0] / distance, ray[2] / distance);
        ray[0] += dz * shift;
        ray[2] -= dx * shift;
        ray[1] += issue.spread * (f64::from(beat) * 0.105 - 0.08);

        let me = self.player;
        let hull = self.rides_in().and_then(|id| self.vehicle(id));
        let (t, hit) = if let Some(car) = hull {
            car.intercept(muzzle, ray, 1. + 5. / distance).map_or((1., false), |contact| (contact.at, true))
        } else {
            let (t, gap) = along(muzzle, ray, me.x, me.z);
            let relative = muzzle[1] + t * ray[1] - me.y;
            let bottom = if me.motion.low { -0.82 } else { -1.58 };
            let near = gap < 0.33 * 0.33 && (bottom..0.18).contains(&relative);
            (t, near && t > 0. && t <= 1. + 5. / distance)
        };
        let hull = hull.map(|car| car.id);
        let end = if hit { t } else { 1. + 11. / distance };
        let wall = self.field_hit(muzzle, ray, end);
        let soil = self.soil_range(muzzle, ray);
        let impact = min(wall.unwrap_or(end), soil);
        if self.ally_in_lane(foe.id, muzzle, ray, impact) {
            gun.lower(foe, 0.42);
            return;
        }
        gun.tracer = core::array::from_fn(|i| muzzle[i] + ray[i] * impact);
        gun.fired = Some(self.t);
        gun.launch = muzzle;
        gun.impact = if hit && wall.is_none() && soil >= t {
            Some(if hull.is_some() { Impact::Surface } else { Impact::Body })
        } else {
            (impact < end).then_some(Impact::Surface)
        };
        gun.discharge(self, muzzle);
        if hit && wall.is_none() && soil >= t {
            let damage = issue.damage * foe.rank.might();
            match hull {
                Some(id) => self.batter_hull(id, damage * DENTS, [foe.x, foe.z], true),
                None => self.harm(Cause::Gunfire, foe.x, foe.z, damage),
            }
        } else if impact < end {
            if let Some((i, at)) = self.barrier_hit(muzzle, ray, end)
                && at == impact
            {
                self.hit_barrier(i, 1);
            }
            self.burst(gun.tracer, "#d5a45f", 4, 1.9);
        }
        foe.wind = false;
        foe.dealt = true;
        gun.rounds -= 1;
        gun.burst += 1;
        if gun.rounds == 0 {
            gun.lower(foe, issue.reload + 0.14);
            gun.reloading = true;
        } else if gun.burst == issue.burst {
            gun.lower(foe, issue.rest + f64::from((foe.id + foe.round) % 4) * 0.21);
        }
    }

    pub(crate) fn rifleman(&mut self, foe: &mut Enemy, dt: f64) {
        let Some(mut gun) = foe.rifle else { return };
        self.drill(foe, &mut gun, dt);
        foe.rifle = Some(gun);
    }

    /// Whether a rifleman is still loading a fresh magazine.
    pub(crate) fn reloads(&mut self, foe: &Enemy, gun: &mut Rifle, dt: f64) -> bool {
        if !gun.reloading {
            return false;
        }
        // It seats two thirds of the way through, in every class's hands.
        let issue = gun.issue();
        let latch = issue.reload * 0.32;
        if foe.cool <= latch && foe.cool + dt > latch {
            self.enemy_sound("dorsetReload", foe.x, foe.z);
        }
        gun.reloading = foe.cool > 0.;
        if !gun.reloading {
            gun.rounds = issue.mag;
        }
        gun.reloading
    }

    fn drill(&mut self, foe: &mut Enemy, gun: &mut Rifle, dt: f64) {
        let issue = gun.issue();
        if self.land.is_none() && foe.t < dt && foe.appearance < 1. && foe.march.is_none() {
            self.gate(foe);
            gun.think = 0.;
        }
        gun.think -= dt;
        gun.suppressed = max(0., gun.suppressed - dt);
        if self.stage.strafe || self.stage.stand_down {
            if foe.status == Status::Attack {
                gun.lower(foe, 0.);
            }
            gun.reloading = false;
            return self.scatter_from_strafe(foe, gun, dt);
        }
        let loading = self.reloads(foe, gun, dt);
        if gun.shelter.is_some() && self.player.hp <= 0. {
            gun.lower(foe, max(foe.cool, 0.48));
            return;
        }
        if gun.shelter.is_some() && self.defend_cache(foe, gun) {
            return;
        }
        // A Conquest soldier can move while changing magazines. Breaking aim to escape an incoming round
        // cancels that burst completely, so acquiring the squad again always gives the whole warning.
        if foe.march.is_some() && (loading || self.in_danger(foe)) {
            if foe.status == Status::Attack {
                gun.lower(foe, max(foe.cool, 0.48));
            }
            return self.march(foe, gun, dt);
        }
        if loading {
            return;
        }
        // A round past the shoulder does not turn a Major aside; one that lands does.
        if foe.hurt > 0. || foe.rank < Rank::Major && self.near_miss(foe) {
            gun.suppressed = if foe.hurt > 0. { 0.88 } else { max(0.48, gun.suppressed) };
            gun.think = 0.;
        }
        let me = self.player;
        // With none of the squad on their feet there is nobody to aim at.
        if me.hp <= 0. && foe.march.is_some() {
            if foe.status == Status::Attack {
                gun.lower(foe, 0.48);
            }
            return self.march(foe, gun, dt);
        }
        let chest = [me.x, me.y - if me.motion.low { 0.22 } else { 0.35 }, me.z];
        let muzzle = [foe.x, MUZZLE + self.rifle_origin(foe), foe.z];
        if gun.blade {
            return self.swing(foe, gun, chest, dt);
        }
        if foe.status == Status::Attack {
            if !gun.locked(foe.age) {
                gun.aim = chest;
                gun.facing = libm::atan2(me.x - foe.x, foe.z - me.z);
            }
            let moved = hypot(&[chest[0] - gun.aim[0], chest[2] - gun.aim[2]]);
            if gun.suppressed > 0.
                || self.near(foe.x, foe.z) < BREAK_RANGE
                || moved > 3.
                || !self.rifle_sight(muzzle, chest)
                || !self.rifle_sight(muzzle, gun.aim)
            {
                gun.lower(foe, 0.48);
            } else if foe.age >= issue.ready + f64::from(gun.burst) * issue.interval {
                self.rifle_shot(foe, gun, muzzle);
            }
            return;
        }
        let recoil = if gun.issued() && gun.burst > 0 { min(0.14, issue.interval) } else { 0.14 };
        if gun.fired.is_some_and(|fired| self.t - fired < recoil) {
            return;
        }
        // Sheathing the Honorblade reserves a short opening to back out and raise the
        // rifle. Spending that opening on a roll can chain the guard back into melee.
        if foe.cool <= 0. && gun.guard <= self.t && gun.suppressed <= 0. && foe.march.is_none_or(|march| !march.tends())
        {
            foe.rifle = Some(*gun);
            if self.special(foe) {
                *gun = foe.rifle.unwrap_or(*gun);
                return;
            }
        }
        if self.draw_blade(foe, gun, chest) {
            return;
        }
        let to = [me.x, me.motion.height, me.z];
        let distance = self.near(foe.x, foe.z);
        let upstairs =
            self.land.as_deref().is_some_and(|land| land.upstairs(to) || land.upstairs([foe.x, foe.lift, foe.z]));
        let pursue = gun.shelter.is_none()
            && upstairs
            && (distance < 16. || foe.march.is_none())
            && foe.march.is_none_or(|march| march.prefers(distance));
        let sees = pursue && (RAISE_RANGE..issue.range).contains(&distance) && self.rifle_sight(muzzle, chest);
        if pursue && !sees && self.stair_step(foe, gun, to, foe.prey, WALK_PACE * issue.pace * dt) {
            return;
        }
        if gun.shelter.is_none() && !sees && self.goes_up(foe, gun, dt) {
            return;
        }
        if gun.think <= 0. {
            gun.think = 0.17 + 0.018 * f64::from(foe.id % 5);
            let dist = self.near(foe.x, foe.z);
            let visible = dist < issue.sight && self.rifle_sight(muzzle, chest);
            let marched = foe.march.is_some();
            if let Some(march) = &mut foe.march {
                march.saw(visible.then_some([me.x, me.z]), self.t);
            }
            if visible
                && foe.march.is_none_or(|march| march.prefers(dist))
                && (RAISE_RANGE..issue.range).contains(&dist)
                && foe.cool <= 0.
                && gun.suppressed <= 0.
                && self.opening(gun.class)
                && !self.ally_in_lane(foe.id, muzzle, delta(muzzle, chest), 1.)
            {
                gun.aim = chest;
                gun.facing = libm::atan2(me.x - foe.x, foe.z - me.z);
                if marched {
                    // A burst at another army's man is not this one.
                    gun.burst = 0;
                }
                foe.status = Status::Attack;
                foe.round += 1;
                foe.wind = true;
                foe.dealt = false;
                foe.age = 0.;
                return;
            }
            if !marched {
                self.choose_course(foe, gun, visible);
            }
        }
        if sees && self.stair_step(foe, gun, to, foe.prey, 0.) {
            return;
        }
        if foe.march.is_some() {
            self.march(foe, gun, dt);
        } else {
            self.rifle_move(foe, gun, dt);
        }
    }
}

#[cfg(test)]
mod rally_tests;

impl Rifle {
    pub(crate) fn special_rounds(self) -> u32 {
        self.rounds
    }
    pub(crate) fn spend_special(&mut self) {
        self.rounds = self.rounds.saturating_sub(1);
    }
    pub(crate) fn end_special(&mut self, cool: &mut f64) {
        self.burst = 0;
        if self.rounds == 0 {
            self.reloading = true;
            *cool = self.issue().reload + 0.14;
        }
    }
}
