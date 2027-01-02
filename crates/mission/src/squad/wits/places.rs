//! Where each thing they could do would take them. What there is no room for they cannot do.

use super::super::arms::{chest, exposed};
use super::super::mind::beside;
use super::super::{MOST, Squad, apart};
use super::act;
use super::cues::Sensed;
use crate::conquest::Conquest;
use crate::extraction::{Phase, Transmitter};
use crate::foes::navigation::RADIUS;
use crate::foes::siege::Quarry;
use crate::maths::{max, min};
use crate::operation::Operation;
use crate::run::Run;
use crate::tables::Kind;
use alloc::vec::Vec;

/// The most they cover in one go, metres.
const STRIDE: f64 = 10.;
/// How near an enemy they press, as a share of their gun's range, and the nearest they ever do, metres.
const PRESSES: f64 = 0.5;
const NEAREST: f64 = 5.;
/// How far they give ground at a time, metres, and how many ways they look for the most room.
const GIVES: [f64; 2] = [8., 5.];
const WAYS: usize = 12;
/// An enemy further off than this is in nobody's way, metres.
const CROWDS: f64 = 20.;
/// What it is to have the others, or the way out, where they give ground to, beside an enemy a metre off.
const PULL: f64 = 0.004;
/// How far aside they turn from the straight way, radians.
const ASIDE: [f64; 5] = [0., 0.5, -0.5, 1., -1.];
/// How far round an enemy they go to come at it from the side, radians.
const ROUND: f64 = 0.9;
/// The furthest cover they make for, metres, and the nearest that is worth a move.
const COVER: f64 = 10.;
const STEP: f64 = 0.8;
/// Nearer than this to somebody they are close already, metres.
const BY: f64 = 5.5;
/// How far off somebody may be whom they would stand before, how near them an enemy is then, and how far before them
/// they stand, metres.
const SHIELDS: f64 = 25.;
const PREYS: f64 = 12.;
const BEFORE: f64 = 2.2;
/// How much further than a straight line a way is taken to be, how fast they go it under fire, metres a second, and the
/// seconds they like to have to spare.
const ROUND_ABOUT: f64 = 1.35;
const WALKS: f64 = 3.95;
const SPARE: f64 = 4.;

impl Squad {
    /// What they could do from here and where it takes them, going on with the work always among it.
    pub(super) fn spots(&self, run: &Run, at: usize, sensed: &Sensed) -> Vec<(u16, Option<[f64; 3]>)> {
        let here = self.mates[at].at();
        let mut spots = alloc::vec![(act::WORK, None), (act::GUARD, Some(self.on_floor(run, at, here)))];
        let found = [
            (act::PRESS, self.nearer(run, at, sensed)),
            (act::BACK, self.further(run, at, sensed)),
            (act::COVER, self.behind(run, at, sensed)),
            (act::FLANK, self.around(run, at, sensed)),
            (act::CLOSE, self.by_somebody(run, at, sensed)),
            (act::SHIELD, self.before_somebody(run, at)),
        ];
        // Nobody goes where they could not be back from before the way out does.
        let back = |&[x, z]: &[f64; 2]| {
            let late = |exit: &Transmitter| apart([x, z], [exit.x, exit.z]) * ROUND_ABOUT / WALKS + SPARE > exit.left();
            !Self::called(run).is_some_and(late)
        };
        let found = found.map(|(act, spot)| (act, spot.filter(back)));
        let found = found.into_iter().filter_map(|(act, spot)| Some((act, Some(self.on_floor(run, at, spot?)))));
        spots.extend(found);
        spots
    }

    /// The way out, if it is on its way.
    fn called(run: &Run) -> Option<&Transmitter> {
        let exit = run.operation.as_deref().map(Operation::exit);
        exit.filter(|exit| matches!(exit.phase, Phase::Arriving | Phase::Closing))
    }

    fn on_floor(&self, run: &Run, at: usize, [x, z]: [f64; 2]) -> [f64; 3] {
        let feet = self.mates[at].body.motion.height;
        [x, run.land.as_deref().map_or(feet, |land| land.floor_at(x, z, feet, RADIUS)), z]
    }

    /// The first of so many turns from a bearing there is room at, so far off.
    fn open_way(&self, run: &Run, at: usize, bearing: f64, far: &[f64]) -> Option<[f64; 2]> {
        let [x, z] = self.mates[at].at();
        let ways = far.iter().flat_map(|&far| ASIDE.map(|turn| (bearing + turn, far)));
        ways.map(|(turn, far)| [x + far * libm::sin(turn), z - far * libm::cos(turn)])
            .find(|&spot| self.room_for(run, at, spot))
    }

    fn nearer(&self, run: &Run, at: usize, sensed: &Sensed) -> Option<[f64; 2]> {
        let want = max(NEAREST, self.mates[at].kit.reach() * PRESSES);
        let far = min(STRIDE, sensed.gap - want);
        let [x, z] = self.mates[at].at();
        let toward = libm::atan2(sensed.foe[0] - x, z - sensed.foe[1]);
        if far < 2. { None } else { self.open_way(run, at, toward, &[far, far * 0.6]) }
    }

    /// Where they have the most room from all that come for them, on the way there as well: nearer the others, or the
    /// way out once it is called, where that is no worse.
    fn further(&self, run: &Run, at: usize, sensed: &Sensed) -> Option<[f64; 2]> {
        let here @ [x, z] = self.mates[at].at();
        let crowd: Vec<[f64; 2]> = run
            .host
            .iter()
            .filter(|foe| exposed(foe) && foe.kind != Kind::Nest)
            .map(|foe| [foe.x, foe.z])
            .filter(|&foe| apart(here, foe) < CROWDS || foe == sensed.foe)
            .collect();
        let press = |[x, z]: [f64; 2]| {
            let near = |&[a, b]: &[f64; 2]| 1. / max(0.5, (x - a) * (x - a) + (z - b) * (z - b));
            crowd.iter().map(near).sum::<f64>()
        };
        let out = Self::called(run).map(|exit| [exit.x, exit.z]);
        let friend = out.or_else(|| self.nearest_friend(run, at)).filter(|&friend| apart(here, friend) > BY);
        let pull = friend.map_or([0.; 2], |[a, b]| [a - x, b - z].map(|part| part / apart(here, [a, b]) * PULL));
        let ways = GIVES.into_iter().flat_map(|far| {
            (0..WAYS).map(move |way| {
                let (sin, cos) = libm::sincos(way as f64 * core::f64::consts::TAU / WAYS as f64);
                (far, [sin, cos])
            })
        });
        let mut ways: Vec<(f64, [f64; 2])> = ways
            .map(|(far, [east, south])| {
                let along = |share: f64| [x + east * far * share, z + south * far * share];
                (press(along(1.)) + press(along(0.4)) * 0.5 - east * pull[0] - south * pull[1], along(1.))
            })
            .collect();
        ways.sort_by(|a, b| a.0.total_cmp(&b.0));
        ways.into_iter().map(|(_, spot)| spot).find(|&spot| self.room_for(run, at, spot))
    }

    fn nearest_friend(&self, run: &Run, at: usize) -> Option<[f64; 2]> {
        let (slot, here) = (self.mates[at].slot, self.mates[at].at());
        let places =
            (0..=MOST as u32).filter(|&pad| pad != slot && self.stands(pad)).filter_map(|pad| self.place(run, pad));
        places.min_by(|a, b| apart(*a, here).total_cmp(&apart(*b, here)))
    }

    /// Out of the nearest enemy's sight, behind something that stands there.
    fn behind(&self, run: &Run, at: usize, sensed: &Sensed) -> Option<[f64; 2]> {
        let here = self.mates[at].at();
        let nearest = run.host.iter().filter(|foe| foe.hp > 0.);
        let foe = nearest.min_by(|a, b| apart([a.x, a.z], sensed.foe).total_cmp(&apart([b.x, b.z], sensed.foe)))?;
        let aim = chest(run, foe);
        let mut spots: Vec<(f64, [f64; 2])> = Conquest::walls(run.land.as_deref()?, here, sensed.foe)
            .into_iter()
            .flatten()
            .map(|spot| (apart(here, spot), spot))
            .filter(|(gap, _)| (STEP..COVER).contains(gap))
            .collect();
        spots.sort_by(|a, b| a.0.total_cmp(&b.0));
        let hidden = |[x, z]: [f64; 2]| !self.sight(run, at, [x, run.soil(x, z) + 1.1, z], aim);
        spots.into_iter().map(|(_, spot)| spot).find(|&spot| self.room_for(run, at, spot) && hidden(spot))
    }

    /// Round an enemy, by the side the others are not on.
    fn around(&self, run: &Run, at: usize, sensed: &Sensed) -> Option<[f64; 2]> {
        let here @ [x, z] = self.mates[at].at();
        let [fx, fz] = sensed.foe;
        let (dx, dz) = (x - fx, z - fz);
        let lean = self.nearest_friend(run, at).map_or(0., |[a, b]| dx * (b - fz) - dz * (a - fx));
        let first = if lean == 0. { f64::from(self.mates[at].slot % 2) * 2. - 1. } else { -lean.signum() };
        [first, -first].into_iter().find_map(|sign| {
            let (sin, cos) = (libm::sin(ROUND * sign), libm::cos(ROUND * sign));
            let to = [fx + dx * cos - dz * sin, fz + dx * sin + dz * cos];
            let far = apart(here, to);
            let share = min(1., STRIDE / max(0.1, far));
            let spot = [x + (to[0] - x) * share, z + (to[1] - z) * share];
            (far > 2. && self.room_for(run, at, spot)).then_some(spot)
        })
    }

    /// Between an enemy and the nearest friend it is after.
    fn before_somebody(&self, run: &Run, at: usize) -> Option<[f64; 2]> {
        let (slot, here) = (self.mates[at].slot, self.mates[at].at());
        let after = |pad: u32, place: [f64; 2]| {
            let hunts = run.host.iter().filter(|foe| foe.hp > 0. && foe.after == Quarry::Player && foe.prey == pad);
            let near = hunts.map(|foe| ([foe.x, foe.z], apart([foe.x, foe.z], place))).filter(|(_, gap)| *gap < PREYS);
            near.min_by(|a, b| a.1.total_cmp(&b.1))
        };
        let others = (0..=MOST as u32).filter(|&pad| pad != slot);
        let places = others.filter_map(|pad| Some((pad, self.place(run, pad)?)));
        let hunted = places.filter(|&(_, place)| apart(place, here) < SHIELDS);
        let hunted = hunted.filter_map(|(pad, place)| Some((place, after(pad, place)?)));
        let ([x, z], ([fx, fz], gap)) = hunted.min_by(|a, b| a.1.1.total_cmp(&b.1.1))?;
        let share = min(BEFORE, gap * 0.5) / max(0.1, gap);
        let spot = [x + (fx - x) * share, z + (fz - z) * share];
        self.room_for(run, at, spot).then_some(spot)
    }

    /// Beside whoever they most count on, and not somebody far off where there is anybody near.
    fn by_somebody(&self, run: &Run, at: usize, sensed: &Sensed) -> Option<[f64; 2]> {
        let (slot, here) = (self.mates[at].slot, self.mates[at].at());
        let others = (0..=MOST as u32).filter(|&pad| pad != slot && self.stands(pad));
        let places = others.filter_map(|pad| Some((pad, self.place(run, pad)?)));
        let draw = |(pad, place): (u32, [f64; 2])| self.trusts(slot, pad, true) - apart(here, place) / 20.;
        let (pad, [x, z]) = places.max_by(|&a, &b| draw(a).total_cmp(&draw(b)))?;
        if apart(here, [x, z]) < BY {
            return None;
        }
        let feet = self.feet(run, pad).unwrap_or_default();
        beside(run, [x, feet, z], libm::atan2(sensed.foe[0] - x, z - sensed.foe[1]), slot as usize % MOST)
    }
}
