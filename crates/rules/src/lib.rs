//! What every part of the game that steps agrees on: the tick. The mission steps at this tick, natively in a test and
//! as WebAssembly in a page or a room. Without the standard library it reaches no clock, no hash map and no platform
//! maths.
#![cfg_attr(not(test), no_std)]

/// How many times a second the game steps: every step is exactly one tick long.
pub const TICK_HZ: u32 = 60;
/// One tick, in seconds.
pub const TICK_SECONDS: f64 = 1.0 / TICK_HZ as f64;

pub mod recovery;
