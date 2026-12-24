//! A road with no end: it runs toward -z on slow curves over low hills, each a sum of a few waves, so a place on it
//! costs a few sines and the page builds the land around the same line. A driver of the rules' own keeps to it.

use super::Vehicle;
use super::drive::Controls;
use crate::json::Writer;
use crate::maths::{angle, clamp};

/// A wave: metres it swings either way, metres of road to a radian of it, and where it starts.
pub type Wave = [f64; 3];

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Road {
    pub bends: [Wave; 3],
    pub hills: [Wave; 3],
    /// How high above the water line its level lies.
    pub base: f64,
    /// Half the driven width, metres.
    pub half: f64,
}

fn sum(waves: &[Wave; 3], z: f64) -> f64 {
    waves.iter().map(|[high, long, at]| high * libm::sin(z / long + at)).sum()
}

fn slope(waves: &[Wave; 3], z: f64) -> f64 {
    waves.iter().map(|[high, long, at]| high / long * libm::cos(z / long + at)).sum()
}

impl Road {
    /// Across the map, where the middle of the road is at `z`.
    #[must_use]
    pub fn x(&self, z: f64) -> f64 {
        sum(&self.bends, z)
    }

    /// How high it lies there. The ground is level across it, shoulders and all.
    #[must_use]
    pub fn y(&self, z: f64) -> f64 {
        self.base + sum(&self.hills, z)
    }

    /// The heading of whoever follows it.
    #[must_use]
    pub fn yaw(&self, z: f64) -> f64 {
        libm::atan2(-slope(&self.bends, z), 1.)
    }

    /// The controls that hold a vehicle to a lane, `side` metres right of the middle, at a speed.
    #[must_use]
    pub fn follow(&self, car: &Vehicle, side: f64, speed: f64, top: f64) -> Controls {
        let now = car.motion.speed;
        let ahead = car.z - (6. + 0.62 * now.abs());
        let way = libm::atan2(self.x(ahead) + side - car.x, car.z - ahead);
        let steer = angle(way - car.yaw) * 2.9 - car.motion.yaw_rate * 0.24;
        let hold = libm::pow(clamp(speed / top, 0., 1.), 1. / 1.32);
        Controls {
            throttle: clamp(hold + (speed - now) * 0.42, 0., 1.),
            steer: clamp(steer, -1., 1.),
            brake: now > speed + 4.,
        }
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.open("road", "{");
        for (key, waves) in [("bends", &self.bends), ("hills", &self.hills)] {
            out.open(key, "[");
            for wave in waves {
                out.open("", "[");
                for value in wave {
                    out.number("", *value);
                }
                out.close("]");
            }
            out.close("]");
        }
        out.number("base", self.base);
        out.number("half", self.half);
        out.close("}");
    }
}
