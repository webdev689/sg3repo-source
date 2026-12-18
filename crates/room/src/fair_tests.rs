//! What keeps a room fair whatever a browser sends or however its line stalls: no input taken faster than the clock,
//! no burst refused, no time away banked and spent as speed, and a run that waits for its page's inputs, so a screen
//! that fell behind, or a page that stopped, is never stepped otherwise than its page stepped its own.

use super::*;
use crate::players::{CATCH_UP, SLACK_TICKS, STALL_TICKS, STANDING_TICKS, WAITING_LIMIT};
use crate::room_tests::{Page, alone};

/// One player in a room, sending inputs holding nothing, numbered in order as their page plays them, and their page's
/// run's fingerprint after each (from its start).
struct Sender {
    room: Room,
    player: PlayerId,
    page: Page,
    prints: Vec<u64>,
}

impl Sender {
    fn new() -> Self {
        let (room, player, page) = alone(None);
        let prints = vec![page.run.fingerprint()];
        Sender { room, player, page, prints }
    }

    /// Sends `inputs` new inputs, then ticks: how many the room took in that tick.
    fn tick(&mut self, inputs: u32) -> u32 {
        self.send(inputs);
        let before = self.acknowledged();
        self.room.tick();
        self.acknowledged() - before
    }

    /// Sends `inputs` new inputs.
    fn send(&mut self, inputs: u32) {
        for _ in 0..inputs {
            let input = self.page.next();
            self.prints.push(input.fingerprint);
            self.room.input(self.player, input).unwrap();
        }
    }

    /// Ticks `ticks` times, sending `inputs` each time.
    fn play(&mut self, ticks: u64, inputs: u32) {
        for _ in 0..ticks {
            self.tick(inputs);
        }
    }

    fn acknowledged(&self) -> u32 {
        self.room.players[&self.player].acknowledged
    }

    fn waiting(&self) -> usize {
        self.room.players[&self.player].waiting.len()
    }

    /// How many inputs their run was stepped by: as the inputs all hold nothing, as many as stepped the page's to the
    /// same fingerprint.
    fn steps(&self) -> usize {
        let print = self.room.players[&self.player].run.fingerprint();
        self.prints.iter().position(|each| *each == print).expect("a run stepped by inputs holding nothing")
    }
}

#[test]
fn no_player_moves_faster_than_the_rooms_clock_and_one_catching_up_takes_a_few_inputs_a_tick() {
    let mut sender = Sender::new();
    sender.send(20);
    let mut taken = Vec::new();
    for _ in 0..14 {
        sender.room.tick();
        taken.push(u64::from(sender.acknowledged()));
    }
    assert_eq!(taken[0], CATCH_UP as u64, "a few at once");
    assert_eq!(taken[3], 4 + SLACK_TICKS, "never more than the clock and its slack");
    assert_eq!(taken[13], 20, "one a tick from then on");
    assert!(!sender.room.disagreed(sender.player));
}

#[test]
fn past_the_waiting_limit_the_oldest_input_is_let_go_as_taken_and_the_order_holds() {
    let mut sender = Sender::new();
    let limit = u32::try_from(WAITING_LIMIT).unwrap();
    for _ in 0..limit + 5 {
        let input = sender.page.next();
        assert_eq!(sender.room.input(sender.player, input), Ok(()), "a burst is never refused");
    }
    assert_eq!(sender.acknowledged(), 5, "the five oldest let go, counted as taken");
    let waiting = &sender.room.players[&sender.player].waiting;
    assert_eq!(waiting.front().map(|input| input.sequence), Some(6));
    let next = Input { sequence: limit + 7, ..Input::default() };
    assert_eq!(
        sender.room.input(sender.player, next),
        Err(Refused::OutOfOrder { expected: limit + 6, got: limit + 7 })
    );
}

#[test]
fn time_spent_away_is_not_banked_and_spent_as_speed() {
    let mut sender = Sender::new();
    sender.play(600, 0);
    // Back after ten seconds away, sending twice as fast as the clock for two seconds.
    sender.play(120, 2);
    let steps = sender.steps();
    let most = 120 + 2 * usize::try_from(SLACK_TICKS).unwrap() + 1;
    assert!((120..=most).contains(&steps), "about one input a tick, not two: {steps} in 120 ticks");
}

/// How many inputs a room takes in each of the 20 ticks after a dash (8 new inputs a tick for 4 ticks, as a cheat
/// sends), from a player who sent nothing for `silent` ticks, then played one input a tick for ten seconds.
fn dash_after(silent: u64) -> Vec<u32> {
    let mut sender = Sender::new();
    sender.play(120, 1);
    sender.play(silent, 0);
    sender.play(600, 1);
    (0..20).map(|tick| sender.tick(if tick < 4 { 8 } else { 1 })).collect()
}

#[test]
fn time_left_unspent_while_no_inputs_came_is_not_kept_to_spend_as_speed_later() {
    for silent in [12, 18, STALL_TICKS, 600] {
        assert_eq!(dash_after(silent), dash_after(0), "as one who never stopped, after {silent} ticks away");
    }
}

#[test]
fn after_a_stall_the_inputs_a_page_made_meanwhile_are_taken_as_it_catches_up_and_no_more() {
    // A second's stall, a burst, then `then` inputs a tick: what each tick took, and what was left waiting.
    let burst_after_a_stall = |burst: u32, then: u32| {
        let mut sender = Sender::new();
        sender.play(120, 1);
        sender.play(60, 0);
        let first = sender.tick(burst);
        let mut taken = vec![first];
        taken.extend((0..30).map(|_| sender.tick(then)));
        (taken, sender.waiting(), sender.room.disagreed(sender.player))
    };
    let ahead_of_one_a_tick = |taken: &[u32]| taken.iter().map(|each| each.saturating_sub(1)).sum::<u32>();
    // The most a page plays in one frame after a stall, the stall's ticks less the slack, then one a tick: all of it
    // caught up, a few a tick, until none is left waiting, and the run stepped by each as the page's was.
    let most = u32::try_from(STALL_TICKS - SLACK_TICKS).unwrap();
    let (taken, left, disagreed) = burst_after_a_stall(most, 1);
    assert_eq!((ahead_of_one_a_tick(&taken), left, disagreed), (most - 1, 0, false), "{taken:?}");
    assert!(taken.iter().all(|each| *each <= CATCH_UP as u32));
    // A longer one, held back to send at once, is taken no faster.
    let (taken, ..) = burst_after_a_stall(30, 0);
    let ahead = ahead_of_one_a_tick(&taken);
    assert!(u64::from(ahead) <= 3 * SLACK_TICKS, "{ahead} inputs taken beyond one a tick: {taken:?}");
}

#[test]
fn a_run_whose_inputs_stop_waits_for_them_and_the_stall_s_ticks_are_spent_not_banked() {
    let mut sender = Sender::new();
    sender.play(60, 1);
    let stopped = sender.room.players[&sender.player].run.fingerprint();
    sender.play(STALL_TICKS + 600, 0);
    assert_eq!(sender.room.players[&sender.player].run.fingerprint(), stopped, "never stepped without its page");
    // Back with the most its page plays in one frame after a stall: taken as one who stalled, never as banked time.
    let first = sender.tick(u32::try_from(STALL_TICKS - SLACK_TICKS).unwrap());
    let taken: u32 = first + (0..30).map(|_| sender.tick(1)).sum::<u32>();
    assert!(first <= CATCH_UP as u32 && u64::from(taken) <= 31 + 3 * SLACK_TICKS, "{first}, {taken}");
    assert!(!sender.room.disagreed(sender.player), "and each taken as the page took it");
}

#[test]
fn a_screen_that_fell_behind_once_is_stepped_by_each_late_input_as_its_page_was() {
    // A second's load before the first input, then one a tick, every seventh a tick late and the next with it.
    let mut sender = Sender::new();
    sender.play(60, 0);
    for tick in 0..600 {
        let due = match tick % 7 {
            6 => 0,
            0 if tick > 0 => 2,
            _ => 1,
        };
        sender.tick(due);
        let taken = sender.acknowledged() as usize;
        assert_eq!(sender.steps(), taken, "after input {taken}, as the page stepped it");
    }
    assert!(!sender.room.disagreed(sender.player));
}

/// The most ticks the room's host runs in one late timer's fire.
const CATCH_UP_MOST: u64 = 6;

/// A stall of the room's host after ten seconds of play: the page goes on making an input a tick while the host runs
/// none. `early` of them reach the host before its late timer, which runs `CATCH_UP_MOST` ticks and lets the rest of
/// the time go, as it tells the room; the rest come after it. The player once all of them have come.
fn after_a_host_stall(lost: u64, early: u32) -> Sender {
    let mut sender = Sender::new();
    sender.play(600, 1);
    let made = u32::try_from(lost + CATCH_UP_MOST).unwrap();
    let early = early.min(made);
    sender.send(early);
    sender.room.let_go(lost);
    sender.play(CATCH_UP_MOST, 0);
    sender.send(made - early);
    sender
}

/// The host's stalls tried: the ticks let go, and how many of the stall's inputs reach the host before its late timer
/// (none, the one due just before it, or all).
fn host_stalls() -> impl Iterator<Item = (u64, u32)> {
    [10, 24, 30, 60].into_iter().flat_map(|lost| [0, 1, u32::MAX].map(|early| (lost, early)))
}

#[test]
fn inputs_made_while_the_host_let_ticks_go_are_caught_up_and_none_stand_waiting() {
    for (lost, early) in host_stalls() {
        let mut sender = after_a_host_stall(lost, early);
        let waiting: Vec<_> = (0..5)
            .map(|_| {
                sender.play(60, 1);
                sender.waiting()
            })
            .collect();
        assert!(waiting.iter().all(|each| *each <= 1), "{lost} let go, {early} before the timer: {waiting:?}");
    }
}

#[test]
fn inputs_made_while_the_host_let_ticks_go_are_each_stepped_and_none_let_go_unstepped() {
    for (lost, early) in host_stalls() {
        let mut sender = after_a_host_stall(lost, early);
        sender.play(60, 1);
        assert_eq!(sender.steps(), sender.acknowledged() as usize, "{lost} let go, {early} before the timer");
        assert!(!sender.room.disagreed(sender.player));
    }
}

#[test]
fn ticks_let_go_move_the_clock_on_and_step_no_one() {
    let mut sender = Sender::new();
    sender.play(10, 1);
    sender.room.let_go(50);
    assert_eq!(sender.room.clock(), 60);
    assert_eq!(sender.steps(), 10);
}

#[test]
fn inputs_left_standing_by_host_stalls_the_room_was_never_told_of_are_let_go_down_to_the_slack() {
    // Three stalls of 15 ticks the host lost without letting the time go, each after ten seconds of play.
    let mut sender = Sender::new();
    for _ in 0..3 {
        sender.play(600, 1);
        sender.send(15 + 6);
        sender.play(6, 0);
    }
    sender.play(600, 1);
    assert!(sender.waiting() <= SLACK_TICKS as usize, "{} inputs stand waiting", sender.waiting());
}

#[test]
fn inputs_stand_waiting_past_the_slack_two_seconds_before_the_oldest_are_let_go_as_taken() {
    let mut sender = Sender::new();
    sender.play(600, 1);
    sender.send(20);
    let standing = (1..=10 * STANDING_TICKS).find(|_| {
        sender.tick(1);
        sender.waiting() <= SLACK_TICKS as usize
    });
    assert_eq!(standing, Some(STANDING_TICKS));
    assert_eq!(sender.waiting(), SLACK_TICKS as usize, "down to the slack");
    let steps = sender.steps() as u64;
    assert!(steps <= sender.room.clock() + SLACK_TICKS, "none let go stepped the run: {steps} steps");
}

#[test]
fn a_page_whose_clock_runs_fast_falls_behind_by_no_more_than_two_seconds_of_its_gain() {
    // One input more than the clock's each second, for twenty seconds.
    let mut sender = Sender::new();
    let most = (0..20 * 60)
        .map(|tick| {
            sender.tick(if tick % 60 == 0 { 2 } else { 1 });
            sender.waiting()
        })
        .max();
    assert_eq!(most, Some(SLACK_TICKS as usize + 2), "the slack, and two seconds of one input more a second");
}
