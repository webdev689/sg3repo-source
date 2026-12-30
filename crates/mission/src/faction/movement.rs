//! Field maneuvers adapted from the Warzone patrols. Riflemen communicate a
//! short-lived sighting, establish a firing distance, then bound on alternating sides.

use super::{RAISE_RANGE, Rifle};
use crate::maths::{clamp, hypot, max};
use crate::parts::{Enemy, Status};
use crate::rank::Class;
use crate::run::Run;

pub(crate) const RADIUS: f64 = 0.32;
pub(crate) const WALK_PACE: f64 = 3.18;
pub(crate) const STRAFE_PACE: f64 = 4.1;
pub(crate) const SPACING: f64 = 1.26;

fn wing(foe: &Enemy) -> f64 {
    if foe.id.is_multiple_of(2) { 1. } else { -1. }
}

fn pace(foe: &mut Enemy, state: Status) {
    if foe.status != state {
        foe.status = state;
        foe.age = 0.;
    }
}

impl Run {
    /// Use the same route as the other foot soldiers on this floor, keeping the rifleman's stride and facing.
    pub(crate) fn stair_step(&self, foe: &mut Enemy, gun: &mut Rifle, to: [f64; 3], slot: u32, step: f64) -> bool {
        let Some(land) = self.land.as_deref() else { return false };
        let from = [foe.x, foe.lift, foe.z];
        let Some([x, y, z]) = foe.course.guide.walk(land, from, to, slot, RADIUS, step, self.t) else {
            return false;
        };
        let went = hypot(&[x - foe.x, z - foe.z]);
        if went > 0. {
            gun.step += went;
            gun.heading = libm::atan2(x - foe.x, foe.z - z);
            gun.facing = gun.heading;
            [foe.x, foe.lift, foe.z] = [x, y, z];
            pace(foe, Status::Walk);
        } else {
            pace(foe, Status::Idle);
        }
        true
    }

    /// A gunner with a clear lane calls the position for nearby section mates. Do not
    /// extend its lifetime on relay, or a stale contact could circulate forever.
    fn listen(&self, foe: &Enemy, gun: &mut Rifle) {
        let me = self.player;
        if self.trace.is_some_and(|shot| self.t - shot.born < 0.23) && self.near(foe.x, foe.z) < 15. {
            gun.trail = Some([me.x, me.z, self.t + 1.6]);
            return;
        }
        for peer in &self.host {
            if peer.hp <= 0. || peer.id == foe.id {
                continue;
            }
            if let Some(mark) = peer.rifle.filter(|rifle| rifle.shelter.is_none()).and_then(|rifle| rifle.trail)
                && mark[2] > gun.trail.map_or(self.t, |old| old[2])
                && hypot(&[peer.x - foe.x, peer.z - foe.z]) < 21.
            {
                gun.trail = Some(mark);
            }
        }
    }

    /// Break line of sight after a near miss. A broken barricade no longer scores
    /// as a hiding place. If neither wing can reach cover, step off the line of fire.
    fn evade_line(&self, foe: &Enemy, straight: [f64; 2]) -> [f64; 2] {
        let me = self.player;
        let eye = [me.x, me.y, me.z];
        let [dx, dz] = straight;
        let side = wing(foe);
        for offset in [side, -side, 2. * side, -2. * side] {
            let turn = [dz * offset - dx * 0.3, -dx * offset - dz * 0.3];
            let (x, z) = (foe.x + turn[0] * 2.27, foe.z + turn[1] * 2.27);
            if self.apron_blocked(x, z, RADIUS) || self.rifle_sight(eye, [x, 1.14, z]) {
                continue;
            }
            if self.rifle_sight([foe.x, 0.24, foe.z], [x, 0.24, z]) {
                return turn;
            }
        }
        [dz * side - dx * 0.32, -dx * side - dz * 0.32]
    }

    pub(super) fn choose_course(&mut self, foe: &Enemy, gun: &mut Rifle, visible: bool) {
        let me = self.player;
        if visible {
            gun.trail = Some([me.x, me.z, self.t + 1.71]);
        } else {
            gun.trail = gun.trail.filter(|mark| mark[2] > self.t);
            if gun.shelter.is_none() {
                self.listen(foe, gun);
            } else if gun.trail.is_none() {
                gun.course = [0.; 2];
                return;
            }
        }
        let (x, z) = gun.trail.map_or_else(|| self.rally(), |[x, z, _]| (x, z));
        let dist = max(0.01, hypot(&[x - foe.x, z - foe.z]));
        let (dx, dz) = ((x - foe.x) / dist, (z - foe.z) / dist);
        let flank = foe.id.is_multiple_of(3);
        let side = wing(foe);
        gun.course = if gun.suppressed > 0. {
            self.evade_line(foe, [dx, dz])
        } else if gun.trail.is_none() {
            if dist < 1.2 {
                [dz * side, -dx * side]
            } else if !self.rifle_sight([foe.x, 0.24, foe.z], [x, 0.24, z]) {
                self.request_yard_route();
                self.route_direction(foe.x, foe.z).map_or([dx, dz], |(a, b)| [a, b])
            } else {
                [dx, dz]
            }
        } else {
            // In sight or not, a gunner who knows where the player is keeps a firing distance from that place: out of
            // sight he does not march onto it, and a step into cover does not turn him back out of it.
            let reach = match gun.class {
                Class::Heavy => 12.,
                Class::Scout => 31.,
                Class::Light if flank => 12.,
                Class::Light if foe.id.is_multiple_of(4) => 22.,
                Class::Light => 16.,
            };
            let advance = if dist < reach * 0.61 {
                -2.8
            } else if dist > reach * 1.31 {
                5.
            } else {
                0.
            };
            let sweep = if dist > 36. {
                1.2
            } else if flank {
                4.9
            } else {
                2.69
            };
            let drift = if flank || (foe.t / 4.25) % 2. < 1. { side } else { -side };
            [dx * advance + dz * drift * sweep, dz * advance - dx * drift * sweep]
        };
        if gun.trail.is_some() {
            gun.facing = libm::atan2(dx, -dz);
        }
    }

    pub(super) fn scatter_from_strafe(&self, foe: &mut Enemy, gun: &mut Rifle, dt: f64) {
        if self.stage.stand_down {
            pace(foe, Status::Idle);
            return;
        }
        // Break the firing line and run for the edges of the approaching barrage.
        gun.trail = None;
        gun.course = [if foe.x > 0. { 1. } else { -1. }, 0.48];
        self.rifle_move(foe, gun, dt);
    }

    /// The fenced relay yard has the same boundary during a sidestep, a roll and a retreat.
    pub(crate) fn rifle_yard(&self, x: f64, z: f64) -> bool {
        (-43.6..=43.6).contains(&x) && (-140.6..=-89.4).contains(&z) && !self.apron_blocked(x, z, RADIUS)
    }

    /// A boost landing can put both centres on one point. At contact, give the
    /// rifle room to come up. On a fence or at a panel, choose the open end that
    /// gains the most space, even if the first step out of a corner is closer.
    fn break_away(&self, foe: &Enemy, dist: f64) -> [f64; 2] {
        let side = wing(foe);
        let away =
            if dist < 0.001 { [side, 0.] } else { [(foe.x - self.player.x) / dist, (foe.z - self.player.z) / dist] };
        let mut best = -1.;
        let mut turn = away;
        for [dx, dz] in [away, [side, 0.], [-side, 0.], [0., side], [0., -side]] {
            let x = foe.x + dx * RAISE_RANGE;
            let z = foe.z + dz * RAISE_RANGE;
            if !self.rifle_yard(x, z) || !self.rifle_sight([foe.x, 0.24, foe.z], [x, 0.24, z]) {
                continue;
            }
            let clearance = self.near(x, z);
            if clearance > best {
                best = clearance;
                turn = [dx, dz];
                if turn == away {
                    break;
                }
            }
        }
        turn
    }

    pub(super) fn rifle_move(&self, foe: &mut Enemy, gun: &mut Rifle, dt: f64) {
        if let Some(home) = gun.shelter {
            return self.scavenge(foe, gun, home, dt);
        }
        let dist = self.near(foe.x, foe.z);
        let [mut dx, mut dz] = if dist < RAISE_RANGE { self.break_away(foe, dist) } else { gun.course };
        // A runner escaping the barrage can cross the player's firing line. Skirt the six-metre gap
        // on the way to the same flank, leaving room for a shoulder before the next step.
        if self.stage.strafe && (RAISE_RANGE..6. + RADIUS).contains(&dist) {
            let (x, z) = (foe.x - self.player.x, foe.z - self.player.z);
            if x * dx + z * dz < 0. {
                let turn = if z < 0. { -dx } else { dx };
                [dx, dz] = [z * turn, -x * turn];
            }
        }
        let span = max(1., hypot(&[dx, dz]));
        dx /= span;
        dz /= span;
        // Keep a shoulder's width clear for firing and a wider space around the player.
        for peer in &self.host {
            if peer.id == foe.id || peer.hp <= 0. || peer.t < 0. {
                continue;
            }
            let (ax, az) = (foe.x - peer.x, foe.z - peer.z);
            if ax.abs() > SPACING || az.abs() > SPACING {
                continue;
            }
            let gap = hypot(&[ax, az]);
            if gap <= 0.001 {
                dx += if foe.id < peer.id { -2. } else { 2. };
            } else if gap < SPACING {
                let push = 1.84 * (SPACING - gap) / gap;
                dx += ax * push;
                dz += az * push;
            }
        }
        let run = if foe.fallout.limping() {
            1.47
        } else if self.stage.strafe {
            STRAFE_PACE
        } else {
            WALK_PACE * gun.class.issue().pace
        };
        let scale = run * dt / max(1., hypot(&[dx, dz]));
        let old = (foe.x, foe.z);
        // Up on a barricade he walks its top.
        let perched = self.perched(foe).then_some(foe.lift);
        let bars = |x: f64, z: f64| match perched {
            Some(lift) => self.tread(lift, x, z).is_none(),
            None => self.apron_blocked(x, z, RADIUS),
        };
        let x = clamp(foe.x + scale * dx, -43.6, 43.6);
        if !bars(x, foe.z) {
            foe.x = x;
        }
        let z = clamp(foe.z + scale * dz, -140.6, -89.4);
        if !bars(foe.x, z) {
            foe.z = z;
        } else if gun.suppressed <= 0. && self.grabs(foe, [dx, dz], None) {
            pace(foe, Status::Walk);
            return;
        } else {
            // A runner already has an escape flank. His normal wing can send him back into the barrage.
            let side = if self.stage.strafe { gun.course[0] } else { wing(foe) };
            let slip = clamp(old.0 + run * dt * side, -43.6, 43.6);
            if !bars(slip, foe.z) {
                foe.x = slip;
            }
        }
        if let Some(lift) = perched.and_then(|lift| self.tread(lift, foe.x, foe.z)) {
            foe.lift = lift;
        }
        if old != (foe.x, foe.z) {
            gun.step += hypot(&[foe.x - old.0, foe.z - old.1]);
            gun.heading = libm::atan2(foe.x - old.0, old.1 - foe.z);
            if gun.trail.is_none() {
                gun.facing = gun.heading;
            }
        }
        pace(foe, if old == (foe.x, foe.z) { Status::Idle } else { Status::Walk });
    }
}
