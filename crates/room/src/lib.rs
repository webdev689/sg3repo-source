//! The room: the one authority over its players' runs of the mission. Its host lets players join, each with the file
//! their account saved last, and leave; hands it each player's numbered inputs as they come; ticks it at the rules'
//! rate; and tells each player how their run stands. Each player plays a run of their own, which their page steps
//! too, with the same inputs: the page tells the room its run's fingerprint after each, and where the room's came out
//! otherwise, the room's is the one that counts. It has no network and no clock of its own, and reads no message: its
//! host does both, so it is tested alone.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

mod answers;
mod inputs;
mod players;

pub use answers::{ANSWER_EVERY, Stepped};
pub use inputs::{Input, Refused};
pub use mission::Options;

use alloc::collections::BTreeMap;
use mission::maths::Random;
use players::Player;

/// A player's number in the room, from 1, never given twice while the room lives.
pub type PlayerId = u32;

/// The most players a room holds. A placeholder, not game design: the owner sets how many share a room.
pub const PLAYERS_MOST: usize = 16;

#[derive(Debug, Default)]
pub struct Room {
    clock: u64,
    players: BTreeMap<PlayerId, Player>,
    /// How many players have joined: the last number given.
    joins: u32,
    /// The generator each run's seed is drawn from, as its state.
    seeds: u32,
}

impl Room {
    /// An empty room at tick 0, whose runs' seeds are drawn from `seed` on.
    #[must_use]
    pub fn new(seed: u32) -> Self {
        Self { seeds: seed, ..Self::default() }
    }

    /// The room's clock: how many ticks its host has ticked.
    #[must_use]
    pub fn clock(&self) -> u64 {
        self.clock
    }

    /// A new player's number, with a run of their own at the title, made with `options` and a seed the room draws
    /// from the file `saved` holds: its JSON as their account last kept it, which the crossing resumes. Text that is
    /// not JSON is no file, and so is a file the mission does not read as one. `None` when the room is full or has
    /// given every number.
    pub fn join(&mut self, saved: Option<&str>, options: Options) -> Option<PlayerId> {
        let player = self.joins.checked_add(1)?;
        if self.players.len() >= PLAYERS_MOST {
            return None;
        }
        self.joins = player;
        let mut seeds = Random { state: self.seeds };
        seeds.draw();
        self.seeds = seeds.state;
        self.players.insert(player, Player::new(self.clock, saved, options, seeds.state));
        Some(player)
    }

    /// Whether a player is in the room.
    #[must_use]
    pub fn contains(&self, player: PlayerId) -> bool {
        self.players.contains_key(&player)
    }

    /// Takes a player out of the room; false when they were not in it.
    pub fn leave(&mut self, player: PlayerId) -> bool {
        self.players.remove(&player).is_some()
    }

    /// Lets `ticks` of the room's clock go by unstepped, as its host does when it falls too far behind to run them:
    /// each player's allowance moves on with the clock, so the inputs their page made meanwhile are caught up,
    /// `CATCH_UP` a tick, rather than wait behind the clock for good. Until one of those inputs comes, the ticks count
    /// toward no stall, whether the host runs its late ticks before the inputs or after.
    pub fn let_go(&mut self, ticks: u64) {
        self.clock = self.clock.saturating_add(ticks);
        for player in self.players.values_mut() {
            player.let_go = player.let_go.saturating_add(ticks);
        }
    }

    /// One tick of the room's clock: each player's waiting inputs step their run, as many as the clock allows. Content
    /// systems that reach across players take their place after it, in their order, once there is one.
    pub fn tick(&mut self) {
        self.clock += 1;
        for player in self.players.values_mut() {
            player.step(self.clock);
        }
    }
}

#[cfg(test)]
mod answer_tests;
#[cfg(test)]
mod fair_tests;
#[cfg(test)]
mod room_tests;
