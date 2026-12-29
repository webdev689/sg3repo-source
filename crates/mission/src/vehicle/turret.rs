//! Each gun keeps its own muzzle, physical traverse and ballistics. In the field the look starts at the
//! optic itself. On the scripted road the same line also measures range for the chase.

use super::{Frame, Vehicle};
use crate::events::Held;
use crate::json::Writer;
use crate::maths::{clamp, max, mix};
use crate::parts::Action;
use crate::run::Run;

/// How far down and up the gunner can look on the road or in an army vehicle, radians.
const DOWN: f64 = -0.52;
const UP: f64 = 0.8;
/// How far a round carries, metres.
pub(crate) const REACH: f64 = 130.;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Sights {
    height: f64,
    /// The camera, how far it has closed to the sights, and the point its middle looks at.
    pub eye: [f64; 3],
    close: f64,
    pub target: [f64; 3],
    /// The vehicle the crosshair is on.
    pub marked: Option<u32>,
}

impl Sights {
    pub(crate) fn new(frame: Frame) -> Self {
        Self { height: frame.optic(), eye: [0.; 3], close: 0., target: [0.; 3], marked: None }
    }

    /// The sight line starts at the eye. The hull is already excluded from the hit test.
    pub(crate) fn line(&mut self, run: &Run, car: &Vehicle) -> [[f64; 3]; 2] {
        self.height = run.optic_height(car);
        self.eye = [car.x, car.y + self.height, car.z];
        self.close = run.aim;
        [self.eye, way(run.player.yaw, run.player.pitch)]
    }

    /// Preserve the chase's exact range calibration. The page draws from the point one arm ahead of
    /// this origin. Another 1.4 metres along the same line is where the road starts testing for hits.
    fn chase_boom(&self) -> [f64; 4] {
        let [arm, side, high] =
            [[7.2, 4.9], [0.8, 1.3], [3.15, 3.25]].map(|[hip, sights]| mix(hip, sights, self.close));
        [arm, side, high, 0.055]
    }

    pub(crate) fn hang(
        &mut self,
        car: &Vehicle,
        [yaw, pitch]: [f64; 2],
        close: f64,
        floor: impl Fn(f64, f64) -> f64,
    ) -> [[f64; 3]; 2] {
        self.close = close;
        let [arm, side, high, tip] = self.chase_boom();
        let (sin, cos) = (libm::sin(yaw), libm::cos(yaw));
        let back = way(yaw, pitch - tip);
        let pivot = [car.x + cos * side, car.y + high, car.z + sin * side];
        let mut eye: [f64; 3] = core::array::from_fn(|i| pivot[i] - back[i] * arm);
        eye[1] = max(eye[1], floor(eye[0], eye[2]) + 0.55);
        (self.eye, self.marked) = (eye, None);
        let look = way(yaw, pitch);
        [core::array::from_fn(|i| eye[i] + look[i] * (arm + 1.4)), look]
    }

    pub(crate) fn write_chase(&self, out: &mut Writer<'_>) {
        out.list("boom", &self.chase_boom());
        out.list("tilt", &[DOWN, UP]);
        self.write_mark(out);
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.list("tilt", &[DOWN, UP]);
        self.write_sight(out);
    }

    /// Keep the packet shape. A zero arm and zero offset put the optic exactly over the hull centre.
    pub(super) fn write_sight(&self, out: &mut Writer<'_>) {
        out.list("boom", &[0., 0., self.height, 0.]);
        self.write_mark(out);
    }

    fn write_mark(&self, out: &mut Writer<'_>) {
        out.number("close", self.close);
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
