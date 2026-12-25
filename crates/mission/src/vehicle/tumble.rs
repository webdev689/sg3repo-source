//! The Panther rolling over. Caught sideways it leaves its springs and turns about its own middle, striking the ground
//! with its tyres, its sides and its roof, until it comes back onto its wheels or lies where it stopped.

use super::Vehicle;
use super::crash::Ground;
use super::roam::{Knock, Roam, sign};
use crate::maths::{angle, clamp, max, min};

/// How high its middle of mass is, and how hard it is to turn over.
const MIDDLE: f64 = 1.18;
const TURNS: f64 = 1.26;
/// One side of its hull from below its tyres to its cabin's shoulder, across and up, and how far along each stands.
const HULL: [[f64; 3]; 5] =
    [[1.21, 0.015, 1.], [1.38, 0.23, 1.], [1.39, 1.18, 1.], [1.095, 1.56, 1.], [0.94, 2.22, 0.72]];
const ENDS: f64 = 1.7;
const ROOF: [[f64; 3]; 2] = [[0.55, 2.86, -0.68], [0.55, 2.86, 0.24]];

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(super) struct Tumble {
    time: f64,
    /// When its roof can next be struck.
    roof: f64,
    /// It has stopped, on its side or its roof.
    pub rests: bool,
}

fn down(x: f64, step: f64) -> f64 {
    sign(x) * max(0., x.abs() - step)
}

impl Vehicle {
    /// Its wheels caught as it slid: over it goes, if nothing stands close enough to stop it.
    pub(super) fn tips_over(&mut self, roam: &mut Roam, ground: &Ground<'_>) {
        if ground.close(self) {
            return;
        }
        let slip = self.motion.slip;
        self.motion.rates[1] = -sign(slip) * min(6.85, slip.abs() * 0.605);
        (self.motion.slip, self.motion.throttle, self.motion.skid) = (slip * 0.53, 0., 1.);
        roam.springs.vy = clamp(0.36 * slip.abs(), 0.95, 3.85);
        roam.tumble = Some(Tumble::default());
    }

    /// A step of rolling.
    pub(super) fn tumbles(
        &mut self,
        mut roam: Roam,
        mut tumble: Tumble,
        ground: &Ground<'_>,
        dt: f64,
    ) -> Option<Knock> {
        if tumble.rests {
            self.roam = Some(roam);
            return None;
        }
        tumble.time += dt;
        let (sin, cos) = (libm::sin(self.yaw), libm::cos(self.yaw));
        let was = *self;
        let lean = self.motion.roll;
        // It moves by its middle, or it would swing round a point outside itself as it turned.
        let offset = libm::sin(lean) * MIDDLE;
        let mut vy = roam.springs.vy - 16. * dt;
        let (mut turn, mut side, mut ahead) = (self.motion.rates[1], self.motion.slip, self.motion.speed);
        let mut roll = lean + turn * dt;
        let (tip, flat) = (libm::sin(roll), libm::cos(roll));
        let x = self.x - offset * cos + (side * cos + ahead * sin) * dt;
        let z = self.z - offset * sin + (side * sin - ahead * cos) * dt;
        let mut y = self.y + MIDDLE * libm::cos(lean) + vy * dt;
        // The point deepest in the ground takes the blow.
        let (mut lift, mut arm, mut low) = (-100., 0., 0.);
        let sides = [-1., 1.].into_iter().flat_map(|hand| {
            let ends = HULL
                .into_iter()
                .flat_map(move |[across, up, far]| [-ENDS, ENDS].map(|end| [across * hand, up, end * far]));
            ends.chain(ROOF.map(|[across, up, back]| [across * hand, up, -back]))
        });
        for [across, up, before] in sides {
            let right = across * flat - (up - MIDDLE) * tip;
            let below = across * tip + (up - MIDDLE) * flat;
            let floor = ground.floor(x + right * cos + before * sin, z + right * sin - before * cos, y + 0.05);
            if floor - y - below > lift {
                (lift, arm, low) = (floor - y - below, right, below);
            }
        }
        let mut impact = 0.;
        if lift >= -0.002 {
            let closing = -vy - arm * turn;
            if closing > 0. {
                let push = closing * if closing > 1.4 { 1.16 } else { 1. } / (1. + arm * arm / TURNS);
                let drags = -(side - turn * low) / (1. + low * low / TURNS);
                let drags = clamp(drags, -0.66 * push, 0.66 * push);
                (vy, side) = (vy + push, side + drags);
                turn = (turn + (push * arm - drags * low) / TURNS) * if closing > 1.3 { 0.88 } else { 0.98 };
                impact = closing;
            }
            (ahead, side, turn) = (down(ahead, dt * 10.8), down(side, dt * 1.6), down(turn, dt * 0.62));
            y += max(0., lift);
        }
        // Whatever stands in the way of the turning hull sends it back.
        let next = [x + MIDDLE * tip * cos, z + MIDDLE * tip * sin];
        let mut there = Vehicle { x: next[0], z: next[1], y: y - MIDDLE * flat, ..*self };
        there.motion.pitch = 0.;
        if ground.bump(&there, None).is_some() || lift > 0.68 {
            (side, ahead, turn, roll) = (-side * 0.19, -ahead * 0.18, -turn * 0.18, lean);
            y = min(y, was.y + MIDDLE * libm::cos(lean) + 0.06);
        } else {
            (self.x, self.z) = (next[0], next[1]);
        }
        let mut knock = None;
        if impact > 2.45 && tumble.time > tumble.roof {
            let lead = if tip < 0. { 1. } else { -1. };
            let at = [self.x + lead * cos * 1.2, y, self.z + lead * sin * 1.2];
            let way = [-lead * cos, -lead * sin];
            let place = self.place(at, way);
            roam.condition.strikes(self.frame, min(16., impact + 2.8), None, place);
            knock = Some(Knock::Struck { at, way, speed: impact });
            tumble.roof = tumble.time + 0.15;
        }
        roam.springs.lift();
        roam.springs.vy = vy;
        self.y = y - MIDDLE * libm::cos(roll);
        let motion = &mut self.motion;
        (motion.speed, motion.slip, motion.roll) = (ahead, side, roll);
        (motion.rates, motion.yaw_rate, motion.braking) = ([0., clamp(turn, -7., 7.)], 0., 0.);
        (motion.pitch, motion.steer) = (down(motion.pitch, dt * 1.9), down(motion.steer, dt * 3.));
        motion.rpm = max(0.14, motion.rpm - dt);
        motion.travel = motion.travel.map(|side| side + ahead * dt * 0.4);
        let rest = angle(roll);
        let still = ahead.abs() + side.abs() + turn.abs() + vy.abs() < 0.49;
        roam.tumble = Some(tumble);
        if tumble.time > 0.22 && rest.abs() < 0.19 && lift > -0.23 && turn.abs() < 3.5 {
            (motion.roll, motion.rates[1], motion.skid) = (rest, clamp(turn, -1.5, 1.5), 0.5);
            (roam.springs.vy, roam.springs.air, roam.tumble) = (max(-4., vy), 0., None);
        } else if tumble.time > 1.1 && still && lift > -0.05 || tumble.time > 4.8 {
            (motion.speed, motion.slip, motion.skid, motion.rates) = (0., 0., 0., [0.; 2]);
            roam.springs.vy = 0.;
            roam.tumble = Some(Tumble { rests: true, ..tumble });
        }
        self.roam = Some(roam);
        knock
    }
}
