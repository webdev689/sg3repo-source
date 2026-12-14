//! Aiming the rifle, held on the right button: the figure faces ahead holding its aimed frame, and in first person the
//! rifle rises through its raise to the sight fitted; let go, it lowers through the same frames backwards. A reload, a
//! run or a weapon swap leaves the sights at once, and the rifle comes back up after them while the button is held.
//! The aim keeps where the player looks, its bearing and its tilt, for the figure to face and for the room to ask
//! what a shot reaches.

use core::f64::consts::PI;
use walker::step::wrap;

/// The ticks the first-person rifle takes to rise to its sights: the forge's four frames of its raise, at the rifle's
/// twelve frames a second.
pub const RAISE_TICKS: u32 = 20;

/// The most the look tilts up or down from level, radians (the testground's).
pub const PITCH_LIMIT: f64 = 1.4;

/// The aim: whether it is held now, the figure facing ahead; how many ticks the first-person rifle has risen, 0 at the
/// hip to `RAISE_TICKS` at the sights; and where the player looks: its bearing in radians clockwise from north, in
/// (-PI, PI], and how far down it tilts (negative up), within `PITCH_LIMIT` of level.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Aim {
    pub holding: bool,
    pub raised: u32,
    pub yaw: f64,
    pub pitch: f64,
}

impl Aim {
    pub const DOWN: Aim = Aim { holding: false, raised: 0, yaw: 0.0, pitch: 0.0 };

    /// Looks where the player does: `yaw` wrapped, `pitch` held within its limit, each level north if no number.
    pub fn look(&mut self, yaw: f64, pitch: f64) {
        self.yaw = if yaw.is_finite() { wrap(yaw) } else { 0.0 };
        self.pitch = if pitch.is_finite() { pitch.clamp(-PITCH_LIMIT, PITCH_LIMIT) } else { 0.0 };
    }

    /// Whether a look is one `look` makes: a bearing in (-PI, PI] and a tilt within its limit.
    #[must_use]
    pub fn looks(yaw: f64, pitch: f64) -> bool {
        -PI < yaw && yaw <= PI && pitch.abs() <= PITCH_LIMIT
    }

    /// Moves the aim on a tick: the button `held`, the rifle ready in hand or not, `reloading`, the body `running`.
    /// Third person keeps its aim through a reload, as No Shores' does.
    pub fn step(&mut self, held: bool, rifle: bool, reloading: bool, running: bool) {
        self.holding = held && rifle && !running;
        self.raised = if !rifle || running || reloading {
            0
        } else if held {
            (self.raised + 1).min(RAISE_TICKS)
        } else {
            self.raised.saturating_sub(1)
        };
    }
}
