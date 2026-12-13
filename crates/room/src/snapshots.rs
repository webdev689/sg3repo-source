//! What each player is sent after a tick. The room keeps two seconds of ticks, and builds a player's snapshot on the
//! tick their screen last showed: only the bodies that changed since, their own always, and the players gone since.
//! A snapshot lost on the way costs nothing, as the next is built on what the browser surely holds.

use crate::{PlayerId, Room};
use alloc::collections::{BTreeMap, VecDeque};
use alloc::vec::Vec;
use rules::{Probe, TICK_HZ};

/// How many ticks the room keeps to build snapshots on: two seconds. A screen further behind is sent everything.
pub const KEPT_TICKS: usize = 2 * TICK_HZ as usize;
/// How many ticks pass between two snapshots, which the host reads from `Room::snapshots_due`: the rules step 60
/// times a second for the browser's prediction, but a snapshot is built on one the browser holds, so 30 a second keep
/// every body as exact and halve the messages a room sends and each player's socket carries.
pub const SNAPSHOT_EVERY: u32 = 2;

/// Every body a snapshot may show, by player, as they stood after one tick.
type View = BTreeMap<PlayerId, Probe>;

/// The ticks kept, oldest first.
#[derive(Debug, Default)]
pub(crate) struct Kept(VecDeque<(u64, View)>);

/// One player's snapshot after a tick: the bodies that changed since the base tick (every body when the base is 0),
/// the number of their own last input the room took, whether the room holds their inputs, and the players gone since
/// the base.
#[derive(Debug, PartialEq)]
pub struct Snapshot {
    pub tick: u64,
    pub base: u64,
    pub acknowledged: u32,
    pub held: bool,
    pub bodies: Vec<(PlayerId, Probe)>,
    pub gone: Vec<PlayerId>,
}

/// Whether a body moved since the base, to the bit: a zero that turned negative is a change the browser must hear.
fn moved(was: &Probe, is: &Probe) -> bool {
    was.to_floats().map(f64::to_bits) != is.to_floats().map(f64::to_bits)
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
        self.players.iter().map(|(&player, found)| (player, found.probe)).collect()
    }

    pub(crate) fn keep_tick(&mut self) {
        let view = self.view();
        let kept = &mut self.kept.0;
        kept.push_back((self.clock, view));
        while kept.len() > KEPT_TICKS {
            kept.pop_front();
        }
    }

    /// `viewer`'s snapshot of the room as it stands, built on the tick their screen last showed while the room still
    /// keeps it, else whole; `None` for a player not in the room.
    #[must_use]
    pub fn snapshot_for(&self, viewer: PlayerId) -> Option<Snapshot> {
        let found = self.players.get(&viewer)?;
        let now = self.view();
        let base = self.kept.0.iter().find(|(tick, _)| *tick == found.shown && *tick < self.clock);
        let changed = |player: &PlayerId, probe: &Probe| {
            base.is_none_or(|(_, was)| was.get(player).is_none_or(|was| moved(was, probe)))
        };
        let bodies = now.iter().filter(|&(player, probe)| *player == viewer || changed(player, probe));
        let gone = base.map(|(_, was)| was.keys().filter(|player| !now.contains_key(player)).copied().collect());
        Some(Snapshot {
            tick: self.clock,
            base: base.map_or(0, |(tick, _)| *tick),
            acknowledged: found.acknowledged,
            held: found.held,
            bodies: bodies.map(|(&player, &probe)| (player, probe)).collect(),
            gone: gone.unwrap_or_default(),
        })
    }
}
