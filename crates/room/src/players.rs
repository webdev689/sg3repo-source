//! A room's players, and the turn each of their inputs is taken in: in order, one a tick, never faster than the
//! room's clock, whatever a browser sends or however its line stalls.

use crate::dresses::Worn;
use crate::inputs::{Held, Input};
use alloc::boxed::Box;
use alloc::collections::VecDeque;
use combat::Fighter;
use flight::World;
use rules::TICK_HZ;
use walker::course::{COURSE, START};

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
/// How long inputs may stand waiting past the slack, two seconds, before the oldest past it are let go as taken: a page
/// whose clock runs fast, or whose inputs a host's stall left standing, then lags the room no more than this for good.
pub const STANDING_TICKS: u64 = 2 * TICK_HZ as u64;

#[derive(Debug)]
pub(crate) struct Player {
    pub(crate) fighter: Fighter,
    /// Their ship among their own practice drones, while they fly one: their inputs step it, and their fighter stands
    /// as it was.
    pub(crate) ship: Option<Box<World>>,
    /// The room's clock when they joined, and how many of its ticks have been theirs since: each input that stepped
    /// their fighter, each tick stepped for want of one, the ticks let pass as their inputs came again (`resumed`), and
    /// those left unspent when no input was left waiting.
    joined: u64,
    stepped: u64,
    /// Whether the room has stepped them for want of an input since it last took one, or has taken none yet.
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
    /// The tick of the newest snapshot their page said it holds, no later than the clock: the base theirs are built on.
    pub(crate) holds: u64,
    /// What they wear, as others are shown it.
    pub(crate) worn: Worn,
}

impl Player {
    /// A player at the course's start, or in a ship parked short of their drones when they `fly`.
    pub(crate) fn new(clock: u64, fly: bool) -> Self {
        Player {
            fighter: Fighter::standing(START),
            ship: fly.then(|| Box::new(flight::start())),
            joined: clock,
            stepped: 0,
            stalled: true,
            standing: 0,
            let_go: 0,
            received: 0,
            acknowledged: 0,
            waiting: VecDeque::new(),
            holds: 0,
            worn: Worn::default(),
        }
    }

    /// The player's turn in a tick: their waiting inputs step their fighter in order, as many as the clock allows and
    /// `CATCH_UP` at most; with none, they are stepped holding no control once `STALL_TICKS` behind.
    pub(crate) fn step(&mut self, clock: u64) {
        let mut taken = 0;
        while taken < CATCH_UP {
            let Some(input) = self.next_input(clock) else { break };
            self.stepped(&input.controls);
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

    /// A player `STALL_TICKS` behind with no input to take is stepped a tick holding no control, so nothing they were
    /// doing outlasts its time, and time away is never banked to spend as speed.
    fn stand_stalled(&mut self, ticks: u64) {
        if self.stepped + STALL_TICKS >= ticks {
            return;
        }
        self.stepped += 1;
        self.stalled = true;
        let nothing = if self.ship.is_some() { Held::Fly(flight::Controls::default()) } else { Held::default() };
        self.stepped(&nothing);
    }

    /// Steps what they ride one tick under `controls`, as their page predicts it: the fighter on the course, where
    /// combat keeps a body whose next numbers would not be finite, or the ship, kept as it was were the next world's
    /// not all finite, as the controls come from a player's machine. Controls for what they do not ride never come
    /// here: `Room::input` refuses them.
    fn stepped(&mut self, controls: &Held) {
        match (controls, &mut self.ship) {
            (Held::Walk(controls), None) => {
                self.fighter = combat::step(&self.fighter, controls, &COURSE);
                // Here the room will ask who a blow that landed or a shot that left (`self.fighter.arms.did`) reaches,
                // and what it does to them, once the owner says what they can hit. Until then they reach no one.
            }
            (Held::Fly(controls), Some(world)) => {
                // The flight judges the bolts, missiles and beam on the player's own drones, the only ones they can hit
                // until the owner says what else can be.
                let next = flight::step(world, controls);
                if next.is_finite() {
                    **world = next;
                }
            }
            _ => {}
        }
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
