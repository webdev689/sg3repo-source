//! Combat: a player's weapons, as the room judges them and each page predicts its own, as No Shores' room judges its
//! fighters. A fighter is a walker's body and its arms, stepped together a tick at a time: the body walks first, then
//! the arms draw, swing, fire, reload and aim, knowing whether that body runs. Whole ticks and whole numbers only, so
//! it gives the same result to the bit wherever it runs, natively in the room or as WebAssembly in a page. What the
//! arms did in a tick (`Did`) is where the room asks who a blow or a shot reaches; nothing here reaches anyone.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

pub mod agreement;
pub mod aim;
pub mod arms;
pub mod blade;
pub mod layout;
pub mod rifle;

pub use arms::{Arms, ArmsControls, Ask, Button, Did, Weapon};
use walker::{Block, Body, Pose};

/// A player as combat steps them: their body and their arms.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Fighter {
    pub body: Body,
    pub arms: Arms,
}

/// What a player holds for a tick: the walker's controls, and what they do with their weapons.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Controls {
    pub walker: walker::Controls,
    pub arms: ArmsControls,
}

impl Controls {
    /// The walker's controls `walker`, the arms doing nothing.
    #[must_use]
    pub const fn walking(walker: walker::Controls) -> Self {
        Self { walker, arms: ArmsControls::IDLE }
    }
}

impl Fighter {
    /// A fighter standing as `body`, empty-handed, both weapons stowed.
    #[must_use]
    pub const fn standing(body: Body) -> Self {
        Self { body, arms: Arms::STOWED }
    }
}

/// The fighter one tick on under `controls`, on `course`: the body first, kept as it was where a number of the next
/// would not be finite (the controls come from a player's machine), then the arms, knowing whether that body runs.
#[must_use]
pub fn step(fighter: &Fighter, controls: &Controls, course: &[Block]) -> Fighter {
    let next = walker::step(&fighter.body, &controls.walker, course);
    let body = if next.is_finite() { next } else { fighter.body };
    let running = body.pose() == Pose::Running;
    Fighter { body, arms: fighter.arms.step(&controls.arms, running, controls.walker.yaw) }
}

#[cfg(test)]
#[path = "arms_tests.rs"]
mod arms_tests;

#[cfg(test)]
#[path = "weapons_tests.rs"]
mod weapons_tests;
