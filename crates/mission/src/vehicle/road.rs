//! The pursuit runs downhill into a flooded cut and back to the relay road. Long waves tie both ends
//! to the films. Signed offsets in metres bend and lower the route between them. See vehicles/road.ts.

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

// Distance along the flats, displacement across them and change of height.
const LINE: [[f64; 3]; 22] = [
    [200., 0., 0.],
    [340., -29., 2.],
    [495., 28., 0.],
    [600., 9., 3.],
    [690., 16., 2.],
    [800., -63., -13.],
    [884., -41., -13.],
    [988., 5., -17.],
    [1130., -48., -15.],
    [1260., 24., -16.],
    [1390., 61., -9.],
    [1500., 3., -17.],
    [1620., -48., -16.],
    [1750., 22., -12.],
    [1850., 45., -8.],
    [1970., -19., -13.],
    [2110., 17., 0.],
    [2210., 0., 1.],
    [2300., -20., 0.],
    [2410., 32., 0.],
    [2530., -26., 1.],
    [2670., 0., 0.],
];

pub(crate) fn distance(z: f64) -> f64 {
    crate::finale::SETS_OFF - z
}

fn smooth(x: f64) -> f64 {
    let fraction = clamp(x, 0., 1.);
    fraction * fraction * (3. - 2. * fraction)
}
fn band(metres: f64, start: f64, end: f64, fade: f64) -> f64 {
    smooth((metres - start) / fade) * smooth((end - metres) / fade)
}

/// Road distance and bank of each side road. Keep the junctions and screens in sync with wash.ts.
pub(crate) const FEEDERS: [(f64, f64); 5] = [(360., 1.), (600., -1.), (1170., 1.), (1762., -1.), (2120., 1.)];

/// A later wave can only enter from a side road while its approach is still open.
pub(crate) fn feeder(z: f64, lane: f64) -> Option<f64> {
    let here = distance(z);
    FEEDERS
        .iter()
        .find_map(|&(center, side)| (lane * side > 0. && (-100. ..=-16.).contains(&(here - center))).then_some(center))
}

/// Once the tracks meet, keep to the shoulder for the pass.
pub(crate) fn shoulder(z: f64, center: f64) -> f64 {
    22. - 17. * smooth((distance(z) - center + 16.) / 96.)
}

/// Both the driver's turn and the offset of a curving lane must target the same point.
pub(crate) fn lookahead(car: &Vehicle) -> f64 {
    car.z - (6. + 0.62 * car.motion.speed.abs())
}

pub(crate) fn rough(z: f64) -> f64 {
    band(distance(z), 708., 2110., 45.)
}
pub(crate) fn water(z: f64) -> f64 {
    let metres = distance(z);
    band(metres, 940., 1050., 12.) + band(metres, 1480., 1580., 12.) + band(metres, 1900., 1980., 12.)
}
fn bend(metres: f64, axis: usize) -> f64 {
    let n = LINE.partition_point(|row| row[0] < metres);
    if n == 0 || n == LINE.len() {
        return 0.;
    }
    let (a, b) = (LINE[n - 1], LINE[n]);
    a[axis] + (b[axis] - a[axis]) * smooth((metres - a[0]) / (b[0] - a[0]))
}
fn ledge(metres: f64) -> f64 {
    // Long upslope, abrupt lee. The tyres come off the ground on the fast line.
    smooth((metres + 14.) / 19.) * smooth((4. - metres) / 4.)
}

impl Road {
    /// Across the map, where the middle of the road is at `z`.
    #[must_use]
    pub fn x(&self, z: f64) -> f64 {
        sum(&self.bends, z) + bend(distance(z), 1)
    }

    /// How high it lies there. The ground is level across it, shoulders and all.
    #[must_use]
    pub fn y(&self, z: f64) -> f64 {
        let metres = distance(z);
        self.base + sum(&self.hills, z) + bend(metres, 2) + 2.45 * (ledge(metres - 890.) + ledge(metres - 1630.))
    }

    /// The heading of whoever follows it.
    #[must_use]
    pub fn yaw(&self, z: f64) -> f64 {
        libm::atan2(self.x(z - 0.5) - self.x(z + 0.5), 1.)
    }

    /// Signed offset of the shelf the Meerkat cuts across.
    pub(crate) fn ridge(&self, z: f64) -> f64 {
        let metres = distance(z);
        band(metres, 2160., 2700., 100.) * (17. - 0.12 * bend(metres, 1))
    }

    pub(crate) fn ground(&self, x: f64, z: f64) -> f64 {
        let metres = distance(z);
        let mut level = self.y(z);
        // A bank hides the first stretch of each feeder, but leaves both tracks clear.
        if let Some(&(center, side)) = FEEDERS.iter().find(|(center, _)| (metres - center + 37.).abs() < 11.) {
            let along = smooth(1. - (metres - center + 37.).abs() / 11.);
            let across = smooth(1. - (side * (x - self.x(z)) - 14.).abs() / 5.);
            level += 5. * along * across;
        }
        if !(708. ..2700.).contains(&metres) {
            return level;
        }
        let across = clamp(x - self.x(z), -26., 26.);
        if metres >= 2160. {
            return level + 3.65 * band(metres, 2160., 2700., 115.) * smooth((across - 5.) / 8.);
        }
        let bank = across * 0.055 * libm::sin(metres / 26.);
        let ruts = 0.072 * libm::sin(0.54 * metres + across) * libm::sin(across * 1.7);
        let wall = 4.5 * smooth((across.abs() - 10.) / 16.);
        level + rough(z) * ((bank + ruts) * (1. - 0.8 * water(z)) + wall)
    }

    /// The controls that hold a vehicle to a lane, `side` metres right of the middle, at a speed.
    #[must_use]
    pub fn follow(&self, car: &Vehicle, side: f64, speed: f64, top: f64) -> Controls {
        let now = car.motion.speed;
        let ahead = lookahead(car);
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
