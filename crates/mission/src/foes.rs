//! The enemies: logic.js's `enemy(e, dt)`, how each kind walks, strikes and keeps apart, the Bulwark's locked volleys
//! and its claws on the deck, its wounds' bleeding (`bleed`), and `kill(e)` and `collapse(e, previous)`, a death and
//! the Bulwark's fall on its sprite's clock.

use crate::maths::{clamp, ease, hypot, max, min, mix, unit};
use crate::parts::{Discharge, Drop, Enemy, Shock, Spot, Stain, Status, Volley};
use crate::passages::edges;
use crate::poses::{CELL, hooks_at, points_at};
use crate::run::Run;
use crate::tables::{
    BRACE, BULWARK_ASPECT, BULWARK_FOOT, CONTACT, Kind, LOCK, RECOVER, RUPTURE, SHOULDER, SKULL, WINDUP,
};
use alloc::{vec, vec::Vec};

/// The shutters and core take twenty-two, twenty-two and thirty-six direct Gatling rounds respectively.
/// Keep the balance tied to the three independent rails on the meter.
pub const BULWARK_HEALTH: [f64; 3] = [33.0, 33.0, 54.0];

// Base strides and their variation also price the movement profiles in mesh.
const SKITTER_PACE: f64 = 2.14;
const SKITTER_SURGE: f64 = 1.76;
const HUSK_PACE: f64 = 1.39;
const HUSK_SWAY: f64 = 0.19;
const BULWARK_ADVANCE: f64 = 2.8;
const BULWARK_WOUND_GAIN: f64 = 0.27;

/// Each break sheds a ring of interlocking plates. Rounds chip through them, but the
/// exposed pods or a reload are a better target until they fall away.
pub const CARAPACE: f64 = 1.2;
#[must_use]
pub fn braced(foe: &Enemy, now: f64) -> bool {
    foe.hp > 0.0 && foe.shattered.is_some_and(|broken| now - broken < CARAPACE)
}

/// Locked attack patterns shared with the vault effects. The original single hit, rupture and
/// triple occupy 0 through 2. All six resolve on the same claw contact frame.
const PULSE: u32 = 3;
const RUSH: u32 = 4;
const SCISSORS: u32 = 5;

/// The leading edge races in, braces, then drops both claws together. Retiming a sprite must also
/// move each weak point with its cel. The client samples this same curve in bulwarkPose.
fn attack_clock(phase: u32, age: f64) -> f64 {
    if age >= CONTACT {
        return age;
    }
    let progress = unit(age / CONTACT);
    let ramp = match phase {
        PULSE => progress * progress,
        RUSH => progress * (2.0 - progress),
        SCISSORS => ease(progress),
        _ => return age,
    };
    ramp * CONTACT
}

pub mod mesh;
pub(crate) mod navigation;
pub(crate) mod routing;
use navigation::Field;

/// Close-quarters attacks can clear a low ledge only if the feet have reached its top.
fn blocked(run: &Run, foe: &Enemy) -> bool {
    let me = run.player;
    let height = foe.lift + 0.28;
    run.wall_hit([foe.x, height, foe.z], [me.x - foe.x, me.motion.height - foe.lift, me.z - foe.z], 1.).is_some()
}

fn melee_panel(run: &Run, foe: &Enemy) -> Option<(f64, f64)> {
    let me = run.player;
    [0.25, 0.5, 0.75]
        .into_iter()
        .map(|t| (mix(me.x, foe.x, t), mix(me.z, foe.z, t)))
        .find(|&(x, z)| run.cover_at(x, z) > 0.)
        .or_else(|| run.supporting_panel().map(|panel| (panel.x, panel.z)))
}

/// `areaDist(p, a, b)`: how far a point is from the lane from `a` to `b`.
#[must_use]
pub fn area_dist(x: f64, z: f64, a: Spot, b: Spot) -> f64 {
    let (dx, dz) = (b.x - a.x, b.z - a.z);
    let length = dx * dx + dz * dz;
    let h = unit(((x - a.x) * dx + (z - a.z) * dz) / if length == 0.0 || length.is_nan() { 1.0 } else { length });
    hypot(&[x - a.x - h * dx, z - a.z - h * dz])
}

/// `bulwarkPose(e, t)`: the Bulwark's sprite and how far into it, at the run's clock `t`. A hit shows only between
/// its strikes, which no hit interrupts; the roar spends only the opening left before the next lock.
#[must_use]
pub fn bulwark_pose(foe: &Enemy, t: f64) -> (&'static str, f64) {
    if foe.hp <= 0.0 {
        return (if foe.first_break == Some(1) { "deathR" } else { "death" }, foe.age);
    }
    if foe.status == Status::Attack {
        let phase = foe.volley.as_ref().map_or(0, |cast| cast.phase);
        return ("attack", attack_clock(phase, foe.age));
    }
    if let Some(volley) = foe.volley.as_ref().filter(|_| foe.wind) {
        let lock = volley.finish - volley.start - CONTACT;
        return ("windup", WINDUP * unit((t - volley.start) / max(0.001, lock)));
    }
    if let Some(rage) = foe.rage.filter(|rage| t < rage.end) {
        return ("rage", 1.6 * unit((t - rage.born) / (rage.end - rage.born)));
    }
    if foe.hurt > 0.0 {
        return ("hit", 0.28 * (1.0 - foe.hurt / 0.16));
    }
    (foe.status.name(), foe.age)
}

/// `bulwarkSites(e, t)`: the organs where the sprite of `bulwarkPose(e, t)` shows them.
#[must_use]
pub fn bulwark_sites(foe: &Enemy, t: f64) -> [[f64; 3]; 3] {
    let (action, age) = bulwark_pose(foe, t);
    points_at(action, age, foe.mask)
}

/// `bulwarkPoint(e, [u, v], yaw)`: a point of the Bulwark's billboard in the world, turned to `yaw`, sunk as it
/// rises from the deck.
#[must_use]
pub fn bulwark_point(foe: &Enemy, [across, high, _]: [f64; 3], yaw: f64) -> [f64; 3] {
    let h = Kind::Bulwark.size();
    let offset = (across - 0.5) * h * BULWARK_ASPECT;
    let base = -(1.0 - ease(foe.appearance)) * h * 0.85;
    [foe.x + libm::cos(yaw) * offset, base + h * (high - BULWARK_FOOT), foe.z + libm::sin(yaw) * offset]
}

impl Run {
    /// Advance the shared surface once. Build at most one fallback field if a direction is still pending.
    pub(crate) fn pursue(&mut self, dt: f64) {
        self.prepare_routes();
        let mut field = None;
        for index in 0..self.host.len() {
            let mut enemy = self.host[index].clone();
            self.move_enemy(index, &mut enemy, dt, &mut field);
            self.host[index] = enemy;
        }
        if self.outside() {
            self.settle_field();
        }
    }

    fn move_enemy(&mut self, index: usize, foe: &mut Enemy, dt: f64, field: &mut Option<Field>) {
        let me = self.player;
        let (boss, bug) = (foe.kind == Kind::Bulwark, foe.kind == Kind::Skitter);
        if boss && !foe.wounds.is_empty() && (foe.hp > 0.0 || !foe.drops.is_empty()) {
            self.bleed(foe);
        }
        if boss && foe.hp <= 0.0 {
            let prev = foe.age;
            foe.age = self.t - foe.down_at.unwrap_or(f64::NAN);
            if prev < SKULL {
                self.collapse(foe, prev);
            }
            return;
        }
        foe.t += dt;
        foe.age += dt;
        foe.hurt = max(0.0, foe.hurt - dt);
        if foe.kind == Kind::Soldier {
            self.advance_injury(foe);
        }
        foe.appearance = unit(foe.appearance + dt * 3.6);
        if let Some(contact) = foe.contact
            && contact.entering(self, foe, dt)
        {
            return;
        }
        if foe.hp <= 0.0 || foe.t < 0.0 {
            if foe.t < 0.0 {
                foe.appearance = 0.0;
            }
            return;
        }
        if foe.stagger.is_some_and(|at| self.t - at < 0.48) {
            return;
        }
        foe.cool -= dt;
        if foe.kind == Kind::Soldier {
            return self.rifleman(foe, dt);
        }
        let dist = max(0.01, self.near(foe.x, foe.z));
        let (vx, vz) = ((me.x - foe.x) / dist, (me.z - foe.z) / dist);
        // A hatchling is seen, and can be shot, before it starts its chase.
        if foe.brood_id.is_some() && foe.t < 0.32 {
            return;
        }
        let within_reach = (me.motion.height - foe.lift).abs() < if bug { 0.7 } else { 1.52 };
        if foe.status == Status::Attack {
            if boss
                && !foe.dealt
                && let Some(volley) = foe.volley.as_ref().filter(|cast| cast.phase == RUSH)
            {
                // A dash uses the recorded attack axis, never the player's new position.
                // Drive off the rear legs, brake short of the lock point and plant before impact.
                let [a, b] = volley.tracks[0];
                let span = max(0.001, hypot(&[b.x - a.x, b.z - a.z]));
                let distance = clamp(span - 3.65, 0.0, 6.8);
                let fraction = distance * ease(foe.age / (CONTACT - 0.055)) / span;
                foe.x = clamp(mix(a.x, b.x, fraction), -5.1, 5.1);
                foe.z = clamp(mix(a.z, b.z, fraction), -76.5, -56.2);
                if self.cover_at(foe.x, foe.z) > 0.0 {
                    self.smash_cover(foe.x, foe.z);
                }
            }
            if !foe.dealt && foe.age >= if boss { CONTACT } else { 0.45 } {
                foe.dealt = true;
                if boss {
                    self.shake = 0.25;
                    self.panned("bwSlam", self.pan(foe.x, foe.z));
                    if let Some(volley) = foe.volley.clone() {
                        // The claws' ground contacts are fixed on the tick of the strike.
                        let me = self.player;
                        let claw_hits = hooks_at("attack", CONTACT, foe.mask).map(|[cx, cy]| {
                            let h = Kind::Bulwark.size() / CELL[1];
                            let (along, py) = ((cx + 0.5 - 104.0) * h, (164.0 - cy - 0.5) * h);
                            let reach = (me.y - 0.063) / (me.y - py);
                            let (cos, sin) = (libm::cos(me.yaw), libm::sin(me.yaw));
                            [me.x + (foe.x + cos * along - me.x) * reach, me.z + (foe.z + sin * along - me.z) * reach]
                        });
                        self.shock = Some(Shock {
                            volley: volley.clone(),
                            born: self.t,
                            contact_x: foe.x,
                            contact_z: foe.z,
                            contact_yaw: me.yaw,
                            contact_mask: foe.mask,
                            claw_hits,
                        });
                        self.alarm = 0.0;
                        let caught = volley.tracks.iter().any(|[a, b]| area_dist(me.x, me.z, *a, *b) <= volley.radius);
                        // The low wave alone may be cleared vertically. Test feet, not eye bob.
                        let above = volley.phase == PULSE && me.motion.height >= 0.25;
                        if caught && !above {
                            self.harm(foe.x, foe.z, volley.power);
                        }
                        for [origin, tip] in &volley.tracks {
                            let (x, z) = (mix(origin.x, tip.x, 0.56), mix(origin.z, tip.z, 0.56));
                            self.burst([x, 0.27, z], "#fc6b32", 16, 4.4);
                            self.stain(x, z, Stain::Fracture, 1.46);
                        }
                    }
                } else if dist < (if bug { 1.7 } else { 2.18 }) && !blocked(self, foe) {
                    // A bite through a barricade would make the player's cover meaningless.
                    if let Some((x, z)) = melee_panel(self, foe) {
                        if !bug {
                            self.smash_cover(x, z);
                        }
                    } else if within_reach {
                        self.harm(foe.x, foe.z, if bug { 7.0 } else { 13.0 });
                    }
                }
            }
            if foe.age > if boss { RECOVER } else { 0.87 } {
                foe.status = Status::Walk;
                foe.age = 0.0;
                foe.cool = match (boss, bug) {
                    (true, _) if self.options.story => 2.32,
                    (true, _) if foe.mask == 3 => 1.33,
                    (true, _) if foe.mask != 0 => 1.85,
                    (true, _) => 1.97,
                    (false, true) => 0.76,
                    (false, false) => 1.1,
                };
            }
            return;
        }
        if boss {
            self.bulwark(foe, dist, vx, vz, dt);
            return;
        }
        let obstructed = dist < 1.5 && blocked(self, foe) || bug && dist < 1.1 && melee_panel(self, foe).is_some();
        let can_strike = !obstructed && (!bug || within_reach);
        if can_strike && dist < if bug { 1.06 } else { 1.45 } && foe.cool <= 0.0 && !self.stage.strafe {
            foe.status = Status::Attack;
            foe.dealt = false;
            foe.age = 0.0;
            self.sound(if bug { "skitter" } else { "husk" });
        } else if (obstructed || dist > if bug { 0.78 } else { 1.05 }) && !self.stage.stand_down {
            // Skitterlings bunch, peel away and dash in short strides; husks advance in alternating footfalls.
            let mut speed = if bug {
                let surge = max(0.0, libm::sin(foe.t * 4.12 + f64::from(foe.id)));
                SKITTER_PACE + libm::pow(surge, 4.0) * SKITTER_SURGE
            } else {
                HUSK_PACE + HUSK_SWAY * libm::sin(foe.t * 6.55)
            };
            let flank = if bug && dist > 3.0 {
                libm::sin(f64::from(foe.id) * 21.2 + foe.t * 2.36) * min(0.9, dist * 0.12)
            } else {
                0.0
            };
            let flank = if let Some(contact) = foe.contact {
                let (pace, sidestep) = contact.stride(foe.t, speed);
                speed = pace;
                sidestep
            } else {
                flank
            };
            if bug && dist < 2.18 && foe.cool <= 0.0 {
                speed *= 1.48;
            }
            if self.stage.strafe {
                speed *= 0.42;
            }
            let gallery = !self.outside() && foe.brood_id.is_none();
            let detour = gallery && navigation::detour(self, foe.x, foe.z, bug);
            let (dx, dz) = if detour {
                self.route_direction(foe.x, foe.z)
                    .unwrap_or_else(|| field.get_or_insert_with(|| Field::to(self, me.x, me.z)).pursuit(foe.x, foe.z))
            } else {
                (vx, vz)
            };
            let flank = if detour { 0. } else { flank };
            let (mut sx, mut sz) = (dx * speed - dz * flank, dz * speed + dx * flank);
            let nose = (foe.x + sx * 0.27 / speed, foe.z + sz * 0.27 / speed);
            if self.cover_at(nose.0, nose.1) > 0.0 && !(detour && bug) {
                if bug {
                    // The hangar walls run north-south, the field ones east-west. Each
                    // skitter keeps its chosen side until an edge or a broken panel frees it.
                    let slip = if foe.id % 2 == 1 { -speed } else { speed };
                    (sx, sz) = if self.outside() { (slip, 0.0) } else { (0.0, slip) };
                } else {
                    self.smash_cover(nose.0, nose.1);
                }
            }
            let next_z = foe.z + dt * sz;
            foe.x += dt * sx;
            let (lo, hi) = edges(next_z, 0.2);
            if self.outside() || (lo..=hi).contains(&foe.x) {
                foe.z = next_z;
            }
            for (other, peer) in self.host.iter().enumerate() {
                if other == index || peer.hp <= 0.0 || peer.t <= 0.0 {
                    continue;
                }
                let gap = hypot(&[foe.x - peer.x, foe.z - peer.z]);
                if gap > 0.001 && gap < 0.91 {
                    let push = min(dt * 2.0, (0.91 - gap) / 2.0) / gap; // More bounces a pressing crowd every tick.
                    (foe.x, foe.z) = (foe.x + (foe.x - peer.x) * push, foe.z + (foe.z - peer.z) * push);
                }
            }
            if !self.outside() {
                // Crowd separation must not snap foes through the side of a bulkhead.
                let (low, high) = edges(foe.z, 0.2);
                if !(low..=high).contains(&foe.x) {
                    foe.z = self.host[index].z;
                }
                let (low, high) = edges(foe.z, 0.2);
                foe.x = clamp(foe.x, low, high);
                foe.z = min(434.2, foe.z);
            }
            let floor = if bug { 0.65 } else { 0.86 };
            if self.near(foe.x, foe.z) < floor {
                foe.x = me.x - vx * floor;
                foe.z = me.z - vz * floor;
            }
            if !gallery && self.cover_at(foe.x, foe.z) > 0.0 {
                (foe.x, foe.z) = (self.host[index].x, self.host[index].z);
            }
            if gallery {
                let old = &self.host[index];
                let clear = |x, z| navigation::free(self, x, z) && self.cover_at(x, z) == 0.;
                if !clear(foe.x, foe.z) {
                    if clear(old.x, foe.z) {
                        foe.x = old.x;
                    } else if clear(foe.x, old.z) {
                        foe.z = old.z;
                    } else {
                        (foe.x, foe.z) = (old.x, old.z);
                    }
                }
                foe.lift = navigation::footing(foe.x, foe.z);
            }
            if foe.brood_id.is_some() {
                foe.x = clamp(foe.x, -7.14, 7.14);
                foe.z = clamp(foe.z, -79.01, -53.03);
            }
        }
    }

    /// The Bulwark between strikes: it locks a volley at the player as its cooldown runs low, strikes when it runs
    /// out, and otherwise closes in or waits.
    fn bulwark(&mut self, foe: &mut Enemy, dist: f64, vx: f64, vz: f64, dt: f64) {
        let me = self.player;
        if foe.cool <= LOCK && !foe.wind {
            let side = libm::cos(libm::atan2(vz, vx));
            let off = libm::sin(libm::atan2(vz, vx));
            let point = |along: f64, w: f64| Spot {
                x: clamp(me.x + side * along - off * w, -7.26, 7.26),
                z: clamp(me.z + off * along + side * w, -78.7, -53.1),
            };
            let base: u32 = match foe.mask {
                0 => 0,
                3 => 2,
                _ => 1,
            };
            // One readable opening slam, then change the required direction of escape. A charge
            // at point-blank range would swallow the camera, so feint with crossing cuts instead.
            let phase = match foe.round % 5 {
                1 if dist > 5.3 => RUSH,
                1 | 4 => SCISSORS,
                2 => PULSE,
                _ => base,
            };
            let here = point(0.0, 0.0);
            // A lock never moves once the charge begins. Keep scissors split at the aim point so
            // clipping their long tips at a wall can never shift the promised point of impact.
            let tracks: Vec<[Spot; 2]> = match phase {
                0 => vec![[here, here]],
                1 => vec![[point(-min(dist - 1.0, 12.0), 0.0), point(3.8, 0.0)]],
                RUSH => vec![[Spot { x: foe.x, z: foe.z }, here]],
                PULSE => vec![[point(0.0, -7.2), here], [here, point(0.0, 7.2)]],
                SCISSORS => [-1.0, 1.0]
                    .into_iter()
                    .flat_map(|sign| [[point(-5.4, sign * 4.25), here], [here, point(5.4, -sign * 4.25)]])
                    .collect(),
                _ => [-3.75, 0.0, 3.75].map(|w| [point(-min(dist - 1.0, 9.0), w), point(3.4, w)]).to_vec(),
            };
            let at = phase as usize;
            let volley = Volley {
                tracks,
                phase,
                radius: [1.89, 1.25, 0.96, 1.47, 1.72, 0.89][at],
                power: [21.0, 27.0, 31.0, 32.0, 36.0, 34.0][at],
                start: self.t,
                finish: self.t + foe.cool + CONTACT,
            };
            self.alarm = volley.finish;
            foe.volley = Some(volley);
            foe.wind = true;
            foe.round += 1;
            self.panned("bwWindup", self.pan(foe.x, foe.z));
        }
        if foe.cool <= 0.0 {
            foe.status = Status::Attack;
            foe.age = 0.0;
            foe.wind = false;
            foe.dealt = false;
        } else if !foe.wind {
            // Close in long, planted strides. After contact circle across the old aim, and
            // withdraw if the player pushes inside the reach of the talons.
            let pace = 1.0 + BULWARK_WOUND_GAIN * f64::from(foe.mask.count_ones());
            let step = pace * (1.0 + 0.19 * libm::sin(foe.t * 9.4));
            let closing = clamp((dist - 5.7) * 1.42, -2.95, BULWARK_ADVANCE);
            let side = if foe.round == 0 {
                0.0
            } else if foe.round.is_multiple_of(2) {
                -1.86
            } else {
                1.86
            };
            let idle = foe.round == 0 && (4.5..6.3).contains(&dist) || foe.rage.is_some_and(|rage| self.t < rage.end);
            let status = if idle { Status::Idle } else { Status::Walk };
            if foe.status != status {
                foe.status = status;
                foe.age = 0.0;
            }
            if !idle {
                foe.x = clamp(foe.x + (vx * closing - vz * side) * dt * step, -5.1, 5.1);
                foe.z = clamp(foe.z + (vz * closing + vx * side) * dt * step, -76.5, -56.2);
            }
        }
    }

    /// `kill(e)` for the enemy at `index`.
    pub(crate) fn kill(&mut self, index: usize) {
        if self.host[index].status != Status::Death {
            self.drop_loot(index);
            self.fell(index);
        }
    }

    /// The scripted strafe shares the death effects but awards no personal drop.
    pub(crate) fn fell(&mut self, index: usize) {
        let t = self.t;
        self.kills += 1;
        self.chain = if t - self.last_kill < 1.24 { self.chain + 1 } else { 1 };
        self.last_kill = t;
        let foe = &mut self.host[index];
        foe.status = Status::Death;
        foe.age = 0.0;
        foe.hp = 0.0;
        let (kind, x, z, lift) = (foe.kind, foe.x, foe.z, foe.lift);
        if kind == Kind::Soldier {
            // The rig owns the lethal impact, equipment release, landing and foley.
            foe.wind = false;
            foe.down_at = Some(t);
            foe.down_yaw = Some(self.player.yaw);
            return;
        }
        if foe.brood_id.is_some() {
            self.brood_kills += 1;
        }
        if kind == Kind::Bulwark {
            // The lethal core has already burst: the player moves at once, and the last impact opens the gate on
            // the death's clock.
            self.sever_brood();
            let yaw = self.player.yaw;
            let foe = &mut self.host[index];
            foe.wind = false;
            foe.volley = None;
            foe.down_at = Some(t);
            foe.down_yaw = Some(yaw);
            self.shake = max(0.21, self.shake);
            self.boss_felled();
            return;
        }
        self.panned(if kind == Kind::Skitter { "skitterDown" } else { "down" }, self.pan(x, z));
        self.stain(x, z, Stain::Ichor, if kind == Kind::Husk { 1.02 } else { 0.58 });
        self.burst([x, lift + kind.size() * 0.38, z], "#b43827", 14, 3.0);
    }

    /// `collapse(e, previous)`: the Bulwark's fall, each contact fixed in the world once as its clock crosses it.
    fn collapse(&mut self, foe: &Enemy, previous: f64) {
        let crossed = |at: f64| previous < at && foe.age >= at;
        let size = Kind::Bulwark.size();
        let yaw = foe.down_yaw.unwrap_or(f64::NAN);
        if crossed(RUPTURE) {
            // The exact rupture frame, even if this tick crossed several cels.
            let (action, _) = bulwark_pose(foe, self.t);
            let [x, y, z] = bulwark_point(foe, points_at(action, RUPTURE, foe.mask)[2], yaw);
            let down = foe.down_at.unwrap_or(f64::NAN);
            self.discharge = Some(Discharge { x, y, z, born: down + RUPTURE });
            // The death sprite carries these contacts already; the markers stay for replays without doubling them.
            self.fx("blast", self.pan(x, z), None);
            self.shake = max(0.31, self.shake);
            self.burst([x, y, z], "#af3440", 19, 3.7);
            self.stain(x, z, Stain::Ichor, 0.86);
        }
        // The right-first death reaches forward with the right hand; its left wrist bears the weight until the right
        // shoulder lands.
        let alt = foe.first_break == Some(1);
        let contacts = [
            (BRACE, if alt { -71.0 } else { -69.0 }, 0.54, "#9e7450", 8, 0.075, "crack"),
            (SHOULDER, if alt { 54.0 } else { -54.0 }, 1.17, "#9c3331", 13, 0.22, "down"),
            (SKULL, if alt { 11.0 } else { -13.0 }, 1.64, "#822130", 15, 0.15, "flesh"),
        ];
        for (at, pixel, radius, color, count, impulse, sound) in contacts {
            if crossed(at) {
                // From the sprite's pixels to the world once, so the camera turning later cannot move the stains.
                let dx = pixel * size / 172.0;
                let (x, z) = (foe.x + libm::cos(yaw) * dx, foe.z + libm::sin(yaw) * dx);
                self.stain(x, z, Stain::Ichor, radius);
                self.burst([x, 0.12, z], color, count, 1.87);
                self.shake = max(self.shake, impulse);
                self.fx(sound, self.pan(x, z), None);
            }
        }
    }

    /// `bleed(e)`: each broken shoulder's drops, born on its socket where the sprite shows it and falling on their
    /// own arcs, and those that have landed pooled into the seep beneath.
    fn bleed(&mut self, foe: &mut Enemy) {
        let yaw = self.player.yaw;
        // Where each shoulder's socket is on the sprite now; nothing bleeding moves it.
        let sites = bulwark_sites(foe, self.t);
        let sources = [bulwark_point(foe, sites[0], yaw), bulwark_point(foe, sites[1], yaw)];
        for wound in &mut foe.wounds {
            while foe.hp > 0.0 && wound.next <= self.t {
                let n = wound.n;
                wound.n += 1;
                let sign = if wound.j == 0 { -1.0 } else { 1.0 };
                let angle = f64::from(n) * 2.39996 + sign * 0.81;
                let [x, y, z] = sources[wound.j];
                let across = 0.13 * libm::sin(angle);
                let (dx, dz) = (libm::cos(yaw), libm::sin(yaw));
                let side = sign * ((if n < 3 { 1.2 } else { 0.47 }) + 0.31 * libm::cos(angle));
                let speed = 0.43 + 0.32 * libm::sin(angle * 2.0) + if n < 2 { 0.28 } else { 0.0 };
                let (y, vy) = (y - 0.14, if n < 3 { 0.91 } else { 0.04 });
                foe.drops.push(Drop {
                    x: x + across * dx - 0.09 * dz,
                    y,
                    z: z + across * dz + 0.09 * dx,
                    vx: side * dx - speed * dz,
                    vy,
                    vz: side * dz + speed * dx,
                    born: wound.next,
                    amber: n % 5 == 1,
                    flight: (vy + libm::sqrt(vy * vy + 26.4 * (y - 0.04))) / 13.2,
                });
                wound.next += if n < 3 { 0.058 } else { 0.41 + 0.16 * libm::cos(angle * 4.1) };
            }
        }
        for k in (0..foe.drops.len()).rev() {
            let drop = foe.drops[k];
            let flight = drop.flight;
            if self.t - drop.born < flight {
                continue;
            }
            let (x, z) = (drop.x + drop.vx * flight, drop.z + drop.vz * flight);
            let near = |mark: &&mut crate::parts::Mark| hypot(&[x - mark.x, z - mark.z]) < 0.19;
            let pool = self.marks.iter_mut().filter(|mark| mark.kind == Stain::Seep).find(near);
            match pool {
                Some(pool) => pool.radius = min(0.42, pool.radius + 0.041),
                None => self.stain(x, z, Stain::Seep, if drop.amber { 0.145 } else { 0.22 }),
            }
            foe.drops.remove(k);
        }
    }
}
