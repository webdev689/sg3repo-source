//! Who is in a room, and the order its inputs are taken in.

use super::*;
use rules::{Controls, Probe, step};

const PUSH: Controls = Controls { x: 1.0, y: 0.25 };

fn input(sequence: u32) -> Input {
    Input { sequence, seen: 0, controls: PUSH }
}

fn probe(room: &Room, player: PlayerId) -> Probe {
    room.players[&player].probe
}

#[test]
fn players_join_with_numbers_of_their_own_at_rest_at_the_origin_and_leave() {
    let mut room = Room::default();
    let (first, second) = (room.join().unwrap(), room.join().unwrap());
    assert_ne!(first, second);
    assert_eq!(probe(&room, first), Probe::default());
    assert!(room.leave(first));
    assert!(!room.leave(first), "gone already");
    assert!(!room.contains(first) && room.contains(second));
    assert_eq!(room.input(first, input(1)), Err(Refused::NoSuchPlayer));
}

#[test]
fn a_number_is_never_given_twice_while_the_room_lives() {
    let mut room = Room::default();
    let first = room.join().unwrap();
    room.leave(first);
    assert_ne!(room.join(), Some(first));
    room.joins = u32::MAX - 1;
    assert_eq!(room.join(), Some(u32::MAX));
    room.players.clear();
    assert_eq!(room.join(), None, "every number given, none again");
}

#[test]
fn a_full_room_turns_others_away() {
    let mut room = Room::default();
    for _ in 0..PLAYERS_MOST {
        room.join().unwrap();
    }
    assert_eq!(room.join(), None);
}

#[test]
fn each_input_steps_the_probe_once_as_the_rules_do_and_is_acknowledged() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    let mut expected = Probe::default();
    for sequence in 1..=40 {
        room.input(player, input(sequence)).unwrap();
        room.tick();
        expected = step(&expected, &PUSH);
        assert_eq!(probe(&room, player), expected);
        assert_eq!(room.players[&player].acknowledged, sequence);
    }
}

#[test]
fn an_input_that_skips_one_is_refused() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    room.input(player, input(1)).unwrap();
    assert_eq!(room.input(player, input(3)), Err(Refused::OutOfOrder { expected: 2, got: 3 }));
    assert_eq!(room.input(player, input(2)), Ok(()));
}

#[test]
fn an_input_the_room_already_has_is_passed_over_so_a_resend_is_harmless() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    for sequence in 1..=3 {
        room.input(player, input(sequence)).unwrap();
    }
    for resent in 1..=3 {
        assert_eq!(room.input(player, Input { controls: Controls { x: -1.0, y: -1.0 }, ..input(resent) }), Ok(()));
    }
    assert_eq!(room.players[&player].waiting.iter().map(|each| each.sequence).collect::<Vec<_>>(), [1, 2, 3]);
    assert!(room.players[&player].waiting.iter().all(|each| each.controls == PUSH), "the first of each kept");
    assert_eq!(room.input(player, input(4)), Ok(()), "and the next follows on");
}

#[test]
fn input_numbers_wrap_past_the_largest_and_keep_their_order() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    room.players.get_mut(&player).unwrap().received = u32::MAX - 1;
    for sequence in [u32::MAX, 0, 1] {
        assert_eq!(room.input(player, input(sequence)), Ok(()));
    }
    assert_eq!(room.input(player, input(u32::MAX)), Ok(()), "from before the wrap: passed over");
    assert_eq!(room.input(player, input(3)), Err(Refused::OutOfOrder { expected: 2, got: 3 }));
    assert_eq!(room.players[&player].waiting.len(), 3);
}

#[test]
fn a_held_players_inputs_are_taken_in_order_and_hold_no_control_until_they_are_let_play() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    assert!(room.hold(player, true));
    for sequence in 1..=30 {
        assert_eq!(room.input(player, input(sequence)), Ok(()), "every input taken in its order while held");
        room.tick();
    }
    assert_eq!(probe(&room, player), Probe::default(), "held, the probe stays at rest");
    assert!(room.hold(player, false));
    for sequence in 31..=60 {
        room.input(player, input(sequence)).unwrap();
        room.tick();
    }
    assert_ne!(probe(&room, player), Probe::default(), "let play, it moves");
    assert!(!room.hold(99, true), "no such player");
}

#[test]
fn a_player_who_sends_nothing_stays_where_they_were_while_the_clock_runs() {
    let mut room = Room::default();
    let (idle, pushing) = (room.join().unwrap(), room.join().unwrap());
    room.input(pushing, input(1)).unwrap();
    for _ in 0..100 {
        room.tick();
    }
    assert_eq!(room.clock(), 100);
    assert_eq!(probe(&room, idle), Probe::default());
    assert_ne!(probe(&room, pushing), Probe::default());
}
