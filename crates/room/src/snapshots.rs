//! What each player is sent after a tick. The room keeps two seconds of ticks, and builds a player's snapshot on the
//! newest their page holds: only the fighters and the ships that changed since, their own always (their own ship's
//! world, drones and all: only its numbers that changed since, as No Shores sends a fighter), the dresses shown since,
//! and the players gone since. A snapshot lost on the way costs nothing, as the next is built on what the browser
//! surely holds.

use crate::{PlayerId, Room};
use alloc::boxed::Box;
use alloc::collections::{BTreeMap, VecDeque};
use alloc::string::String;
use alloc::vec;
use alloc::vec::Vec;
use combat::Fighter;
use combat::layout::{ARMS_LANDED, FIGHTER_ARMS};
use flight::layout::HITS_AT;
use flight::{Craft, World};
use rules::TICK_HZ;

/// How many ticks the room keeps to build snapshots on: two seconds. A screen further behind is sent everything.
pub const KEPT_TICKS: usize = 2 * TICK_HZ as usize;
/// How many ticks pass between two snapshots, which the host reads from `Room::snapshots_due`: the rules step 60
/// times a second for the browser's prediction, but a snapshot is built on one the browser holds, so 30 a second keep
/// every fighter as exact and halve the messages a room sends and each player's socket carries.
pub const SNAPSHOT_EVERY: u32 = 2;

/// What a snapshot shows of a player: their fighter, or the ship they fly.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Shown {
    Fighter(Fighter),
    Craft(Craft),
}

/// Everything a snapshot may show, by player, as it stood after one tick.
type View = BTreeMap<PlayerId, Shown>;

/// The ticks kept, oldest first, each with the world of every ship flown on a tick a snapshot went after: only such a
/// tick is one a page holds.
#[derive(Debug, Default)]
pub(crate) struct Kept(VecDeque<(u64, View, BTreeMap<PlayerId, Box<World>>)>);

/// What a snapshot carries of a ship: whole, or, built on a snapshot the page holds, only its numbers that changed
/// since, as No Shores sends a fighter. The pilot's own world crosses so, and the others' crafts.
#[derive(Clone, Debug, PartialEq)]
pub enum Sent<T> {
    Whole(T),
    Changed(Changes),
}

/// Numbers that changed: a bit set in `changed` for each (the first number's the lowest bit of the first byte), and the
/// numbers, in order.
#[derive(Clone, Debug, PartialEq)]
pub struct Changes {
    pub changed: Vec<u8>,
    pub numbers: Vec<f64>,
}

impl Changes {
    /// The numbers that changed from `was` to `is`, to the bit: a zero that turned negative is a change.
    fn since(was: &[f64], is: &[f64]) -> Self {
        let mut changed = vec![0_u8; is.len().div_ceil(8)];
        let mut numbers = Vec::new();
        for (at, (was, is)) in was.iter().zip(is).enumerate() {
            if was.to_bits() != is.to_bits() {
                changed[at / 8] |= 1 << (at % 8);
                numbers.push(*is);
            }
        }
        Self { changed, numbers }
    }

    /// Lays them over `floats`, the numbers the page held: `None` when the bits and the numbers do not fit them.
    #[must_use]
    pub fn laid_over(&self, floats: &mut [f64]) -> Option<()> {
        if self.changed.len() != floats.len().div_ceil(8) {
            return None;
        }
        let mut sent = self.numbers.iter();
        for at in 0..self.changed.len() * 8 {
            if self.changed[at / 8] & (1 << (at % 8)) != 0 {
                *floats.get_mut(at)? = *sent.next()?;
            }
        }
        sent.next().is_none().then_some(())
    }
}

/// The pilot's own world, whose hits are a step's alone, as what a fighter's arms did is: they never cross.
pub type OwnWorld = Sent<Box<World>>;

impl<T> Sent<T> {
    /// What crosses whole.
    #[must_use]
    pub fn whole(&self) -> Option<&T> {
        match self {
            Self::Whole(whole) => Some(whole),
            Self::Changed(_) => None,
        }
    }
}

impl OwnWorld {
    /// The world it makes of `base`, the one the page held, with no hits: `None` when it does not fit, or makes none.
    #[must_use]
    pub fn laid_over(&self, base: &World) -> Option<World> {
        let mut floats = base.to_floats();
        floats[HITS_AT..].fill(0.0);
        match self {
            Self::Whole(world) => floats[..HITS_AT].copy_from_slice(&world.to_floats()[..HITS_AT]),
            Self::Changed(changes) => changes.laid_over(&mut floats[..HITS_AT])?,
        }
        World::from_floats(&floats)
    }
}

impl Sent<Craft> {
    /// The craft it makes of `base`, the one the page held: `None` when it does not fit, or makes none.
    #[must_use]
    pub fn laid_over(&self, base: &Craft) -> Option<Craft> {
        let mut floats = base.to_floats();
        match self {
            Self::Whole(craft) => floats = craft.to_floats(),
            Self::Changed(changes) => changes.laid_over(&mut floats)?,
        }
        Craft::from_floats(&floats)
    }
}

/// One player's snapshot after a tick: the fighters and the ships of others that changed since the base tick (every
/// one when the base is 0), the player's own fighter always, or the world of the ship they fly; the number of
/// their own last input the room took, the players gone since the base, and everyone else's dress shown since it
/// (every dress shown when the base is 0).
#[derive(Debug, PartialEq)]
pub struct Snapshot {
    pub tick: u64,
    pub base: u64,
    pub acknowledged: u32,
    pub fighters: Vec<(PlayerId, Fighter)>,
    pub crafts: Vec<(PlayerId, Sent<Craft>)>,
    pub world: Option<OwnWorld>,
    pub gone: Vec<PlayerId>,
    pub dressed: Vec<(PlayerId, String)>,
}

/// Whether what a snapshot shows of a player changed since the base, to the bit, in what crosses: a zero that turned
/// negative is a change the browser must hear; what a fighter's arms did in a tick does not cross.
fn moved(was: &Shown, is: &Shown) -> bool {
    match (was, is) {
        (Shown::Fighter(was), Shown::Fighter(is)) => {
            let (was, is) = (was.to_floats().map(f64::to_bits), is.to_floats().map(f64::to_bits));
            was[..FIGHTER_ARMS + ARMS_LANDED] != is[..FIGHTER_ARMS + ARMS_LANDED]
        }
        (Shown::Craft(was), Shown::Craft(is)) => was.to_floats().map(f64::to_bits) != is.to_floats().map(f64::to_bits),
        _ => true,
    }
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
        let shown = |found: &crate::players::Player| match &found.ship {
            Some(world) => Shown::Craft(world.craft),
            None => Shown::Fighter(found.fighter),
        };
        self.players.iter().map(|(&player, found)| (player, shown(found))).collect()
    }

    pub(crate) fn keep_tick(&mut self) {
        let view = self.view();
        let worlds = if self.snapshots_due() {
            self.players.iter().filter_map(|(&player, found)| Some((player, found.ship.clone()?))).collect()
        } else {
            BTreeMap::new()
        };
        let kept = &mut self.kept.0;
        kept.push_back((self.clock, view, worlds));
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
        let base = self.kept.0.iter().find(|(tick, _, _)| *tick == found.holds);
        let changed = |player: &PlayerId, shown: &Shown| {
            base.is_none_or(|(_, was, _)| was.get(player).is_none_or(|was| moved(was, shown)))
        };
        let sent: Vec<_> = now.iter().filter(|&(player, shown)| *player == viewer || changed(player, shown)).collect();
        let fighters = sent.iter().filter_map(|&(&player, shown)| match shown {
            Shown::Fighter(fighter) => Some((player, *fighter)),
            Shown::Craft(_) => None,
        });
        // Their own ship crosses as `world`.
        // Another's craft crosses as what changed in it, when the page held it flying.
        let crafts = sent.iter().filter_map(|&(&player, shown)| match shown {
            Shown::Craft(craft) if player != viewer => match base.and_then(|(_, was, _)| was.get(&player)) {
                Some(Shown::Craft(was)) => {
                    Some((player, Sent::Changed(Changes::since(&was.to_floats(), &craft.to_floats()))))
                }
                _ => Some((player, Sent::Whole(*craft))),
            },
            _ => None,
        });
        let gone = base.map(|(_, was, _)| was.keys().filter(|player| !now.contains_key(player)).copied().collect());
        let since = base.map_or(0, |(tick, _, _)| *tick);
        // A dress shown at the base's tick or before it went with a snapshot the page holds.
        let dressed = self
            .players
            .iter()
            .filter(|&(&player, other)| player != viewer && other.worn.at.is_some_and(|at| since == 0 || at > since));
        Some(Snapshot {
            tick: self.clock,
            base: since,
            acknowledged: found.acknowledged,
            fighters: fighters.collect(),
            crafts: crafts.collect(),
            world: found.ship.as_ref().map(|now| match base.and_then(|(_, _, worlds)| worlds.get(&viewer)) {
                Some(was) => Sent::Changed(Changes::since(&was.to_floats()[..HITS_AT], &now.to_floats()[..HITS_AT])),
                None => OwnWorld::Whole(now.clone()),
            }),
            gone: gone.unwrap_or_default(),
            dressed: dressed.map(|(&player, other)| (player, other.worn.shown.clone())).collect(),
        })
    }
}
