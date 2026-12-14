//! Who is in a room, and the order its inputs are taken in.

use super::*;
use combat::{ArmsControls, Ask, Controls, Fighter, Weapon};
use core::f64::consts::PI;
use walker::course::{COURSE, START};
use walker::{Body, Mode, step};

/// Walking south, away from the course, and a little to the side.
const WALK: walker::Controls =
    walker::Controls { forward: 1.0, sideways: 0.25, yaw: PI, run: false, crouch: false, jump: false };
const PUSH: Controls = Controls::walking(WALK);

fn input(sequence: u32) -> Input {
    Input { sequence, seen: 0, controls: PUSH.into() }
}

fn body(room: &Room, player: PlayerId) -> Body {
    room.players[&player].fighter.body
}

#[test]
fn players_join_with_numbers_of_their_own_standing_at_the_courses_start_and_leave() {
    let mut room = Room::default();
    let (first, second) = (room.join().unwrap(), room.join().unwrap());
    assert_ne!(first, second);
    assert_eq!(body(&room, first), START);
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
fn each_input_steps_the_body_once_on_the_course_as_the_walker_does_and_is_acknowledged() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    let mut expected = START;
    for sequence in 1..=40 {
        room.input(player, input(sequence)).unwrap();
        room.tick();
        expected = step(&expected, &WALK, &COURSE);
        assert_eq!(body(&room, player), expected);
        assert_eq!(room.players[&player].acknowledged, sequence);
    }
}

#[test]
fn each_input_steps_the_players_arms_with_their_body_as_combat_does() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    let mut expected = Fighter::standing(START);
    let rifle = ArmsControls { ask: Ask::Key(Weapon::Rifle), ..ArmsControls::IDLE };
    for sequence in 1..=80 {
        let fire = combat::Button { pressed: sequence == 40, held: true };
        let arms = match sequence {
            1 => rifle,
            40.. => ArmsControls { fire, aim: true, ..ArmsControls::IDLE },
            _ => ArmsControls::IDLE,
        };
        let controls = Controls { walker: WALK, arms };
        room.input(player, Input { sequence, seen: 0, controls: controls.into() }).unwrap();
        room.tick();
        expected = combat::step(&expected, &controls, &COURSE);
        assert_eq!(room.players[&player].fighter, expected);
    }
    let arms = room.players[&player].fighter.arms;
    assert_eq!(
        (arms.ready(), arms.rifle.spent),
        (Some(Weapon::Rifle), 2),
        "drawn, fired, and fired again held as the shot settles"
    );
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
        let other = Controls::walking(walker::Controls { forward: -1.0, ..WALK });
        assert_eq!(room.input(player, Input { controls: other.into(), ..input(resent) }), Ok(()));
    }
    assert_eq!(room.players[&player].waiting.iter().map(|each| each.sequence).collect::<Vec<_>>(), [1, 2, 3]);
    assert!(room.players[&player].waiting.iter().all(|each| each.controls == PUSH.into()), "the first of each kept");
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
fn a_player_who_sends_nothing_stays_where_they_were_while_the_clock_runs() {
    let mut room = Room::default();
    let (idle, pushing) = (room.join().unwrap(), room.join().unwrap());
    room.input(pushing, input(1)).unwrap();
    for _ in 0..100 {
        room.tick();
    }
    assert_eq!(room.clock(), 100);
    assert_eq!(body(&room, idle), START);
    assert_ne!(body(&room, pushing), START);
}

#[test]
fn a_step_whose_next_body_would_not_be_finite_leaves_the_body_as_it_was_and_takes_the_input() {
    let mut room = Room::default();
    let player = room.join().unwrap();
    let edge = Body { x: f64::MAX, vx: f64::MAX, mode: Mode::Air, ..START };
    room.players.get_mut(&player).unwrap().fighter.body = edge;
    assert!(!step(&edge, &WALK, &COURSE).is_finite(), "the walker's own step is not finite");
    room.input(player, input(1)).unwrap();
    room.tick();
    assert_eq!(body(&room, player), edge);
    assert_eq!(room.players[&player].acknowledged, 1);
}
