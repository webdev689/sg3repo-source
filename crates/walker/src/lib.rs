//! The walker: how a body moves on flat ground among blocks, one tick at a time. It walks, runs and crouches, steps
//! up and down, jumps and falls, and mantles or vaults a lip in reach; it never climbs a wall or hangs from a lip. It
//! gives the same result to the bit wherever it runs, natively in a test or as WebAssembly in a page: without the
//! standard library it reaches no clock, no hash map and no platform maths, and it steps at the rules' tick.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

pub mod agreement;
pub mod blocks;
pub mod body;
pub mod course;
pub mod layout;
mod over;
pub mod step;

pub use blocks::Block;
pub use body::{Body, Controls, Mode, Over, Pose, standing};
pub use step::step;

#[cfg(test)]
#[path = "moves_tests.rs"]
mod moves_tests;

#[cfg(test)]
#[path = "edges_tests.rs"]
mod edges_tests;

#[cfg(test)]
#[path = "crouch_tests.rs"]
mod crouch_tests;
