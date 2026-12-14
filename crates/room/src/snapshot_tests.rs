//! What each player is sent: the whole room at first, then what changed since the newest snapshot their page holds.

use super::*;
use crate::snapshots::KEPT_TICKS;
use combat::{ArmsControls, Ask, Controls, Weapon};
use walker::course::START;

/// Walking east, clear of the course.
const PUSH: Controls = Controls::walking(walker::Controls {
    forward: 1.0,
    sideways: 0.5,
    yaw: 1.5,
    run: false,
    crouch: false,
    jump: false,
});

/// A room of three players, the first pushing from its first input on, ticked `ticks` times.
fn room_of_three(ticks: u32) -> (Room, [PlayerId; 3]) {
    let mut room = Room::default();
    let players = [room.join().unwrap(), room.join().unwrap(), room.join().unwrap()];
    for sequence in 1..=ticks {
        room.input(players[0], Input { sequence, seen: room.clock(), controls: PUSH.into() }).unwrap();
        room.tick();
    }
    (room, players)
}

fn shown_by(snapshot: &Snapshot) -> Vec<PlayerId> {
    snapshot.fighters.iter().map(|(player, _)| *player).collect()
}

/// Tells the room `player`'s page holds the snapshot of `tick`, by an input that holds no control.
fn holding(room: &mut Room, player: PlayerId, sequence: u32, tick: u64) {
    room.input(player, Input { sequence, seen: tick, controls: Controls::default().into() }).unwrap();
}

#[test]
fn a_page_that_holds_no_snapshot_yet_is_sent_the_whole_room() {
    let (room, players) = room_of_three(10);
    let snapshot = room.snapshot_for(players[1]).unwrap();
    assert_eq!((snapshot.tick, snapshot.base, shown_by(&snapshot)), (10, 0, players.to_vec()));
    assert!(snapshot.gone.is_empty());
}

#[test]
fn a_snapshot_built_on_the_newest_a_page_holds_has_the_fighters_that_moved_and_the_viewers_own() {
    let (mut room, players) = room_of_three(10);
    holding(&mut room, players[2], 1, 8);
    let snapshot = room.snapshot_for(players[2]).unwrap();
    assert_eq!((snapshot.base, shown_by(&snapshot)), (8, vec![players[0], players[2]]), "the other at rest left out");
    assert_eq!(snapshot.fighters[0].1, room.players[&players[0]].fighter);
}

#[test]
fn a_snapshot_says_which_input_the_room_took_last() {
    let (room, players) = room_of_three(10);
    assert_eq!(room.snapshot_for(players[0]).unwrap().acknowledged, 10);
    assert_eq!(room.snapshot_for(99), None, "no such player");
}

#[test]
fn a_tick_no_longer_kept_is_no_base_and_the_whole_room_is_sent() {
    let (mut room, players) = room_of_three(10);
    holding(&mut room, players[1], 1, 5);
    for _ in 0..KEPT_TICKS {
        room.tick();
    }
    let snapshot = room.snapshot_for(players[1]).unwrap();
    assert_eq!((snapshot.base, shown_by(&snapshot)), (0, players.to_vec()));
}

#[test]
fn a_page_that_claims_a_snapshot_past_the_clock_is_held_to_the_clock_and_later_claims_still_count() {
    let (mut room, players) = room_of_three(10);
    holding(&mut room, players[1], 1, u64::MAX);
    for _ in 0..4 {
        room.tick();
    }
    holding(&mut room, players[1], 2, 12);
    room.tick();
    assert_eq!(room.snapshot_for(players[1]).unwrap().base, 12);
}

#[test]
fn players_gone_since_the_base_are_listed_and_those_come_since_are_sent() {
    let (mut room, players) = room_of_three(10);
    holding(&mut room, players[1], 1, 10);
    room.leave(players[2]);
    let newcomer = room.join().unwrap();
    room.tick();
    let snapshot = room.snapshot_for(players[1]).unwrap();
    assert_eq!((snapshot.base, snapshot.gone.clone()), (10, vec![players[2]]));
    assert_eq!(shown_by(&snapshot), [players[1], newcomer], "the pusher stood still since: left out");
}

#[test]
fn a_body_that_changed_only_in_the_sign_of_a_zero_is_sent() {
    let (mut room, players) = room_of_three(10);
    holding(&mut room, players[1], 1, 9);
    room.players.get_mut(&players[2]).unwrap().fighter.body = walker::Body { vx: -0.0, ..START };
    let snapshot = room.snapshot_for(players[1]).unwrap();
    assert!(shown_by(&snapshot).contains(&players[2]), "to the bit, as the browser predicts");
}

#[test]
fn a_fighter_whose_arms_alone_changed_is_sent_and_one_whose_arms_only_did_something_is_not() {
    let (mut room, players) = room_of_three(10);
    holding(&mut room, players[1], 1, 10);
    let drawn = Controls { arms: ArmsControls { ask: Ask::Key(Weapon::Blade), ..ArmsControls::IDLE }, ..PUSH };
    let still = Controls { walker: walker::Controls::default(), ..drawn };
    room.input(players[2], Input { sequence: 1, seen: 0, controls: still.into() }).unwrap();
    room.tick();
    let snapshot = room.snapshot_for(players[1]).unwrap();
    assert!(shown_by(&snapshot).contains(&players[2]), "a draw begun, standing still");
    holding(&mut room, players[1], 2, 11);
    room.players.get_mut(&players[2]).unwrap().fighter.arms.did.landed = true;
    let snapshot = room.snapshot_for(players[1]).unwrap();
    assert!(!shown_by(&snapshot).contains(&players[2]), "what a tick did does not cross");
}

#[test]
fn snapshots_are_due_every_few_ticks_from_the_first() {
    let mut room = Room::default();
    let every = u64::from(SNAPSHOT_EVERY);
    let due: Vec<u64> = (0..3 * every)
        .filter_map(|_| {
            room.tick();
            room.snapshots_due().then_some(room.clock())
        })
        .collect();
    assert_eq!(due, [every, 2 * every, 3 * every]);
}
