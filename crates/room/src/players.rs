//! A room's players, each with their run, and the turn each of their inputs is taken in: in order, one a tick, never
//! faster than the room's clock, whatever a browser sends or however its line stalls.

use crate::answers::Stepped;
use crate::inputs::Input;
use alloc::collections::VecDeque;
use alloc::string::String;
use mission::json::{Value, parse};
use mission::profile::normalize;
use mission::{Event, Options, Run};
use rules::TICK_HZ;

/// How many ticks of inputs a player may run ahead of the room's clock, to ride out a network's jitter
/// (`SLACK_TICKS` in the page's pace, which holds a page back by it).
pub const SLACK_TICKS: u64 = 6;
/// How many inputs a player may have waiting, two seconds of them; past that, the oldest is let go as though taken, so
/// a flood or a burst after a stall never refuses one and never breaks the order. Two seconds, as an input let go
/// parts the run from its page's: a host's stall that long still leaves each input its page made to step it.
pub const WAITING_LIMIT: usize = 2 * TICK_HZ as usize;
/// How many of a player's inputs one tick may take: one is due, the rest catch up after a stall, no faster than this.
pub const CATCH_UP: usize = 3;
/// How far behind the room's clock a player may fall for want of inputs before the room spends a tick of theirs a
/// tick, unstepped: two seconds, as long as their inputs may wait, so a network that holds a page's inputs back
/// that long lets them all through after, rather than parting the runs; that much time away may be spent as speed
/// once, in a run that is the player's alone.
pub const STALL_TICKS: u64 = 2 * TICK_HZ as u64;
/// How long inputs may stand waiting past the slack, two seconds, before the oldest past it are let go as taken: a page
/// whose clock runs fast, or whose inputs a host's stall left standing, then lags the room no more than this for good.
pub const STANDING_TICKS: u64 = 2 * TICK_HZ as u64;

#[derive(Debug)]
pub(crate) struct Player {
    /// Their run, and what it was made from: the file it resumes, its JSON as the host handed it in when it is JSON,
    /// and its seed.
    pub(crate) run: Run,
    pub(crate) saved: Option<String>,
    pub(crate) seed: u32,
    /// The newest input that stepped their run, and its fingerprint after it.
    pub(crate) last: Stepped,
    /// Whether their run came out after an input otherwise than their page's did.
    pub(crate) disagreed: bool,
    /// The newest file their run saved that the host has not taken yet.
    pub(crate) kept: Option<String>,
    /// The room's clock when they joined, and how many of its ticks have been theirs since: each input that stepped
    /// their run, each tick spent for want of one, the ticks let pass as their inputs came again (`resumed`), and
    /// those left unspent when no input was left waiting.
    joined: u64,
    stepped: u64,
    /// Whether the room has spent a tick of theirs for want of an input since it last took one, or has taken none yet.
    stalled: bool,
    /// How many ticks in a row inputs have stood waiting past the slack.
    standing: u64,
    /// The ticks the host let go since their last input came. The inputs their page made in them come once the host
    /// is free again, often after its late timer has run ticks, so until one comes these ticks count toward no stall
    /// and are not taken as spent.
    pub(crate) let_go: u64,
    /// The number of the last input received, and how many inputs have been taken (stepped, or let go as taken).
    pub(crate) received: u32,
    pub(crate) acknowledged: u32,
    pub(crate) waiting: VecDeque<Input>,
}

impl Player {
    /// A player at the title of a run made from `saved`, `options` and `seed`, as their page makes its own.
    pub(crate) fn new(clock: u64, saved: Option<&str>, options: Options, seed: u32) -> Self {
        let file = saved.and_then(parse);
        let run = Run::at_title(file.as_ref().and_then(normalize), options, seed);
        Player {
            last: Stepped { sequence: 0, fingerprint: run.fingerprint() },
            run,
            saved: file.and(saved).map(String::from),
            seed,
            disagreed: false,
            kept: None,
            joined: clock,
            stepped: 0,
            stalled: true,
            standing: 0,
            let_go: 0,
            received: 0,
            acknowledged: 0,
            waiting: VecDeque::new(),
        }
    }

    /// The player's turn in a tick: their waiting inputs step their run in order, as many as the clock allows and
    /// `CATCH_UP` at most; with none, a tick of theirs is spent once they are `STALL_TICKS` behind.
    pub(crate) fn step(&mut self, clock: u64) {
        let mut taken = 0;
        while taken < CATCH_UP {
            let Some(input) = self.next_input(clock) else { break };
            self.stepped(&input);
            taken += 1;
        }
        let judged = clock.saturating_sub(self.joined).saturating_sub(self.let_go);
        if taken == 0 {
            self.stand_stalled(judged);
        } else if self.waiting.is_empty() {
            // Caught up: time they left unspent is not kept past the slack ahead, so it is never spent later as speed.
            self.stepped = self.stepped.max(judged);
        }
        self.let_go_standing();
    }

    /// Inputs that have stood waiting past the slack for `STANDING_TICKS` are let go as taken, the oldest first, down
    /// to the slack.
    fn let_go_standing(&mut self) {
        let past = self.waiting.len().saturating_sub(SLACK_TICKS as usize);
        self.standing = if past == 0 { 0 } else { self.standing + 1 };
        if self.standing < STANDING_TICKS {
            return;
        }
        self.waiting.drain(..past);
        self.acknowledged = self.acknowledged.wrapping_add(past as u32);
        self.standing = 0;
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

    /// A player `STALL_TICKS` behind with no input to take has a tick of theirs spent, so time away is never banked to
    /// spend as speed. Their run is not stepped: it waits for their page's next input, as the reference's loop waits
    /// for its next frame, since a step their page never made would part the two runs.
    fn stand_stalled(&mut self, ticks: u64) {
        if self.stepped + STALL_TICKS >= ticks {
            return;
        }
        self.stepped += 1;
        self.stalled = true;
    }

    /// Steps their run one tick with `input`, as their page stepped its own: the file it saves last is kept for the
    /// host, and its fingerprint after is held against the page's.
    fn stepped(&mut self, input: &Input) {
        self.run.tick(&input.tick);
        for event in self.run.drain() {
            if let Event::Save { profile } = event
                && !practice(&profile)
            {
                self.kept = Some(profile);
            }
        }
        let fingerprint = self.run.fingerprint();
        self.disagreed |= fingerprint != input.fingerprint;
        self.last = Stepped { sequence: input.sequence, fingerprint };
    }
}

/// Whether a saved file is practice, which the reference's shell never keeps.
fn practice(profile: &str) -> bool {
    parse(profile).is_some_and(|file| file.get("practice") == Some(&Value::Bool(true)))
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
