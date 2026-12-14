//! The flight: how a craft flies in three dimensions, one tick at a time, and how it fights practice drones. It turns
//! at rates that ease toward the stick, thrusts and strafes with a flight assist that damps what the player lets go,
//! lowers its gear to fly slow, locks onto a drone it holds its nose on, and fires twin blasters and missiles that go
//! after the lock, and a phaser that overheats. It gives the same result to the bit wherever it runs, natively in a
//! test or as WebAssembly in a page: without the standard library it reaches no clock, no hash map and no platform
//! maths, and it steps at the rules' tick.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

pub mod agreement;
pub mod craft;
pub mod frame;
pub mod layout;
pub mod lock;
pub mod step;
pub mod targets;
pub mod weapons;

pub use craft::{Controls, Craft, Gun, Thrust, parked};
pub use step::{World, start, step};
pub use targets::{Hit, HitKind, Target};
pub use weapons::{Bolt, Missile};

#[cfg(test)]
#[path = "craft_tests.rs"]
mod craft_tests;

#[cfg(test)]
#[path = "weapons_tests.rs"]
mod weapons_tests;
