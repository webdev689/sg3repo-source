//! What every part of the game that steps agrees on: the tick, and what a page may send the room each tick. The
//! mission steps at this tick, natively in a test and as WebAssembly in a page or a room. Without the standard
//! library it reaches no clock, no hash map and no platform maths.
#![cfg_attr(not(test), no_std)]

/// How many times a second the game steps: every step is exactly one tick long.
pub const TICK_HZ: u32 = 60;
/// One tick, in seconds.
pub const TICK_SECONDS: f64 = 1.0 / TICK_HZ as f64;

/// The most inputs a page's message holds: the newest, sent again each time with those before it not yet answered
/// for, so a message lost costs nothing.
pub const INPUTS_MOST: usize = 8;
/// The most bytes one input's acts may have as JSON: far past the most a tick takes (a look confirmed, about 90).
pub const ACTS_MOST: usize = 256;
/// How many ticks of inputs a player may run ahead of the room's clock, to ride out a network's jitter: the room lets
/// no more wait, and a page holds itself back by it.
pub const SLACK_TICKS: u64 = 6;

pub mod recovery;
