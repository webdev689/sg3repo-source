//! What keeps a room fair whatever a browser sends or however its line stalls: no input taken faster than the clock,
//! no burst refused, no time away banked and spent as speed, no body frozen mid-move by inputs that stop, a screen
//! once behind not stepped without control at each late input after, and a seen tick that cannot leap.

use super::*;
use crate::players::{CATCH_UP, SEEN_STEP, SLACK_TICKS, VIEW_LAG, WAITING_LIMIT};
use rules::{Controls, Probe, step};

const PUSH: Controls = Controls { x: 1.0, y: 0.25 };

fn pushing(sequence: u32, seen: u64) -> Input {
    Input { sequence, seen, controls: PUSH }
}

/// How many pushes from rest the probe stands at: the inputs the room stepped it by.
fn pushes_to(probe: &Probe) -> usize {
    let mut foreseen = Probe::default();
    for pushes in 0..10_000 {
        if foreseen == *probe {
            return pushes;
        }
        foreseen = step(&foreseen, &PUSH);
    }
    panic!("not a probe pushed from rest: {probe:?}");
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
    let pushes = pushes_to(&room.players[&player].probe);
    let most = 120 + 2 * usize::try_from(SLACK_TICKS).unwrap() + 1;
    assert!((120..=most).contains(&pushes), "about one input a tick, not two: {pushes} in 120 ticks");
}

#[test]
fn a_player_whose_inputs_stop_is_stepped_holding_no_control_once_a_views_lag_behind() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    for sequence in 1..=60 {
        room.input(player, pushing(sequence, room.clock())).unwrap();
        room.tick();
    }
    let stopped_sending = room.players[&player].probe;
    for _ in 0..VIEW_LAG {
        room.tick();
    }
    assert_eq!(room.players[&player].probe, stopped_sending, "a view's lag to send again");
    for _ in 0..600 {
        room.tick();
    }
    let coasted = room.players[&player].probe;
    assert!(coasted.x > stopped_sending.x, "it coasts on, never frozen mid-move");
    assert_eq!((coasted.vx, coasted.vy), (0.0, 0.0), "and comes to a stop");
}

#[test]
fn a_screen_that_fell_behind_once_is_not_stepped_without_control_again_at_each_late_input_after() {
    let mut foreseen = vec![Probe::default()];
    for _ in 0..600 {
        foreseen.push(step(foreseen.last().unwrap(), &PUSH));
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
        assert_eq!(found.probe, foreseen[taken], "after input {taken}, as the page foresaw it");
    }
}

#[test]
fn the_tick_a_player_says_they_saw_moves_on_a_few_at_a_time_and_never_back() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    for _ in 0..30 {
        room.tick();
    }
    // Claimed at tick 30: twenty ticks back, now, far ahead, then the room's first tick.
    let claims = [10, 30, 130, 0];
    let mut seen = Vec::new();
    for (sequence, claim) in (1..).zip(claims) {
        room.input(player, pushing(sequence, claim)).unwrap();
        room.tick();
        seen.push(room.players[&player].seen);
    }
    // The first, taken at tick 31, is held to no further back than a view's lag.
    let first = 31 - VIEW_LAG;
    assert_eq!(seen, [first, first + SEEN_STEP, first + 2 * SEEN_STEP, first + 2 * SEEN_STEP]);
}
