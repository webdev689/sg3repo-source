//! What each player is sent after a tick. The room keeps two seconds of ticks, and builds a player's snapshot on the
//! newest their page holds: only the fighters that changed since, their own always, the dresses shown since, and the
//! players gone since. A snapshot lost on the way costs nothing, as the next is built on what the browser surely holds.

use crate::{PlayerId, Room};
use alloc::collections::{BTreeMap, VecDeque};
use alloc::string::String;
use alloc::vec::Vec;
use combat::Fighter;
use combat::layout::{ARMS_LANDED, FIGHTER_ARMS};
use rules::TICK_HZ;

/// How many ticks the room keeps to build snapshots on: two seconds. A screen further behind is sent everything.
pub const KEPT_TICKS: usize = 2 * TICK_HZ as usize;
/// How many ticks pass between two snapshots, which the host reads from `Room::snapshots_due`: the rules step 60
/// times a second for the browser's prediction, but a snapshot is built on one the browser holds, so 30 a second keep
/// every fighter as exact and halve the messages a room sends and each player's socket carries.
pub const SNAPSHOT_EVERY: u32 = 2;

/// Every fighter a snapshot may show, by player, as they stood after one tick.
type View = BTreeMap<PlayerId, Fighter>;

/// The ticks kept, oldest first.
#[derive(Debug, Default)]
pub(crate) struct Kept(VecDeque<(u64, View)>);

/// One player's snapshot after a tick: the fighters that changed since the base tick (every one when the base is 0),
/// the number of their own last input the room took, the players gone since the base, and everyone else's dress
/// shown since it (every dress shown when the base is 0).
#[derive(Debug, PartialEq)]
pub struct Snapshot {
    pub tick: u64,
    pub base: u64,
    pub acknowledged: u32,
    pub fighters: Vec<(PlayerId, Fighter)>,
    pub gone: Vec<PlayerId>,
    pub dressed: Vec<(PlayerId, String)>,
}

/// Whether a fighter changed since the base, to the bit, in what crosses: a zero that turned negative is a change the
/// browser must hear; what its arms did in a tick does not cross.
fn moved(was: &Fighter, is: &Fighter) -> bool {
    let (was, is) = (was.to_floats().map(f64::to_bits), is.to_floats().map(f64::to_bits));
    was[..FIGHTER_ARMS + ARMS_LANDED] != is[..FIGHTER_ARMS + ARMS_LANDED]
}

impl Room {
    /// Whether the tick just taken is one a snapshot is sent after.
    #[must_use]
    pub fn snapshots_due(&self) -> bool {
        self.clock.is_multiple_of(u64::from(SNAPSHOT_EVERY))
    }

    /// Who a snapshot shows: every player in the room. Only here does the room decide who sees what, so a cut by what
    /// each viewer can see joins here and changes nothing else.
    fn view(&self) -> View {
        self.players.iter().map(|(&player, found)| (player, found.fighter)).collect()
    }

    pub(crate) fn keep_tick(&mut self) {
        let view = self.view();
        let kept = &mut self.kept.0;
        kept.push_back((self.clock, view));
        while kept.len() > KEPT_TICKS {
            kept.pop_front();
        }
    }

    /// `viewer`'s snapshot of the room as it stands, built on the newest snapshot their page holds while the room still
    /// keeps its tick, else whole; `None` for a player not in the room.
    #[must_use]
    pub fn snapshot_for(&self, viewer: PlayerId) -> Option<Snapshot> {
        let found = self.players.get(&viewer)?;
        let now = self.view();
        let base = self.kept.0.iter().find(|(tick, _)| *tick == found.holds);
        let changed = |player: &PlayerId, fighter: &Fighter| {
            base.is_none_or(|(_, was)| was.get(player).is_none_or(|was| moved(was, fighter)))
        };
        let fighters = now.iter().filter(|&(player, fighter)| *player == viewer || changed(player, fighter));
        let gone = base.map(|(_, was)| was.keys().filter(|player| !now.contains_key(player)).copied().collect());
        let since = base.map_or(0, |(tick, _)| *tick);
        // A dress shown at the base's tick or before it went with a snapshot the page holds.
        let dressed = self
            .players
            .iter()
            .filter(|&(&player, other)| player != viewer && other.worn.at.is_some_and(|at| since == 0 || at > since));
        Some(Snapshot {
            tick: self.clock,
            base: since,
            acknowledged: found.acknowledged,
            fighters: fighters.map(|(&player, &fighter)| (player, fighter)).collect(),
            gone: gone.unwrap_or_default(),
            dressed: dressed.map(|(&player, other)| (player, other.worn.shown.clone())).collect(),
        })
    }
}
