//! A room's players, and the turn each of their inputs is taken in: in order, one a tick, never faster than the
//! room's clock, whatever a browser sends or however its line stalls.

use crate::inputs::Input;
use alloc::collections::VecDeque;
use rules::{Controls, Probe};

/// How many ticks of inputs a player may run ahead of the room's clock, to ride out a network's jitter.
pub const SLACK_TICKS: u64 = 6;
/// How many inputs a player may have waiting; past that, the oldest is let go as though taken, so a flood or a burst
/// after a stall never refuses one and never breaks the order.
pub const WAITING_LIMIT: usize = 30;
/// How many of a player's inputs one tick may take: one is due, the rest catch up after a stall, no faster than this.
pub const CATCH_UP: usize = 3;
/// How far the tick a player says their screen showed may move on from one input to the next.
pub const SEEN_STEP: u64 = 4;
/// How far behind the room's clock a player's view may be taken, and how long a player may send nothing before the
/// room steps them as holding no control.
pub const VIEW_LAG: u64 = 24;

#[derive(Debug)]
pub(crate) struct Player {
    pub(crate) probe: Probe,
    /// The room's clock when they joined, and how many of its ticks have been theirs since: each input that stepped
    /// their probe, each tick stepped for want of one, and the ticks let pass as their inputs came again (`resumed`).
    joined: u64,
    stepped: u64,
    /// Whether the room has stepped them for want of an input since it last took one, or has taken none yet.
    stalled: bool,
    pub(crate) held: bool,
    /// The number of the last input received, and how many inputs have been taken (stepped, or let go as taken).
    pub(crate) received: u32,
    pub(crate) acknowledged: u32,
    pub(crate) waiting: VecDeque<Input>,
    /// The tick the last taken input was seeing, held to what a view may claim: the tick a system that judges what a
    /// player did sees it from.
    pub(crate) seen: u64,
    /// The latest tick their screen said it showed, no later than the clock: the snapshot their browser surely holds.
    pub(crate) shown: u64,
}

impl Player {
    pub(crate) fn new(clock: u64) -> Self {
        Player {
            probe: Probe::default(),
            joined: clock,
            stepped: 0,
            stalled: true,
            held: false,
            received: 0,
            acknowledged: 0,
            waiting: VecDeque::new(),
            seen: clock,
            shown: 0,
        }
    }

    /// The player's turn in a tick: their waiting inputs step their probe in order, as many as the clock allows and
    /// `CATCH_UP` at most; with none, they are stepped holding no control once a view's lag behind.
    pub(crate) fn step(&mut self, clock: u64) {
        let mut taken = 0;
        while taken < CATCH_UP {
            let Some(input) = self.next_input(clock) else { break };
            self.probe = rules::step(&self.probe, &input.controls);
            taken += 1;
        }
        if taken == 0 {
            self.stand_stalled(clock);
        }
    }

    /// The next input the clock allows, with its seen tick held to what a view may claim: never past the clock, never
    /// behind the last nor more than `SEEN_STEP` past it, never further back than `VIEW_LAG`.
    fn next_input(&mut self, clock: u64) -> Option<Input> {
        let ticks = clock.saturating_sub(self.joined);
        if self.stepped >= ticks + SLACK_TICKS {
            return None;
        }
        let input = self.waiting.pop_front()?;
        self.stepped += 1;
        if core::mem::take(&mut self.stalled) {
            self.stepped = resumed(self.stepped, ticks, self.waiting.len());
        }
        self.acknowledged = self.acknowledged.wrapping_add(1);
        let most = self.seen.saturating_add(SEEN_STEP);
        self.seen = input.seen.min(clock).min(most).max(self.seen).max(clock.saturating_sub(VIEW_LAG));
        Some(input)
    }

    /// A player a view's lag behind with no input to take is stepped a tick holding no control, so nothing they were
    /// doing outlasts its time, and time away is never banked to spend as speed.
    fn stand_stalled(&mut self, clock: u64) {
        if self.stepped + VIEW_LAG >= clock.saturating_sub(self.joined) {
            return;
        }
        self.stepped += 1;
        self.stalled = true;
        self.probe = rules::step(&self.probe, &Controls::default());
    }
}

/// The ticks counted as a player's once their inputs come again after the room stepped them for want of one, or come
/// first: as many as leave no more of the clock's `ticks` unspent than their inputs `waiting` and the slack need. A
/// player whose screen fell behind once (a slow frame, a load) is then not stepped without control again at each late
/// input after, which their prediction never foresees; time is only ever taken from them this way, never banked.
fn resumed(stepped: u64, ticks: u64, waiting: usize) -> u64 {
    stepped.max(ticks.saturating_sub(waiting as u64 + SLACK_TICKS))
}
