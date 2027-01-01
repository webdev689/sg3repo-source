//! The way a squadmate takes to a place: straight there, by the way to whoever stands there, or by a trail, and past
//! whatever hull stands on it.

use super::{Squad, apart};
use crate::foes::navigation::{MARGIN, RADIUS};
use crate::land::{LEADS, Land};
use crate::maths::max;
use crate::run::Run;
use crate::squad::mounts::ASIDE;
use crate::vehicle::round::SKIPS;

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
/// How far they walk to get round the hulls in their way before they squeeze by, metres.
const ROUNDS: f64 = 25.;

impl Squad {
    /// Where they make for on their way to a place.
    pub(super) fn steer(&mut self, run: &Run, at: usize, goal: [f64; 2]) -> [f64; 2] {
        let Some(land) = run.land.as_deref() else { return goal };
        let (from, feet) = (self.mates[at].at(), self.mates[at].body.motion.height);
        let next = self.next(run, land, at, goal, false);
        let round = run.round_hulls(from, next, feet, ASIDE);
        let mind = &mut self.mates[at].mind;
        if round == Some(next) {
            mind.rounds = 0.;
        }
        mind.squeezes = round.is_none() || mind.rounds > ROUNDS;
        match round {
            Some(point) if !mind.squeezes => point,
            _ => self.next(run, land, at, goal, true),
        }
    }

    /// The next point on their way that no barricade or hull stands on. Whoever squeezes by hulls may have one there.
    fn next(&mut self, run: &Run, land: &Land, at: usize, goal: [f64; 2], squeezes: bool) -> [f64; 2] {
        let from = self.mates[at].at();
        let shut = |[x, z]: [f64; 2]| {
            let feet = land.height(x, z);
            run.on_works([x, z], feet) || !squeezes && run.hulled([x, z], feet)
        };
        let gap = apart(from, goal);
        if gap < 30. && land.straight(from, goal, ROOM) {
            self.mates[at].mind.trail.clear();
            return goal;
        }
        // Whoever of the squad is there has a way to them worked out already.
        if gap < LEADS {
            let near = (0..4).filter(|&slot| slot != self.mates[at].slot);
            let there = near.filter_map(|slot| Some((slot, self.place(run, slot)?)));
            // A nearby leader may be on the wrong side of the casualty's wall.
            let slot = there
                .filter(|(_, place)| apart(*place, goal) < BESIDE)
                .min_by(|(_, a), (_, b)| apart(*a, goal).total_cmp(&apart(*b, goal)))
                .map(|(slot, _)| slot);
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
