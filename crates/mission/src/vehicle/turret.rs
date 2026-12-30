//! Each gun keeps its own muzzle, physical traverse and ballistics. The look starts at the optic
//! both in the field and on the scripted road.

use super::{Frame, Vehicle};
use crate::events::Held;
use crate::json::Writer;
use crate::maths::{clamp, max, mix};
use crate::ordnance::sight::along;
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

    /// Clear the road at the roof sight itself. Raising a rear boom over the ground would lift
    /// the optic off the Panther whenever the gunner looked up. Start testing 1.4 m along the ray.
    pub(crate) fn chase_line(
        &mut self,
        car: &Vehicle,
        [yaw, pitch]: [f64; 2],
        close: f64,
        ground: f64,
    ) -> [[f64; 3]; 2] {
        self.height = max(car.frame.optic(), ground + 0.55 - car.y);
        self.eye = [car.x, car.y + self.height, car.z];
        self.close = close;
        self.marked = None;
        let look = way(yaw, pitch);
        [along(self.eye, look, 1.4), look]
    }

    /// Retain the chase's calibrated distance behind the optic for damage falloff alone.
    pub(crate) fn chase_range_origin(&self, yaw: f64, pitch: f64) -> [f64; 3] {
        along(self.eye, way(yaw, pitch), -mix(7.2, 4.9, self.close))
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
