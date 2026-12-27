//! How a crowd of the Lattice comes on over a mission's own ground: at a run while it is far off, spread wide so that
//! it closes on a soldier from every side, and round whatever stands between. Its number is the danger, so the blow of
//! any one there is a light one.

use super::climb::THERE;
use super::navigation::{RADIUS, detour};
use super::steps::harm;
use crate::maths::{clamp, hypot, max};
use crate::ordnance::blast::girth;
use crate::parts::Enemy;
use crate::run::Run;
use crate::vehicle::round::SKIPS;

/// How much faster than its pace one runs in from far off, and the metres over which it slows to it.
pub(crate) const RUSH: f64 = 1.35;
const SLOWS: [f64; 2] = [8., 22.];
/// How hard one of a horde strikes, against the same creature met anywhere else.
const LIGHT: f64 = 0.6;
/// How wide of a soldier a skitterling and a husk swing at most, radians, and the metres over which they turn in.
const SWINGS: [f64; 2] = [0.9, 0.45];
const TURNS_IN: [f64; 2] = [4., 20.];
/// Seconds between two looks at what stands in its way, and how near the point it goes round by it looks again.
const LOOKS: f64 = 0.1;
const ROUNDS: f64 = 0.4;
/// How far on to its own side it must have room, metres.
const LEANS: f64 = 0.5;

/// How much longer than the straight line the way round is before it goes over what is in between instead, and the
/// furthest off it looks for a way over, metres.
const LONGER: (f64, f64) = (1.5, 6.);
const OVER: f64 = 25.;
/// How little one has moved between two looks when it is held up, metres, how many such looks it puts up with before
/// it tries further along.
const HELD: f64 = 0.05;
const STALLS: u8 = 3;

/// The way one has settled on until it looks again: the point it goes round something by, or none where it is clear,
/// whether it goes straight over what is in its way, and whether something stands on its own side of the crowd, so
/// that it goes straight on.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Course {
    pub(crate) guide: crate::land::vertical::Guide,
    until: f64,
    round: Option<[f64; 2]>,
    over: bool,
    walled: bool,
    /// Where it was when it last looked, how many looks it has been held up there, and how often it has tried
    /// further along.
    at: [f64; 2],
    stalls: u8,
    tries: u8,
}

impl Course {
    /// Whether nothing leads it round, as beside whoever stands on a roof.
    pub(super) const fn straight(&self) -> bool {
        self.round.is_none()
    }
    pub(super) const fn over(&self) -> bool {
        self.over
    }
}

/// How much faster than its pace one goes this far from the soldier it is after.
pub(super) fn rush(far: f64) -> f64 {
    1. + (RUSH - 1.) * clamp((far - SLOWS[0]) / (SLOWS[1] - SLOWS[0]), 0., 1.)
}

/// Turns one that is held up below somebody, or on its way over things, to try further along, over whatever is there:
/// to one side and then the other, further each time.
fn along(foe: &mut Enemy, (dx, dz): (f64, f64), pace: f64) {
    let course = &mut foe.course;
    let far = 1. + f64::from(course.tries / 2 % 6);
    let side = if (foe.id + u32::from(course.tries)).is_multiple_of(2) { far } else { -far };
    course.round = Some([foe.x - dz * side, foe.z + dx * side]);
    (course.until, course.over, course.stalls) = (foe.t + far / pace, true, 0);
    course.tries = course.tries.wrapping_add(1);
}

/// Seconds from one look of its to the next. Each looks at its own moment, so that a crowd's looks never fall in one
/// tick.
fn looks(foe: &Enemy) -> f64 {
    LOOKS * (1. + f64::from(foe.id % 5) * 0.1)
}

impl Run {
    /// The corner it goes round a hull by, if one stands on its way to a place. `on` leads from each point of that way
    /// to the next.
    fn by_hull(&self, foe: &Enemy, to: [f64; 2], on: &dyn Fn([f64; 2]) -> Option<[f64; 2]>) -> Option<[f64; 2]> {
        let inside = |[x, z]: [f64; 2]| self.vehicles.iter().any(|car| car.covers(x, z, 0.));
        let mut way = core::iter::successors(Some(to), |&point| on(point)).take(SKIPS);
        let past = way.find(|&point| !inside(point)).unwrap_or(to);
        let by = self.round_hulls([foe.x, foe.z], past, foe.lift, girth(foe.kind) + 0.02)?;
        (by != to).then_some(by)
    }

    /// Where one that is after no soldier heads for a place: there, or round the hull that stands on its way.
    pub(super) fn heads(&self, foe: &mut Enemy, to: [f64; 2], on: &dyn Fn([f64; 2]) -> Option<[f64; 2]>) -> [f64; 2] {
        let course = foe.course;
        let there = |[x, z]: [f64; 2]| hypot(&[x - foe.x, z - foe.z]) < ROUNDS;
        if course.over || foe.t >= course.until || course.round.is_some_and(there) {
            foe.course = Course { round: self.by_hull(foe, to, on), until: foe.t + looks(foe), over: false, ..course };
        }
        foe.course.round.unwrap_or(to)
    }

    /// What its strike does.
    pub(super) fn force(&self, foe: &Enemy, bug: bool) -> f64 {
        foe.rank.might() * harm(bug) * if self.land.is_some() { LIGHT } else { 1. }
    }

    /// Which way it goes for the soldier it is after, `far` metres off `straight` ahead, and whether that is round
    /// something.
    pub(super) fn course(&self, foe: &mut Enemy, bug: bool, far: f64, straight: (f64, f64)) -> (bool, (f64, f64)) {
        let here = [foe.x, foe.z];
        let span = |[x, z]: [f64; 2]| hypot(&[x - here[0], z - here[1]]);
        // Its own side of the crowd, from -1 to 1, and as even over any few that come together.
        let side = f64::from(foe.id) * 0.618_033_988_75;
        let side = (side - libm::floor(side)) * 2. - 1.;
        let wide = clamp((far - TURNS_IN[0]) / (TURNS_IN[1] - TURNS_IN[0]), 0., 1.);
        let turn = side * wide * SWINGS[usize::from(!bug)];
        let (sin, cos) = (libm::sin(turn), libm::cos(turn));
        let aside = (straight.0 * cos - straight.1 * sin, straight.0 * sin + straight.1 * cos);
        if foe.t >= foe.course.until || foe.course.round.is_some_and(|at| span(at) < ROUNDS) {
            let me = [self.player.x, self.player.z];
            // A house's own floor lies a hand over the ground: whoever stands on that is up on nothing.
            let perched = self.perched(foe) && foe.lift > self.footing(foe.x, foe.z) + crate::land::STEP;
            let over = |run: &Self| far < OVER && run.over(here, foe.lift, me);
            let (blocked, over) = if perched {
                // From up on something only what is higher bars its way.
                let over = over(self) || self.above(foe).is_some();
                (!over, over)
            } else {
                let blocked = detour(self, foe.x, foe.z, bug);
                // Close by, no way round gets it to somebody up on something beside it.
                let long = far < THERE || self.walk_by(foe.x, foe.z) > far * LONGER.0 + LONGER.1;
                (blocked, blocked && long && over(self))
            };
            let round = (blocked && !over).then(|| self.way_by(foe.x, foe.z, perched)).flatten();
            let on = |[x, z]: [f64; 2]| round.and_then(|_| self.way_by(x, z, false));
            let hull = if perched || over { None } else { self.by_hull(foe, round.unwrap_or(me), &on) };
            let [x, z] = [here[0] + aside.0 * LEANS, here[1] + aside.1 * LEANS];
            let walled = self.land.as_deref().is_some_and(|land| !land.free(x, z, RADIUS));
            let walled = walled || self.hulled([x, z], foe.lift);
            let until = foe.t + looks(foe);
            let climbing = perched || over || self.above(foe).is_some();
            let Course { at, stalls, tries, .. } = foe.course;
            let stalls = if climbing && span(at) < HELD { stalls + 1 } else { 0 };
            let tries = if climbing { tries } else { 0 };
            foe.course = Course {
                guide: crate::land::vertical::Guide::EMPTY,
                until,
                round: hull.or(round),
                over,
                walled,
                at: here,
                stalls,
                tries,
            };
            if stalls >= STALLS {
                along(foe, straight, self.pace(foe, bug));
            }
        }
        if let Some(at) = foe.course.round {
            let span = max(0.001, span(at));
            return (true, ((at[0] - here[0]) / span, (at[1] - here[1]) / span));
        }
        (foe.course.over, if foe.course.walled || foe.course.over { straight } else { aside })
    }
}
