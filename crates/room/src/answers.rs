//! What the room says of each player after its ticks: what their run was made from, how it stands, whether it came out
//! otherwise than their page's, and the file it saved last, for their host to keep.

use crate::{PlayerId, Room};
use alloc::string::String;

/// How many ticks pass between two answers to a page, which the host reads from `Room::answers_due`: the rules step 60
/// times a second, but the page steps its own run and needs the room's word only to time the link and know it lives,
/// so 30 a second halve the messages a room sends and each player's socket carries.
pub const ANSWER_EVERY: u32 = 2;

/// A player's run as it stands: the number of the newest of their inputs it was stepped with (0 before the first), and
/// its fingerprint after that input.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Stepped {
    pub sequence: u32,
    pub fingerprint: u64,
}

impl Room {
    /// Whether the tick just taken is one an answer is sent after.
    #[must_use]
    pub fn answers_due(&self) -> bool {
        self.clock.is_multiple_of(u64::from(ANSWER_EVERY))
    }

    /// What a player's run was made from: the file it resumes (its JSON, `None` for no file) and its seed; `None` for a
    /// player not in the room.
    #[must_use]
    pub fn start(&self, player: PlayerId) -> Option<(Option<&str>, u32)> {
        self.players.get(&player).map(|found| (found.saved.as_deref(), found.seed))
    }

    /// How a player's run stands; `None` for a player not in the room.
    #[must_use]
    pub fn stepped(&self, player: PlayerId) -> Option<Stepped> {
        self.players.get(&player).map(|found| found.last)
    }

    /// Whether a player's run came out, after one of their inputs, otherwise than their page said its own did: the
    /// room's word is the one that counts, so their host lets them go to join again from the file the room saved.
    #[must_use]
    pub fn disagreed(&self, player: PlayerId) -> bool {
        self.players.get(&player).is_some_and(|found| found.disagreed)
    }

    /// The newest file a player's run saved since this was last asked, its JSON as the reference keeps it, for their
    /// host to keep for their account: practice is never kept. `None` when there is none, or no such player.
    pub fn take_kept(&mut self, player: PlayerId) -> Option<String> {
        self.players.get_mut(&player)?.kept.take()
    }
}
