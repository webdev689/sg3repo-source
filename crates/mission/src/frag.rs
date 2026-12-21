//! The frag: logic.js's `handOrigin`, `releaseFrag`, `fragStep`, `explodeFrag` and `updateFrag`. A frag fills the
//! throwing hand until it recovers, then flies on its own in fixed 5 ms steps, so its contacts, its spin and where it
//! bursts are the same at any frame rate. Only the drill never runs out.

use crate::maths::{clamp, hypot, max, min, round, unit};
use crate::parts::{Action, Frag, Hit, Stain};
use crate::run::Run;
use crate::tables::{FRAG_END, FRAG_FUSE, FRAG_RECOVER, FRAG_RELEASE, FRAG_RELEASE_AT, Hand, Kind, STORES, Step};
use alloc::vec::Vec;

/// One step of a frag's flight, seconds.
const STEP: f64 = 0.005;
/// A frag's radius, metres.
const RADIUS: f64 = 0.08;

/// `wall(pos, vel, lo, hi)`: held between `lo` and `hi`, bouncing back off either at half its speed, near enough.
fn wall(pos: &mut f64, vel: &mut f64, lo: f64, hi: f64, impulse: &mut f64) {
    if *pos >= lo && *pos <= hi {
        return;
    }
    let sign = if *pos < lo { 1.0 } else { -1.0 };
    *pos = clamp(*pos, lo, hi);
    if sign * *vel < 0.0 {
        *impulse = max(*impulse, vel.abs());
        *vel *= -0.52;
    }
}

impl Run {
    /// `handOrigin(hand, yaw, pitch)`: where in the world a point of the hand's overlay stands, through the view.
    #[must_use]
    pub fn hand_origin(&self, hand: Hand, yaw: f64, pitch: f64) -> [f64; 3] {
        let me = &self.player;
        let depth = hand.depth;
        let k = depth * libm::tan((1.04 - self.aim * 0.31) / 2.0) / 216.0;
        let side = (hand.x - 384.0) * k;
        let up = (216.0 - hand.y) * k;
        let forward = depth * libm::cos(pitch) - up * libm::sin(pitch);
        [
            me.x + forward * libm::sin(yaw) + side * libm::cos(yaw),
            me.y + depth * libm::sin(pitch) + up * libm::cos(pitch),
            me.z - forward * libm::cos(yaw) + side * libm::sin(yaw),
        ]
    }

    /// `releaseFrag()`: the frag leaves the hand along the look, shaken as the view is.
    fn release_frag(&mut self) {
        let me = self.player;
        let t = self.t;
        let bump = if self.options.steady {
            0.0
        } else {
            self.shake * (libm::sin(t * 83.0) * 0.026 + libm::sin(t * 121.0) * 0.018)
        };
        let (yaw, pitch) = (me.yaw + bump, me.pitch + bump * 0.65);
        let origin = self.hand_clearance(self.hand_origin(FRAG_RELEASE, yaw, pitch), RADIUS);
        let [x, y, z] = origin;
        let tilt = clamp(pitch + 0.34, -1.32, 1.46);
        let speed = 8.05;
        let along = speed * libm::cos(tilt);
        let across = -((x - me.x) * libm::cos(yaw) + (z - me.z) * libm::sin(yaw));
        let vx = along * libm::sin(yaw) + across * libm::cos(yaw) + me.vx * 0.23;
        let vz = -along * libm::cos(yaw) + across * libm::sin(yaw) + me.vz * 0.23;
        let born = t - self.act + FRAG_RELEASE_AT;
        self.frag = Some(Frag {
            x,
            y,
            z,
            vx,
            vy: speed * libm::sin(tilt),
            vz,
            origin,
            yaw,
            pitch,
            age: 0.0,
            born,
            hits: Vec::new(),
            ticks: 0,
            out: self.outside(),
            seed: round(born * 1000.0) + 41.0,
        });
        if !self.profile.drill {
            self.frags -= 1;
        }
        self.panned("fragRelease", 0.08);
    }

    /// `fragStep(f)`: 5 ms of flight, off the walls, the cells' caps and sides, and the floor.
    fn frag_step(&mut self, flying: &mut Frag) {
        let last_z = flying.z;
        flying.x += flying.vx * STEP;
        flying.z += flying.vz * STEP;
        flying.y += flying.vy * STEP - 4.905 * STEP * STEP;
        flying.vy -= 9.81 * STEP;
        let mut impulse = 0.0;
        if flying.out {
            wall(&mut flying.x, &mut flying.vx, -48.92, 48.92, &mut impulse);
            wall(&mut flying.z, &mut flying.vz, -148.92, -85.08, &mut impulse);
        } else {
            // The pressure gate, the shoulders of the narrow hull's ribs and the taller vault; the sealed boss room
            // lets nothing out.
            let blocked = last_z < -52.21 && (flying.x.abs() > 3.25 || flying.y > 4.15);
            let top = if self.step == Step::Boss {
                -52.45
            } else if blocked {
                -52.22
            } else {
                if self.profile.drill { 5.15 } else { 435.15 }
            };
            wall(&mut flying.z, &mut flying.vz, -79.76, top, &mut impulse);
            let hall = flying.z >= -52.21;
            // A grenade crossing a side bay's end wall bounces there, instead of snapping into the gallery.
            if flying.x.abs() > 3.25
                && let Some((lo, hi)) = crate::route::bay(last_z)
            {
                wall(&mut flying.z, &mut flying.vz, lo, hi, &mut impulse);
            }
            let width = if crate::route::bay(flying.z).is_some() {
                29.65
            } else if hall {
                3.25
            } else {
                8.15
            };
            if !self.profile.drill
                && let Some((_, _, height)) = crate::passages::section(flying.z)
            {
                impulse = max(impulse, crate::passages::bounce(flying, RADIUS));
                // A grenade above the roof's height bounces off the torn roof's end frames, not snapping under it.
                if crate::passages::torn(last_z)
                    && !crate::passages::torn(flying.z)
                    && flying.y > height + crate::passages::clearance(flying.z) - RADIUS
                {
                    let [north, south] = crate::passages::TORN;
                    wall(&mut flying.z, &mut flying.vz, north, south, &mut impulse);
                }
                wall(
                    &mut flying.y,
                    &mut flying.vy,
                    f64::NEG_INFINITY,
                    height + crate::passages::clearance(flying.z) - RADIUS,
                    &mut impulse,
                );
            } else {
                wall(&mut flying.x, &mut flying.vx, -width, width, &mut impulse);
                wall(&mut flying.y, &mut flying.vy, f64::NEG_INFINITY, if hall { 4.15 } else { 9.05 }, &mut impulse);
            }
        }
        if !flying.out {
            impulse = max(impulse, self.bounce_wall(flying));
        }
        impulse = max(impulse, self.bounce_panel(flying));
        let ring = flying.out && hypot(&[flying.x, flying.z + 101.0]) < 1.83;
        let (ground, slope) = if flying.out {
            (if ring { 0.12 } else { -self.crater_depth(flying.x, flying.z) }, 0.)
        } else if self.profile.drill {
            (0., 0.)
        } else {
            crate::maze::incline(flying.x, flying.z)
        };
        let longitudinal = !flying.out && !self.profile.drill && crate::passages::section(flying.z).is_some();
        let slope = if longitudinal { crate::passages::slope(flying.z) } else { slope };
        let scale = libm::sqrt(1. + slope * slope);
        let mut floor = ground + RADIUS * scale;
        for store in STORES {
            if !store.cell || store.out != flying.out || self.is_used(store.id) || flying.y > 1.39 + RADIUS {
                continue;
            }
            let (dx, dz) = (flying.x - store.x, flying.z - store.z);
            let dist = hypot(&[dx, dz]);
            let dist = if dist == 0.0 || dist.is_nan() { 1.0 } else { dist };
            if dist >= 0.343 + RADIUS {
                continue;
            }
            if flying.vy < 0.0 && flying.y - flying.vy * STEP >= 1.39 + RADIUS {
                floor = 1.39 + RADIUS;
                break;
            }
            let (nx, nz) = (dx / dist, dz / dist);
            let toward = flying.vx * nx + flying.vz * nz;
            flying.x = store.x + nx * (0.343 + RADIUS);
            flying.z = store.z + nz * (0.343 + RADIUS);
            if toward < 0.0 {
                impulse = max(impulse, -toward);
                flying.vx -= 1.52 * toward * nx;
                flying.vz -= 1.52 * toward * nz;
            }
        }
        if flying.y <= floor {
            flying.y = floor;
            // Resolve the impact in the plane's own frame. A dropped grenade rolls downhill,
            // while one thrown into the rising deck kicks back instead of passing through.
            if longitudinal {
                core::mem::swap(&mut flying.vx, &mut flying.vz);
            }
            let inward = (slope * flying.vx - flying.vy) / scale;
            if inward >= 0. {
                impulse = max(impulse, inward);
                let bounce = inward > 0.95;
                let normal = if bounce { inward * 0.37 } else { 0. };
                let drag = if bounce { 0.46 } else { 0.951 };
                let tangent = (flying.vx + slope * flying.vy) / scale * drag;
                flying.vx = (tangent - slope * normal) / scale;
                flying.vy = (slope * tangent + normal) / scale;
                flying.vz *= drag;
                if slope == 0. && hypot(&[flying.vx, flying.vz]) < 0.045 {
                    flying.vx = 0.0;
                    flying.vz = 0.0;
                }
            }
            if longitudinal {
                core::mem::swap(&mut flying.vx, &mut flying.vz);
            }
        }
        if impulse > 0.6 {
            let age = f64::from(flying.ticks) * STEP;
            flying.hits.push(Hit { x: flying.x, y: flying.y, z: flying.z, age, born: flying.born + age, impulse });
            if impulse > 1.1 {
                self.panned("fragHit", self.pan(flying.x, flying.z));
            }
        }
    }

    /// `explodeFrag(f)`: the blast, hurting every small enemy in reach and the player if close, outside the drill.
    fn explode_frag(&mut self, flying: &mut Frag) {
        flying.vx = 0.0;
        flying.vy = 0.0;
        flying.vz = 0.0;
        let dist = self.near(flying.x, flying.z);
        let center = [flying.x, flying.y, flying.z];
        self.blast_cover(flying.x, flying.z, flying.y);
        self.panned("fragBurst", self.pan(flying.x, flying.z));
        self.shake = max(self.shake, 0.52 * (1.0 - unit(dist / 24.0)));
        if flying.y - crate::maze::deck(flying.x, flying.z) < 1.5 {
            self.stain(flying.x, flying.z, Stain::Scorch, 1.29);
        }
        let before = self.kills;
        // The weak points, and enemies not yet come, are beyond the splash.
        for index in 0..self.host.len() {
            let foe = &self.host[index];
            if foe.hp <= 0.0 && foe.kind != Kind::Soldier || foe.t < 0.0 || foe.kind == Kind::Bulwark {
                continue;
            }
            let height = foe.lift + foe.kind.size() * 0.78 - self.crater_depth(foe.x, foe.z);
            let gap = hypot(&[flying.x - foe.x, flying.z - foe.z, max(0.0, flying.y - height)]);
            let damage = libm::ceil(8.0 * unit((4.8 - gap) / 4.1));
            if damage == 0.0 || damage.is_nan() {
                continue;
            }
            let line = [foe.x - flying.x, height - flying.y, foe.z - flying.z];
            if self.wall_hit(center, line, 1.).is_some() {
                continue;
            }
            if foe.kind == Kind::Soldier {
                if self.damage.nearest(center, line, 1.).is_none() {
                    if foe.hp > 0. {
                        self.hit = 1.;
                        self.hit_kind = crate::parts::HitKind::Hit;
                    }
                    self.splash_soldier(index, gap, damage, crate::casualty::Blast::Local);
                }
                continue;
            }
            let foe = &mut self.host[index];
            foe.hurt = 0.16;
            foe.hp -= damage;
            let down = foe.hp <= 0.0;
            self.hit = 1.0;
            self.hit_kind = crate::parts::HitKind::Hit;
            if down {
                self.kill(index);
            }
        }
        if self.kills > before {
            self.hit_kind = crate::parts::HitKind::Kill;
        }
        let danger = hypot(&[dist, max(0.0, flying.y - self.player.y)]);
        let me = &self.player;
        let line = [me.x - flying.x, me.y - flying.y, me.z - flying.z];
        if !self.profile.drill && danger < 3.75 && self.step != Step::Exit && self.wall_hit(center, line, 1.).is_none()
        {
            self.harm(flying.x, flying.z, libm::ceil(55.0 * (1.0 - danger / 3.75)));
        }
        // The pressure plate absorbs this detonation. Only subsequent shots and blasts can pass through it.
        self.demolish(flying);
    }

    /// `updateFrag()`: the hand lets go and recovers on its clock; the frag in flight catches up to the run's time.
    pub(crate) fn update_frag(&mut self) {
        if self.action == Action::Frag {
            if self.frag.is_none() && self.act + 1e-9 >= FRAG_RELEASE_AT {
                // A rounded boundary switches the hand and the thrown frag together.
                self.act = max(self.act, FRAG_RELEASE_AT);
                self.release_frag();
            }
            if self.act + 1e-9 >= FRAG_RECOVER {
                self.pose(Action::Idle);
            }
        }
        let Some(mut flying) = self.frag.take() else { return };
        let prev = flying.age;
        flying.age = max(0.0, self.t - flying.born);
        if flying.age >= FRAG_FUSE - 1e-9 {
            flying.age = max(flying.age, FRAG_FUSE);
        }
        let ticks = libm::floor(min(flying.age, FRAG_FUSE) * 200.0 + 1e-8);
        while f64::from(flying.ticks) < ticks {
            flying.ticks += 1;
            self.frag_step(&mut flying);
        }
        if prev < FRAG_FUSE && flying.age >= FRAG_FUSE {
            self.explode_frag(&mut flying);
        }
        if flying.age < FRAG_END - 1e-9 {
            self.frag = Some(flying);
        }
    }
}
