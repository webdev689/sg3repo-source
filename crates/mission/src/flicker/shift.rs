//! Mark a reachable firing lane, then sweep it again during the displacement.
//! A pilot or shutter can still cut the move short after the mark appears.
use super::{BEAM, Flicker, MUZZLE, PILOT, Phase, Point, RANGE, WAIT, sees, target};
use crate::Run;
use crate::foes::{area_dist, mesh::AGENT};
use crate::maths::{ease, hypot, max, min, mix};
use crate::maze::Structure;
use crate::parts::{Enemy, Spot};
use crate::passages;
use core::f64::consts::PI;
use libm::{atan2, cos, sin};

const RADIUS: f64 = 0.3;
const SHIFT: u32 = 29;
const REACH: f64 = 3.4;
const LONGEST: f64 = 7.75;

const ENTRY: f64 = 161.;
const EXIT: f64 = 127.;

/// Whether another has the soldier this one is after in its sights, for its beam or a special attack. Over a
/// mission's own ground a crowd's Flickers fire on one soldier in turn, and the next only once the last is done.
fn aimed_at(run: &Run, foe: &Enemy) -> bool {
    let sights = |peer: &Enemy| {
        let hunt = peer.flicker.as_ref()?;
        let fires = matches!(hunt.phase, Phase::Charge | Phase::Fire | Phase::Recover);
        if fires { Some(peer.prey) } else { peer.special_prey() }
    };
    let hull = run.carrier_of(foe.prey);
    run.land.is_some()
        && run.host.iter().any(|peer| {
            peer.hp > 0.
                && peer.id != foe.id
                && !run.front.as_ref().is_some_and(|front| front.engaging(peer.id))
                && sights(peer).is_some_and(|prey| prey == foe.prey || hull.is_some() && run.carrier_of(prey) == hull)
        })
}

impl Flicker {
    /// Preserve the introductory beam and the same firing exclusions as the native shot.
    pub(crate) fn may_follow(&self, run: &Run, foe: &Enemy) -> bool {
        foe.round > 0
            && !self.demo
            && self.ready == 0
            && (!self.gallery || (EXIT..=ENTRY).contains(&run.player.z))
            && !aimed_at(run, foe)
    }

    fn open(&self, run: &Run, foe: &Enemy, to: Point, shift: bool) -> bool {
        let [x, y, z] = to;
        // Only the introductory specimen holds this deck. It cannot join the archive encounter.
        if self.gallery && !(EXIT..=ENTRY).contains(&z) {
            return false;
        }
        let radius = if shift || self.gallery { RADIUS } else { AGENT.radius };
        let (dx, dz) = (x - foe.x, z - foe.z);
        let me = run.player;
        let start = Spot { x: foe.x, z: foe.z };
        let gap = area_dist(me.x, me.z, start, Spot { x, z });
        // If the pilot has already crowded the actor, allow a retreat but never a crossing.
        if gap + 1e-9 < min(radius + PILOT, run.near(foe.x, foe.z)) {
            return false;
        }
        if let Some(land) = &run.land {
            return land.free(x, z, radius) && land.straight([foe.x, foe.z], [x, z], radius);
        }
        if !(-53.0..=434.2).contains(&z) {
            return false;
        }
        for side in [-radius, radius] {
            let (left, right) = passages::edges(z + side, radius);
            if !(left..=right).contains(&x) {
                return false;
            }
            for flank in [-radius, radius] {
                let shoulder = [foe.x + flank, foe.lift + 1., foe.z + side];
                if passages::intercept(shoulder, [dx, y - foe.lift, dz], 1.).is_some() {
                    return false;
                }
            }
        }
        // A walking Husk can climb a ledge. A phase shift cannot pass through it.
        let walls = run.barriers().filter(|w| shift || !matches!(w.kind, Structure::Mantle | Structure::Climb));
        !walls.map(|w| w.bounds()).chain(run.damage.rails()).any(|mut wall| {
            wall.wx += radius;
            wall.wz += radius;
            wall.intercept([foe.x, 0.1, foe.z], [dx, 0., dz], 1.).is_some()
        })
    }

    fn side(&self) -> f64 {
        let hash = self.seed ^ self.shifts.wrapping_add(1).wrapping_mul(0x9e37_79b9);
        let hash = (hash ^ (hash >> 16)).wrapping_mul(0x7feb_352d);
        if (hash ^ (hash >> 15)) & 1 == 1 { 1. } else { -1. }
    }

    fn destination(&self, run: &Run, foe: &Enemy, distance: f64) -> Option<Point> {
        if distance > RANGE + LONGEST {
            return None;
        }
        let mut best = None;
        let mut score = f64::NEG_INFINITY;
        let me = target(run.player);
        let side = self.side();
        for length in [5.75, LONGEST, 4., 2.5] {
            for i in 0..32 {
                let angle = f64::from(i) * PI / 16.;
                let heading = self.yaw + side * angle;
                let x = foe.x + sin(heading) * length;
                let z = foe.z + cos(heading) * length;
                let gap = run.near(x, z);
                if !(3.0..=RANGE).contains(&gap) || distance < REACH && gap <= distance {
                    continue;
                }
                let to = [x, run.footing(x, z), z];
                let muzzle = [x, to[1] + MUZZLE * foe.scale(), z];
                if hypot(&super::difference(muzzle, me)) > RANGE
                    || !self.open(run, foe, to, true)
                    || !sees(run, muzzle, me)
                {
                    continue;
                }
                // Prefer lanes that admit the full width of the beam around a corner.
                let room = [-BEAM, BEAM].into_iter().all(|offset| {
                    let dx = (z - me[2]) * offset / gap;
                    let dz = (me[0] - x) * offset / gap;
                    sees(run, [x + dx, muzzle[1], z + dz], [me[0] + dx, me[1], me[2] + dz])
                });
                let flank = sin(angle) * length / gap;
                let gain = if distance < 4. { min(4., gap - distance) } else { 0. };
                let mut value = if room { 1.3 } else { 0. } - (gap - 7.).abs()
                    + gain
                    + 1.6 * flank.abs()
                    + 0.55 * flank
                    + 0.32 * length;
                // Teach the sidestep in the pilot's view. This preference only applies
                // to the glass shot. It never steers the camera or permits an unsafe lane.
                if self.demo {
                    let yaw = run.player.yaw;
                    let forward = (x - me[0]) * sin(yaw) - (z - me[2]) * cos(yaw);
                    if forward > gap * 0.82 {
                        value += 8.;
                    }
                }
                for (j, point) in self.departures.iter().take(self.shifts as usize).enumerate() {
                    value -= max(0., 3. - hypot(&[x - point.x, z - point.z])) * (2.5 - 0.8 * j as f64);
                }
                if value > score {
                    score = value;
                    best = Some(to);
                }
            }
        }
        best
    }

    pub(super) fn stalk(&mut self, run: &mut Run, foe: &mut Enemy, dt: f64, reposition: bool) {
        let from = [foe.x, foe.lift + MUZZLE * foe.scale(), foe.z];
        let me = target(run.player);
        self.yaw = atan2(me[0] - foe.x, me[2] - foe.z);
        let distance = run.near(foe.x, foe.z);
        let visible = sees(run, from, me);
        let close = distance < REACH;
        let in_range = hypot(&super::difference(from, me)) <= RANGE;
        if self.cooldown == 0 && (reposition || close || !visible || !in_range) {
            if let Some(to) = self.destination(run, foe, distance) {
                self.enter(Phase::Shift);
                self.from = [foe.x, foe.lift, foe.z];
                self.to = to;
                self.departures.rotate_right(1);
                self.departures[0] = Spot { x: foe.x, z: foe.z };
                self.shifts = self.shifts.saturating_add(1);
                self.cooldown = 115;
                run.enemy_sound("flickerShift", foe.x, foe.z);
                return;
            }
            self.cooldown = 16;
        }
        if visible && in_range && self.ready == 0 && !aimed_at(run, foe) {
            self.charge(run, from, me);
        } else if (visible && in_range && !close || !self.walk(run, foe, dt, close && visible))
            && self.phase != Phase::Idle
        {
            self.enter(Phase::Idle);
        }
    }

    pub(super) fn travel(&mut self, run: &Run, foe: &mut Enemy) {
        let k = ease((f64::from(self.tick) - 4.) / 20.);
        let x = mix(self.from[0], self.to[0], k);
        let z = mix(self.from[2], self.to[2], k);
        let y = run.footing(x, z);
        let clear = self.open(run, foe, [x, y, z], true);
        if clear {
            (foe.x, foe.lift, foe.z) = (x, y, z);
        }
        self.yaw = atan2(run.player.x - foe.x, run.player.z - foe.z);
        if !clear || self.tick == SHIFT {
            self.enter(Phase::Idle);
            self.ready = WAIT;
        }
    }

    fn walk(&mut self, run: &Run, foe: &mut Enemy, dt: f64, retreat: bool) -> bool {
        // Use the shared pursuit flow when the pilot has already turned the next bend.
        // While its tiles stream in, short shoulder sweeps can still feel out corners.
        let stride = dt * 1.8;
        if self.gallery
            && !retreat
            && (run.player.z < EXIT && foe.z <= EXIT + stride || run.player.z > ENTRY && foe.z >= ENTRY - stride)
        {
            return false;
        }
        let heading = if retreat {
            self.yaw + PI
        } else if let Some((dx, dz)) = run.route_direction(foe.x, foe.z) {
            if dx == 0. && dz == 0. {
                return false;
            }
            atan2(dx, dz)
        } else {
            self.yaw
        };
        for offset in [0, 1, -1, 2, -2, 3, -3, 4, -4] {
            let angle = heading + f64::from(offset) * self.side() * PI / 8.;
            let x = foe.x + sin(angle) * stride;
            let z = foe.z + cos(angle) * stride;
            let y = run.footing(x, z);
            if !self.open(run, foe, [x, y, z], false) {
                continue;
            }
            if self.phase != Phase::Walk {
                self.enter(Phase::Walk);
            }
            self.backing = cos(angle - self.yaw) < 0.;
            (foe.x, foe.lift, foe.z) = (x, y, z);
            return true;
        }
        false
    }
}
