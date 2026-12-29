//! The way out of a mission, by the design's transmitter sequence: locked until the primary objective is done; then
//! whoever stands by it can call; the arrival counts down whether or not anyone waits; and whoever stands in its
//! circle fifteen seconds after it has arrived gets out.

use crate::json::Writer;
use crate::land::Land;
use crate::maths::hypot;
use crate::parts::Player;
use crate::run::Run;

/// Seconds to regroup once it has arrived, on every difficulty.
const EVACUATION: f64 = 15.;
/// The circle's radius, metres. A stand-in: the design does not give one.
pub(crate) const CIRCLE: f64 = 8.;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Phase {
    Locked,
    Ready,
    Arriving,
    Closing,
    Gone,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Transmitter {
    pub(crate) x: f64,
    pub(crate) z: f64,
    pub(crate) phase: Phase,
    /// Seconds left of the arrival, then of the evacuation.
    clock: f64,
    /// The arrival's length, which the mission's difficulty gives.
    arrival: f64,
}

impl Player {
    /// A soldier on the floor above the pad or boosting over it does not board.
    pub(crate) fn in_ring(&self, land: Option<&Land>, [x, z]: [f64; 2], radius: f64) -> bool {
        hypot(&[self.x - x, self.z - z]) <= radius
            && land.is_none_or(|land| self.motion.height - land.height(self.x, self.z) < 2.)
    }
}

impl Run {
    /// Tell the HUD which bodies are in the ring, including casualties. Boarding still needs someone standing.
    pub(crate) fn write_ring(&self, out: &mut Writer<'_>, body: &Player) {
        let Some(operation) = &self.operation else { return };
        let exit = operation.exit();
        if matches!(exit.phase, Phase::Ready | Phase::Arriving | Phase::Closing) {
            out.flag("inRing", body.in_ring(self.land.as_deref(), [exit.x, exit.z], CIRCLE));
        }
    }
}

impl Transmitter {
    pub(crate) const fn new(x: f64, z: f64, arrival: f64) -> Self {
        Self { x, z, phase: Phase::Locked, clock: 0., arrival }
    }

    /// Its arrival takes only a share of the time it would.
    pub(crate) fn hasten(&mut self, share: f64) {
        self.arrival *= share;
    }

    pub(crate) fn unlock(&mut self) {
        self.phase = Phase::Ready;
    }

    pub(crate) fn call(&mut self) {
        (self.phase, self.clock) = (Phase::Arriving, self.arrival);
    }

    /// Seconds left until it goes, once it is called.
    pub(crate) fn left(&self) -> f64 {
        self.clock + if self.phase == Phase::Arriving { EVACUATION } else { 0. }
    }

    /// Seconds from the call until it goes.
    pub(crate) fn wait(&self) -> f64 {
        self.arrival + EVACUATION
    }

    /// Counts down. True on the tick it goes.
    pub(crate) fn tick(&mut self, dt: f64) -> bool {
        if !matches!(self.phase, Phase::Arriving | Phase::Closing) {
            return false;
        }
        self.clock -= dt;
        if self.clock > 0. {
            return false;
        }
        let gone = self.phase == Phase::Closing;
        (self.phase, self.clock) = if gone { (Phase::Gone, 0.) } else { (Phase::Closing, EVACUATION) };
        gone
    }

    pub(crate) fn write(&self, out: &mut Writer<'_>) {
        out.open("exit", "{");
        out.number("x", self.x);
        out.number("z", self.z);
        out.number("radius", CIRCLE);
        out.text(
            "phase",
            match self.phase {
                Phase::Locked => "locked",
                Phase::Ready => "ready",
                Phase::Arriving => "arriving",
                Phase::Closing => "closing",
                Phase::Gone => "gone",
            },
        );
        out.number("clock", self.clock);
        out.number("span", if self.phase == Phase::Arriving { self.arrival } else { EVACUATION });
        out.close("}");
    }
}
