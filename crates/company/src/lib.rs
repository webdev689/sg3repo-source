//! A Company on one mission, online. The room has the one run that counts (`Host`). Each page sends it what its
//! commander holds, tick by tick; the room takes one of each commander's turns a tick, steps its run with them, and
//! sends every page the turns it took. A page (`Page`) steps a run of its own with those, so it comes out the same as
//! the room's, and shows a copy of it a moment ahead: the copy has taken the page's own turns already, which the room
//! has yet to answer for, and guesses that everyone else goes on with what they last held. Nothing of the state
//! crosses, only what is held: so nobody's page can say where they are or whom they hit.
//!
//! It has no network and no clock of its own, and trusts nothing it reads.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

mod host;
mod page;
mod turn;

pub use host::{Host, Refused};
pub use page::Page;
pub use turn::Turn;

/// How many ticks of the mission between two fingerprints of the room's run, for the pages to hold theirs to.
const PRINT_EVERY: u32 = 5 * rules::TICK_HZ;

#[cfg(test)]
mod link_tests;
