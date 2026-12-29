//! How a crew finds its way: the road for its hull says which way to go from anywhere, and a search of the ground about
//! it finds the way round whatever has come to stand on that road since.

use super::pilot::standoff;
use super::{Frame, Run, Vehicle, apart};
use crate::land::Land;
use crate::land::hull::{Drive, SQUEEZE, TRACKS};
use crate::maths::{angle, max, min};
use alloc::collections::BinaryHeap;
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Reverse;
use core::iter::successors;

/// How many samples of the ground wide a search is, and how many it looks at.
const ROW: usize = 31;
const START: usize = ROW * ROW / 2;
const BUDGET: usize = 200;
/// How far apart a straight run is looked at, metres.
const SPACING: f64 = 2.5;
/// The least and the most of its way ahead that a crew steers for, metres.
const NEAR: f64 = 5.;
const FAR: f64 = 12.;
/// How much longer than the straight line a road is that goes some other way.
const WINDS: f64 = 1.1;
/// What it is worth to a crew to get back to where a road leads on from, metres.
pub(super) const LOST: f64 = 400.;

/// The roads to one place, for a hull as wide as a Panther's or a Mastiff's and for a Meerkat's. Each ends where such a
/// crew stands off from it.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Drives {
    at: [f64; 2],
    roads: [Drive; 2],
}

impl Drives {
    pub(crate) fn all(land: &Land, places: impl Iterator<Item = [f64; 2]>) -> Vec<Self> {
        let hulls = [Frame::Panther, Frame::Meerkat].map(|frame| (land.tracks(frame.size()[0]), Self::ends(frame)));
        let roads = |at| hulls.each_ref().map(|(tracks, near)| land.drive(tracks, at, *near));
        places.map(|at| Self { at, roads: roads(at) }).collect()
    }

    /// How far short of a place its road for this hull ends.
    const fn ends(frame: Frame) -> f64 {
        standoff(if matches!(frame, Frame::Meerkat) { frame } else { Frame::Panther }) - 2.
    }

    pub(super) fn of(&self, frame: Frame) -> &Drive {
        &self.roads[usize::from(frame == Frame::Meerkat)]
    }
}

/// Where a crew steers, and for a car, which cannot turn where it stands, how far its way bends there, radians, and
/// where it goes on to.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(super) struct Aim {
    pub at: [f64; 2],
    pub bend: f64,
    pub beyond: [f64; 2],
}

impl Aim {
    const fn straight(at: [f64; 2]) -> Self {
        Self { at, bend: 0., beyond: at }
    }
}

pub(super) struct Route<'a> {
    pub run: &'a Run,
    pub land: &'a Land,
    pub road: Option<&'a Drives>,
    pub car: &'a Vehicle,
    pub end: [f64; 2],
    pub blocked: Option<[f64; 2]>,
    pub bypass: bool,
}

impl Route<'_> {
    /// What a metre costs it there, as `Land::fits` and with every other hull on it.
    fn clear(&self, [x, z]: [f64; 2]) -> Option<u32> {
        let half = self.car.frame.size()[0];
        let price = self.land.fits([x, z], half, |x, z| self.run.soil(x, z))?;
        let half = half + TRACKS;
        ((!self.bypass || self.run.vacant(half + 0.8, |a, b| apart([a, b], [x, z])))
            && self.run.vehicles.iter().all(|car| {
                car.id == self.car.id || apart([x, z], [car.x, car.z]) > half + 4. || car.gap(x, z) > half + 0.4
            }))
        .then_some(price)
    }

    /// How far it is by road from a point, where the road goes to the goal and not only to somewhere by it.
    fn by_road(&self, at: [f64; 2]) -> Option<f64> {
        let roads = self.road.filter(|roads| apart(roads.at, self.end) < 15.)?;
        Some(self.land.by_drive(roads.of(self.car.frame), at)).filter(|far| far.is_finite())
    }

    /// A world-space look-ahead. Prefer a straight run if the first stretch is clear and the road goes no other way.
    pub fn ahead(&self) -> Aim {
        let here = [self.car.x, self.car.z];
        let far = max(0.1, apart(here, self.end));
        // The road is as long as the way to where such a crew stops, short of the place itself.
        if self.by_road(here).is_some_and(|road| road > (far - Drives::ends(self.car.frame)) * WINDS) {
            return self.detour(here);
        }
        let forward = |n| {
            let share = min(1., f64::from(n) * SPACING / far);
            core::array::from_fn(|i| here[i] + (self.end[i] - here[i]) * share)
        };
        if (1..=9).all(|n| {
            let at = forward(n);
            self.blocked.is_none_or(|spot| apart(at, spot) > 13.) && self.clear(at) == Some(1)
        }) {
            return Aim::straight(self.end);
        }
        self.detour(here)
    }

    /// Bounded A* to an approach, re-evaluated as obstacles move. Integer costs and cell indices break ties
    /// identically in the room and on the client. Unreachable goals use the best approach considered so far.
    /// It goes over the samples the road does, or a gap the road leads through could fall between two of its own.
    fn detour(&self, here: [f64; 2]) -> Aim {
        let ([x, z], apiece) = self.land.sampled(here);
        let point = |at: usize| {
            [(at % ROW, x), (at / ROW, z)].map(|(n, middle)| middle + (n as f64 - (ROW / 2) as f64) * apiece)
        };
        let estimate = |at| {
            let direct = apart(at, self.end);
            // A long detour down from a plateau is real. Any more weight on the straight line than breaks a tie
            // leaves the crew driving into the cliff.
            let far = self.by_road(at).map_or_else(
                || {
                    let near = self.road.map_or(direct, |roads| self.land.by_drive(roads.of(self.car.frame), at));
                    LOST + min(near, direct + 22.) * 0.65 + direct * 0.35
                },
                |road| road + direct * 0.1,
            );
            let penalty = self.blocked.map_or(0., |spot| 3. * max(0., 13. - apart(at, spot)));
            ((far + penalty) * 12. / apiece) as u32
        };
        let mut open = BinaryHeap::new();
        let mut cost = vec![u32::MAX; ROW * ROW];
        let mut through = vec![START; ROW * ROW];
        let mut clear = vec![None; ROW * ROW];
        let mut best = (START, estimate(here));
        cost[START] = 0;
        open.push(Reverse((best.1, 0, START)));
        for _ in 0..BUDGET {
            let Some(Reverse((_, spent, at))) = open.pop() else { break };
            if cost[at] < spent {
                continue;
            }
            let left = estimate(point(at));
            if left < best.1 {
                best = (at, left);
            }
            if left < 10 || !(ROW..ROW * (ROW - 1)).contains(&at) || at.is_multiple_of(ROW) || at % ROW == ROW - 1 {
                break;
            }
            for row in [at - ROW, at, at + ROW] {
                for next in [row - 1, row, row + 1] {
                    let diagonal = row != at && next != row;
                    let returns = self.blocked.is_some_and(|spot| {
                        apart(point(next), spot) < 7. && apart(point(next), spot) < apart(point(at), spot)
                    });
                    let Some(times) = *clear[next].get_or_insert_with(|| self.clear(point(next))) else { continue };
                    let step = if diagonal { 14 } else { 10 };
                    let price = spent + step * times + if returns { 60 } else { 0 };
                    if price >= cost[next] {
                        continue;
                    }
                    if diagonal {
                        let side = at + next - row;
                        if clear[side].get_or_insert_with(|| self.clear(point(side))).is_none()
                            || clear[row].get_or_insert_with(|| self.clear(point(row))).is_none()
                        {
                            continue;
                        }
                    }
                    cost[next] = price;
                    through[next] = at;
                    open.push(Reverse((price + estimate(point(next)), price, next)));
                }
            }
        }
        if best.0 == START {
            return Aim::straight(self.end);
        }
        let mut way: Vec<usize> =
            successors(Some(best.0), |&at| Some(through[at])).take_while(|&at| at != START).collect();
        way.reverse();
        // Aim as far along it as there is a straight run over ground no worse than the way itself has. Wheels cannot
        // turn onto anything nearer than their own lock allows: aimed there they go to and fro beside it.
        let (mut aim, mut last, mut worst) = (point(way[0]), 0, 1);
        for (n, &at) in way.iter().enumerate() {
            let (to, far) = (point(at), apart(here, point(at)));
            worst = worst.max(clear[at].flatten().unwrap_or(1));
            if far >= FAR {
                break;
            }
            let straight = || {
                self.blocked.is_none_or(|spot| apart(to, spot) > 8.)
                    && self.land.straight(here, to, self.car.frame.size()[0] + SQUEEZE * 0.5)
                    && (1..=4).all(|n| {
                        let on = core::array::from_fn(|i| here[i] + (to[i] - here[i]) * f64::from(n) / 4.);
                        self.clear(on).is_some_and(|price| price <= worst)
                    })
            };
            if far < NEAR || straight() {
                (aim, last) = (to, n);
            }
        }
        let beyond = way[last..].iter().map(|&at| point(at)).find(|&at| apart(at, aim) >= NEAR);
        let Some(beyond) = beyond.filter(|_| self.car.frame == Frame::Panther) else { return Aim::straight(aim) };
        let toward = |from: [f64; 2], to: [f64; 2]| libm::atan2(to[0] - from[0], from[1] - to[1]);
        Aim { at: aim, bend: angle(toward(aim, beyond) - toward(here, aim)).abs(), beyond }
    }
}

#[cfg(test)]
#[path = "route_tests.rs"]
mod tests;
