//! Whether a vehicle set down somewhere has the room to drive away from it: an army's crew and a commander's call ask
//! the same.

use super::Frame;
use crate::land::Land;
use crate::maths::hypot;
use crate::run::Run;
use core::f64::consts::PI;

/// How far past its own nose the way has to be clear, metres.
const CLEARS: f64 = 10.;
/// How much wider than its hull that way has to be, each side, metres.
const SPARE: f64 = 0.6;
/// How much wider than its hull the ground under its tracks has to be, each side, metres.
pub(crate) const TRACKS: f64 = 0.85;

/// Use the same footprint before dispatch and at every steering decision. A foot road may pass
/// over a shoulder which lifts one track clear of the ground, or a crater left by a recent salvo.
pub(crate) fn driveable(run: &Run, land: &Land, [x, z]: [f64; 2], half: f64) -> bool {
    if !land.free(x, z, half) || land.past(x, z).is_some() {
        return false;
    }
    let height = run.soil(x, z);
    [[-half, 0.], [half, 0.], [0., -half], [0., half]]
        .iter()
        .all(|[dx, dz]| land.open(x + dx, z + dz) && (run.soil(x + dx, z + dz) - height).abs() < half * 0.57)
}

impl Frame {
    /// A parked hull can fit nose-first in a bay too short to turn in, or in a cut no wider than itself. Require
    /// departure room along a heading before one is sent for. Steering takes over after touchdown.
    pub(crate) fn leaves(self, run: &Run, [x, z]: [f64; 2], yaw: f64) -> bool {
        let Some(land) = run.land.as_deref() else { return false };
        let [half, ..] = self.size();
        let exit = self.exit([x, z], yaw);
        land.straight([x, z], exit, half + SPARE)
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
