//! Whether a vehicle set down somewhere has the room to drive away from it: an army's crew and a commander's call ask
//! the same.

use super::Frame;
use crate::land::Land;
use crate::land::hull::{LEVEL, TRACKS};
use crate::maths::hypot;
use crate::run::Run;
use core::f64::consts::PI;

/// How far past its own nose the way has to be clear, metres.
const CLEARS: f64 = 10.;
/// How much wider than its hull that way has to be, each side, metres.
const SPARE: f64 = 0.6;

/// Use the same footprint before dispatch and at every steering decision. A foot road may pass
/// over a shoulder which lifts one track clear of the ground, or a crater left by a recent salvo.
pub(crate) fn driveable(run: &Run, land: &Land, at: [f64; 2], half: f64) -> bool {
    land.bears(at, half, LEVEL, |x, z| run.soil(x, z))
}

impl Frame {
    /// A parked hull can fit nose-first in a bay too short to turn in, or in a cut no wider than itself. Require
    /// departure room along a heading before one is sent for. Steering takes over after touchdown.
    pub(crate) fn leaves(self, run: &Run, [x, z]: [f64; 2], yaw: f64) -> bool {
        let Some(land) = run.land.as_deref() else { return false };
        let [half, ..] = self.size();
        let exit = self.exit([x, z], yaw);
        let lane = Lane { run, land, frame: self, ignore: None, bypass: false, closure: None };
        land.straight([x, z], exit, half + SPARE)
            && (0..=14).all(|n| lane.clear(Pose { at: [x, z], yaw }.along(CLEARS * f64::from(n) / 14., 0.), SPARE))
            && (1..=5).all(|i| {
                let along = f64::from(i) / 5.;
                let at = [x + (exit[0] - x) * along, z + (exit[1] - z) * along];
                driveable(run, land, at, half + TRACKS)
            })
    }

    /// Whether its driver can take it out nose first or in reverse, to somewhere it can turn round. A cut can be
    /// clear for that far and shut at both its ends.
    pub(crate) fn gets_away(self, run: &Run, at: [f64; 2], yaw: f64) -> bool {
        let Some(land) = run.land.as_deref() else { return false };
        let [half, _, long] = self.size();
        let turns = hypot(&[half, long]);
        let ways = [yaw, yaw + PI].into_iter();
        ways.filter(|&yaw| self.leaves(run, at, yaw)).any(|yaw| driveable(run, land, self.exit(at, yaw), turns))
    }

    /// Where the way out that has to be clear ends.
    fn exit(self, [x, z]: [f64; 2], yaw: f64) -> [f64; 2] {
        let distance = CLEARS + self.size()[2];
        [x + distance * libm::sin(yaw), z - distance * libm::cos(yaw)]
    }
}

/// A planning pose. Travel is signed and curvature is the change in heading per
/// metre forward. An arc rotates about the rear axle, not the hull centre.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Pose {
    pub at: [f64; 2],
    pub yaw: f64,
}

/// Effective distance to the rolling axis at manoeuvring speed (the centre also
/// moves sideways in a turn, see the drift term in Vehicle::advance).
pub(crate) const TRAIL: f64 = 1.2;

impl Pose {
    pub fn rear(self) -> [f64; 2] {
        [self.at[0] - TRAIL * libm::sin(self.yaw), self.at[1] + TRAIL * libm::cos(self.yaw)]
    }

    pub fn along(self, travel: f64, curve: f64) -> Self {
        let yaw = self.yaw + travel * curve;
        let (sin, cos) = libm::sincos(self.yaw);
        let (dx, dz) = if curve == 0. {
            (travel * sin, -travel * cos)
        } else {
            let (next, front) = libm::sincos(yaw);
            ((cos - front) / curve + TRAIL * (next - sin), (sin - next) / curve + TRAIL * (cos - front))
        };
        Self { at: [self.at[0] + dx, self.at[1] + dz], yaw }
    }
}

/// Static roads cannot see craters, occupants, wrecks or the length of a turning
/// hull. Use the crash solver's oriented boxes at each sample of a manoeuvre.
pub(crate) struct Lane<'a> {
    pub run: &'a Run,
    pub land: &'a Land,
    pub frame: Frame,
    pub ignore: Option<u32>,
    pub bypass: bool,
    pub closure: Option<([f64; 2], f64)>,
}

impl Lane<'_> {
    pub fn clear(&self, pose: Pose, margin: f64) -> bool {
        use super::crash::Plan;
        use crate::land::hull::STEEP;
        let [x, z] = pose.at;
        let (sin, cos) = libm::sincos(pose.yaw);
        let [wide, high, long] = self.frame.size();
        let half = [wide + margin, long + margin];
        let plan = Plan { at: pose.at, axes: [[cos, sin], [sin, -cos]], half };
        let y = self.run.soil(x, z);
        if !self.land.open(x, z) || self.land.past(x, z).is_some() {
            return false;
        }
        let reach = hypot(&half);
        if self
            .land
            .field
            .band(x, z, reach, y + 0.35, y + high)
            .any(|part| part.top() > y + 0.35 && part.base() < y + high && plan.way_out(&Plan::of(part)).is_some())
        {
            return false;
        }
        if self.closure.is_some_and(|(at, yaw)| plan.way_out(&Plan::closure(at, yaw)).is_some())
            || self.run.vehicles.iter().any(|other| {
                Some(other.id) != self.ignore
                    && (other.x - x).abs() < reach + 4.
                    && (other.z - z).abs() < reach + 4.
                    && other.y < y + high
                    && other.y + other.frame.size()[1] > y
                    && plan.way_out(&other.plan()).is_some()
            })
        {
            return false;
        }
        if self.bypass
            && !self.run.vacant(0.65, |a, b| {
                let side = ((a - x) * cos + (b - z) * sin).abs() - half[0];
                let ahead = ((a - x) * sin - (b - z) * cos).abs() - half[1];
                crate::maths::max(side, ahead)
            })
        {
            return false;
        }
        for side in [-half[0], 0., half[0]] {
            for ahead in [-half[1], 0., half[1]] {
                if side == 0. && ahead == 0. {
                    continue;
                }
                let (a, b) = (x + side * cos + ahead * sin, z + side * sin - ahead * cos);
                if !self.land.open(a, b)
                    || self.land.past(a, b).is_some()
                    || self.land.ledge([x, z], [a, b], y + 1., 1.2)
                    || (self.run.soil(a, b) - y).abs() >= STEEP * hypot(&[side, ahead])
                {
                    return false;
                }
            }
        }
        true
    }
}
