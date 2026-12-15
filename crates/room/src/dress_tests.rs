//! What each player wears, as the room passes it on.

use super::*;
use alloc::string::String;
use alloc::vec::Vec;

const PATROL: &str = r#"{"outfit":"usc_patrol"}"#;
const MERIDIAN: &str = r#"{"outfit":"meridian"}"#;

/// The dresses `viewer`'s snapshot carries, built on the newest their page holds.
fn dressed(room: &Room, viewer: PlayerId) -> Vec<(PlayerId, String)> {
    room.snapshot_for(viewer).unwrap().dressed
}

/// `viewer`'s page holds the snapshot of the room's clock as it stands.
fn holds_now(room: &mut Room, viewer: PlayerId) {
    let clock = room.clock;
    room.players.get_mut(&viewer).unwrap().holds = clock;
}

#[test]
fn a_dress_is_shown_to_others_at_the_next_tick_and_never_sent_back_to_its_own_player() {
    let mut room = Room::default();
    let (one, two) = (room.join().unwrap(), room.join().unwrap());
    room.dress(one, PATROL).unwrap();
    assert_eq!(dressed(&room, two), [], "not before the room's next tick");
    room.tick();
    assert_eq!(dressed(&room, two), [(one, String::from(PATROL))]);
    assert_eq!(dressed(&room, one), [], "their own page wrote it");
}

#[test]
fn a_dress_goes_until_a_snapshot_after_it_is_held_and_a_page_that_holds_none_is_sent_every_dress() {
    let mut room = Room::default();
    let (one, two) = (room.join().unwrap(), room.join().unwrap());
    room.dress(one, PATROL).unwrap();
    room.tick();
    room.tick();
    assert_eq!(dressed(&room, two).len(), 1, "built on nothing the page holds");
    holds_now(&mut room, two);
    room.tick();
    assert_eq!(dressed(&room, two), [], "the page holds a snapshot that carried it");
    let three = room.join().unwrap();
    room.dress(three, MERIDIAN).unwrap();
    room.tick();
    assert_eq!(dressed(&room, two), [(three, String::from(MERIDIAN))], "only what was shown since");
    room.players.get_mut(&two).unwrap().holds = 0;
    assert_eq!(dressed(&room, two).len(), 2, "whole again once the page holds nothing the room keeps");
}

#[test]
fn a_dress_changes_once_a_second_at_most_and_the_last_sent_is_the_one_shown() {
    let mut room = Room::default();
    let (one, two) = (room.join().unwrap(), room.join().unwrap());
    room.dress(one, PATROL).unwrap();
    room.tick();
    let first = room.clock;
    room.dress(one, MERIDIAN).unwrap();
    room.dress(one, r#"{"outfit":"none"}"#).unwrap();
    while room.clock < first + DRESS_EVERY - 1 {
        room.tick();
        assert_eq!(room.players[&one].worn.shown, PATROL, "tick {}", room.clock);
    }
    room.tick();
    assert_eq!(room.players[&one].worn.shown, r#"{"outfit":"none"}"#);
    // Back to the dress shown before its turn: nothing waits, and nothing changes.
    room.dress(one, MERIDIAN).unwrap();
    room.dress(one, r#"{"outfit":"none"}"#).unwrap();
    for _ in 0..2 * DRESS_EVERY {
        room.tick();
    }
    assert_eq!(room.players[&one].worn.shown, r#"{"outfit":"none"}"#);
    assert_eq!(dressed(&room, two).len(), 1);
}

#[test]
fn a_dress_no_page_writes_is_refused_and_the_one_shown_kept() {
    let mut room = Room::default();
    let one = room.join().unwrap();
    room.dress(one, PATROL).unwrap();
    let long = "a".repeat(DRESS_MOST + 1);
    for refused in ["", long.as_str(), "line\nbreak", "\u{e9}t\u{e9}"] {
        assert_eq!(room.dress(one, refused), Err(Refused::BadDress), "{refused:?}");
    }
    assert_eq!(room.dress(one, &"a".repeat(DRESS_MOST)), Ok(()), "the most bytes, exactly");
    room.dress(one, PATROL).unwrap();
    room.tick();
    assert_eq!(room.players[&one].worn.shown, PATROL);
    assert_eq!(room.dress(one + 1, PATROL), Err(Refused::NoSuchPlayer));
}

#[test]
fn a_player_gone_takes_their_dress_with_them() {
    let mut room = Room::default();
    let (one, two) = (room.join().unwrap(), room.join().unwrap());
    room.dress(one, PATROL).unwrap();
    room.tick();
    room.leave(one);
    assert_eq!(dressed(&room, two), []);
}
