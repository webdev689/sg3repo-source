//! What keeps a room fair whatever a browser sends or however its line stalls: no input taken faster than the clock,
//! no burst refused, no time away banked and spent as speed, no body frozen mid-move by inputs that stop, and a screen
//! once behind not stepped without control at each late input after.

use super::*;
use crate::players::{CATCH_UP, SLACK_TICKS, STALL_TICKS, STANDING_TICKS, WAITING_LIMIT};
use combat::Controls;
use core::f64::consts::PI;
use walker::course::{COURSE, START};
use walker::{Body, Mode, step};

/// Walking south from the start, away from the course, so every push leaves the body somewhere new.
const WALK: walker::Controls =
    walker::Controls { forward: 1.0, sideways: 0.0, yaw: PI, run: false, crouch: false, jump: false };
const PUSH: Controls = Controls::walking(WALK);

fn pushing(sequence: u32, seen: u64) -> Input {
    Input { sequence, seen, controls: PUSH.into() }
}

/// How many pushes from the start the body stands at: the inputs the room stepped it by.
fn pushes_to(body: &Body) -> usize {
    let mut foreseen = START;
    for pushes in 0..10_000 {
        if foreseen == *body {
            return pushes;
        }
        foreseen = step(&foreseen, &WALK, &COURSE);
    }
    panic!("not a body pushed from the start: {body:?}");
}

fn body(room: &Room, player: PlayerId) -> Body {
    room.players[&player].fighter.body
}

#[test]
fn no_player_moves_faster_than_the_rooms_clock_and_one_catching_up_takes_a_few_inputs_a_tick() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    for sequence in 1..=20 {
        room.input(player, pushing(sequence, 0)).unwrap();
    }
    let mut taken = Vec::new();
    for _ in 0..14 {
        room.tick();
        taken.push(u64::from(room.players[&player].acknowledged));
    }
    assert_eq!(taken[0], CATCH_UP as u64, "a few at once");
    assert_eq!(taken[3], 4 + SLACK_TICKS, "never more than the clock and its slack");
    assert_eq!(taken[13], 20, "one a tick from then on");
}

#[test]
fn past_the_waiting_limit_the_oldest_input_is_let_go_as_taken_and_the_order_holds() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    let limit = u32::try_from(WAITING_LIMIT).unwrap();
    for sequence in 1..=limit + 5 {
        assert_eq!(room.input(player, pushing(sequence, 0)), Ok(()), "a burst is never refused");
    }
    assert_eq!(room.players[&player].acknowledged, 5, "the five oldest let go, counted as taken");
    assert_eq!(room.players[&player].waiting.front().map(|input| input.sequence), Some(6));
    let next = limit + 7;
    assert_eq!(room.input(player, pushing(next, 0)), Err(Refused::OutOfOrder { expected: limit + 6, got: next }));
}

#[test]
fn time_spent_away_is_not_banked_and_spent_as_speed() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    for _ in 0..600 {
        room.tick();
    }
    // Back after ten seconds away, sending twice as fast as the clock for two seconds.
    let mut sequence = 0;
    for _ in 0..120 {
        for _ in 0..2 {
            sequence += 1;
            room.input(player, pushing(sequence, room.clock())).unwrap();
        }
        room.tick();
    }
    let pushes = pushes_to(&body(&room, player));
    let most = 120 + 2 * usize::try_from(SLACK_TICKS).unwrap() + 1;
    assert!((120..=most).contains(&pushes), "about one input a tick, not two: {pushes} in 120 ticks");
}

/// One player in a room, sending pushes numbered in order.
struct Sender {
    room: Room,
    player: PlayerId,
    sent: u32,
}

impl Sender {
    fn new() -> Self {
        let mut room = Room::default();
        let player = room.join().unwrap();
        Sender { room, player, sent: 0 }
    }

    /// Sends `inputs` new inputs, then ticks: how many the room took in that tick.
    fn tick(&mut self, inputs: u32) -> u32 {
        self.send(inputs);
        let before = self.room.players[&self.player].acknowledged;
        self.room.tick();
        self.room.players[&self.player].acknowledged - before
    }

    /// Sends `inputs` new inputs.
    fn send(&mut self, inputs: u32) {
        for _ in 0..inputs {
            self.sent += 1;
            self.room.input(self.player, pushing(self.sent, self.room.clock())).unwrap();
        }
    }

    /// Ticks `ticks` times, sending `inputs` each time.
    fn play(&mut self, ticks: u64, inputs: u32) {
        for _ in 0..ticks {
            self.tick(inputs);
        }
    }
}

/// How many inputs a room takes in each of the 20 ticks after a dash (8 new inputs a tick for 4 ticks, as a cheat
/// sends), from a player who sent nothing for `silent` ticks, too few to be stepped without control, then played one
/// input a tick for ten seconds.
fn dash_after(silent: u64) -> Vec<u32> {
    let mut sender = Sender::new();
    sender.play(120, 1);
    sender.play(silent, 0);
    sender.play(600, 1);
    (0..20).map(|tick| sender.tick(if tick < 4 { 8 } else { 1 })).collect()
}

#[test]
fn time_left_unspent_while_no_inputs_came_is_not_kept_to_spend_as_speed_later() {
    for silent in [12, 18, STALL_TICKS] {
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
        (taken, sender.room.players[&sender.player].waiting.len())
    };
    let ahead_of_one_a_tick = |taken: &[u32]| taken.iter().map(|each| each.saturating_sub(1)).sum::<u32>();
    // The most a page plays in one frame after a stall, the stall's ticks less the slack, then one a tick: all of it
    // caught up, a few a tick, until none is left waiting.
    let most = u32::try_from(STALL_TICKS - SLACK_TICKS).unwrap();
    let (taken, left) = burst_after_a_stall(most, 1);
    assert_eq!((ahead_of_one_a_tick(&taken), left), (most - 1, 0), "{taken:?}");
    assert!(taken.iter().all(|each| *each <= CATCH_UP as u32));
    // A longer one, held back to send at once, is taken no faster.
    let (taken, _) = burst_after_a_stall(30, 0);
    let ahead = ahead_of_one_a_tick(&taken);
    assert!(u64::from(ahead) <= 3 * SLACK_TICKS, "{ahead} inputs taken beyond one a tick: {taken:?}");
}

#[test]
fn a_player_whose_inputs_stop_is_stepped_holding_no_control_once_a_stall_behind() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    for sequence in 1..=60 {
        let leap = Controls::walking(walker::Controls { jump: sequence == 60, ..WALK });
        room.input(player, Input { sequence, seen: room.clock(), controls: leap.into() }).unwrap();
        room.tick();
    }
    let stopped_sending = body(&room, player);
    assert_eq!(stopped_sending.mode, Mode::Air, "the last input leapt");
    for _ in 0..STALL_TICKS {
        room.tick();
    }
    assert_eq!(body(&room, player), stopped_sending, "a stall's ticks to send again");
    for _ in 0..600 {
        room.tick();
    }
    let landed = body(&room, player);
    assert!(landed.y > stopped_sending.y, "it flies on, never frozen mid-leap");
    assert_eq!((landed.mode, landed.z, landed.vy), (Mode::Ground, 0.0, 0.0), "and lands, and stands");
}

#[test]
fn a_screen_that_fell_behind_once_is_not_stepped_without_control_again_at_each_late_input_after() {
    let mut foreseen = vec![START];
    for _ in 0..600 {
        foreseen.push(step(foreseen.last().unwrap(), &WALK, &COURSE));
    }
    // A second's load before the first input, then one a tick, every seventh a tick late and the next with it.
    let mut room = Room::default();
    let player = room.join().unwrap();
    for _ in 0..60 {
        room.tick();
    }
    let mut sequence = 0;
    for tick in 0..600 {
        let due = match tick % 7 {
            6 => 0,
            0 if tick > 0 => 2,
            _ => 1,
        };
        for _ in 0..due {
            sequence += 1;
            room.input(player, pushing(sequence, room.clock())).unwrap();
        }
        room.tick();
        let found = &room.players[&player];
        let taken = found.acknowledged as usize;
        assert_eq!(found.fighter.body, foreseen[taken], "after input {taken}, as the page foresaw it");
    }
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
                waiting(&sender)
            })
            .collect();
        assert!(waiting.iter().all(|each| *each <= 1), "{lost} let go, {early} before the timer: {waiting:?}");
    }
}

#[test]
fn ticks_let_go_count_toward_no_stall_so_no_one_is_stepped_without_control_for_them() {
    for (lost, early) in host_stalls() {
        let mut sender = after_a_host_stall(lost, early);
        sender.play(60, 1);
        // Only a body every step of which was a push is found.
        let pushes = pushes_to(&body(&sender.room, sender.player));
        assert!(pushes > 600, "{lost} let go, {early} before the timer");
    }
}

#[test]
fn a_player_whose_inputs_stop_after_a_host_stall_is_stepped_without_control_once_a_stall_behind() {
    let mut sender = after_a_host_stall(60, 0);
    sender.play(60, 1);
    let stopped_sending = body(&sender.room, sender.player);
    sender.play(STALL_TICKS, 0);
    assert_eq!(body(&sender.room, sender.player), stopped_sending, "a stall's ticks to send again");
    sender.play(1, 0);
    assert_ne!(body(&sender.room, sender.player), stopped_sending, "then stepped holding no control");
}

#[test]
fn ticks_let_go_move_the_clock_on_and_step_no_one() {
    let mut sender = Sender::new();
    sender.play(10, 1);
    let walked = body(&sender.room, sender.player);
    sender.room.let_go(50);
    assert_eq!(sender.room.clock(), 60);
    assert_eq!(body(&sender.room, sender.player), walked);
}

fn waiting(sender: &Sender) -> usize {
    sender.room.players[&sender.player].waiting.len()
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
    assert!(waiting(&sender) <= SLACK_TICKS as usize, "{} inputs stand waiting", waiting(&sender));
}

#[test]
fn inputs_stand_waiting_past_the_slack_two_seconds_before_the_oldest_are_let_go_as_taken() {
    let mut sender = Sender::new();
    sender.play(600, 1);
    sender.send(20);
    let standing = (1..=10 * STANDING_TICKS).find(|_| {
        sender.tick(1);
        waiting(&sender) <= SLACK_TICKS as usize
    });
    assert_eq!(standing, Some(STANDING_TICKS));
    assert_eq!(waiting(&sender), SLACK_TICKS as usize, "down to the slack");
    let pushes = pushes_to(&body(&sender.room, sender.player)) as u64;
    assert!(pushes <= sender.room.clock() + SLACK_TICKS, "none let go stepped the body: {pushes} pushes");
}

#[test]
fn a_page_whose_clock_runs_fast_falls_behind_by_no_more_than_two_seconds_of_its_gain() {
    // One input more than the clock's each second, for twenty seconds.
    let mut sender = Sender::new();
    let most = (0..20 * 60)
        .map(|tick| {
            sender.tick(if tick % 60 == 0 { 2 } else { 1 });
            waiting(&sender)
        })
        .max();
    assert_eq!(most, Some(SLACK_TICKS as usize + 2), "the slack, and two seconds of one input more a second");
}
