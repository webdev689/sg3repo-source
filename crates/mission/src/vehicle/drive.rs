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
/// Half the distance between the Panther's tyre centres.
pub(super) const TRACK: f64 = 1.12;

/// Steering angle in radians, shared by the driveline and the route planner.
fn lock(steer: f64, pace: f64) -> f64 {
    steer * (0.48 / (1. + 0.00272 * pace * pace))
}

/// Radius of the Panther's rear axle at full lock, before tyre slip. The crew also
/// limits corner speed for grip and leaves steering in reserve for corrections.
pub(crate) fn turn_radius(pace: f64) -> f64 {
    WHEELBASE / libm::tan(lock(1., pace))
}

/// How much quicker the Panther is without a turret's weight.
const LIGHTER: f64 = 1.06;
/// How hard the Panther's handbrake holds.
const HANDBRAKE: f64 = 10.;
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
    pub(super) rates: [f64; 2],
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
    /// What soft ground adds to what resists it, standing and by speed, and the grip it takes.
    soft: [f64; 2],
    slick: f64,
}

const fn line(belts: bool) -> Line {
    match belts {
        false => Line {
            top: 24.15,
            back: 8.45,
            gears: [0., 7.4, 13.6, 19.6, 24.1],
            pull: [6.4, 9.25, 8.65, 7.83, 6.85],
            drag: [0.52, 0.006, 0.085],
            brakes: [21., 15.],
            quick: 28.,
            soft: [0.81, 0.038],
            slick: 0.22,
        },
        true => Line {
            top: 11.2,
            back: 4.4,
            gears: [0., 3.1, 5.8, 8.5, 11.1],
            pull: [5.6, 7.6, 6.4, 5.3, 4.6],
            drag: [0.62, 0.007, 0.10],
            brakes: [19., 14.],
            quick: 24.,
            soft: [0.42, 0.02],
            slick: 0.08,
        },
    }
}

/// The share of a hill's pull left on a vehicle driven up it, whose low range takes the rest: from a standstill, and
/// with its engine beaten, it climbs whatever a soldier can walk up.
const LOW_RANGE: f64 = 0.45;

pub(super) fn approach(a: f64, b: f64, step: f64) -> f64 {
    a + clamp(b - a, -step, step)
}

pub(super) fn follow(a: f64, b: f64, hz: f64, dt: f64) -> f64 {
    mix(a, b, 1. - libm::exp(-dt * hz))
}

/// How steep the ground under a vehicle is along it and across it, radians: nose up and right side up.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Grade {
    pub along: f64,
    pub across: f64,
}

/// What the ground under it and its own condition make of a vehicle's driving.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Feel {
    pub grade: Grade,
    /// 0 on paving to 1 on soft ground.
    pub rough: f64,
    /// The share of its wheels on the ground, and how much of its even share of the weight each belt's station carries.
    pub contact: f64,
    pub loads: [f64; 10],
    /// The handbrake, or for the belts the slide.
    pub hand: bool,
    /// What damage leaves of its power, its brakes and its steering.
    pub left: [f64; 3],
}

impl Feel {
    /// A lane or a road, with every wheel on it.
    const fn paved(grade: Grade) -> Self {
        Self { grade, rough: 0., contact: 1., loads: [1.; 10], hand: false, left: [1.; 3] }
    }
}

/// How far a vehicle went in a step over the ground, how far it turned, and what it felt ahead and to its right.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Step {
    pub by: [f64; 2],
    pub turn: f64,
    pub felt: [f64; 2],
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
            let Step { by: [dx, dz], turn, felt } = self.advance(controls, &Feel::paved(grade), step);
            (self.x, self.z, self.yaw) = (self.x + dx, self.z + dz, angle(self.yaw + turn));
            self.settle(grade, felt, step);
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
    fn power(&mut self, pedal: f64, brake: bool, feel: &Feel, dt: f64) -> f64 {
        let (belts, roams) = (self.frame == Frame::Meerkat, self.roam.is_some());
        let line = line(belts);
        let (rough, load) = (feel.rough, min(1., feel.contact * 1.55));
        let light = if self.racked() { LIGHTER } else { 1. };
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
        let hand = feel.hand && !belts;
        let stop = brake || hand || pedal * now < -0.005;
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
        // Take up the slack at once. Even a tank can overcome rolling drag on the first half tick.
        let takes_up = roams && motion.throttle.abs() < 0.1;
        motion.throttle = approach(motion.throttle, gas, dt * if gas == 0. || takes_up { 12. } else { 6. });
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
        // Turning on the spot works a tank's engine as hard as a climb does.
        let pivot = if belts && roams { motion.steer.abs() * clamp(1. - pace / 7., 0., 1.) } else { 0. };
        let revs = 0.135 + 0.8 * ratio + 0.105 * motion.throttle.abs() + 0.42 * pivot + 0.13 * (1. - feel.contact);
        motion.rpm = follow(motion.rpm, clamp(revs, 0.135, 1.), 14., dt);
        let mut drag = line.drag[0] + line.drag[1] * pace * pace + line.drag[2] * pace;
        drag += rough * (line.soft[0] + line.soft[1] * pace);
        if belts {
            drag += motion.yaw_rate.abs() * min(1., pace * 0.4) * (1.1 - 0.35 * rough);
        }
        drag *= load;
        let (hill, traction) = (-12.1 * libm::sin(feel.grade.along) * load, load * (1. - line.slick * rough));
        let slope = if roams && hill * gas < 0. { hill * LOW_RANGE } else { hill };
        // Bring the torque back over the tail of the shift instead of applying the full pull in a single step.
        let coupled = if roams {
            1. - 0.66 * min(1., motion.shift / 0.054)
        } else if motion.shift > 0.024 {
            0.34
        } else {
            1.
        };
        let pull = line.pull[if motion.gear < 0 { 0 } else { gear }] * coupled;
        let pull = pull * light * feel.left[0];
        let target = if gas < 0. { line.back } else { line.top * light } * libm::pow(gas.abs(), 1.32);
        let torque =
            if gas == 0. { 0. } else { min(pull * motion.throttle.abs(), max(0., (target - pace) * 4. + drag)) };
        let torque = torque * traction;
        let grips = match (brake, hand) {
            (true, _) => line.brakes[0],
            (_, true) => HANDBRAKE,
            _ => line.brakes[1],
        };
        // The brakes bite immediately, reaching full pressure as the nose loads up. Keep full hill holding
        // force and the handbrake's sharp breakaway.
        let bite = if roams && !hand { 1. - 0.32 * (1. - motion.braking) * min(1., pace) } else { 1. };
        let hold = if stop { grips * feel.left[1] * traction * bite } else { 0. };
        let push = if gas < 0. { -torque } else { torque };
        // The running gear carries momentum once rolling, particularly the two belts. Scale the change in speed,
        // so neither the top speed nor the pull needed to climb in low range changes. The brakes already have
        // their own pressure ramp. Scaling them twice makes the stopping distance too long.
        let carry =
            if roams && !hand && !stop { 1. - min(1., pace / 2.) * if belts { 0.15 } else { 0.09 } } else { 1. };
        let mut next = approach(now + (slope + push) * dt * carry, 0., dt * (drag + hold) * carry);
        // Parked belts hold a hill that wheels would roll down.
        let [still, holds] = if belts && roams { [0.1, 5.5] } else { [0.085, 1.8] };
        let parked = load > 0.49 && next.abs() < still && gas == 0. && slope.abs() < holds + hold;
        // Setting off up a hill it is held until its engine pulls: to roll back at all would put the brakes on again.
        let sets_off = roams && gas != 0. && pace < 0.15 && next * gas < 0.;
        if waiting || parked || sets_off || stop && now * next < 0. && slope.abs() < hold {
            next = 0.;
        }
        clamp(next, -12., line.quick)
    }

    /// The Mastiff's hips follow the gun, leaving enough free travel for small corrections with both feet planted.
    /// The pilot can cross the line of fire or go into reverse without having to turn the machine round.
    fn stride(&mut self, controls: Controls, feel: &Feel, dt: f64) -> Step {
        let motion = &mut self.motion;
        let [power, brakes, steering] = feel.left;
        let drive = if controls.brake || !self.running { 0. } else { 1. };
        let (ahead, side) = (controls.throttle * drive, controls.steer * drive);
        let push = hypot(&[ahead, side]);
        let speed = if feel.hand { 10. } else { 6.5 };
        let rise = (libm::sin(feel.grade.along) * ahead + libm::sin(feel.grade.across) * side) / max(1., push);
        let stride = speed * power * (1. - 0.13 * feel.rough - 0.36 * max(0., rise)) / max(1., push);
        // A single limit on a leg's push keeps diagonals honest. On a fall the machine carries its momentum.
        let (now, lat) = (motion.speed, motion.slip);
        let want = [ahead * stride - now, side * stride - lat];
        let grip = min(1., feel.contact * 2.);
        let pull = if controls.brake {
            30. * brakes
        } else if push == 0. {
            19. * brakes
        } else {
            14. * power
        };
        let gain = min(1., pull * grip * dt / max(1e-9, hypot(&want)));
        let [along, across] = want.map(|delta| delta * gain);
        let (forward, right) = (now + along, lat + across);
        let (sin, cos) = (libm::sin(self.yaw), libm::cos(self.yaw));
        let by = [(forward * sin + right * cos) * dt, (right * sin - forward * cos) * dt];

        let off = angle(self.turret.yaw - self.yaw);
        let free = if controls.brake {
            0.82
        } else if push == 0. {
            0.38
        } else {
            0.035
        };
        let turn = clamp((off - clamp(off, -free, free)) * 6., -2.6, 2.6) * steering * grip;
        motion.yaw_rate = approach(motion.yaw_rate, turn, 12. * dt);
        let turn = motion.yaw_rate * dt;
        // Keep the velocity fixed in the world when the legs pivot beneath a stabilised gun.
        let (sin, cos) = (libm::sin(turn), libm::cos(turn));
        motion.speed = forward * cos + right * sin;
        motion.slip = right * cos - forward * sin;
        motion.throttle = ahead;
        motion.steer = side;
        motion.braking = approach(motion.braking, if controls.brake { 1. } else { 0. }, 5. * dt);
        motion.gear = if forward < -0.1 {
            -1
        } else if feel.hand && push > 0. {
            2
        } else {
            1
        };
        motion.rpm = follow(motion.rpm, min(1., 0.14 + hypot(&[forward, right]) * 0.086), 10., dt);
        Step { by, turn, felt: [along / dt, across / dt] }
    }

    /// A step of its driving: its speed, its slide and its turn after it, and how far those took it. Whoever asks puts
    /// it there.
    pub(super) fn advance(&mut self, controls: Controls, feel: &Feel, dt: f64) -> Step {
        if self.frame == Frame::Mastiff {
            return self.stride(controls, feel, dt);
        }
        let (now, lat) = (self.motion.speed, self.motion.slip);
        let pace = now.abs();
        let (belts, roams) = (self.frame == Frame::Meerkat, self.roam.is_some());
        let Feel { grade, rough, contact, hand, .. } = *feel;
        let input = controls.steer;
        let wish = input * if belts { 0.55 + 0.45 * input.abs() } else { 0.61 + 0.39 * input.abs() };
        let steer = self.motion.steer;
        let easing = wish.abs() < steer.abs() || wish * steer < 0.;
        let rate = match (belts, easing) {
            (true, true) => 8.,
            (true, false) => 5.2,
            (false, true) => 6.55 * feel.left[2],
            (false, false) => (4.75 - 0.088 * pace) * feel.left[2],
        };
        self.motion.steer = approach(steer, wish, dt * rate);
        let speed = self.power(controls.throttle, controls.brake, feel, dt);
        let mean = (speed + now) * 0.5;
        let steer = self.motion.steer;
        let was = self.motion.yaw_rate;
        let asked = if hand { 21. } else { 11.8 * (1. - 0.3 * rough) };
        let ask = if belts { steer * feel.left[2] * min(2.55, asked / max(3.2, pace)) } else { 0. };
        // The ground's push sideways, the yaw it leaves, what holds against a slope, and how hard the tread scrubs.
        let (yaw_rate, push, grip, scrub) = if belts {
            let (mut push, mut torque, mut skid) = (0., 0., 0.);
            // One belt after the other, as the loads name their stations left and right from the front.
            for at in 0..10 {
                let (belt, row) = (at / 5, at % 5);
                let load = feel.loads[row * 2 + belt];
                if load <= 0. {
                    continue;
                }
                let (across, ahead) = (if belt == 0 { -BELT } else { BELT }, STATIONS[row]);
                let along = if across < 0. { ask } else { -ask } * BELT + was * across;
                let side = -(lat + was * ahead) * if hand { 0.5 } else { 1. };
                let force = 12.4 * (1. - 0.2 * rough) * load / 10. / max(hypot(&[along, side]), 0.55);
                push += force * side;
                torque += ahead * force * side - across * force * along;
                skid += side.abs() * load / 10.;
            }
            let settles = if contact > 0. { 0.6 } else { 0.16 };
            // Turning the entire hull takes more work as it swings. Keep the full braking torque when the
            // driver centres the stick or counters the turn.
            let inertia = if roams && !hand && torque * was > 0. { 1.45 + 0.48 * min(1., was.abs()) } else { 1.45 };
            let yaw_rate = clamp((was + torque / inertia * dt) * libm::exp(-dt * settles), -1.75, 1.75);
            let brake = if roams && controls.brake { 0.6 * min(1., pace * 0.2) } else { 0. };
            (yaw_rate, push, min(1., contact * 1.6), skid * 0.42 + brake)
        } else {
            let spin = if hand { 1.55 } else { 1. };
            // One normally loaded front tyre can steer. With both fronts off the ground the rack still
            // moves, but the rear tyres cannot turn the hull on command, even under the handbrake.
            let front = if contact > 0. { min(1., (feel.loads[0] + feel.loads[1]) * 0.5) } else { 0. };
            let grip_front = min(1., 2. * front);
            let handling = (13.3 - 3.45 * rough) / max(1., pace) * spin * grip_front;
            let curve = mean * self.rack() / WHEELBASE;
            let turn = clamp(curve * spin, -handling, handling);
            let response = if hand { 6.5 } else { (12.9 - 0.18 * pace) * (0.66 + 0.34 * front) };
            let steering = follow(was, turn, response, dt);
            let rate = if grip_front < 1. { mix(was * libm::exp(-0.16 * dt), steering, grip_front) } else { steering };
            let rate = clamp(rate, -1.88, 1.88);
            let grip = (1. - rough * 0.32) * min(1., contact * 1.55);
            let slides = if hand { 0.31 } else { 1. };
            let holds = 13.9 * grip * if controls.brake && !hand { 0.74 } else { slides };
            let da = rate * dt;
            let across = libm::cos(da) * lat - libm::sin(da) * speed;
            let drift = (1.64 - 0.103 * pace) * rate * if hand { -0.6 } else { 1. };
            let stiff = if hand { 3.5 } else { 18. - 0.28 * pace };
            let force = clamp((drift - across) * stiff + mean * rate * 0.69, -holds, holds);
            let locked = match (hand, controls.brake) {
                (true, _) => 1.,
                (_, true) => 0.73,
                _ => 0.,
            };
            let over = if roams { ((curve * mean).abs() - holds) * 0.08 * grip_front } else { 0. };
            let spent = max((lat - drift).abs() * 0.39, over);
            (rate, force, grip, max(spent, locked))
        };
        let da = yaw_rate * dt;
        let (sin, cos) = (libm::sin(da), libm::cos(da));
        // Turn the velocity into the new frame first: the ground must bend the path itself.
        let mut ahead = speed * cos + lat * sin;
        let mut side = cos * lat - sin * speed + (push - 10.4 * libm::sin(grade.across) * grip) * dt;
        let sticks = if belts && roams { 0.1 } else { 0.045 };
        let holds = !(belts && roams) || steer == 0. && grade.across.abs() < 0.45;
        if side.abs() < sticks && ahead.abs() < 0.12 && contact > 0.3 && holds {
            side = 0.;
        }
        if !(belts && roams) {
            ahead = approach(ahead, 0., side.abs() * 0.095 * dt * grip);
        }
        // Belts that nobody turns do not creep round.
        let rests = belts && roams && controls.throttle == 0. && steer == 0. && ahead == 0. && side == 0.;
        let yaw_rate = if rests && yaw_rate.abs() < 0.03 { 0. } else { yaw_rate };
        let mid = self.yaw + 0.5 * da;
        let (along, over) = ((now + ahead) * 0.5 * dt, (side + lat) * 0.5 * dt);
        let (sin, cos) = (libm::sin(mid), libm::cos(mid));
        let motion = &mut self.motion;
        let felt = [clamp((ahead - now) / dt, -20., 12.), clamp(push, -14., 14.)];
        (motion.speed, motion.slip, motion.yaw_rate) = (ahead, side, yaw_rate);
        let shows = if belts && roams { 1. } else { min(1., pace * 0.16) };
        motion.skid = follow(motion.skid, contact * shows * clamp(scrub, 0., 1.), 13., dt);
        // The belts run at their commanded speeds. On open ground the outer tyres cover the longer arc.
        let lead = if belts {
            ask * BELT * MEERKAT_SCALE * 0.72
        } else if roams {
            yaw_rate * TRACK
        } else {
            0.
        };
        let runs = if contact > 0. || !belts { 1. } else { 1.25 };
        motion.travel[0] += (ahead * runs + lead) * dt;
        motion.travel[1] += (ahead * runs - lead) * dt;
        Step { by: [sin * along + cos * over, -cos * along + sin * over], turn: da, felt }
    }

    /// Steering angle at the centre of the axle, in radians. The client checks its copy against this angle.
    fn lock(&self) -> f64 {
        lock(self.motion.steer, self.motion.speed)
    }

    /// The drive and both tread probes use the same turning circle, including at parking speeds.
    fn rack(&self) -> f64 {
        libm::tan(self.lock())
    }

    pub(super) fn front_lock(&self, across: f64) -> f64 {
        let rack = self.rack();
        libm::atan2(rack, 1. - across * rack / WHEELBASE)
    }

    /// Weight goes back under power and out of a turn, against stiff springs.
    fn settle(&mut self, grade: Grade, felt: [f64; 2], dt: f64) {
        let stiff = if self.frame == Frame::Meerkat { 0.5 } else { 1. };
        let motion = &mut self.motion;
        motion.rates[0] += (felt[0] * 0.34 * stiff - (motion.pitch - grade.along) * 96. - motion.rates[0] * 11.) * dt;
        motion.rates[1] += (felt[1] * 0.42 * stiff - (motion.roll - grade.across) * 88. - motion.rates[1] * 10.) * dt;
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
