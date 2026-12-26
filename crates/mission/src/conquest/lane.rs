//! The way for vehicles over a battlefield, from the squad's end of it to the other. The page lays it where a Meerkat
//! has room, so a vehicle keeps to it as to a rail: it goes ahead and back along it, and never into a wall.

use super::apart;
use crate::maths::{angle, clamp, max, min};
use crate::vehicle::drive::Controls;
use crate::vehicle::{Frame, Vehicle};
use alloc::vec::Vec;

/// The least lane there is any use for, metres.
const LEAST: f64 = 60.;
/// How hard a vehicle picks up, slows for what is ahead of it, and is turned aside by a bend, metres a second each
/// second.
const GAINS: f64 = 4.2;
const SLOWS: f64 = 5.;
const LEANS: f64 = 3.4;
/// From a Panther's front axle to its back one, and how far its wheels turn.
const WHEELBASE: f64 = 3.4;
const LOCK: f64 = 0.48;

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Lane {
    /// Each corner, across the map and down it, and how far along the lane it is.
    corners: Vec<[f64; 3]>,
}

impl Lane {
    /// The lane through some corners, or nothing where they are none to speak of.
    pub(super) fn new(corners: &[[f64; 2]]) -> Option<Self> {
        let mut along = 0.;
        let mut last = *corners.first()?;
        let corners: Vec<_> = corners
            .iter()
            .map(|&at| {
                along += apart(last, at);
                last = at;
                [at[0], at[1], along]
            })
            .collect();
        (along > LEAST).then_some(Self { corners })
    }

    pub(super) fn long(&self) -> f64 {
        self.corners[self.corners.len() - 1][2]
    }

    /// The place so many metres along it.
    pub(super) fn at(&self, along: f64) -> [f64; 2] {
        let next = self.corners.partition_point(|corner| corner[2] < along).clamp(1, self.corners.len() - 1);
        let ([x, z, from], [tx, tz, to]) = (self.corners[next - 1], self.corners[next]);
        let share = clamp((along - from) / max(1e-6, to - from), 0., 1.);
        [x + (tx - x) * share, z + (tz - z) * share]
    }

    /// The way it runs there, for whoever goes along it `way`, 1 or -1.
    pub(super) fn heading(&self, along: f64, way: f64) -> f64 {
        let ([x, z], [tx, tz]) = (self.at(along - 2. * way), self.at(along + 2. * way));
        libm::atan2(tx - x, z - tz)
    }

    /// How far along it is nearest to a place, and how far off that is.
    pub(super) fn near(&self, at: [f64; 2]) -> [f64; 2] {
        let mut best = [0., f64::INFINITY];
        for pair in self.corners.windows(2) {
            let ([x, z, from], [tx, tz, to]) = (pair[0], pair[1]);
            let ([dx, dz], long) = ([tx - x, tz - z], max(1e-6, to - from));
            let share = clamp(((at[0] - x) * dx + (at[1] - z) * dz) / (long * long), 0., 1.);
            let far = apart(at, [x + dx * share, z + dz * share]);
            if far < best[1] {
                best = [from + long * share, far];
            }
        }
        best
    }

    /// How sharply it bends about there, radians a metre, to the right of whoever goes along it `way`.
    fn bend(&self, along: f64, way: f64) -> f64 {
        angle(self.heading(along + 2.5 * way, way) - self.heading(along - 2.5 * way, way)) / 5.
    }

    /// Puts a vehicle on it.
    pub(super) fn set(&self, car: &mut Vehicle, along: f64, way: f64) {
        [car.x, car.z] = self.at(along);
        car.yaw = self.heading(along, way);
    }

    /// Drives a vehicle that faces `way` for a moment, at up to `pace` metres a second, back where that is below zero,
    /// with `room` metres to where it has to have stopped. Returns how far along it is by then.
    pub(super) fn drive(
        &self,
        car: &mut Vehicle,
        (along, way): (f64, f64),
        pace: f64,
        room: f64,
        floor: &dyn Fn(f64, f64) -> f64,
        dt: f64,
    ) -> f64 {
        let goes = if pace < 0. { -way } else { way };
        let room = min(room, if goes > 0. { self.long() - along } else { along });
        let bends = [0., 4., 8.].map(|far| self.bend(along + far * goes, way).abs());
        let sharp = bends.into_iter().fold(0.004, max);
        let most = min(roots::sqrt(LEANS / sharp), roots::sqrt(2. * SLOWS * max(0., room)));
        let wish = clamp(pace, -most, most);
        let now = car.motion.speed;
        let slows = wish * now < 0. || wish.abs() < now.abs();
        let next = now + clamp(wish - now, -1., 1.) * if slows { SLOWS * 1.4 } else { GAINS } * dt;
        let next = if (wish - next).abs() < 0.08 { wish } else { next };
        let steer = match car.frame {
            Frame::Panther => libm::atan(self.bend(along, way) * WHEELBASE) / LOCK,
            Frame::Meerkat | Frame::Mastiff => self.bend(along, way) * now.abs() * 0.4,
        };
        // The driveline is there for how it looks and sounds. No hill holds it on its lane.
        let controls = Controls {
            throttle: if slows && wish.abs() + 0.6 < now.abs() { 0. } else { clamp(wish / 9., -1., 1.) },
            steer: clamp(steer, -1., 1.),
            brake: slows && wish.abs() + 0.6 < now.abs(),
        };
        self.set(car, along, way);
        car.drive(controls, floor, dt);
        (car.motion.speed, car.motion.slip) = (next, 0.);
        let along = clamp(along + next * way * dt, 0., self.long());
        self.set(car, along, way);
        along
    }
}
