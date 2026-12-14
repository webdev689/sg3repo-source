//! Each type's numbers as plain 64-bit floats in one fixed order: how they cross the walker's WebAssembly door with
//! every bit intact, and what its fingerprint is taken over. `cargo xtask schema` writes these numbers out for
//! TypeScript, so the page never restates the layout by hand. A flag is held when its number is over a half; a count
//! is a whole number.

use crate::blocks::Block;
use crate::body::{Body, Controls, Mode, Over};
pub use rules::layout::fingerprint;

/// A body's numbers: its feet, its velocity, its facing, its mode, whether it is crouched, the ticks it has stood;
/// its way over a lip (from, to, the lip, the ticks run and the ticks it takes); then what it reads as, written and
/// never read back: its pose's number, its progress over a lip, its speed along the ground and its eye's height.
pub const BODY_X: usize = 0;
pub const BODY_Y: usize = 1;
pub const BODY_Z: usize = 2;
pub const BODY_VX: usize = 3;
pub const BODY_VY: usize = 4;
pub const BODY_VZ: usize = 5;
pub const BODY_FACING: usize = 6;
pub const BODY_MODE: usize = 7;
pub const BODY_CROUCHED: usize = 8;
pub const BODY_SETTLED: usize = 9;
pub const BODY_FROM_X: usize = 10;
pub const BODY_FROM_Y: usize = 11;
pub const BODY_FROM_Z: usize = 12;
pub const BODY_TO_X: usize = 13;
pub const BODY_TO_Y: usize = 14;
pub const BODY_TO_Z: usize = 15;
pub const BODY_LIP: usize = 16;
pub const BODY_ELAPSED: usize = 17;
pub const BODY_TICKS: usize = 18;
pub const BODY_POSE: usize = 19;
pub const BODY_PROGRESS: usize = 20;
pub const BODY_SPEED: usize = 21;
pub const BODY_EYE: usize = 22;
pub const BODY_FLOATS: usize = 23;
/// The controls' numbers: forward, sideways, the look's bearing, then the run, the crouch and the jump.
pub const CONTROLS_FORWARD: usize = 0;
pub const CONTROLS_SIDEWAYS: usize = 1;
pub const CONTROLS_YAW: usize = 2;
pub const CONTROLS_RUN: usize = 3;
pub const CONTROLS_CROUCH: usize = 4;
pub const CONTROLS_JUMP: usize = 5;
pub const CONTROLS_FLOATS: usize = 6;
/// A block's numbers: its footprint's west, north, east and south edges, its top and its underside.
pub const BLOCK_MIN_X: usize = 0;
pub const BLOCK_MIN_Y: usize = 1;
pub const BLOCK_MAX_X: usize = 2;
pub const BLOCK_MAX_Y: usize = 3;
pub const BLOCK_TOP: usize = 4;
pub const BLOCK_BOTTOM: usize = 5;
pub const BLOCK_FLOATS: usize = 6;
/// One step's numbers through the door: a body, then the controls that step it.
pub const STEP_FLOATS: usize = BODY_FLOATS + CONTROLS_FLOATS;

/// Every number above, by the name TypeScript reads it by, in the order the walker's door hands them over.
pub const EXPORTED: [(&str, usize); 39] = [
    ("BODY_X", BODY_X),
    ("BODY_Y", BODY_Y),
    ("BODY_Z", BODY_Z),
    ("BODY_VX", BODY_VX),
    ("BODY_VY", BODY_VY),
    ("BODY_VZ", BODY_VZ),
    ("BODY_FACING", BODY_FACING),
    ("BODY_MODE", BODY_MODE),
    ("BODY_CROUCHED", BODY_CROUCHED),
    ("BODY_SETTLED", BODY_SETTLED),
    ("BODY_FROM_X", BODY_FROM_X),
    ("BODY_FROM_Y", BODY_FROM_Y),
    ("BODY_FROM_Z", BODY_FROM_Z),
    ("BODY_TO_X", BODY_TO_X),
    ("BODY_TO_Y", BODY_TO_Y),
    ("BODY_TO_Z", BODY_TO_Z),
    ("BODY_LIP", BODY_LIP),
    ("BODY_ELAPSED", BODY_ELAPSED),
    ("BODY_TICKS", BODY_TICKS),
    ("BODY_POSE", BODY_POSE),
    ("BODY_PROGRESS", BODY_PROGRESS),
    ("BODY_SPEED", BODY_SPEED),
    ("BODY_EYE", BODY_EYE),
    ("BODY_FLOATS", BODY_FLOATS),
    ("CONTROLS_FORWARD", CONTROLS_FORWARD),
    ("CONTROLS_SIDEWAYS", CONTROLS_SIDEWAYS),
    ("CONTROLS_YAW", CONTROLS_YAW),
    ("CONTROLS_RUN", CONTROLS_RUN),
    ("CONTROLS_CROUCH", CONTROLS_CROUCH),
    ("CONTROLS_JUMP", CONTROLS_JUMP),
    ("CONTROLS_FLOATS", CONTROLS_FLOATS),
    ("BLOCK_MIN_X", BLOCK_MIN_X),
    ("BLOCK_MIN_Y", BLOCK_MIN_Y),
    ("BLOCK_MAX_X", BLOCK_MAX_X),
    ("BLOCK_MAX_Y", BLOCK_MAX_Y),
    ("BLOCK_TOP", BLOCK_TOP),
    ("BLOCK_BOTTOM", BLOCK_BOTTOM),
    ("BLOCK_FLOATS", BLOCK_FLOATS),
    ("STEP_FLOATS", STEP_FLOATS),
];

const fn flag(held: bool) -> f64 {
    if held { 1.0 } else { 0.0 }
}

/// A number as a count, when it is a whole number a count holds.
fn count(number: f64) -> Option<u32> {
    let whole = number as u32;
    (f64::from(whole) == number).then_some(whole)
}

impl Body {
    #[must_use]
    pub fn to_floats(&self) -> [f64; BODY_FLOATS] {
        let mut floats = [0.0; BODY_FLOATS];
        let over = &self.over;
        (floats[BODY_X], floats[BODY_Y], floats[BODY_Z]) = (self.x, self.y, self.z);
        (floats[BODY_VX], floats[BODY_VY], floats[BODY_VZ]) = (self.vx, self.vy, self.vz);
        (floats[BODY_FACING], floats[BODY_MODE]) = (self.facing, f64::from(self.mode as u8));
        (floats[BODY_CROUCHED], floats[BODY_SETTLED]) = (flag(self.crouched), f64::from(self.settled));
        [floats[BODY_FROM_X], floats[BODY_FROM_Y], floats[BODY_FROM_Z]] = over.from;
        [floats[BODY_TO_X], floats[BODY_TO_Y], floats[BODY_TO_Z]] = over.to;
        (floats[BODY_LIP], floats[BODY_ELAPSED], floats[BODY_TICKS]) =
            (over.lip, f64::from(over.elapsed), f64::from(over.ticks));
        (floats[BODY_POSE], floats[BODY_PROGRESS]) = (f64::from(self.pose() as u8), self.progress());
        (floats[BODY_SPEED], floats[BODY_EYE]) = (self.speed(), self.eye());
        floats
    }

    /// The body the numbers hold, or `None` when one is not finite, or its mode or a count is no number it can be:
    /// a body never takes a NaN or an infinity. What it reads as is left unread.
    #[must_use]
    pub fn from_floats(floats: &[f64; BODY_FLOATS]) -> Option<Self> {
        let mode = Mode::ALL.into_iter().find(|mode| f64::from(*mode as u8) == floats[BODY_MODE])?;
        let over = Over {
            from: [floats[BODY_FROM_X], floats[BODY_FROM_Y], floats[BODY_FROM_Z]],
            to: [floats[BODY_TO_X], floats[BODY_TO_Y], floats[BODY_TO_Z]],
            lip: floats[BODY_LIP],
            elapsed: count(floats[BODY_ELAPSED])?,
            ticks: count(floats[BODY_TICKS])?,
        };
        let body = Self {
            x: floats[BODY_X],
            y: floats[BODY_Y],
            z: floats[BODY_Z],
            vx: floats[BODY_VX],
            vy: floats[BODY_VY],
            vz: floats[BODY_VZ],
            facing: floats[BODY_FACING],
            mode,
            crouched: floats[BODY_CROUCHED] > 0.5,
            settled: count(floats[BODY_SETTLED])?,
            over,
        };
        body.is_finite().then_some(body)
    }
}

impl Controls {
    #[must_use]
    pub fn to_floats(&self) -> [f64; CONTROLS_FLOATS] {
        let mut floats = [0.0; CONTROLS_FLOATS];
        (floats[CONTROLS_FORWARD], floats[CONTROLS_SIDEWAYS], floats[CONTROLS_YAW]) =
            (self.forward, self.sideways, self.yaw);
        (floats[CONTROLS_RUN], floats[CONTROLS_CROUCH], floats[CONTROLS_JUMP]) =
            (flag(self.run), flag(self.crouch), flag(self.jump));
        floats
    }

    /// The controls the numbers hold, as they are: the walker holds each axis to its range as it steps, and a flag
    /// that is no number is let go.
    #[must_use]
    pub fn from_floats(floats: &[f64; CONTROLS_FLOATS]) -> Self {
        Self {
            forward: floats[CONTROLS_FORWARD],
            sideways: floats[CONTROLS_SIDEWAYS],
            yaw: floats[CONTROLS_YAW],
            run: floats[CONTROLS_RUN] > 0.5,
            crouch: floats[CONTROLS_CROUCH] > 0.5,
            jump: floats[CONTROLS_JUMP] > 0.5,
        }
    }
}

impl Block {
    #[must_use]
    pub fn to_floats(&self) -> [f64; BLOCK_FLOATS] {
        let mut floats = [0.0; BLOCK_FLOATS];
        (floats[BLOCK_MIN_X], floats[BLOCK_MIN_Y], floats[BLOCK_MAX_X]) = (self.min_x, self.min_y, self.max_x);
        (floats[BLOCK_MAX_Y], floats[BLOCK_TOP], floats[BLOCK_BOTTOM]) = (self.max_y, self.top, self.bottom);
        floats
    }

    /// The block the numbers hold, or `None` when one is not finite or it is turned inside out: its west past its
    /// east, its north past its south, or its underside over its top.
    #[must_use]
    pub fn from_floats(floats: &[f64; BLOCK_FLOATS]) -> Option<Self> {
        let block = Self {
            min_x: floats[BLOCK_MIN_X],
            min_y: floats[BLOCK_MIN_Y],
            max_x: floats[BLOCK_MAX_X],
            max_y: floats[BLOCK_MAX_Y],
            top: floats[BLOCK_TOP],
            bottom: floats[BLOCK_BOTTOM],
        };
        let finite = floats.iter().all(|number| number.is_finite());
        let whole = block.min_x <= block.max_x && block.min_y <= block.max_y && block.bottom <= block.top;
        (finite && whole).then_some(block)
    }
}

#[cfg(test)]
#[path = "layout_tests.rs"]
mod tests;
