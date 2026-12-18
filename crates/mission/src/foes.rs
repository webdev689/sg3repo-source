//! The enemies: logic.js's `enemy(e, dt)`, how each kind walks, strikes and keeps apart, the Bulwark's locked volleys,
//! and `kill(e)` and `collapse(e, previous)`, a death and the Bulwark's fall on its sprite's clock.

use crate::maths::{clamp, hypot, max, min, mix, unit};
use crate::parts::{Discharge, Enemy, Shock, Spot, Stain, Status, Volley};
use crate::run::Run;
use crate::tables::{
    BRACE, BULWARK_FOOT, CONTACT, Kind, LOCK, POINTS, RECOVER, RUPTURE, SHOULDER, SKULL, Step, WINDUP,
};
use crate::tick::half;
use alloc::vec;
use alloc::vec::Vec;

/// `areaDist(p, a, b)`: how far a point is from the lane from `a` to `b`.
#[must_use]
pub fn area_dist(x: f64, z: f64, a: Spot, b: Spot) -> f64 {
    let (dx, dz) = (b.x - a.x, b.z - a.z);
    let length = dx * dx + dz * dz;
    let h = unit(((x - a.x) * dx + (z - a.z) * dz) / if length == 0.0 || length.is_nan() { 1.0 } else { length });
    hypot(&[x - a.x - h * dx, z - a.z - h * dz])
}

/// `bulwarkPose(e, t)`: the Bulwark's sprite and how far into it, at the run's clock `t`. A hit shows only between
/// its strikes, which no hit interrupts.
#[must_use]
pub fn bulwark_pose(foe: &Enemy, t: f64) -> (&'static str, f64) {
    if foe.hp <= 0.0 {
        return ("death", foe.age);
    }
    if foe.status == Status::Attack {
        return ("attack", foe.age);
    }
    if let Some(volley) = foe.volley.as_ref().filter(|_| foe.wind) {
        let lock = volley.finish - volley.start - CONTACT;
        return ("windup", WINDUP * unit((t - volley.start) / max(0.001, lock)));
    }
    if foe.hurt > 0.0 {
        return ("hit", 0.16 - foe.hurt);
    }
    (foe.status.name(), foe.age)
}

impl Run {
    /// `enemy(e, dt)` for the enemy at `index`.
    pub(crate) fn enemy(&mut self, index: usize, dt: f64) {
        let mut enemy = self.host[index].clone();
        self.move_enemy(index, &mut enemy, dt);
        self.host[index] = enemy;
    }

    fn move_enemy(&mut self, index: usize, foe: &mut Enemy, dt: f64) {
        let me = self.player;
        let (boss, bug) = (foe.kind == Kind::Bulwark, foe.kind == Kind::Skitter);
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
        foe.appearance = unit(foe.appearance + dt * 3.6);
        if foe.hp <= 0.0 || foe.t < 0.0 {
            if foe.t < 0.0 {
                foe.appearance = 0.0;
            }
            return;
        }
        foe.cool -= dt;
        let dist = max(0.01, self.near(foe.x, foe.z));
        let (vx, vz) = ((me.x - foe.x) / dist, (me.z - foe.z) / dist);
        if foe.status == Status::Attack {
            if !foe.dealt && foe.age >= if boss { CONTACT } else { 0.45 } {
                foe.dealt = true;
                if boss {
                    self.shake = 0.25;
                    self.panned("bwSlam", self.pan(foe.x, foe.z));
                    if let Some(volley) = foe.volley.clone() {
                        self.shock = Some(Shock { volley: volley.clone(), born: self.t });
                        self.alarm = 0.0;
                        let me = self.player;
                        let caught = volley.tracks.iter().any(|[a, b]| area_dist(me.x, me.z, *a, *b) <= volley.radius);
                        if caught {
                            self.harm(foe.x, foe.z, volley.power);
                        }
                        for [origin, tip] in &volley.tracks {
                            let (x, z) = (mix(origin.x, tip.x, 0.56), mix(origin.z, tip.z, 0.56));
                            self.burst([x, 0.27, z], "#fc6b32", 16, 4.4);
                            self.stain(x, z, Stain::Fracture, 1.46);
                        }
                    }
                } else if dist < if bug { 1.7 } else { 2.18 } {
                    self.harm(foe.x, foe.z, if bug { 7.0 } else { 13.0 });
                }
            }
            if foe.age > if boss { RECOVER } else { 0.87 } {
                foe.status = Status::Walk;
                foe.age = 0.0;
                foe.cool = match (boss, bug) {
                    (true, _) if foe.mask == 3 => 1.36,
                    (true, _) => 2.15,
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
        if dist < if bug { 1.06 } else { 1.45 } && foe.cool <= 0.0 && self.step != Step::Strafe {
            foe.status = Status::Attack;
            foe.dealt = false;
            foe.age = 0.0;
            self.sound(if bug { "skitter" } else { "husk" });
        } else if dist > if bug { 0.78 } else { 1.05 } && self.step != Step::Extract {
            // Skitterlings bunch, peel away and dash in short strides; husks advance in alternating footfalls.
            let mut speed = if bug {
                let surge = max(0.0, libm::sin(foe.t * 4.12 + f64::from(foe.id)));
                2.14 + libm::pow(surge, 4.0) * 1.76
            } else {
                1.39 + 0.19 * libm::sin(foe.t * 6.55)
            };
            let flank = if bug && dist > 3.0 {
                libm::sin(f64::from(foe.id) * 21.2 + foe.t * 2.36) * min(0.9, dist * 0.12)
            } else {
                0.0
            };
            if bug && dist < 2.18 && foe.cool <= 0.0 {
                speed *= 1.48;
            }
            if self.step == Step::Strafe {
                speed *= 0.42;
            }
            foe.x += dt * (vx * speed - vz * flank);
            foe.z += dt * (vz * speed + vx * flank);
            for (other, peer) in self.host.iter().enumerate() {
                if other == index || peer.hp <= 0.0 || peer.t <= 0.0 {
                    continue;
                }
                let gap = hypot(&[foe.x - peer.x, foe.z - peer.z]);
                if gap > 0.001 && gap < 0.91 {
                    foe.x += dt * (foe.x - peer.x) * 2.0 / gap;
                    foe.z += dt * (foe.z - peer.z) * 2.0 / gap;
                }
            }
            if !self.outside() {
                foe.x = clamp(foe.x, -half(foe.z), half(foe.z));
                foe.z = min(4.2, foe.z);
            }
            let floor = if bug { 0.65 } else { 0.86 };
            if self.near(foe.x, foe.z) < floor {
                foe.x = me.x - vx * floor;
                foe.z = me.z - vz * floor;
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
            let phase: u32 = match foe.mask {
                0 => 0,
                3 => 2,
                _ => 1,
            };
            // A lock never moves once the charge begins: the lanes it shows are where it hurts.
            let tracks: Vec<[Spot; 2]> = match phase {
                0 => vec![[point(0.0, 0.0), point(0.0, 0.0)]],
                1 => vec![[point(-min(dist - 1.0, 12.0), 0.0), point(3.8, 0.0)]],
                _ => [-3.75, 0.0, 3.75].map(|w| [point(-min(dist - 1.0, 9.0), w), point(3.4, w)]).to_vec(),
            };
            let at = phase as usize;
            let volley = Volley {
                tracks,
                phase,
                radius: [1.89, 1.25, 0.96][at],
                power: [21.0, 27.0, 31.0][at],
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
            let status = if dist > 6.3 { Status::Walk } else { Status::Idle };
            if foe.status != status {
                foe.status = status;
                foe.age = 0.0;
            }
            if status == Status::Walk {
                foe.x = clamp(foe.x + vx * dt * 0.86 + libm::sin(foe.t * 1.37) * dt * 0.38, -4.75, 4.75);
                foe.z = clamp(foe.z + vz * dt * 0.86, -75.0, -58.0);
            }
        }
    }

    /// `kill(e)` for the enemy at `index`.
    pub(crate) fn kill(&mut self, index: usize) {
        let t = self.t;
        self.kills += 1;
        self.chain = if t - self.last_kill < 1.24 { self.chain + 1 } else { 1 };
        self.last_kill = t;
        let foe = &mut self.host[index];
        foe.status = Status::Death;
        foe.age = 0.0;
        foe.hp = 0.0;
        let (kind, x, z) = (foe.kind, foe.x, foe.z);
        if kind == Kind::Bulwark {
            // The lethal core has already burst: the player moves at once, and the last impact opens the gate on
            // the death's clock.
            foe.wind = false;
            foe.volley = None;
            foe.down_at = Some(t);
            self.shake = max(0.21, self.shake);
            self.enter(Step::Exit);
            return;
        }
        self.panned(if kind == Kind::Skitter { "skitterDown" } else { "down" }, self.pan(x, z));
        self.stain(x, z, Stain::Ichor, if kind == Kind::Husk { 1.02 } else { 0.58 });
        self.burst([x, kind.size() * 0.38, z], "#b43827", 14, 3.0);
    }

    /// `collapse(e, previous)`: the Bulwark's fall, each contact fixed in the world once as its clock crosses it.
    fn collapse(&mut self, foe: &Enemy, previous: f64) {
        let crossed = |at: f64| previous < at && foe.age >= at;
        let size = Kind::Bulwark.size();
        if crossed(RUPTURE) {
            let y = (POINTS[2][1] - BULWARK_FOOT) * size;
            let down = foe.down_at.unwrap_or(f64::NAN);
            self.discharge = Some(Discharge { x: foe.x, y, z: foe.z, born: down + RUPTURE });
            // The death sprite carries these contacts already; the markers stay for replays without doubling them.
            self.fx("blast", self.pan(foe.x, foe.z), None);
            self.shake = max(0.31, self.shake);
            self.burst([foe.x, y, foe.z], "#af3440", 19, 3.7);
            self.stain(foe.x, foe.z, Stain::Ichor, 0.86);
        }
        let contacts = [
            (BRACE, -74.0, 0.54, "#9e7450", 8, 0.075, "crack"),
            (SHOULDER, -47.0, 1.17, "#9c3331", 13, 0.22, "down"),
            (SKULL, -14.0, 1.64, "#822130", 15, 0.15, "flesh"),
        ];
        for (at, pixel, radius, color, count, impulse, sound) in contacts {
            if crossed(at) {
                // From the sprite's pixels to the world once, so the camera turning later cannot move the stains.
                let x = foe.x + libm::cos(self.player.yaw) * pixel * size / 172.0;
                let z = foe.z + libm::sin(self.player.yaw) * pixel * size / 172.0;
                self.stain(x, z, Stain::Ichor, radius);
                self.burst([x, 0.12, z], color, count, 1.87);
                self.shake = max(self.shake, impulse);
                self.fx(sound, self.pan(x, z), None);
            }
        }
    }
}
