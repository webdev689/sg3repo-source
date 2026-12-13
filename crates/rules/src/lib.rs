//! The game's rules: what one tick does to a body under a player's controls. They give the same result to the bit
//! wherever they run, natively in a test or as WebAssembly in a page or a room, so a browser predicts exactly what its
//! room will decide. Without the standard library they reach no clock, no hash map and no platform maths.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

pub mod agreement;
pub mod layout;
pub mod probe;

pub use probe::{Controls, Probe, step};

/// How many times a second the rules step: every step is exactly one tick long.
pub const TICK_HZ: u32 = 60;
/// One tick, in seconds.
pub const TICK_SECONDS: f64 = 1.0 / TICK_HZ as f64;
