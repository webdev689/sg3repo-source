//! The way a squadmate takes to a place: straight there, by the way to whoever stands there, or by a trail, and past
//! whatever hull stands on it.

use super::{Squad, apart};
use crate::foes::navigation::{MARGIN, RADIUS};
use crate::land::{LEADS, Land};
use crate::maths::{max, min};
use crate::run::Run;
use crate::squad::mounts::ASIDE;
use crate::vehicle::Vehicle;
use alloc::vec::Vec;

/// Half the room they need on their way, as whatever else walks these ways does, metres.
pub(super) const ROOM: f64 = RADIUS + MARGIN;
/// A place this near one of the squad is got to by the way to that one, metres: further than any of `PLACES`.
const BESIDE: f64 = 6.5;
/// How far a trail's end may be from where they want to be before it is found anew, in metres and as a share of the way
/// there, and the seconds between two.
const MOVED: f64 = 4.;
const SHARE: f64 = 0.15;
const PLANS: f64 = 1.;
/// How near a trail's next point they go on to the one after it, metres, and how near where that is round a corner.
const PASSES: [f64; 2] = [1.6, 0.35];
/// How far from a hull's sides they go round it, metres, and how near one of its corners they are at it.
const ROUND: f64 = 0.6;
const CORNER: f64 = 0.2;
/// The hulls they go round together, those no further from them than this, metres.
const HULLS: f64 = 12.;
/// The most steps on along the way to somebody to get past a hull that stands on it.
const SKIPS: usize = 8;

impl Squad {
    /// Where they make for on their way to a place.
    pub(super) fn steer(&mut self, run: &Run, at: usize, goal: [f64; 2]) -> [f64; 2] {
        let Some(land) = run.land.as_deref() else { return goal };
        let next = self.next(run, land, at, goal);
        past(run, land, self.mates[at].at(), next, self.mates[at].body.motion.height)
    }

    /// The next point on their way that no hull stands on.
    fn next(&mut self, run: &Run, land: &Land, at: usize, goal: [f64; 2]) -> [f64; 2] {
        let from = self.mates[at].at();
        let shut = |[x, z]: [f64; 2]| run.hulled([x, z], land.height(x, z));
        let gap = apart(from, goal);
        if gap < 30. && land.straight(from, goal, ROOM) {
            self.mates[at].mind.trail.clear();
            return goal;
        }
        // Whoever of the squad is there has a way to them worked out already.
        if gap < LEADS {
            let near = (0..4).filter(|&slot| slot != self.mates[at].slot);
            let there = near.filter_map(|slot| Some((slot, self.place(run, slot)?)));
            let slot = there.filter(|(_, place)| apart(*place, goal) < BESIDE).map(|(slot, _)| slot).next();
            if let Some((slot, first)) = slot.and_then(|slot| Some((slot, land.way_to(slot, from)?))) {
                self.mates[at].mind.trail.clear();
                let mut way = core::iter::successors(Some(first), |&point| land.way_to(slot, point)).take(SKIPS);
                return way.find(|&point| !shut(point)).unwrap_or(goal);
            }
        }
        let mind = &mut self.mates[at].mind;
        let moved = max(MOVED, gap * SHARE);
        let there = mind.trail.last().is_some_and(|&end| apart(end, goal) < moved) && mind.stuck < 1.5;
        if !there && run.t - mind.planned > PLANS {
            (mind.planned, mind.leg, mind.stuck) = (run.t, 0, 0.);
            mind.trail = land.trek(from, goal).unwrap_or_default();
        }
        while let Some(&point) = mind.trail.get(mind.leg) {
            let near = apart(from, point);
            let corner = || mind.trail.get(mind.leg + 1).is_some_and(|&next| !land.straight(from, next, RADIUS));
            if !shut(point) && (near >= PASSES[0] || near > PASSES[1] && corner()) {
                break;
            }
            mind.leg += 1;
        }
        mind.trail.get(mind.leg).copied().unwrap_or(goal)
    }
}

/// Whether whoever walks straight from one place to another goes under a hull.
fn under(car: &Vehicle, from: [f64; 2], to: [f64; 2]) -> bool {
    let [half, _, long] = car.frame.size();
    let ends = [car.local(from[0], from[1]), car.local(to[0], to[1])];
    let (mut near, mut far) = (0., 1.);
    for (axis, out) in [half + ASIDE, long + ASIDE].into_iter().enumerate() {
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

/// The corner of a hull, how far a walk it is to there, and the first of the corners on that walk.
struct Corner {
    at: [f64; 2],
    far: f64,
    first: [f64; 2],
    done: bool,
}

/// Where to make for first on the way to a place, so as to go round the hulls before it: the corner of one that the
/// shortest walk round them all begins with.
fn past(run: &Run, land: &Land, from: [f64; 2], to: [f64; 2], feet: f64) -> [f64; 2] {
    let level = |car: &&Vehicle| car.meets([car.x, car.z], land.floor_by(car.x, car.z, feet));
    let near = |car: &&Vehicle| car.gap(from[0], from[1]) < HULLS;
    let hulls: Vec<_> = run.vehicles.iter().filter(near).filter(level).collect();
    let clear = |from: [f64; 2], to: [f64; 2]| !hulls.iter().any(|car| under(car, from, to));
    let shut = |[x, z]: [f64; 2]| run.hulled([x, z], land.floor_by(x, z, feet));
    if clear(from, to) || shut(to) {
        return to;
    }
    let mut corners: Vec<_> = hulls
        .iter()
        .flat_map(|car| {
            let [half, _, long] = car.frame.size();
            [[-1., -1.], [1., -1.], [1., 1.], [-1., 1.]]
                .map(|[across, back]| car.point([across * (half + ROUND), 0., back * (long + ROUND)]))
        })
        .map(|[x, _, z]| [x, z])
        .filter(|&at| !shut(at))
        .map(|at| Corner { at, far: f64::INFINITY, first: at, done: false })
        .collect();
    let mut last = (from, 0., None);
    loop {
        for corner in corners.iter_mut().filter(|corner| !corner.done) {
            let leg = apart(last.0, corner.at);
            let far = last.1 + leg;
            if far < corner.far && leg > CORNER && clear(last.0, corner.at) && land.straight(last.0, corner.at, RADIUS)
            {
                (corner.far, corner.first) = (far, last.2.unwrap_or(corner.at));
            }
        }
        let whole = |corner: &Corner| corner.far + apart(corner.at, to);
        let left = corners.iter_mut().filter(|corner| !corner.done && corner.far.is_finite());
        let Some(next) = left.min_by(|a, b| whole(a).total_cmp(&whole(b))) else { return to };
        if clear(next.at, to) {
            return next.first;
        }
        next.done = true;
        last = (next.at, next.far, Some(next.first));
    }
}
