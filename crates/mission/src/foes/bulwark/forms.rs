//! A guardian changes where it stands, whom it threatens and where the next safe step is.
//! All cuts are the same capsules the floor painter and the impact test read back.
use super::super::{BULWARK_ADVANCE, BULWARK_WOUND_GAIN, PULSE, RUSH, SCISSORS};
use super::{REACH, distance};
use crate::foes::area_dist;
use crate::foes::spoor::Strain;
use crate::maths::{hypot, min};
use crate::parts::{Enemy, Spot};
use crate::run::Run;
use alloc::vec::Vec;

pub(super) const RAVAGER: u8 = 1;
pub(super) const AMALGAMATION: u8 = 2;
pub(super) const TYRANT: u8 = 3;

fn wounds(foe: &Enemy) -> u32 {
    (foe.mask & 3).count_ones()
}

/// The first breach takes away a side. After the second, alternate sides again.
fn hand(foe: &Enemy) -> f64 {
    match foe.mask {
        1 => 1.,
        2 => -1.,
        _ if foe.round.is_multiple_of(2) => 1.,
        _ => -1.,
    }
}

/// Seconds until the next swing, including the lock. Never shorten a lock already in progress.
pub(super) fn recovery(foe: &Enemy) -> f64 {
    let stage = wounds(foe) as usize;
    match foe.form {
        RAVAGER => [2.34, 2.11, 1.87][stage],
        AMALGAMATION => [3.05, 2.85, 2.55][stage],
        TYRANT => [2.9, 2.55, 2.22][stage],
        _ if foe.mask == 3 => 1.75,
        _ => 2.65,
    }
}

/// Step length in metres, then components towards and across the mark. The field plants every
/// step, including a sideways one, with the same clearance from soldiers, walls and ceilings.
pub(super) fn stride(foe: &Enemy, dist: f64, hunting: bool, dt: f64) -> Option<(f64, [f64; 2])> {
    let boost = f64::from(wounds(foe));
    let ahead = [1., 0.];
    match foe.form {
        RAVAGER if hunting => {
            let chase = if dist > 6. { ahead } else { [if dist < 4. { -0.6 } else { 0. }, hand(foe) * 0.8] };
            Some((dt * (3.68 + 0.45 * boost), chase))
        }
        AMALGAMATION if hunting => (dist > 7.8).then_some((dt * (1.45 + 0.22 * boost), ahead)),
        TYRANT if hunting => {
            let step = if dist > 13. {
                ahead
            } else if dist < 8. {
                [-0.8, hand(foe) * 0.6]
            } else {
                [0., hand(foe)]
            };
            Some((dt * (2.16 + 0.22 * boost), step))
        }
        _ => (dist > if hunting { 7. } else { 5. })
            .then_some((BULWARK_ADVANCE * dt * (1. + BULWARK_WOUND_GAIN * f64::from(foe.mask.count_ones())), ahead)),
    }
}

struct Aim<'a> {
    run: &'a Run,
    foe: &'a Enemy,
    here: Spot,
    axis: [f64; 2],
    tracks: Vec<[Spot; 2]>,
}

impl Aim<'_> {
    /// Build each segment out from the end of the last one. Joining two independently clipped
    /// endpoints could bridge the corner of a wall or cut straight across a pit.
    fn arm(&mut self, from: Spot, forward: f64, across: f64) -> Spot {
        let [vx, vz] = self.axis;
        let goal = [from.x + vx * forward - vz * across, from.z + vz * forward + vx * across];
        let tip = self.run.end_lane([from.x, from.z], goal);
        if from != tip {
            self.tracks.push([from, tip]);
        }
        tip
    }

    /// Charge a straight line, cut a single hook, or bring the two scythes together.
    /// Keep the charge axis first for the drive. A wounded Ravager rakes the landing too.
    fn ravager(&mut self, dist: f64) -> (u32, f64, f64) {
        let side = hand(self.foe);
        let stage = wounds(self.foe);
        match self.foe.round % 5 {
            0 | 2 if dist > 5.3 => {
                self.tracks.push([Spot { x: self.foe.x, z: self.foe.z }, self.here]);
                if stage > 0 {
                    self.arm(self.here, 0.85, side * 3.2);
                }
                if stage > 1 {
                    self.arm(self.here, 0.85, -side * 3.2);
                }
                (RUSH, 1.2, 29.)
            }
            1 | 4 => {
                self.arm(self.here, -1.5, -side * 4.3);
                let elbow = self.arm(self.here, 1.25, side * 2.8);
                self.arm(elbow, -2.4, side * 1.2);
                (1, 0.92, 21.)
            }
            _ => {
                for sign in [-1., 1.] {
                    self.arm(self.here, -3.6, sign * 4.);
                    if stage == 2 || sign == side {
                        self.arm(self.here, 2.6, sign * 2.4);
                    }
                }
                (SCISSORS, 0.78, 25.)
            }
        }
    }

    /// Each eruption belongs to a different pocket of the squad. Do not put four overlapping
    /// marks on a rescue. Spare arms flower beside the original mark instead.
    fn eruption(&mut self) {
        let limit = 2 + wounds(self.foe) as usize;
        self.tracks.push([self.here, self.here]);
        let separate =
            |tracks: &[[Spot; 2]], at: Spot| tracks.iter().all(|[a, _]| hypot(&[a.x - at.x, a.z - at.z]) >= 3.8);
        for (_, [x, eye, z]) in self.run.afoot() {
            if self.tracks.len() == limit {
                return;
            }
            let at = Spot { x, z };
            if separate(&self.tracks, at)
                && distance(self.foe, [x, z]) <= REACH
                && (eye - 1.6 - self.run.floor(x, z)).abs() <= 1.2
                && self.run.guard_reaches(self.foe, [x, z])
            {
                self.tracks.push([at, at]);
            }
        }
        let [vx, vz] = self.axis;
        let side = hand(self.foe);
        for (along, w) in [(0., side * 4.4), (0., -side * 4.4), (4.4, 0.)] {
            if self.tracks.len() == limit {
                break;
            }
            let from = [self.here.x, self.here.z];
            let goal = [from[0] + vx * along - vz * w, from[1] + vz * along + vx * w];
            let at = self.run.end_lane(from, goal);
            if separate(&self.tracks, at) && self.run.guard_reaches(self.foe, [at.x, at.z]) {
                self.tracks.push([at, at]);
            }
        }
    }

    fn amalgamation(&mut self) -> (u32, f64, f64) {
        let stage = wounds(self.foe);
        match self.foe.round % 4 {
            0 => {
                self.eruption();
                (0, 1.47, 23.)
            }
            2 => {
                for side in [-1., 1.] {
                    self.arm(self.here, 2.8, side * 4.7);
                    self.arm(self.here, -3.7, side * 2.4);
                }
                (PULSE, 1.16, 26.)
            }
            _ => {
                // The U opens towards the boss, then away. Losing a shoulder lengthens
                // the surviving arm. The mouth always leaves a clear route between them.
                let reach = if self.foe.round % 4 == 1 { -1. } else { 1. };
                for side in [-1., 1.] {
                    let elbow = self.arm(self.here, 0., side * 3.3);
                    let long = stage == 2 || stage == 1 && side == hand(self.foe);
                    self.arm(elbow, reach * if long { 6. } else { 3.8 }, -side * 0.75);
                }
                // The old wound closes one side of the next rake. The line joins
                // the same lock as every other arm and must leave a way out.
                if let Some([x, z]) = self.foe.spoor.and_then(|trail| trail.graft) {
                    let old = Spot { x, z };
                    let span = hypot(&[x - self.here.x, z - self.here.z]);
                    if (2.8..=14.).contains(&span)
                        && self.run.guard_reaches(self.foe, [x, z])
                        && self
                            .run
                            .land
                            .as_ref()
                            .is_some_and(|land| land.straight([self.here.x, self.here.z], [x, z], 0.15))
                    {
                        self.tracks.push([self.here, old]);
                    }
                }
                (SCISSORS, 1.05, 28.)
            }
        }
    }

    fn tyrant(&mut self, dist: f64) -> (u32, f64, f64) {
        let side = hand(self.foe);
        let stage = wounds(self.foe);
        // A broken shoulder turns the formation, exposing its flank. The core turns it
        // broadside. The crown can reach the back line without any moving aim.
        let [vx, vz] = self.axis;
        self.axis = match stage {
            0 => self.axis,
            1 => [0.8 * vx - 0.6 * side * vz, 0.8 * vz + 0.6 * side * vx],
            _ => [-vz, vx],
        };
        match self.foe.round % 3 {
            0 => {
                let back = min(8., dist * 0.74);
                let root = self.arm(self.here, -back, 0.);
                self.arm(self.here, 4.5, 0.);
                for sign in [-1., 1.] {
                    self.arm(root, back + 4.5, sign * 5.8);
                }
                (2, 0.81, 30.)
            }
            1 => {
                self.arm(self.here, -6.6, 0.);
                for sign in [-1., 1.] {
                    self.arm(self.here, 3.8, sign * 6.2);
                }
                if stage == 2 {
                    self.arm(self.here, 6.6, 0.);
                }
                (SCISSORS, 0.85, 28.)
            }
            _ => {
                for sign in [-1., 1.] {
                    let tip = self.arm(self.here, 0., sign * 4.2);
                    self.arm(tip, 3.4 * side, sign * 3.4);
                }
                (PULSE, 1.35, 26.)
            }
        }
    }

    /// Check the actual clipped lanes once, at lock time. Leave a normal walking sidestep in a
    /// confined room. A low wave already has a vertical escape. Discs use the same feet test.
    fn sidestep(&self, radius: f64) -> bool {
        let Some(land) = self.run.land.as_deref() else { return false };
        let from = [self.here.x, self.here.z];
        (0..12).any(|i| {
            let angle = core::f64::consts::FRAC_PI_6 * f64::from(i);
            let x = from[0] + 2.35 * libm::cos(angle);
            let z = from[1] + 2.35 * libm::sin(angle);
            self.tracks.iter().all(|[a, b]| area_dist(x, z, *a, *b) > radius + 0.2)
                && distance(self.foe, [x, z]) > 1.7
                && land.past(x, z).is_none()
                && land.straight(from, [x, z], 0.34)
        })
    }
}

impl Run {
    /// On alternating locks a mutation adds a site-specific tell. Commit it on
    /// the same tick as the ordinary swing and discard the entire addition if it
    /// removes the last sidestep. The first lane still drives the original rush.
    pub(super) fn strain_lanes(&self, foe: &mut Enemy, axis: [f64; 2], [x, z]: [f64; 2]) {
        let Some(strain) = foe.spoor.and_then(|trail| trail.strain) else { return };
        if foe.round.is_multiple_of(2) {
            return;
        }
        let Some(mut volley) = foe.volley.take() else { return };
        let here = Spot { x, z };
        let mut aim = Aim { run: self, foe, axis, here, tracks: volley.tracks };
        let count = aim.tracks.len();
        let side = hand(foe);
        match strain {
            Strain::Cinder => {
                // A hooked scorch that curls back past one shoulder.
                let tip = aim.arm(here, 2.8, side * 3.3);
                aim.arm(tip, -3.7, side * 1.3);
            }
            Strain::Crystal => {
                // Two facets split forward. Both leave the retreat open.
                for sign in [-1., 1.] {
                    aim.arm(here, 4.9, sign * 2.8);
                }
            }
            Strain::Hollow => {
                // An isolated echo, never an unmarked line between the two.
                let [dx, dz] = axis;
                let tip = self.end_lane([x, z], [x - dz * 5.2 * side, z + dx * 5.2 * side]);
                if hypot(&[tip.x - x, tip.z - z]) >= 4. && self.guard_reaches(foe, [tip.x, tip.z]) {
                    aim.tracks.push([tip, tip]);
                }
            }
        }
        if !aim.sidestep(volley.radius) {
            aim.tracks.truncate(count);
        }
        volley.tracks = aim.tracks;
        foe.volley = Some(volley);
    }

    pub(super) fn lock_guardian(&mut self, foe: &mut Enemy, dist: f64, axis: [f64; 2], target: [f64; 2]) {
        let here = Spot { x: target[0], z: target[1] };
        let mut aim = Aim { run: self, foe, axis, here, tracks: Vec::new() };
        let (phase, radius, power) = match foe.form {
            RAVAGER => aim.ravager(dist),
            AMALGAMATION => aim.amalgamation(),
            TYRANT => aim.tyrant(dist),
            _ => return self.lock_bulwark(foe, dist, axis, target, true),
        };
        if foe.form == TYRANT
            && foe.spoor.is_some()
            && phase != PULSE
            && let Some(target) = self.adjacent_screen(foe, here)
        {
            aim.tracks.push([here, target]);
            if !aim.sidestep(radius) {
                aim.tracks.pop();
            }
        }
        if aim.tracks.is_empty() || phase != PULSE && !aim.sidestep(radius) {
            self.windup(foe, alloc::vec![[here, here]], 0, 0.95, 18.);
        } else {
            self.windup(foe, aim.tracks, phase, radius, power);
        }
    }
}
