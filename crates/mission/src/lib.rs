//! The Hollow Orbit's mission: the reference's `logic.js`, `createRun(profile, hooks)`, translated rule for rule. A
//! [`Run`] steps at the game's fixed 60 Hz tick with what the player holds and looks at, applies the commands and the
//! forms' entries a tick carries, and says what the reference's hooks heard as [`Event`]s. Its maths is JavaScript's
//! where JavaScript's is exact, the machine's for a square root (`roots`) and `libm`'s elsewhere, so it gives the same
//! result to the bit wherever it runs, natively in a room or as WebAssembly in a page; its state reads as JSON under
//! the reference's own names.
#![cfg_attr(not(test), no_std)]

extern crate alloc;
/// So that this crate's own tests can use what `tests/common` makes.
#[cfg(test)]
extern crate self as mission;

mod aftermath;
pub mod agreement;
pub mod allies;
pub mod armory;
mod assault;
mod blade;
mod bounds;
mod brood;
mod casualty;
mod chores;
mod commands;
pub mod conquest;
mod contact;
pub mod deck;
mod deck_blocks;
pub mod destruction;
pub mod events;
pub mod expedition;
mod extraction;
mod faction;
mod finale;
pub mod fire;
pub mod flicker;
pub mod foes;
mod frag;
mod front;
pub mod haul;
pub mod hold;
mod hollow;
mod intro_actions;
pub mod json;
pub mod land;
mod loot;
pub mod maths;
pub mod maze;
pub mod navigation;
pub mod operation;
pub mod ordnance;
mod outgoing;
pub mod parts;
pub mod passages;
pub mod poses;
pub mod profile;
pub mod pursuit;
pub mod rank;
pub mod refit;
pub mod repairs;
pub mod rescue;
pub mod route;
pub mod run;
mod script;
mod second_wind;
mod shrike;
pub mod soldier;
pub mod sortie;
mod specimen;
mod spoils;
pub mod squad;
pub mod stage;
mod state;
mod steps;
pub mod support;
#[cfg(feature = "operations")]
pub mod survey;
pub mod tables;
pub mod tick;
pub mod traversal;
pub mod utilities;
pub mod vehicle;
mod whole;
pub mod worlds;

pub use events::{Act, Command, Event, Held, Input};
pub use parts::Options;
pub use profile::Profile;
pub use run::Run;
pub use tables::Step;
