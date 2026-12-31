//! A shot: logic.js's `shoot()`, what it can strike (`target(e)`: the Bulwark's organs where its sprite shows them and
//! its armour, its brood's pods, the pressure cells by `cellRay(m, p)`), and `rupture(m)`, a cell's blast.

use crate::bounds::half;
use crate::events::Command;
use crate::foes::{bulwark_point, bulwark_sites};
use crate::land::FAR;
use crate::maths::{angle, clamp, ease, hypot, max, min, mix, unit};
use crate::parts::{Action, Echo, Enemy, HitKind, Player, Pod, Rage, Stain, Status, Trace, Wound};
use crate::run::Run;
use crate::tables::{BULWARK_ASPECT, Gun, Kind, LOCK, STORES, Store};
use crate::vehicle::gunner::HEALTH;

/// What a shot would strike of an enemy or a pod: how deep along the look, the Bulwark's organ, whether armour turns
/// it, and where it lands, where the target's pose fixes that.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Struck {
    pub dist: f64,
    pub part: Option<usize>,
    pub shield: bool,
    pub point: Option<[f64; 3]>,
}

/// What a shot struck: an enemy of the host, or a pod of the brood, by its place in each.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Struck2 {
    Foe(usize),
    Pod(usize),
    Section(crate::conquest::Reservist),
    Falling(usize, &'static str, i8),
}

/// A physical obstruction stops the round even if it is a friendly hull or a wreck.
#[derive(Clone, Copy, Debug)]
struct Surface {
    dist: f64,
    hull: Option<u32>,
}

/// `vitalEcho(e, j, t)`: an organ's meter as it fades from its last hit to what is left.
#[must_use]
pub fn vital_echo(foe: &Enemy, j: usize, t: f64) -> f64 {
    match foe.echo.and_then(|echo| echo[j]) {
        Some(recent) => mix(recent.was, foe.parts[j], ease((t - recent.born - 0.09) / 0.36)),
        None => foe.parts[j],
    }
}

/// `cellRay(m, p)`: how far along the look the shot meets a cell's caps or side, exactly; infinity if it misses.
#[must_use]
pub fn cell_ray(store: Store, me: &Player) -> f64 {
    let (dx, dz) = (store.x - me.x, store.z - me.z);
    let (sin, cos) = (libm::sin(me.yaw), libm::cos(me.yaw));
    let ahead = dx * sin - dz * cos;
    let side = dx * cos + dz * sin;
    if side.abs() > 0.343 {
        return f64::INFINITY;
    }
    let reach = roots::sqrt(max(0.0, 0.343 * 0.343 - side * side));
    let tan = libm::tan(me.pitch);
    let slope = if tan == 0.0 || tan.is_nan() { 1e-12 } else { tan };
    let (a, b) = ((0.09 - me.y) / slope, (1.39 - me.y) / slope);
    let start = max(max(0.04, ahead - reach), min(a, b));
    if start <= min(ahead + reach, max(a, b)) { start } else { f64::INFINITY }
}

impl Run {
    /// Where the look meets the ground under `(x, z)`: across it, how deep along it, and how high it is there; none
    /// behind the player or too far to the side.
    pub(crate) fn sight(&self, x: f64, z: f64) -> Option<(f64, f64, f64, f64)> {
        let me = &self.player;
        let (dx, dz) = (x - me.x, z - me.z);
        let dist = hypot(&[dx, dz]);
        let a = angle(libm::atan2(dx, -dz) - me.yaw);
        let depth = libm::cos(a) * dist;
        let h = me.y + libm::tan(me.pitch) * depth;
        if depth <= 0.0 || a.abs() > 1.32 {
            return None;
        }
        Some((libm::sin(a) * dist, depth, h, dist))
    }

    /// `target(pod)`: a raised pod takes a round once it has filled its volume, until it hatches or is cancelled.
    #[must_use]
    pub fn target_pod(&self, pod: &Pod) -> Option<Struck> {
        let (x, depth, h, _) = self.sight(pod.x, pod.z)?;
        if pod.cancelled.is_some() || pod.hatched.is_some() || self.t - pod.born < 0.18 {
            return None;
        }
        let extra = if self.options.assist { 0.11 } else { 0.0 };
        let inside = x.abs() < 0.54 + extra && h >= -0.04 && h <= 0.87 + extra;
        inside.then(|| Struck {
            dist: depth,
            part: None,
            shield: false,
            point: Some([pod.x, clamp(h, 0.12, 0.84), pod.z]),
        })
    }

    /// `target(e)`: what a shot along the look would strike of `e`, if anything.
    #[must_use]
    pub fn target(&self, foe: &Enemy) -> Option<Struck> {
        if foe.phased() || foe.brood_id.is_some() && foe.appearance < 0.42 {
            return None;
        }
        if let Some(gait) = foe.gait {
            return self.guard_target(foe, gait);
        }
        let (x, depth, h, dist) = self.sight(foe.x, foe.z)?;
        let assist = self.options.assist;
        if foe.kind == Kind::Bulwark {
            let tall = Kind::Bulwark.size();
            let wide = tall * BULWARK_ASPECT;
            for (j, site) in bulwark_sites(foe, self.t).into_iter().enumerate() {
                if foe.mask & (1 << j) != 0 {
                    continue;
                }
                let point = bulwark_point(foe, site, self.player.yaw);
                let z = hypot(&[x + (site[0] - 0.5) * wide, h - point[1]]);
                if z < site[2] * tall * if assist { 1.68 } else { 1.11 } {
                    let shield = j == 2 && foe.mask & 3 != 3;
                    return Some(Struck { dist: depth, part: Some(j), shield, point: Some(point) });
                }
            }
            if x.abs() < wide * 0.45 && h > foe.lift && h < foe.lift + tall * 0.94 {
                return Some(Struck { dist: depth, part: None, shield: true, point: None });
            }
        } else {
            // Aim in the same ground-relative frame as the creature's feet.
            if foe.kind == Kind::Soldier {
                let h = h - self.rifle_origin(foe);
                let extra = if assist { 0.06 + min(17., dist) * 0.009 } else { 0. };
                let wide = if h > 1.53 {
                    0.19
                } else if h > 0.87 {
                    0.39
                } else {
                    0.28
                };
                if x.abs() < wide + extra && h >= 0. && h <= foe.size() + extra {
                    return Some(Struck { dist: depth, part: None, shield: false, point: None });
                }
                return None;
            }
            let h = h + self.ground_dig(foe.x, foe.z, foe.lift) - foe.lift - foe.ordeal.up();
            if foe.shrike.is_some() {
                return crate::shrike::target_body(x, h, depth, dist, assist);
            }
            let bug = foe.kind == Kind::Skitter;
            let extra = if assist { 0.085 + min(16.0, dist) * 0.025 } else { 0.0 };
            let (wide, tall) = match foe.kind {
                Kind::Nest => (0.9, 1.4),
                Kind::Skitter => (0.49, 0.86),
                _ => (0.41 * foe.scale(), 1.88 * foe.scale()),
            };
            let lift = if assist && bug { 0.5 } else { 0.0 };
            let inside = x.abs() < wide + extra && h >= -0.08 - extra && h < tall + extra + lift;
            if inside {
                return Some(Struck { dist: depth, part: None, shield: false, point: None });
            }
        }
        None
    }

    /// `shoot()`.
    pub(crate) fn shoot(&mut self) {
        let Some(gun) = self.gun else { return };
        let arms = self.arms(gun);
        let busy = !matches!(self.action, Action::Idle | Action::Fire);
        // Fuel and grenades have rules of their own (`ordnance/heavy.rs`).
        if busy || self.dead || matches!(gun, Gun::Flamethrower | Gun::Lobber) {
            return;
        }
        let shot = if let Some(kit) = self.equipped(gun) {
            let Some(shot) = self.armory_round(kit) else { return };
            self.count_round(None);
            Some(shot)
        } else {
            if self.action == Action::Fire && self.act < arms.interval {
                return;
            }
            let rounds = self.rounds(gun).unwrap_or(0);
            if rounds == 0 {
                if gun == Gun::Gatling && self.brings() {
                    self.empty_trigger(gun);
                } else {
                    self.command(Command::Reload);
                }
                return;
            }
            self.load(gun, rounds - 1);
            None
        };
        self.pose(Action::Fire);
        self.sprint = false;
        self.sound(arms.fx);
        self.recoil = match gun {
            Gun::Gatling => 0.56,
            Gun::Dorset => 1.0,
            _ => 0.74,
        };
        self.shake = max(self.shake, if gun == Gun::Gatling { 0.073 } else { 0.05 });
        let mut best: Option<(Struck2, Struck)> = None;
        for (index, foe) in self.host.iter().enumerate() {
            if foe.hp <= 0.0 || foe.t < 0.0 {
                continue;
            }
            if let Some(struck) = self.target(foe)
                && best.is_none_or(|(_, best)| struck.dist < best.dist)
            {
                best = Some((Struck2::Foe(index), struck));
            }
        }
        for (index, pod) in self.brood.iter().enumerate() {
            if let Some(struck) = self.target_pod(pod)
                && best.is_none_or(|(_, best)| struck.dist < best.dist)
            {
                best = Some((Struck2::Pod(index), struck));
            }
        }
        if let Some((man, struck)) = self.reserve_target(best.map_or(f64::INFINITY, |(_, hit)| hit.dist)) {
            best = Some((Struck2::Section(man), struck));
        }
        // A slow fall can take one more impact. It must never steal a shot
        // intended for a living target, or restart when the actor has settled.
        if best.is_none() && self.outside() {
            for (index, foe) in self.host.iter().enumerate() {
                if foe.kind == Kind::Soldier
                    && foe.hp <= 0.
                    && let Some((across, dist, y, _)) = self.sight(foe.x, foe.z)
                    && best.is_none_or(|(_, choice)| dist < choice.dist)
                    && let Some((zone, side)) = self.finish_site(foe, -across, y)
                {
                    let site = Struck { dist, part: None, shield: false, point: None };
                    best = Some((Struck2::Falling(index, zone, side), site));
                }
            }
        }
        let me = self.player;
        let (sin, cos, tan) = (libm::sin(me.yaw), libm::cos(me.yaw), libm::tan(me.pitch));
        let ray = [sin, tan, -cos];
        let target = best.map(|(_, struck)| struck.dist).filter(|depth| *depth > 0.);
        let stop = self.surface_hit(ray, target);
        let mut dist = target.unwrap_or(FAR);
        if let Some(surface) = stop {
            best = None;
            dist = surface.dist;
        }
        let (mut x, mut y, mut z) = (me.x + dist * sin, me.y + dist * tan, me.z - dist * cos);
        let mut cell = None;
        for store in STORES {
            if !store.cell || !self.stocked(&store) {
                continue;
            }
            let at = cell_ray(store, &me);
            if at < dist {
                dist = at;
                cell = Some(store);
            }
        }
        let beam = gun == Gun::Saturnian;
        // Use the same nearest obstruction for impacts, targets and pressure cells.
        let force = match gun {
            _ if self.guessed() => 0,
            Gun::Gatling => 2,
            _ => 1,
        };
        if let Some([px, py, pz]) = self.shoot_cover([me.x, me.y, me.z], [sin, tan, -cos], dist, force) {
            self.trace =
                Some(Trace { x: px, y: py, z: pz, born: self.t, beam, kind: gun, impact: true, organic: false });
            return;
        }
        if let Some(cell) = cell {
            let (x, y, z) = (me.x + dist * sin, me.y + dist * tan, me.z - dist * cos);
            self.trace = Some(Trace { x, y, z, born: self.t, beam, kind: gun, impact: true, organic: false });
            if self.guessed() {
                return;
            }
            let old = self.kills;
            self.rupture(cell);
            self.hit = 1.0;
            self.hit_kind = if self.kills > old { HitKind::Kill } else { HitKind::Hit };
            return;
        }
        // The impact and its fragments keep the pose the round met.
        if let Some((_, Struck { point: Some(point), .. })) = best {
            [x, y, z] = point;
        }
        let impact = best.is_some() || stop.is_some();
        let organic = best.is_some_and(|(_, struck)| !struck.shield);
        self.trace = Some(Trace { x, y, z, born: self.t, beam, kind: gun, impact, organic });
        if self.guessed() {
            return;
        }
        let Some((struck, best)) = best else {
            if let Some(id) = stop.and_then(|surface| surface.hull) {
                let light = if gun == Gun::Gatling { 1.5 } else { 2.0 };
                // The surface depth parameter is horizontal. Armour falloff uses
                // the length of the ray to the actual hull contact in metres.
                let points = shot.map_or(light * HEALTH, |shot| shot.weight(dist * hypot(&ray)));
                if self.shoot_hull(id, points, [x, y, z]) {
                    return;
                }
            }
            if impact {
                if dist < 24.0 {
                    self.sound_at("ricochet", x, z);
                }
                if y < self.grade(x, z) + 0.045 {
                    let radius = 0.155 + self.scatter.draw() * 0.07;
                    self.stain(x, z, Stain::Scorch, radius);
                }
                self.burst([x, y, z], if self.outside() { "#c7a884" } else { "#ffc069" }, 8, 3.0);
            }
            return;
        };
        if let Struck2::Falling(index, zone, side) = struck {
            self.finish_fall(index, zone, side, [x, y, z]);
            return;
        }
        self.hit = 1.0;
        self.hit_kind = if best.shield { HitKind::Guard } else { HitKind::Hit };
        if best.shield {
            self.enemy_sound("crack", x, z);
            self.burst([x, y, z], "#e3c49a", 8, 3.0);
            if self.note.as_ref().is_none_or(|note| note.end < self.t) {
                let line = if matches!(struck, Struck2::Foe(index) if self.host[index].mask & 3 == 3) {
                    "Core exposed. Fire at its chest."
                } else {
                    "Armor deflected the shot. Hit the amber shoulders."
                };
                self.com(line.into(), 2.3, "Visor");
            }
            return;
        }
        let index = match struck {
            Struck2::Foe(index) | Struck2::Falling(index, ..) => index,
            Struck2::Section(man) => self.commit_reservist(man),
            Struck2::Pod(index) => {
                let t = self.t;
                let pod = &mut self.brood[index];
                pod.cancelled = Some(t);
                pod.shot = true;
                let (px, pz) = (pod.x, pod.z);
                self.pods_broken += 1;
                self.enemy_sound("crack", px, pz);
                self.burst([x, y, z], "#ba3540", 12, 2.87);
                self.stain(px, pz, Stain::Ichor, 0.71);
                return;
            }
        };
        if let Some(shot) = shot {
            let Some(power) = self.armory_hit(shot, index, best.dist) else {
                self.hit = 0.;
                self.hit_kind = HitKind::None;
                if let Some(trace) = &mut self.trace {
                    trace.organic = false;
                    trace.impact = false;
                }
                return;
            };
            let next = if gun == Gun::Dorset && self.host[index].kind != Kind::Bulwark {
                self.follow_through(index, best.dist, ray)
            } else {
                None
            };
            self.armory_strike(index, gun, power, best.part, [x, y, z]);
            if let Some((index, struck)) = next {
                let at = struck.point.unwrap_or([
                    me.x + struck.dist * sin,
                    me.y + struck.dist * tan,
                    me.z - struck.dist * cos,
                ]);
                self.armory_strike(index, gun, power * 0.45, struck.part, at);
            }
        } else {
            // Three rounds drop a Minor Husk with a called Gatling. The vault keeps its original organ counts.
            let dmg = match gun {
                Gun::Gatling if self.brings() => 1.75,
                Gun::Gatling => 1.5,
                _ => 2.,
            };
            self.bullet_hit(index, gun, dmg, best.part, [x, y, z]);
        }
    }

    /// Find the nearest hull before choosing the length of an empty tracer. Check the entire
    /// segment to that hull or body, including the extra terrain a long or pitched shot crosses.
    fn surface_hit(&self, ray: [f64; 3], target: Option<f64>) -> Option<Surface> {
        let me = self.player;
        let eye = [me.x, me.y, me.z];
        let [sin, tan, dz] = ray;
        let hull = self.first_hull(self.rides_in(), eye, ray, target.unwrap_or(f64::INFINITY));
        let mut dist = hull.map_or_else(|| target.unwrap_or(FAR), |(at, _)| at);
        let mut blocked = false;
        if let Some(land) = &self.land {
            if let Some((_, at)) = land.field.nearest(eye, ray, dist) {
                blocked = true;
                dist = at;
            }
            // Eye rays use horizontal depth. The terrain walker takes metres along the ray.
            let ground = self.land_reach(land, eye, ray, dist * hypot(&ray));
            if ground < dist {
                blocked = true;
                dist = ground;
            }
        } else {
            let ground = self.soil_range(eye, ray);
            if (self.outside() || target.is_none()) && ground < dist {
                blocked = true;
                dist = ground;
            }
            if let Some(hit) = self.wall_hit(eye, ray, dist)
                && (hit < dist || hull.is_none())
            {
                blocked = true;
                dist = hit;
            }
        }
        if !self.outside() {
            let mut i = 0.08;
            while i < dist {
                let (at_x, at_z) = (me.x + sin * i, me.z + dz * i);
                let corridor = !self.profile.drill && crate::passages::section(at_z).is_some();
                if !corridor && at_x.abs() > half(at_z) + 0.3
                    || at_z > if self.profile.drill { 4.9 } else { 434.9 }
                    || at_z < -80.0 && self.door < 0.8
                    || !corridor && me.y + tan * i > if at_z < -52.2 { 9.05 } else { 4.6 }
                {
                    blocked = true;
                    dist = i;
                    break;
                }
                i += 0.18;
            }
        }
        if blocked { Some(Surface { dist, hull: None }) } else { hull.map(|(_, id)| Surface { dist, hull: Some(id) }) }
    }

    /// A Dorset round can carry through one unarmoured target. The body behind it must actually intersect
    /// the shot and be clear of the same terrain, cells, pods and destructible cover as the first contact.
    fn follow_through(&self, first: usize, depth: f64, ray: [f64; 3]) -> Option<(usize, Struck)> {
        let (index, next) = self
            .host
            .iter()
            .enumerate()
            .filter(|(i, foe)| *i != first && foe.hp > 0. && foe.t >= 0.)
            .filter_map(|(i, foe)| self.target(foe).map(|hit| (i, hit)))
            .filter(|(_, hit)| hit.dist >= depth)
            .min_by(|(_, a), (_, b)| a.dist.total_cmp(&b.dist))?;
        let me = &self.player;
        let blocked = next.shield
            || self.surface_hit(ray, Some(next.dist)).is_some()
            || self.barrier_hit([me.x, me.y, me.z], ray, next.dist).is_some()
            || self.damage.nearest([me.x, me.y, me.z], ray, next.dist).is_some()
            || self.brood.iter().any(|pod| self.target_pod(pod).is_some_and(|hit| hit.dist < next.dist))
            || STORES.into_iter().any(|store| store.cell && self.stocked(&store) && cell_ray(store, me) < next.dist);
        (!blocked).then_some((index, next))
    }

    pub(crate) fn bullet_hit(&mut self, index: usize, gun: Gun, dmg: f64, part: Option<usize>, at: [f64; 3]) {
        // The shell is never a fourth damage pool. Discard a stale target if another
        // soldier broke the same organ before this round landed.
        let actor = &self.host[index];
        if actor.kind == Kind::Bulwark
            && part.is_none_or(|site| {
                site >= actor.parts.len() || actor.parts[site] <= 0. || site == 2 && actor.mask & 3 != 3
            })
        {
            return;
        }
        // A hit by a squadmate cannot redirect the collision check for a bolt already in flight.
        if !actor.shrike.is_some_and(crate::shrike::Shrike::released) {
            self.host[index].prey = self.doer();
        }
        let foe = &self.host[index];
        if foe.kind == Kind::Soldier {
            self.rifle_hit(index, gun, dmg, at);
            return;
        }
        if foe.kind != Kind::Bulwark && foe.flicker.is_none() {
            self.enemy_sound("flesh", foe.x, foe.z);
        }
        if let Some(j) = part {
            self.wound(index, j, dmg, at);
        } else {
            self.lattice_hit(index, dmg, at);
        }
        self.alert_shooter(index);
        self.host[index].hurt = 0.16;
        self.burst(at, "#e7472b", 8, 3.0);
        if self.host[index].hp <= 0.0 {
            self.kill(index);
            if !self.mates_doing() {
                self.hit_kind = HitKind::Kill;
            }
        }
    }

    /// A round into the Bulwark's organ `j` at `at`: its meter's trail carried on, and the organ broken at nothing.
    pub(crate) fn wound(&mut self, index: usize, j: usize, dmg: f64, at: [f64; 3]) {
        let t = self.t;
        let foe = &mut self.host[index];
        let yaw = foe.gait.map_or(self.player.yaw, |gait| -gait.bearing);
        let before = foe.hp;
        let braced = crate::foes::braced(foe, t);
        let damage = min(
            foe.parts[j],
            if braced {
                dmg * 0.25
            } else if foe.intent.protected > t {
                dmg * 0.62
            } else {
                dmg
            },
        );
        // Any fading damage from the last hit carries across: a burst of rounds leaves one continuous trail.
        let was = vital_echo(foe, j, t);
        foe.echo.get_or_insert([None; 3])[j] = Some(Echo { was, born: t });
        foe.parts[j] -= damage;
        // Its health is its organs': counted apart, uneven damage leaves a sliver no organ is left to take.
        foe.hp = foe.parts.iter().sum();
        let [x, y, z] = at;
        if foe.parts[j] == 0.0 {
            if j < 2 {
                // `ruptureShoulder`: the first shoulder to break picks the death, and the ejected shell keeps its
                // place in the world from now on.
                foe.first_break.get_or_insert(j);
                foe.wounds.push(Wound { j, x, y, z, yaw, born: t, next: t, n: 0 });
            }
            foe.mask |= 1 << j;
            foe.shattered = Some(t);
            foe.last_break = Some(j as u32);
            let voice = if foe.hp <= 0.0 {
                if foe.first_break == Some(1) { "bwDeathR" } else { "bwDeath" }
            } else if foe.mask == 3 {
                "bwOpen"
            } else {
                "bwCrack"
            };
            let open = foe.mask == 3;
            // The roar fits the opening before the next lock, or is skipped.
            let gap = foe.cool - LOCK;
            let rage = open && !foe.wind && foe.status != Status::Attack && gap >= 0.8;
            if rage {
                foe.rage = Some(Rage { born: t, end: t + min(1.6, gap) });
            }
            let (bx, bz) = (foe.x, foe.z);
            self.enemy_voice("weak", voice, x, z);
            self.burst(at, "#ffbb42", 28, 5.0);
            self.shake = 0.25;
            if open {
                if rage {
                    self.enemy_sound("bwRage", bx, bz);
                }
                self.venn("It’s broken! Target the core!", 3.0);
            }
        } else if braced {
            self.enemy_sound("crack", x, z);
            self.burst(at, "#ffc85a", 8, 2.7);
        } else {
            self.enemy_sound("bwHit", x, z);
        }
        self.report_damage(index, before, at, Some(j));
    }

    /// A cell's pressure wave reaches nearby enemies on this side of the bulkhead.
    pub(crate) fn rupture(&mut self, store: Store) {
        self.used[store.id] = Some(self.t);
        self.blast_cover(store.x, store.z, 0.6);
        self.panned("rupture", self.pan(store.x, store.z));
        self.stain(store.x, store.z, Stain::Fracture, 1.5);
        self.shake = max(self.shake, 0.4 * (1.0 - unit(self.near(store.x, store.z) / 30.0)));
        self.burst([store.x, 0.78, store.z], "#ffe997", 21, 4.74);
        self.burst([store.x, 0.36, store.z], "#f66927", 19, 4.28);
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            if foe.phased() || foe.kind == Kind::Bulwark || foe.hp <= 0.0 && foe.kind != Kind::Soldier || foe.t < 0.0 {
                continue;
            }
            let dist = hypot(&[foe.x - store.x, foe.z - store.z]);
            let line = [foe.x - store.x, foe.lift + foe.size() * 0.78 - 0.6, foe.z - store.z];
            if dist > 4.8 || self.wall_hit([store.x, 0.6, store.z], line, 1.).is_some() {
                continue;
            }
            let damage = if dist < 3.45 { 7.0 } else { 2.0 };
            if foe.kind == Kind::Soldier {
                if self.damage.nearest([store.x, 0.6, store.z], line, 1.).is_none() {
                    self.splash_soldier(index, dist, damage, crate::casualty::Blast::Local);
                }
                continue;
            }
            let height = foe.lift + foe.size() * 0.78 - self.ground_dig(foe.x, foe.z, foe.lift);
            self.lattice_hit(index, damage, [foe.x, height, foe.z]);
            if self.host[index].hp <= 0.0 {
                self.kill(index);
            }
        }
    }
}
