//! What driving does to a called vehicle's hull: each of its four sides bends on its own, as its trial had it, and
//! bent far enough it costs power, brakes or steering. Whoever stops for a moment can beat it out again.

use super::{Frame, MEERKAT_SCALE};
use crate::json::Writer;
use crate::maths::{clamp, max, min, unit};

/// Seconds a repair takes, and how long a side struck shows it.
const MENDS: f64 = 1.45;
const SHOWS: f64 = 0.76;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Condition {
    /// The front, the right, the rear and the left, each from 0 whole to 1.
    pub sides: [f64; 4],
    pub dirt: f64,
    /// How far a repair has got, to 1.
    pub service: f64,
    /// The side last struck, and the seconds it still shows.
    side: usize,
    pub shows: f64,
}

/// Where a blow landed, from the hull's centre, and the way it pushed the hull, both across and ahead.
#[derive(Clone, Copy, Debug)]
pub(super) struct Place {
    pub at: [f64; 2],
    pub push: [f64; 2],
}

/// Half the hull's length and width as a blow is shared between two sides, and how near a corner it takes both.
const fn reach(frame: Frame) -> [f64; 4] {
    match frame {
        Frame::Panther => [2.55, 1.35, 0.78, 1.62],
        Frame::Mastiff => [1.15, 1.35, 0.75, 0.72],
        Frame::Meerkat => [1.65 * MEERKAT_SCALE, 1.06 * MEERKAT_SCALE, 0.62 * MEERKAT_SCALE, 1.1 * MEERKAT_SCALE],
    }
}

/// The share of a side's harm past where it starts to tell.
fn past(harm: f64, from: f64) -> f64 {
    unit((harm - from) / (1. - from))
}

impl Condition {
    /// The road's dirt settles on it, most where the ground is soft and it slides.
    pub(super) fn weather(&mut self, metres: f64, rough: f64, skid: f64, dt: f64) {
        self.shows = max(0., self.shows - dt);
        let dirt = metres * (0.00034 + rough * 0.0082) * (1. + skid * 0.87);
        self.dirt = unit(self.dirt + dirt * (1. - 0.7 * self.dirt));
    }

    /// What it leaves of the power, the brakes and the steering.
    pub(super) fn left(&self, frame: Frame) -> [f64; 3] {
        let [front, right, rear, left] = self.sides;
        let rack = if frame == Frame::Meerkat { 0.25 } else { 0.23 };
        [1. - 0.29 * past(front, 0.54), 1. - 0.16 * past(rear, 0.56), 1. - rack * past(max(right, left), 0.55)]
    }

    fn mark(&mut self, side: usize, cost: f64) {
        self.sides = self.sides.map(unit);
        (self.side, self.shows, self.service) = (side, SHOWS, 0.);
        self.dirt = min(1., self.dirt + cost * 0.43);
    }

    /// It ran into something at this speed. Something that broke took `gave` of the speed with it.
    pub(super) fn strikes(&mut self, frame: Frame, speed: f64, gave: Option<f64>, place: Place) {
        // Harm follows the energy a contact takes up: a post that shears off costs less than a wall that stands.
        let energy = gave.map_or((speed * speed - 15.) / 445., |cost| (2. * speed * cost - cost * cost) / 318.);
        let cost = clamp(energy, 0., 0.94);
        if cost < 0.012 {
            return;
        }
        let ([x, z], [nx, nz], [long, wide, beside, along]) = (place.at, place.push, reach(frame));
        let end = 0.8 * nz.abs() + 0.2 * z.abs() / long;
        let side = 0.8 * nx.abs() + 0.2 * x.abs() / wide;
        let front = if (if z.abs() > 0.5 { z } else { -nz }) >= 0. { 0 } else { 2 };
        let right = if (if x.abs() > 0.35 { x } else { -nx }) > 0. { 1 } else { 3 };
        let share = unit((end - side) * 1.8 + 0.5);
        self.sides[front] += cost * share;
        self.sides[right] += cost * (1. - share);
        if share > 0.9 && x.abs() > beside {
            self.sides[right] += 0.21 * cost;
        }
        if share < 0.1 && z.abs() > along {
            self.sides[front] += 0.19 * cost;
        }
        self.mark(if share >= 0.5 { front } else { right }, cost);
    }

    /// It came down this hard, at this tilt.
    pub(super) fn lands(&mut self, speed: f64, [pitch, roll]: [f64; 2]) {
        let cost = clamp((speed * speed - 100.) * 0.53 / 445., 0., 0.94);
        if cost < 0.012 {
            return;
        }
        let (front, side) = (clamp(0.5 - 1.9 * pitch, 0.17, 0.83), clamp(0.5 - 2. * roll, 0.12, 0.88));
        for (at, share) in [front, side * 0.75, 1. - front, (1. - side) * 0.75].into_iter().enumerate() {
            self.sides[at] += share * cost;
        }
        self.mark(if front > 0.5 { 0 } else { 2 }, cost);
    }

    /// Which face an attacker can reach, in the same order as the damage indicators.
    pub(crate) fn face([across, ahead]: [f64; 2], frame: Frame) -> usize {
        let [long, wide, ..] = reach(frame);
        match (ahead.abs() / long > across.abs() / wide, ahead > 0., across > 0.) {
            (true, true, _) => 0,
            (true, false, _) => 2,
            (false, _, true) => 1,
            (false, _, false) => 3,
        }
    }

    /// Fire from across and ahead of it took this share of the hull.
    pub(crate) fn shot(&mut self, at: [f64; 2], frame: Frame, share: f64) {
        let side = Self::face(at, frame);
        self.sides[side] += share * 2.;
        self.mark(side, 0.);
    }

    pub(crate) fn needs_mending(&self) -> bool {
        self.dirt > 0.012 || self.sides.iter().any(|&harm| harm > 0.)
    }

    /// A moment's work on it by whoever is aboard, while it stands. True once it is whole again.
    pub(super) fn mend(&mut self, works: bool, dt: f64) -> bool {
        if !works || self.shows > 0.5 || !self.needs_mending() {
            self.service = 0.;
            return false;
        }
        self.service += dt / MENDS;
        if self.service < 1. - 1e-6 {
            return false;
        }
        *self = Self::default();
        true
    }

    pub(super) fn write(&self, out: &mut Writer<'_>) {
        out.list("sides", &self.sides);
        for (key, value) in [("dirt", self.dirt), ("service", self.service), ("shows", self.shows)] {
            out.number(key, value);
        }
        out.whole("side", self.side as u32);
    }
}
