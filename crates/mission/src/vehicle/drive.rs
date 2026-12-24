//! How the vehicles drive, from their approved trials: a four-speed driveline with a torque cut at each shift, and
//! grip shared between speeding up and turning. The Panther steers its front wheels; the Meerkat outruns one belt with
//! the other. A player's sticks and a driver of the rules' own give the same `Controls`.

use super::{Frame, MEERKAT_SCALE, Vehicle};
use crate::json::Writer;
use crate::maths::{angle, clamp, hypot, max, min, mix};

/// The driving is worked out twice in a tick, as the trials worked it out.
const STEPS: u32 = 2;
/// From the front axle to the back one.
const WHEELBASE: f64 = 3.4;
/// Half the Meerkat's track, and how far along a belt its five road wheels stand, as its trial had them: it handles as
/// it was approved to, whatever its size.
const BELT: f64 = 0.86;
const STATIONS: [f64; 5] = [1.04, 0.52, 0., -0.52, -1.04];

/// Pedal and wheel, each -1 to 1, and the brake.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Controls {
    pub throttle: f64,
    pub steer: f64,
    pub brake: bool,
}

/// What a vehicle's driving leaves from one tick to the next.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Motion {
    /// Metres a second ahead, and sideways to its right.
    pub speed: f64,
    pub slip: f64,
    pub yaw_rate: f64,
    pub steer: f64,
    pub throttle: f64,
    pub braking: f64,
    pub gear: i32,
    pub rpm: f64,
    shift: f64,
    wait: f64,
    /// Nose up and right side up, and how fast each is changing.
    pub pitch: f64,
    pub roll: f64,
    rates: [f64; 2],
    /// How far each side has rolled, metres.
    pub travel: [f64; 2],
    pub skid: f64,
}

impl Default for Motion {
    fn default() -> Self {
        Self {
            speed: 0.,
            slip: 0.,
            yaw_rate: 0.,
            steer: 0.,
            throttle: 0.,
            braking: 0.,
            gear: 1,
            rpm: 0.14,
            shift: 0.,
            wait: 0.,
            pitch: 0.,
            roll: 0.,
            rates: [0.; 2],
            travel: [0.; 2],
            skid: 0.,
        }
    }
}

impl Motion {
    pub(super) fn write(&self, out: &mut Writer<'_>) {
        for (key, value) in [
            ("speed", self.speed),
            ("slip", self.slip),
            ("yawRate", self.yaw_rate),
            ("steer", self.steer),
            ("throttle", self.throttle),
            ("braking", self.braking),
            ("gear", f64::from(self.gear)),
            ("rpm", self.rpm),
            ("pitch", self.pitch),
            ("roll", self.roll),
            ("skid", self.skid),
            ("left", self.travel[0]),
            ("right", self.travel[1]),
        ] {
            out.number(key, value);
        }
    }
}

/// A frame's driveline: its top speeds each way, where each gear tops out, how hard each gear pulls with reverse
/// first, what resists it standing, by speed squared and by speed, and how hard it brakes on the pedal and on the
/// throttle.
struct Line {
    top: f64,
    back: f64,
    gears: [f64; 5],
    pull: [f64; 5],
    drag: [f64; 3],
    brakes: [f64; 2],
    quick: f64,
}

const fn line(frame: Frame) -> Line {
    match frame {
        Frame::Panther => Line {
            top: 24.15,
            back: 8.45,
            gears: [0., 7.4, 13.6, 19.6, 24.1],
            pull: [6.4, 9.25, 8.65, 7.83, 6.85],
            drag: [0.52, 0.006, 0.085],
            brakes: [21., 15.],
            quick: 28.,
        },
        Frame::Meerkat => Line {
            top: 11.2,
            back: 4.4,
            gears: [0., 3.1, 5.8, 8.5, 11.1],
            pull: [5.6, 7.6, 6.4, 5.3, 4.6],
            drag: [0.62, 0.007, 0.10],
            brakes: [19., 14.],
            quick: 24.,
        },
    }
}

fn approach(a: f64, b: f64, step: f64) -> f64 {
    a + clamp(b - a, -step, step)
}

fn follow(a: f64, b: f64, hz: f64, dt: f64) -> f64 {
    mix(a, b, 1. - libm::exp(-dt * hz))
}

/// How steep the ground under a vehicle is along it and across it, radians: nose up and right side up.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Grade {
    pub along: f64,
    pub across: f64,
}

impl Vehicle {
    /// One tick at the controls over ground that `floor(x, z)` gives the height of.
    pub fn drive(&mut self, controls: Controls, floor: &dyn Fn(f64, f64) -> f64, dt: f64) {
        let controls = Controls {
            throttle: if self.running { clamp(controls.throttle, -1., 1.) } else { 0. },
            steer: clamp(controls.steer, -1., 1.),
            brake: controls.brake,
        };
        let step = dt / f64::from(STEPS);
        for _ in 0..STEPS {
            let grade = self.grade(floor);
            self.advance(controls, grade, step);
            self.settle(grade, step);
        }
        self.y = self.ride(floor);
    }

    /// The mean of the ground beneath its four corners.
    fn ride(&self, floor: &dyn Fn(f64, f64) -> f64) -> f64 {
        let [front, back] = self.axles();
        (floor(front[0], front[1]) + floor(back[0], back[1])) / 2.
    }

    fn axles(&self) -> [[f64; 2]; 2] {
        let half = self.frame.size()[2] * 0.67;
        let (sin, cos) = (libm::sin(self.yaw) * half, libm::cos(self.yaw) * half);
        [[self.x + sin, self.z - cos], [self.x - sin, self.z + cos]]
    }

    fn grade(&self, floor: &dyn Fn(f64, f64) -> f64) -> Grade {
        let [front, back] = self.axles();
        let long = self.frame.size()[2] * 1.34;
        let half = self.frame.size()[0] * 0.86;
        let (sin, cos) = (libm::sin(self.yaw) * half, libm::cos(self.yaw) * half);
        Grade {
            along: libm::atan2(floor(front[0], front[1]) - floor(back[0], back[1]), long),
            across: libm::atan2(floor(self.x + cos, self.z + sin) - floor(self.x - cos, self.z - sin), 2. * half),
        }
    }

    /// The driveline: its gears, its torque and what holds it back. The speed after `dt`.
    fn power(&mut self, pedal: f64, brake: bool, grade: f64, dt: f64) -> f64 {
        let line = line(self.frame);
        let motion = &mut self.motion;
        let (now, pace) = (motion.speed, motion.speed.abs());
        let forward = if pedal > 0. {
            1.
        } else if pedal < 0. {
            -1.
        } else {
            0.
        };
        // Pushing against the way it rolls stops it before the other gear engages.
        let stop = brake || pedal * now < -0.005;
        if forward * now < -0.08 {
            motion.wait = 0.13;
        }
        if forward == 0. {
            motion.wait = 0.;
        }
        if pace < 0.15 {
            motion.wait = max(0., motion.wait - dt);
        }
        let waiting = motion.wait > 0. && pace < 0.15;
        let gas = if stop || waiting { 0. } else { pedal };
        motion.throttle = approach(motion.throttle, gas, dt * if gas == 0. { 12. } else { 6. });
        motion.braking = approach(motion.braking, if stop { 1. } else { 0. }, dt * if stop { 16. } else { 10. });
        motion.shift = max(0., motion.shift - dt);
        if now < -0.15 || pace <= 0.15 && gas < 0. {
            motion.gear = -1;
        } else if pace <= 0.15 || motion.gear < 0 {
            motion.gear = 1;
        } else if motion.shift == 0. {
            let gear = motion.gear.unsigned_abs() as usize;
            if gear < 4 && now > line.gears[gear] * 0.963 {
                motion.gear += 1;
                motion.shift = 0.124;
            } else if gear > 1 && now < line.gears[gear - 1] * 0.75 {
                motion.gear -= 1;
                motion.shift = 0.085;
            }
        }
        let gear = motion.gear.unsigned_abs() as usize;
        let ratio = pace / if motion.gear < 0 { line.back } else { line.gears[gear] };
        motion.rpm = follow(motion.rpm, clamp(0.135 + 0.8 * ratio + 0.105 * motion.throttle.abs(), 0.135, 1.), 14., dt);
        let mut drag = line.drag[0] + line.drag[1] * pace * pace + line.drag[2] * pace;
        if self.frame == Frame::Meerkat {
            drag += motion.yaw_rate.abs() * min(1., pace * 0.4) * 1.1;
        }
        let slope = -12.1 * libm::sin(grade);
        let pull = line.pull[if motion.gear < 0 { 0 } else { gear }] * if motion.shift > 0.024 { 0.34 } else { 1. };
        let target = if gas < 0. { line.back } else { line.top } * libm::pow(gas.abs(), 1.32);
        let torque =
            if gas == 0. { 0. } else { min(pull * motion.throttle.abs(), max(0., (target - pace) * 4. + drag)) };
        let hold = if stop { line.brakes[usize::from(!brake)] } else { 0. };
        let push = if gas < 0. { -torque } else { torque };
        let mut next = approach(now + (slope + push) * dt, 0., dt * (drag + hold));
        let parked = next.abs() < 0.085 && (gas == 0. || stop) && slope.abs() < 1.8 + hold;
        if waiting || parked || stop && now * next < 0. && slope.abs() < hold {
            next = 0.;
        }
        clamp(next, -12., line.quick)
    }

    fn advance(&mut self, controls: Controls, grade: Grade, dt: f64) {
        let (now, lat) = (self.motion.speed, self.motion.slip);
        let pace = now.abs();
        let belts = self.frame == Frame::Meerkat;
        let input = controls.steer;
        let wish = input * if belts { 0.55 + 0.45 * input.abs() } else { 0.61 + 0.39 * input.abs() };
        let steer = self.motion.steer;
        let easing = wish.abs() < steer.abs() || wish * steer < 0.;
        let rate = match (belts, easing) {
            (true, true) => 8.,
            (true, false) => 5.2,
            (false, true) => 6.55,
            (false, false) => 4.75 - 0.088 * pace,
        };
        self.motion.steer = approach(steer, wish, dt * rate);
        let speed = self.power(controls.throttle, controls.brake, grade.along, dt);
        let mean = (speed + now) * 0.5;
        let steer = self.motion.steer;
        let was = self.motion.yaw_rate;
        // The ground's push sideways, and the yaw it leaves.
        let (yaw_rate, push, scrub) = if belts {
            let ask = steer * min(2.55, 11.8 / max(3.2, pace));
            let (mut push, mut torque, mut skid) = (0., 0., 0.);
            for across in [-BELT, BELT] {
                for ahead in STATIONS {
                    let along = if across < 0. { ask } else { -ask } * BELT + was * across;
                    let side = -(lat + was * ahead);
                    let force = 12.4 / 10. / max(hypot(&[along, side]), 0.55);
                    push += force * side;
                    torque += ahead * force * side - across * force * along;
                    skid += side.abs() / 10.;
                }
            }
            (clamp((was + torque / 1.45 * dt) * libm::exp(-dt * 0.6), -1.75, 1.75), push, skid * 0.42)
        } else {
            let lock = steer * (0.48 / (1. + 0.00272 * pace * pace));
            let handling = 13.3 / max(1., pace);
            let turn = clamp(mean * libm::tan(lock) / WHEELBASE, -handling, handling);
            let rate = clamp(follow(was, turn, 12.9 - 0.18 * pace, dt), -1.88, 1.88);
            let grip = 13.9 * if controls.brake { 0.74 } else { 1. };
            let da = rate * dt;
            let across = libm::cos(da) * lat - libm::sin(da) * speed;
            let drift = (1.64 - 0.103 * pace) * rate;
            let force = clamp((drift - across) * (18. - 0.28 * pace) + mean * rate * 0.69, -grip, grip);
            (rate, force, max((lat - drift).abs() * 0.39, if controls.brake { 0.73 } else { 0. }))
        };
        let da = yaw_rate * dt;
        let (sin, cos) = (libm::sin(da), libm::cos(da));
        // Turn the velocity into the new frame first: the ground must bend the path itself.
        let mut ahead = speed * cos + lat * sin;
        let mut side = cos * lat - sin * speed + (push - 10.4 * libm::sin(grade.across)) * dt;
        if side.abs() < 0.045 && ahead.abs() < 0.12 {
            side = 0.;
        }
        ahead = approach(ahead, 0., side.abs() * 0.095 * dt);
        let mid = self.yaw + 0.5 * da;
        let (along, over) = ((now + ahead) * 0.5 * dt, (side + lat) * 0.5 * dt);
        let (sin, cos) = (libm::sin(mid), libm::cos(mid));
        self.x += sin * along + cos * over;
        self.z += -cos * along + sin * over;
        self.yaw = angle(self.yaw + da);
        let motion = &mut self.motion;
        let felt = [clamp((ahead - now) / dt, -20., 12.), clamp(push, -14., 14.)];
        (motion.speed, motion.slip, motion.yaw_rate) = (ahead, side, yaw_rate);
        motion.skid = follow(motion.skid, min(1., pace * 0.16) * clamp(scrub, 0., 1.), 13., dt);
        // The belts run at their own speeds; the wheels all roll with the hull.
        let lead = if belts { steer * min(2.55, 11.8 / max(3.2, pace)) * BELT * MEERKAT_SCALE * 0.72 } else { 0. };
        motion.travel[0] += (ahead + lead) * dt;
        motion.travel[1] += (ahead - lead) * dt;
        // Weight goes back under power and out of a turn, against stiff springs.
        let stiff = if belts { 0.5 } else { 1. };
        motion.rates[0] += (felt[0] * 0.34 * stiff - (motion.pitch - grade.along) * 96. - motion.rates[0] * 11.) * dt;
        motion.rates[1] += (felt[1] * 0.42 * stiff - (motion.roll - grade.across) * 88. - motion.rates[1] * 10.) * dt;
    }

    fn settle(&mut self, grade: Grade, dt: f64) {
        let motion = &mut self.motion;
        motion.pitch = clamp(motion.pitch + motion.rates[0] * dt, grade.along - 0.3, grade.along + 0.3);
        motion.roll = clamp(motion.roll + motion.rates[1] * dt, grade.across - 0.3, grade.across + 0.3);
    }

    /// A knock: metres a second ahead and to its right, with the hull rocked by it.
    pub(crate) fn shove(&mut self, ahead: f64, side: f64) {
        let motion = &mut self.motion;
        motion.speed += ahead;
        motion.slip += side;
        motion.rates[0] -= ahead * 0.12;
        motion.rates[1] += side * 0.22;
    }
}
