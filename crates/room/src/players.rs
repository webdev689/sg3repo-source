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
/// How far behind the room's clock a player may fall for want of inputs before the room steps them as holding no
/// control.
pub const STALL_TICKS: u64 = 24;

#[derive(Debug)]
pub(crate) struct Player {
    pub(crate) probe: Probe,
    /// The room's clock when they joined, and how many of its ticks have been theirs since: each input that stepped
    /// their probe, each tick stepped for want of one, the ticks let pass as their inputs came again (`resumed`), and
    /// those left unspent when no input was left waiting.
    joined: u64,
    stepped: u64,
    /// Whether the room has stepped them for want of an input since it last took one, or has taken none yet.
    stalled: bool,
    /// The number of the last input received, and how many inputs have been taken (stepped, or let go as taken).
    pub(crate) received: u32,
    pub(crate) acknowledged: u32,
    pub(crate) waiting: VecDeque<Input>,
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
            received: 0,
            acknowledged: 0,
            waiting: VecDeque::new(),
            shown: 0,
        }
    }

    /// The player's turn in a tick: their waiting inputs step their probe in order, as many as the clock allows and
    /// `CATCH_UP` at most; with none, they are stepped holding no control once `STALL_TICKS` behind.
    pub(crate) fn step(&mut self, clock: u64) {
        let mut taken = 0;
        while taken < CATCH_UP {
            let Some(input) = self.next_input(clock) else { break };
            self.probe = rules::step(&self.probe, &input.controls);
            taken += 1;
        }
        if taken == 0 {
            self.stand_stalled(clock);
        } else if self.waiting.is_empty() {
            // Caught up: time they left unspent is not kept past the slack ahead, so it is never spent later as speed.
            self.stepped = self.stepped.max(clock.saturating_sub(self.joined));
        }
    }

    /// The next input the clock allows.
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
        Some(input)
    }

    /// A player `STALL_TICKS` behind with no input to take is stepped a tick holding no control, so nothing they were
    /// doing outlasts its time, and time away is never banked to spend as speed.
    fn stand_stalled(&mut self, clock: u64) {
        if self.stepped + STALL_TICKS >= clock.saturating_sub(self.joined) {
            return;
        }
        self.stepped += 1;
        self.stalled = true;
        self.probe = rules::step(&self.probe, &Controls::default());
    }
}

/// The ticks counted as a player's once their inputs come again after the room stepped them for want of one, or come
/// first: as many as leave no more of the clock's `ticks` unspent than their inputs `waiting` and the slack need, and
/// never more than twice the slack: room for the most a page plays at once after a stall, `STALL_TICKS` less the
/// slack, and no more. A player whose screen fell behind once (a slow frame, a load) is then not stepped without
/// control again at each late input after, which their prediction never foresees; time is only ever taken from them
/// this way, never banked.
fn resumed(stepped: u64, ticks: u64, waiting: usize) -> u64 {
    let catching_up = (waiting as u64).min(SLACK_TICKS);
    stepped.max(ticks.saturating_sub(catching_up + SLACK_TICKS))
}
