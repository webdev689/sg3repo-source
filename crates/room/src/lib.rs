//! The room: the one authority over a shared space. Its host lets players join and leave, hands it each player's
//! numbered inputs as they come, ticks it at the rules' rate, and sends each player the snapshot built for them. It
//! has no network and no clock of its own, and reads no message: its host does both, so it is tested alone.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

mod dresses;
mod inputs;
mod players;
mod snapshots;

pub use dresses::{DRESS_EVERY, DRESS_MOST};
pub use inputs::{Held, Input, Refused};
pub use snapshots::{Changes, OwnWorld, SNAPSHOT_EVERY, Sent, Snapshot};

use alloc::collections::BTreeMap;
use players::Player;
use snapshots::Kept;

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
    kept: Kept,
}

impl Room {
    /// The room's clock: how many ticks its host has ticked.
    #[must_use]
    pub fn clock(&self) -> u64 {
        self.clock
    }

    /// A new player's number, standing at the course's start; `None` when the room is full or has given every number.
    pub fn join(&mut self) -> Option<PlayerId> {
        self.joined(false)
    }

    /// A new player's number, in their own ship parked short of their own practice drones; `None` as for `join`. One
    /// room holds players on foot and in ships alike, as No Shores' holds players ashore and ships at sea.
    pub fn join_flying(&mut self) -> Option<PlayerId> {
        self.joined(true)
    }

    fn joined(&mut self, fly: bool) -> Option<PlayerId> {
        let player = self.joins.checked_add(1)?;
        if self.players.len() >= PLAYERS_MOST {
            return None;
        }
        self.joins = player;
        self.players.insert(player, Player::new(self.clock, fly));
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

    /// One tick of the room's clock. It runs in this order, and each content system takes its own place in the list
    /// once there is one:
    /// 1. each player's waiting inputs step their fighter on the course or their ship among their drones, as many as
    ///    the clock allows, and a dress waiting its turn is shown;
    /// 2. (content systems, in their order);
    /// 3. the tick is kept, for the snapshots built on it.
    pub fn tick(&mut self) {
        self.clock += 1;
        for player in self.players.values_mut() {
            player.step(self.clock);
            player.worn.in_turn(self.clock);
        }
        self.keep_tick();
    }
}

#[cfg(test)]
mod dress_tests;
#[cfg(test)]
mod fair_tests;
#[cfg(test)]
mod flying_tests;
#[cfg(test)]
mod room_tests;
#[cfg(test)]
mod snapshot_tests;
