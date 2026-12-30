//! The way on foot round the hulls that stand between two places: by the corners of those near, the shortest walk
//! round them all.

use super::Vehicle;
use crate::foes::navigation::RADIUS;
use crate::maths::{hypot, max, min};
use crate::run::Run;
use alloc::vec::Vec;

/// How near a corner of a hull one is at it, metres, and the room one leaves at its sides beyond one's own: more than
/// that, so that the way on is open from anywhere one is at a corner.
const CORNER: f64 = 0.2;
const ROUND: f64 = 0.23;
/// The hulls one goes round together, those no further off than this, metres.
const HULLS: f64 = 12.;
/// The most steps on along a way to get past a hull that stands on it.
pub(crate) const SKIPS: usize = 8;

/// The corner of a hull, how far a walk it is to there, and the first of the corners on that walk.
struct Corner {
    at: [f64; 2],
    far: f64,
    first: [f64; 2],
    done: bool,
}

fn apart(from: [f64; 2], to: [f64; 2]) -> f64 {
    hypot(&[to[0] - from[0], to[1] - from[1]])
}

impl Vehicle {
    /// Whether it is in the way of somebody half as `wide` who walks straight from one place to another. Whoever
    /// starts nearer to its side than that, or ends there, need keep no further from it all the way.
    fn bars(&self, from: [f64; 2], to: [f64; 2], wide: f64) -> bool {
        let [half, _, long] = self.frame.size();
        let ends = [from, to].map(|[x, z]| self.local(x, z));
        let [start, end] = ends.map(|[across, ahead]| max(across.abs() - half, ahead.abs() - long));
        let room = min(wide, min(start, end) - 1e-6);
        let (mut near, mut far) = (0., 1.);
        for (axis, out) in [half + room, long + room].into_iter().enumerate() {
            let (start, way) = (ends[0][axis], ends[1][axis] - ends[0][axis]);
            if way.abs() > 1e-9 {
                let sides = [(-out - start) / way, (out - start) / way];
                (near, far) = (max(near, min(sides[0], sides[1])), min(far, max(sides[0], sides[1])));
            } else if start.abs() >= out {
                return false;
            }
        }
        near < far
    }
}

impl Run {
    /// Where somebody half as `wide`, with their `feet` that high, makes for first on the way to a place, so as to go
    /// round the hulls before it: the corner of one that the shortest walk round them all begins with. The place itself
    /// where no hull is in the way or it is inside one, and nothing where no way leads round them.
    pub(crate) fn round_hulls(&self, from: [f64; 2], to: [f64; 2], feet: f64, wide: f64) -> Option<[f64; 2]> {
        self.round_hulls_on(from, to, feet, wide, None)
    }

    /// A road with a required clearance must still have it after skipping a point under a vehicle.
    /// Check both the shortcut and the last leg from a corner, as well as the walk to each corner.
    pub(crate) fn round_hulls_on(
        &self,
        from: [f64; 2],
        to: [f64; 2],
        feet: f64,
        wide: f64,
        room: Option<f64>,
    ) -> Option<[f64; 2]> {
        let Some(land) = self.land.as_deref() else { return Some(to) };
        let level = |car: &&Vehicle| car.meets([car.x, car.z], land.floor_by(car.x, car.z, feet));
        let near = |car: &&Vehicle| car.gap(from[0], from[1]) < HULLS;
        let hulls: Vec<_> = self.vehicles.iter().filter(near).filter(level).collect();
        let clear = |from: [f64; 2], to: [f64; 2]| !hulls.iter().any(|car| car.bars(from, to, wide));
        let joins = |a, b| clear(a, b) && room.is_none_or(|pad| land.straight(a, b, pad));
        if joins(from, to) || hulls.iter().any(|car| car.covers(to[0], to[1], 0.)) {
            return Some(to);
        }
        let out = wide + ROUND;
        let mut corners: Vec<_> = hulls
            .iter()
            .flat_map(|car| {
                let [half, _, long] = car.frame.size();
                [[-1., -1.], [1., -1.], [1., 1.], [-1., 1.]]
                    .map(|[across, back]| car.point([across * (half + out), 0., back * (long + out)]))
            })
            .map(|[x, _, z]| [x, z])
            .filter(|&[x, z]| !self.hulled([x, z], land.floor_by(x, z, feet)))
            .map(|at| Corner { at, far: f64::INFINITY, first: at, done: false })
            .collect();
        let mut last = (from, 0., None);
        loop {
            for corner in corners.iter_mut().filter(|corner| !corner.done) {
                let leg = apart(last.0, corner.at);
                let far = last.1 + leg;
                if far < corner.far
                    && leg > CORNER
                    && clear(last.0, corner.at)
                    && land.straight(last.0, corner.at, room.unwrap_or(RADIUS))
                {
                    (corner.far, corner.first) = (far, last.2.unwrap_or(corner.at));
                }
            }
            let whole = |corner: &Corner| corner.far + apart(corner.at, to);
            let left = corners.iter_mut().filter(|corner| !corner.done && corner.far.is_finite());
            let next = left.min_by(|a, b| whole(a).total_cmp(&whole(b)))?;
            if joins(next.at, to) {
                return Some(next.first);
            }
            next.done = true;
            last = (next.at, next.far, Some(next.first));
        }
    }
}
