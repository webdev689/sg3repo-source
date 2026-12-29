//! The enemies: logic.js's `enemy(e, dt)`, how each kind walks, strikes and keeps apart, and `kill(e)`, a death.

use crate::maths::{clamp, ease, hypot, max, min, mix, unit};
use crate::parts::{Enemy, Shock, Spot, Stain, Status};
use crate::passages::edges;
use crate::poses::{CELL, hooks_at};
use crate::run::Run;
use crate::squad::Cause;
use crate::tables::{CONTACT, Kind, RECOVER, SKULL};

/// A nest's. One frag on it is enough, or a magazine and more.
pub(crate) const NEST_HEALTH: f64 = 24.;

mod bite;
mod bulwark;
pub(crate) mod climb;
pub mod mesh;
pub(crate) mod navigation;
mod roam;
pub(crate) mod routing;
pub(crate) mod siege;
pub(crate) mod spoor;
pub(crate) mod steps;
pub(crate) mod throng;
pub(crate) mod well;
use bite::{blocked, melee_panel};
pub use bulwark::{BULWARK_HEALTH, CARAPACE, braced, bulwark_point, bulwark_pose, bulwark_sites};
use bulwark::{PULSE, RUSH};
use navigation::Field;
use steps::{CONTACT_CLOSE, HUSK_PACE, HUSK_SWAY, RECOVER_CLOSE, SKITTER_PACE, SKITTER_SURGE, reach, rest};

/// `areaDist(p, a, b)`: how far a point is from the lane from `a` to `b`.
#[must_use]
pub fn area_dist(x: f64, z: f64, a: Spot, b: Spot) -> f64 {
    let (dx, dz) = (b.x - a.x, b.z - a.z);
    let length = dx * dx + dz * dz;
    let h = unit(((x - a.x) * dx + (z - a.z) * dz) / if length == 0.0 || length.is_nan() { 1.0 } else { length });
    hypot(&[x - a.x - h * dx, z - a.z - h * dz])
}

impl Enemy {
    /// A direct strike against a vehicle, independent of crew or cabin protection.
    pub(crate) fn claw_force(&self) -> f64 {
        steps::harm(self.kind == Kind::Skitter) * self.rank.might()
    }
}

impl Run {
    /// Advance the shared surface once. Build at most one fallback field if a direction is still pending.
    pub(crate) fn pursue(&mut self, dt: f64) {
        self.grip_grace.retain(|&(_, until)| until > self.t);
        self.prepare_routes();
        self.mark_scavenger();
        let mut field = None;
        for index in 0..self.host.len() {
            // The reservation and its endpoints are owned by one actor. Move them through this
            // tick instead of allocating a new cooldown list and volley for every copy of a horde.
            let intent = core::mem::take(&mut self.host[index].intent);
            let mut enemy = self.host[index].clone();
            enemy.intent = intent;
            // A field shockwave can hit several members of the squad. Resolve it in the owner's
            // turn so the individual victims can stand in once each, regardless of who was marked.
            if enemy.kind == Kind::Bulwark && self.outside() {
                self.move_enemy(index, &mut enemy, dt, &mut field);
            } else {
                self.choose_prey(&mut enemy);
                self.go_for(index, &mut enemy, dt, &mut field);
            }
            self.resolve_assault(&mut enemy);
            self.host[index] = enemy;
        }
        if self.outside() {
            self.settle_field();
        }
    }

    pub(crate) fn move_enemy(&mut self, index: usize, foe: &mut Enemy, dt: f64, field: &mut Option<Field>) {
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
        if foe.status != Status::Attack {
            foe.claw_hull = None;
        }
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
        if !foe.committed() && self.scale(foe, dt) {
            return;
        }
        if self.undergo(foe, dt) {
            if foe.committed() {
                foe.intent.cast = None;
                if foe.hp > 0. {
                    foe.status = Status::Idle;
                    foe.cool = 0.55;
                    foe.age = 0.;
                }
            }
            return;
        }
        if foe.hp <= 0.0 || foe.t < 0.0 {
            if foe.t < 0.0 {
                foe.appearance = 0.0;
            }
            return;
        }
        if foe.committed() {
            return;
        }
        if foe.scavenger.is_some() && self.scavenger_contact(foe, dt) {
            return;
        }
        if matches!(foe.kind, Kind::Skitter | Kind::Husk) && self.battle_contact(foe, dt) {
            return;
        }
        if !boss && self.front.is_some() && self.front_contact(foe, dt) {
            return;
        }
        if foe.spoor.is_some() && self.investigate(index, foe, dt) {
            return;
        }
        if foe.kind == Kind::Nest {
            self.special(foe);
            return;
        }
        if !self.roused(index, foe, dt) {
            return;
        }
        if let Some(hunt) = &foe.flicker {
            if !hunt.may_follow(self, foe) || !self.special(foe) {
                self.advance_flicker(foe, dt);
            }
            return;
        }
        if foe.stagger.is_some_and(|at| self.t - at < 0.48) {
            return;
        }
        if boss && self.outside() {
            return self.guard(foe, dt);
        }
        foe.cool -= dt;
        if foe.kind == Kind::Soldier {
            return self.rifleman(foe, dt);
        }
        foe.after = self.quarry(foe, dt);
        if foe.after != siege::Quarry::Player {
            return self.with_operation(|operation, run| {
                if let crate::operation::Operation::Hold(hold) = operation {
                    run.besiege(hold, index, foe, dt);
                }
            });
        }
        let dist = max(0.01, self.near(foe.x, foe.z));
        let (vx, vz) = ((me.x - foe.x) / dist, (me.z - foe.z) / dist);
        // A hatchling is seen, and can be shot, before it starts its chase.
        if foe.brood_id.is_some() && foe.t < 0.32 {
            return;
        }
        if !boss
            && foe.cool <= 0.
            && (foe.round > 0 || !self.stage.teach_attacks && foe.brood_id.is_none())
            && self.special(foe)
        {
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
            if !foe.dealt && foe.age >= if boss { CONTACT } else { CONTACT_CLOSE } {
                foe.dealt = true;
                if boss {
                    self.shake = 0.25;
                    self.enemy_sound("bwSlam", foe.x, foe.z);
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
                            self.harm(Cause::Shockwave, foe.x, foe.z, volley.power);
                        }
                        for [origin, tip] in &volley.tracks {
                            let (x, z) = (mix(origin.x, tip.x, 0.56), mix(origin.z, tip.z, 0.56));
                            self.burst([x, 0.27, z], "#fc6b32", 16, 4.4);
                            self.stain(x, z, Stain::Fracture, 1.46);
                        }
                    }
                } else if foe.claw_hull == self.rides_in() && dist < reach(bug) && !blocked(self, foe) {
                    // A bite through a barricade would make the player's cover meaningless.
                    if let Some((x, z)) = melee_panel(self, foe) {
                        if !bug {
                            self.smash_cover(x, z);
                        }
                    } else if within_reach {
                        // The horde's reduced blows and the burn on contact apply to exposed infantry.
                        let mounted = self.rides_in().is_some();
                        let blow = if mounted { foe.claw_force() } else { self.force(foe, bug) };
                        foe.close_contact(true);
                        self.harm(Cause::Claws, foe.x, foe.z, blow);
                        if !mounted && foe.ordeal.burn > 0. {
                            self.brunt.catch_fire();
                        }
                    }
                }
            }
            if foe.age > if boss { RECOVER } else { RECOVER_CLOSE } {
                foe.status = Status::Walk;
                foe.age = 0.0;
                foe.cool = match (boss, bug) {
                    (true, _) if self.options.story => 2.32,
                    (true, _) if foe.mask == 3 => 1.33,
                    (true, _) if foe.mask != 0 => 1.85,
                    (true, _) => 1.97,
                    (false, bug) => rest(bug),
                };
            }
            return;
        }
        if boss {
            self.bulwark(foe, dist, vx, vz, dt);
            return;
        }
        let obstructed = dist < 1.5 && blocked(self, foe) || bug && dist < 1.1 && melee_panel(self, foe).is_some();
        let up = self.above(foe).filter(|_| bug || melee_panel(self, foe).is_none());
        let perched = self.perched(foe);
        let can_strike = !obstructed && (within_reach || !bug && melee_panel(self, foe).is_some());
        let apart = !within_reach && (perched || up.is_some());
        if can_strike && dist < if bug { 1.06 } else { 1.45 } && foe.cool <= 0.0 && !self.stage.strafe {
            self.bite(foe, bug);
        } else if !self.stage.stand_down
            && !self.follows_stairs(index, foe, bug, dt)
            && (obstructed || apart || dist > if bug { 0.78 } else { 1.05 })
        {
            let mut speed = self.pace(foe, bug);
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
            let walled = (!self.outside() || self.land.is_some()) && foe.brood_id.is_none();
            let (detour, (dx, dz)) = if self.land.is_some() {
                speed *= throng::rush(dist);
                self.course(foe, bug, dist, (vx, vz))
            } else if walled && navigation::detour(self, foe.x, foe.z, bug) {
                // At the foot of what somebody stands on the way ends, and the climb begins.
                let round = self.way_round(foe.x, foe.z, field).filter(|&way| up.is_none() || way != (0., 0.));
                (true, round.unwrap_or((vx, vz)))
            } else {
                (false, (vx, vz))
            };
            if self.climbs(foe, up, dist, [vx, vz], [dx, dz]) {
                return;
            }
            let (detour, (dx, dz)) = match up.and_then(|stand| self.way_out(foe, stand)) {
                Some([x, z]) => (true, (x, z)),
                None => (detour, (dx, dz)),
            };
            let flank = if detour { 0. } else { flank };
            let (mut sx, mut sz) = (dx * speed - dz * flank, dz * speed + dx * flank);
            let nose = (foe.x + sx * 0.27 / speed, foe.z + sz * 0.27 / speed);
            if self.cover_at(nose.0, nose.1) > foe.lift && !(detour && bug) {
                if bug && self.grabs(foe, [sx, sz], None) {
                    return;
                } else if bug {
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
            self.apart(index, foe, dt);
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
            if !perched && up.is_none() && self.near(foe.x, foe.z) < floor {
                foe.x = me.x - vx * floor;
                foe.z = me.z - vz * floor;
            }
            if walled || perched {
                self.keep_clear(index, foe);
            } else if self.cover_at(foe.x, foe.z) > 0.0 {
                (foe.x, foe.z) = (self.host[index].x, self.host[index].z);
            }
            if foe.brood_id.is_some() {
                foe.x = clamp(foe.x, -7.14, 7.14);
                foe.z = clamp(foe.z, -79.01, -53.03);
            }
        }
    }

    pub(crate) fn kill(&mut self, index: usize) {
        if self.host[index].status != Status::Death {
            if !self.credit_mate() {
                self.unconfirmed_kills += 1;
            }
            self.reward(index);
            self.fell(index);
        }
    }

    /// The scripted strafe shares the death effects but awards no personal drop.
    pub(crate) fn fell(&mut self, index: usize) {
        let t = self.t;
        if !self.mates_doing() {
            self.kills += 1;
            self.chain = if t - self.last_kill < 1.24 { self.chain + 1 } else { 1 };
            self.last_kill = t;
        }
        let foe = &mut self.host[index];
        foe.intent.cast = None;
        foe.status = Status::Death;
        foe.age = 0.0;
        foe.hp = 0.0;
        let kind = foe.kind;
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
            if !self.outside() {
                self.sever_brood();
            }
            let yaw = self.player.yaw;
            let foe = &mut self.host[index];
            foe.wind = false;
            foe.volley = None;
            foe.down_at = Some(t);
            foe.down_yaw = Some(foe.gait.map_or(yaw, |gait| -gait.bearing));
            self.shake = max(0.21, self.shake);
            if self.outside() {
                self.alarm = 0.;
            } else {
                self.boss_felled();
            }
            return;
        }
        self.lattice_down(index);
    }
}
