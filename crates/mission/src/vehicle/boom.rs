//! The camera of whoever has a called vehicle's gun. It belongs to the look and never to the hull, and it is always
//! outside: with a wall close behind it climbs over the vehicle rather than closing in on it.

use super::turret::way;
use super::{Frame, MEERKAT_SCALE, Vehicle};
use crate::maths::{clamp, max, min, mix};
use crate::ordnance::sight::along;
use crate::run::Run;

/// How far under the look it runs.
const TIP: f64 = 0.055;
/// How far it is tipped up at a time to look for room, and the most.
const TRIES: f64 = 0.1875;
const MOST: f64 = 1.31;

/// How far behind, beside and over the hull it hangs, from the hip and down the sights; the room behind that is
/// enough, and the room under which it comes back over the roof.
pub(super) const fn hangs(frame: Frame) -> ([[f64; 2]; 3], [f64; 2]) {
    const SIZE: f64 = MEERKAT_SCALE;
    match frame {
        Frame::Panther => ([[7.2, 4.9], [0.8, 1.3], [3.15, 3.25]], [3.9, 1.2]),
        Frame::Mastiff => ([[9.5, 5.4], [1.45, 2.05], [5.25, 5.1]], [4.3, 1.6]),
        Frame::Meerkat => (
            [[6.9 * SIZE, 4.5 * SIZE], [0.55 * SIZE, 1.15 * SIZE], [2.42 * SIZE, 2.62 * SIZE]],
            [3.6 * SIZE, 1.2 * SIZE],
        ),
    }
}

/// What it keeps from one tick to the next.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Boom {
    set: bool,
    y: f64,
    pub close: f64,
    arm: f64,
    side: f64,
    high: f64,
    /// How far it is tipped up.
    rise: f64,
}

impl Boom {
    /// Hangs it for a look. Where the camera is.
    pub(super) fn hang(&mut self, run: &Run, car: &Vehicle, look: [f64; 2], aims: bool, dt: f64) -> [f64; 3] {
        let ([arms, sides, highs], [enough, least]) = hangs(car.frame);
        let set = self.set;
        let slow = |hz: f64| if set { 1. - libm::exp(-dt * hz) } else { 1. };
        let [yaw, pitch] = look;
        self.y = if set { clamp(mix(self.y, car.y, slow(11.)), car.y - 0.45, car.y + 0.45) } else { car.y };
        self.close = mix(self.close, if aims { 1. } else { 0. }, slow(9.));
        let [far, reach, high] = [arms, sides, highs].map(|[hip, sights]| mix(hip, sights, self.close));
        let (right, above) = ([libm::cos(yaw), 0., libm::sin(yaw)], [car.x, self.y + high, car.z]);
        // Beside a wall it hangs nearer the hull, so that it never starts inside one.
        let beside = run.met(above, right, reach + 0.4);
        self.side = beside.map_or(reach, |met| max(0., min(reach, met.far - 0.4)));
        let room = |side: f64, up: f64| {
            let back = way(yaw, pitch - TIP - up).map(|part| -part);
            [0., -0.3, 0.3].into_iter().fold(far, |limit, off| {
                let met = run.met(along(above, right, side + off), back, limit + 0.25);
                met.map_or(limit, |met| min(limit, met.far - 0.25))
            })
        };
        let seek = |side: f64| {
            let (mut best, mut want, mut up) = (-1., 0., 0.);
            while up <= MOST && best < enough {
                let tip = min(up, 1.4 - max(0., -pitch));
                let free = room(side, tip);
                if free > best + 0.05 {
                    (best, want) = (free, tip);
                }
                up += TRIES;
            }
            (best, want)
        };
        let (best, mut want) = seek(self.side);
        // A post right at the shoulder blocks every way back.
        if best < least {
            self.side = 0.;
            want = seek(0.).1;
        }
        self.rise = mix(self.rise, want, slow(if want > self.rise { 12. } else { 3. }));
        let limit = max(0.4, room(self.side, self.rise));
        self.arm = if set { min(limit, mix(self.arm, far, slow(4.5))) } else { limit };
        (self.set, self.high) = (true, self.y - car.y + high);
        along(along(above, right, self.side), way(yaw, pitch - TIP - self.rise), -self.arm)
    }

    /// How far along the look the vehicle itself is, so that a line of sight starts past it.
    pub(super) fn past(&self) -> f64 {
        self.arm * libm::cos(self.rise)
    }

    /// As the page hangs it: how far behind, beside and over the hull, how far under the look it runs, and how far
    /// down it looks to keep the vehicle in the picture.
    pub(super) fn told(&self) -> [f64; 5] {
        [self.arm, self.side, self.high, TIP + self.rise, min(0.42, self.rise * 0.5)]
    }
}
