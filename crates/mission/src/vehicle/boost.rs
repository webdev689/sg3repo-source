//! The Mastiff takes six ticks to crouch. At ignition a single impulse acts through its existing suspension.
//! Its horizontal momentum, gravity, contacts and landing all stay with the vehicle.

use super::roam::Roam;
use crate::json::Writer;
use crate::maths::{max, min};
use rules::{TICK_HZ, TICK_SECONDS};

const CROUCH: u32 = 6;
const RECHARGE: u32 = 5 * TICK_HZ;
const SETTLE: u32 = TICK_HZ / 2;
/// Metres per second for 4.2 metres of rise at the suspension's 16 m/s², stepped at 120 Hz.
const LIFT: f64 = 11.66;

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(super) struct Boost {
    windup: u32,
    jet: u32,
    flying: bool,
    /// The strength of the last landing, how many ticks of its recoil are left, and how far it had walked by then.
    impact: f64,
    left: u32,
    trod: f64,
}

impl Boost {
    pub(super) fn pending(&self) -> bool {
        self.windup > 0
    }

    /// Whether the legs are straight, neither crouching for a leap nor settling after a landing.
    pub(super) fn rests(&self) -> bool {
        !self.pending() && self.left == 0
    }

    pub(super) fn write(&self, out: &mut Writer<'_>) {
        let progress = if self.pending() { CROUCH + 1 - self.windup } else { 0 };
        out.number("windup", f64::from(progress) / f64::from(CROUCH));
        out.number("jet", f64::from(self.jet) * TICK_SECONDS);
        out.number("impact", self.impact * f64::from(self.left) / f64::from(SETTLE));
        out.number("settle", f64::from(self.left) / f64::from(SETTLE));
        out.number("trod", self.trod);
    }
}

impl Roam {
    fn planted(&self) -> bool {
        self.springs.contact >= 0.5 && self.springs.air == 0. && !self.tumbles()
    }

    pub(crate) fn ask_boost(&mut self) {
        if self.planted() && self.boost.jet == 0 && !self.boost.pending() {
            self.boost.windup = CROUCH + 1;
        }
    }

    /// A change of pilot cancels only the request. Flight and recharge belong to the hull.
    pub(super) fn cancel_boost(&mut self) {
        self.boost.windup = 0;
    }

    /// Once a tick, before the two suspension steps. A pilot who leaves or runs off a ledge cancels the crouch.
    pub(super) fn tick_boost(&mut self, piloted: bool) {
        self.boost.jet = self.boost.jet.saturating_sub(1);
        self.boost.left = self.boost.left.saturating_sub(1);
        if !self.boost.pending() {
            return;
        }
        if !piloted || !self.planted() {
            self.cancel_boost();
            return;
        }
        self.boost.windup -= 1;
        if !self.boost.pending() {
            self.boost.jet = RECHARGE;
            self.boost.flying = true;
            self.springs.vy = LIFT;
        }
    }

    /// The legs absorb the launch energy on the first touchdown. A longer drop can still bend the frame. `walked` is
    /// how far it had come before this step.
    pub(super) fn touch_down(&mut self, walked: f64) -> f64 {
        let speed = self.springs.land;
        if speed > 1.75 {
            self.boost.impact = min(1., speed / 10.);
            (self.boost.left, self.boost.trod) = (SETTLE, walked);
        }
        if self.springs.contact > 0. && core::mem::take(&mut self.boost.flying) {
            return roots::sqrt(max(0., speed * speed - LIFT * LIFT));
        }
        speed
    }
}
