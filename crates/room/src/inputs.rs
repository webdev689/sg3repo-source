//! What a player sends each tick, and the order inputs must come in.

use crate::players::WAITING_LIMIT;
use crate::{PlayerId, Room};
use walker::Controls;

/// One tick's input: its number (1, 2, 3 and so on for each player, wrapping past the largest), the tick of the newest
/// snapshot their page held when it made the input, and the controls held.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Input {
    pub sequence: u32,
    pub seen: u64,
    pub controls: Controls,
}

/// Why an input was refused.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Refused {
    NoSuchPlayer,
    /// An input skipped one: inputs must come in their order, with none missing.
    OutOfOrder {
        expected: u32,
        got: u32,
    },
    /// A dress no page writes: empty, past `DRESS_MOST` bytes, or not of printable ASCII.
    BadDress,
}

/// How far behind the last input received a number counts as before it, not after: half the numbers, so the order
/// holds as numbers wrap past the largest.
const BEHIND_MOST: u32 = u32::MAX / 2;

impl Room {
    /// Takes a player's input, which waits for the room's next tick. One the room already has (numbered at or before
    /// the last received) is passed over, so a browser on a lossy link may send its recent inputs again.
    pub fn input(&mut self, player: PlayerId, input: Input) -> Result<(), Refused> {
        let clock = self.clock;
        let found = self.players.get_mut(&player).ok_or(Refused::NoSuchPlayer)?;
        let expected = found.received.wrapping_add(1);
        if input.sequence != expected {
            return if found.received.wrapping_sub(input.sequence) <= BEHIND_MOST {
                Ok(())
            } else {
                Err(Refused::OutOfOrder { expected, got: input.sequence })
            };
        }
        if found.waiting.len() >= WAITING_LIMIT {
            // Let go of the oldest as though taken: the order holds, and the player is never further behind than this.
            found.waiting.pop_front();
            found.acknowledged = found.acknowledged.wrapping_add(1);
        }
        found.received = input.sequence;
        found.let_go = 0;
        found.holds = found.holds.max(input.seen.min(clock));
        found.waiting.push_back(input);
        Ok(())
    }

    /// The number of a player's last input received, which moves only as an input the room had not had comes; `None`
    /// for a player not in the room.
    #[must_use]
    pub fn received(&self, player: PlayerId) -> Option<u32> {
        self.players.get(&player).map(|found| found.received)
    }
}
