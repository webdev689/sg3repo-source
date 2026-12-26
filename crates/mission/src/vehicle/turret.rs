//! What whoever mans a vehicle's turret sees by, in a chase and on a battlefield alike. The camera hangs behind the
//! turret, so nobody sees inside; the crosshair is its middle, and the gun follows the look.

use super::{Frame, Vehicle};
use crate::events::Held;
use crate::json::Writer;
use crate::maths::{clamp, max, mix};
use crate::parts::Action;
use crate::run::Run;

/// The camera looks from a little above the way the gun does. How far down and up it goes, radians.
const TIP: f64 = 0.055;
const DOWN: f64 = -0.52;
const UP: f64 = 0.8;
/// How far a round carries, metres.
pub(crate) const REACH: f64 = 130.;

impl Frame {
    /// How far the camera hangs behind the turret, and beside and above it, from the hip and down the sights.
    const fn boom(self) -> [[f64; 2]; 3] {
        match self {
            Self::Panther => [[7.2, 4.9], [0.8, 1.3], [3.15, 3.25]],
            Self::Meerkat => [[10.6, 7.4], [1.3, 2.2], [4.7, 4.6]],
            Self::Mastiff => super::boom::hangs(self).0,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Sights {
    frame: Frame,
    /// The camera, how far it has closed to the sights, and the point its middle looks at.
    pub eye: [f64; 3],
    close: f64,
    pub target: [f64; 3],
    /// The vehicle the crosshair is on.
    pub marked: Option<u32>,
}

impl Sights {
    pub(crate) const fn new(frame: Frame) -> Self {
        Self { frame, eye: [0.; 3], close: 0., target: [0.; 3], marked: None }
    }

    /// The boom the camera hangs on: its length, how far beside and over the hull it starts, and how far under the
    /// look it runs.
    fn boom(&self) -> [f64; 4] {
        let [arm, side, high] = self.frame.boom().map(|[hip, sights]| mix(hip, sights, self.close));
        [arm, side, high, TIP]
    }

    /// Hangs the camera for a look, over ground that `floor(x, z)` gives the height of, `close` to the sights. Returns
    /// a place past the vehicle itself that it looks from, and the way it looks.
    pub(crate) fn hang(
        &mut self,
        car: &Vehicle,
        [yaw, pitch]: [f64; 2],
        close: f64,
        floor: impl Fn(f64, f64) -> f64,
    ) -> [[f64; 3]; 2] {
        self.close = close;
        let [arm, side, high, tip] = self.boom();
        let (sin, cos) = (libm::sin(yaw), libm::cos(yaw));
        let back = way(yaw, pitch - tip);
        let pivot = [car.x + cos * side, car.y + high, car.z + sin * side];
        let mut eye: [f64; 3] = core::array::from_fn(|i| pivot[i] - back[i] * arm);
        eye[1] = max(eye[1], floor(eye[0], eye[2]) + 0.55);
        (self.eye, self.marked) = (eye, None);
        let look = way(yaw, pitch);
        [core::array::from_fn(|i| eye[i] + look[i] * (arm + 1.4)), look]
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.list("boom", &self.boom());
        out.list("tilt", &[DOWN, UP]);
        out.number("close", self.close);
        self.write_mark(out);
    }

    /// What the crosshair is on.
    pub(super) fn write_mark(&self, out: &mut Writer<'_>) {
        out.list("target", &self.target);
        match self.marked {
            Some(id) => out.whole("marked", id),
            None => out.null("marked"),
        }
    }
}

/// The way a heading and a tilt look.
pub(crate) fn way(yaw: f64, pitch: f64) -> [f64; 3] {
    let out = libm::cos(pitch);
    [libm::sin(yaw) * out, libm::sin(pitch), -libm::cos(yaw) * out]
}

impl Run {
    /// The look of whoever mans a gun, slower down the sights.
    pub(crate) fn look_about(&mut self, held: &Held, dt: f64) {
        let slow = if held.aim { 0.55 } else { 1. };
        let me = &mut self.player;
        me.yaw = crate::maths::angle(me.yaw + held.turn * dt * 2.2 * slow);
        me.pitch = clamp(me.pitch + held.tilt * dt * 1.62 * slow, DOWN, UP);
        self.aim = mix(self.aim, if held.aim { 1. } else { 0. }, 1. - libm::exp(-dt * 9.));
        self.sprint = false;
        self.action = Action::Idle;
    }
}
