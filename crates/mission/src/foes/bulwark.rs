//! The Bulwark: its locked volleys and its claws on the deck, its sprite and its organs on it, its wounds' bleeding
//! (`bleed`), and `collapse(e, previous)`, its fall on its sprite's clock.

use crate::maths::{clamp, ease, hypot, max, min, unit};
use crate::parts::{Discharge, Drop, Enemy, Shock, Spot, Stain, Status, Volley};
use crate::poses::points_at;
use crate::run::Run;
use crate::tables::{BRACE, BULWARK_ASPECT, BULWARK_FOOT, CONTACT, Kind, LOCK, RUPTURE, SHOULDER, SKULL, WINDUP};
use alloc::{vec, vec::Vec};

mod field;
mod posture;

/// The shutters and core take 22, 22 and 36 direct Gatling rounds. Keep them tied to the meter's three rails.
pub const BULWARK_HEALTH: [f64; 3] = [33.0, 33.0, 54.0];

pub(super) const BULWARK_ADVANCE: f64 = 2.8;
pub(super) const BULWARK_WOUND_GAIN: f64 = 0.27;

/// Each break sheds a ring of interlocking plates. Rounds chip through them, but the
/// exposed pods or a reload are a better target until they fall away.
pub const CARAPACE: f64 = 1.2;
#[must_use]
pub fn braced(foe: &Enemy, now: f64) -> bool {
    foe.hp > 0.0 && foe.shattered.is_some_and(|broken| now - broken < CARAPACE)
}

/// Locked attack patterns shared with the vault effects. The original single hit, rupture and
/// triple occupy 0 through 2. All six resolve on the same claw contact frame.
pub(super) const PULSE: u32 = 3;
pub(super) const RUSH: u32 = 4;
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

/// `bulwarkPose(e, t)`: the Bulwark's sprite and how far into it, at the run's clock `t`. A hit shows only between
/// its strikes, which no hit interrupts; the roar spends only the opening left before the next lock.
#[must_use]
pub fn bulwark_pose(foe: &Enemy, t: f64) -> (&'static str, f64) {
    if foe.hp <= 0.0 {
        return (if foe.first_break == Some(1) { "deathR" } else { "death" }, foe.age);
    }
    if let Some(cast) = &foe.intent.cast {
        return cast.boss_pose(t);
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
    // The walk's 32 cels span two metres of forward travel. Retain the phase when
    // the feet stop, when a hit interrupts the walk or when a rush carries the body.
    if foe.status == Status::Walk
        && let Some(gait) = foe.gait
    {
        return ("walk", gait.stride * 0.8);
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
    [foe.x + libm::cos(yaw) * offset, foe.lift + base + h * (high - BULWARK_FOOT), foe.z + libm::sin(yaw) * offset]
}

impl Run {
    /// Plant the middle hooks of the strike frame once, in the same space as the sockets.
    pub(super) fn guardian_shock(&mut self, foe: &Enemy, volley: &Volley) {
        let yaw = foe.gait.map_or(self.player.yaw, |gait| -gait.bearing);
        let hits = if let Some(gait) = foe.gait {
            crate::poses::hooks_at("attack", CONTACT, foe.mask).map(|[x, _]| gait.place(foe, x - 104., 42.))
        } else {
            [-1.7, 1.7].map(|side| [foe.x + side * libm::cos(yaw), foe.z + side * libm::sin(yaw)])
        };
        self.shock = Some(Shock {
            volley: volley.clone(),
            born: self.t,
            contact_x: foe.x,
            contact_z: foe.z,
            contact_yaw: yaw,
            contact_mask: foe.mask,
            claw_hits: hits,
        });
    }

    /// Pick a track pattern once. Both arenas promise the same impact time, shape and damage.
    fn lock_bulwark(&mut self, foe: &mut Enemy, dist: f64, [vx, vz]: [f64; 2], target: [f64; 2], field: bool) {
        let side = libm::cos(libm::atan2(vz, vx));
        let off = libm::sin(libm::atan2(vz, vx));
        let point = |along: f64, w: f64| {
            let x = target[0] + side * along - off * w;
            let z = target[1] + off * along + side * w;
            if field {
                self.end_lane(target, [x, z])
            } else {
                Spot { x: clamp(x, -7.26, 7.26), z: clamp(z, -78.7, -53.1) }
            }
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
        let radius = [1.89, 1.25, 0.96, 1.47, 1.72, 0.89][at];
        let power = [21.0, 27.0, 31.0, 32.0, 36.0, 34.0][at];
        self.windup(foe, tracks, phase, radius, power);
    }

    /// One clock, sound and fixed set of lanes for every form, in the vault and on a mission.
    fn windup(&mut self, foe: &mut Enemy, tracks: Vec<[Spot; 2]>, phase: u32, radius: f64, power: f64) {
        let volley = Volley { tracks, phase, radius, power, start: self.t, finish: self.t + foe.cool + CONTACT };
        self.alarm = volley.finish;
        foe.volley = Some(volley);
        foe.wind = true;
        foe.round += 1;
        self.enemy_sound("bwWindup", foe.x, foe.z);
    }

    /// The Bulwark between strikes: it locks a volley at the player as its cooldown runs low, strikes when it runs
    /// out, and otherwise closes in or waits.
    pub(super) fn bulwark(&mut self, foe: &mut Enemy, dist: f64, vx: f64, vz: f64, dt: f64) {
        let me = self.player;
        // Turn before committing. The advertised lanes and both arms then keep
        // that heading through contact even if the soldier circles behind us.
        let aligned = foe.wind || foe.gait.as_mut().is_none_or(|gait| gait.turn(vx, vz, dt));
        if foe.cool <= LOCK && !aligned {
            foe.cool = LOCK;
        } else if foe.cool <= LOCK && !foe.wind {
            // Insert an extra attack only after a real volley. Leave the opening
            // core sequence intact until the fourth slam can call its brood.
            if foe.volley.is_some()
                && foe.dealt
                && (foe.round >= 4 || (foe.mask != 3 && !self.options.story))
                && self.special(foe)
            {
                return;
            }
            self.lock_bulwark(foe, dist, [vx, vz], [me.x, me.z], false);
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
                let (x, z) = (foe.x, foe.z);
                foe.x = clamp(foe.x + (vx * closing - vz * side) * dt * step, -5.1, 5.1);
                foe.z = clamp(foe.z + (vz * closing + vx * side) * dt * step, -76.5, -56.2);
                if let Some(gait) = foe.gait.as_mut()
                    && (foe.x != x || foe.z != z)
                {
                    gait.walk([foe.x - x, foe.z - z]);
                }
            }
        }
    }

    /// `collapse(e, previous)`: the Bulwark's fall, each contact fixed in the world once as its clock crosses it.
    pub(super) fn collapse(&mut self, foe: &Enemy, previous: f64) {
        let crossed = |at: f64| previous < at && foe.age >= at;
        let size = Kind::Bulwark.size();
        let yaw = foe.down_yaw.unwrap_or(f64::NAN);
        if crossed(RUPTURE) {
            self.release_pack(foe);
            // The exact rupture frame, even if this tick crossed several cels.
            let (action, _) = bulwark_pose(foe, self.t);
            let [x, y, z] = self.organ(foe, 2, points_at(action, RUPTURE, foe.mask)[2], yaw);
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
                let [x, z] = if let Some(gait) = foe.gait {
                    let forward = if at == BRACE {
                        29.
                    } else if at == SHOULDER {
                        21.
                    } else {
                        42.
                    };
                    gait.place(foe, pixel, forward)
                } else {
                    let dx = pixel * size / 172.0;
                    [foe.x + libm::cos(yaw) * dx, foe.z + libm::sin(yaw) * dx]
                };
                self.stain(x, z, Stain::Ichor, radius);
                self.burst([x, self.grade(x, z) + 0.12, z], color, count, 1.87);
                self.shake = max(self.shake, impulse);
                self.fx(sound, self.pan(x, z), None);
            }
        }
    }

    /// `bleed(e)`: each broken shoulder's drops, born on its socket where the sprite shows it and falling on their
    /// own arcs, and those that have landed pooled into the seep beneath.
    pub(super) fn bleed(&mut self, foe: &mut Enemy) {
        let yaw = foe.gait.map_or(self.player.yaw, |gait| -gait.bearing);
        let sites = bulwark_sites(foe, self.t);
        let sources = [0, 1].map(|part| self.organ(foe, part, sites[part], yaw));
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
                    flight: (vy + roots::sqrt(vy * vy + 26.4 * max(0., y - foe.lift - 0.04))) / 13.2,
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
