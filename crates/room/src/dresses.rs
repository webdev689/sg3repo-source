//! What each player wears, as others are shown it: the dress their page wrote, passed on whole. The room reads none
//! of it, so new pieces of dress need no new room; it holds each dress to a size and plain characters, and lets it
//! change no more than once a second, so no page can flood the others with dresses.

use crate::inputs::Refused;
use crate::{PlayerId, Room};
use alloc::string::String;
use rules::TICK_HZ;

/// The most bytes a dress may have.
pub const DRESS_MOST: usize = 256;
/// How many ticks must pass after a dress is shown before another is: a change sooner waits its turn, and the last
/// one sent is the one shown.
pub const DRESS_EVERY: u64 = TICK_HZ as u64;

/// A player's dress: the one shown to others, the tick it was shown at (none before the first), and one waiting its
/// turn.
#[derive(Debug, Default)]
pub(crate) struct Worn {
    pub(crate) shown: String,
    pub(crate) at: Option<u64>,
    waiting: Option<String>,
}

/// Whether a page may send `dress`: within `DRESS_MOST` bytes, of printable ASCII alone, and not empty.
fn fits(dress: &str) -> bool {
    !dress.is_empty() && dress.len() <= DRESS_MOST && dress.bytes().all(|byte| (b' '..=b'~').contains(&byte))
}

impl Worn {
    /// Shows the dress waiting, when its turn has come at `clock`.
    pub(crate) fn in_turn(&mut self, clock: u64) {
        if self.at.is_some_and(|at| clock < at + DRESS_EVERY) {
            return;
        }
        if let Some(dress) = self.waiting.take() {
            self.shown = dress;
            self.at = Some(clock);
        }
    }
}

impl Room {
    /// Takes a player's dress, which is shown to others at the room's next tick, or once `DRESS_EVERY` ticks have
    /// passed since their last was shown. One the same as the dress shown clears whatever waited.
    pub fn dress(&mut self, player: PlayerId, dress: &str) -> Result<(), Refused> {
        let found = self.players.get_mut(&player).ok_or(Refused::NoSuchPlayer)?;
        if !fits(dress) {
            return Err(Refused::BadDress);
        }
        let worn = &mut found.worn;
        worn.waiting = (dress != worn.shown).then(|| String::from(dress));
        Ok(())
    }
}
