//! What the room says of each player after its ticks: how their run stands, whether it came out otherwise than their
//! page said, and the files it saved.

use super::*;
use crate::players::WAITING_LIMIT;
use crate::room_tests::{OPTIONS, Page, alone, doing};
use mission::{Act, Command, Event, Step};

#[test]
fn a_run_stands_at_the_newest_input_it_was_stepped_with_and_its_fingerprint_after() {
    let (mut room, player, mut page) = alone(None);
    assert_eq!(room.stepped(player), Some(Stepped { sequence: 0, fingerprint: page.run.fingerprint() }));
    for _ in 0..3 {
        room.input(player, page.next()).unwrap();
    }
    room.tick();
    room.tick();
    assert_eq!(room.stepped(player), Some(Stepped { sequence: 3, fingerprint: page.run.fingerprint() }));
    assert_eq!(room.stepped(player + 1), None, "no such player");
}

#[test]
fn answers_are_due_every_other_tick() {
    let mut room = Room::default();
    let due: Vec<bool> = (0..6)
        .map(|_| {
            room.tick();
            room.answers_due()
        })
        .collect();
    assert_eq!(due, [false, true, false, true, false, true]);
    assert_eq!(ANSWER_EVERY, 2);
}

#[test]
fn a_run_that_came_out_otherwise_than_the_page_said_is_disagreed_and_only_that_player_s() {
    let mut room = Room::new(7);
    let (honest, other) = (room.join(None, OPTIONS).unwrap(), room.join(None, OPTIONS).unwrap());
    let mut pages = [Page::of(&room, honest), Page::of(&room, other)];
    for round in 0..3 {
        for (player, page) in [honest, other].into_iter().zip(&mut pages) {
            let mut input = page.next();
            if player == other && round == 1 {
                input.fingerprint ^= 1;
            }
            room.input(player, input).unwrap();
        }
        room.tick();
        let told = (room.disagreed(honest), room.disagreed(other));
        assert_eq!(told, (false, round >= 1), "round {round}: said once its input is stepped, and kept");
    }
    assert!(!room.disagreed(other + 1), "no such player");
}

#[test]
fn inputs_let_go_unstepped_part_the_runs_and_the_room_says_so() {
    let (mut room, player, mut page) = alone(None);
    for _ in 0..WAITING_LIMIT + 1 {
        room.input(player, page.next()).unwrap();
    }
    room.tick();
    assert!(room.disagreed(player), "the oldest let go, so the run came out a tick behind its page's");
}

#[test]
fn a_file_the_run_saves_comes_out_once_for_the_host_to_keep() {
    let (mut room, player, mut page) = alone(None);
    room.input(player, page.play(doing(&[Act::Begin]))).unwrap();
    room.tick();
    while room.players[&player].run.step == Step::Crossing {
        room.input(player, page.next()).unwrap();
        room.tick();
    }
    assert_eq!(room.take_kept(player), None, "nothing saved before the account");
    room.input(player, page.play(doing(&[Act::Account { alias: "Kestrel".into() }]))).unwrap();
    room.tick();
    let kept = room.take_kept(player).expect("the account saves the file");
    assert_eq!(kept, page.run.profile.json());
    assert!(kept.contains(r#""alias":"Kestrel""#), "{kept}");
    assert_eq!(room.take_kept(player), None, "once");
    assert_eq!(room.take_kept(player + 1), None, "no such player");
}

#[test]
fn of_several_files_saved_between_two_asks_the_newest_comes_out() {
    let (mut room, player, mut page) = alone(None);
    let mut play = |tick| {
        room.input(player, page.play(tick)).unwrap();
        room.tick();
        page.run.step
    };
    play(doing(&[Act::Begin]));
    while play(doing(&[])) == Step::Crossing {}
    play(doing(&[Act::Account { alias: "Kestrel".into() }]));
    for _ in 0..3000 {
        if play(doing(&[Act::Command(Command::Skip)])) == Step::Create {
            break;
        }
    }
    assert_eq!(play(doing(&[Act::Look { look: [1; 7] }])), Step::Eyes);
    let kept = room.take_kept(player).expect("saved at the account and at the look");
    assert!(kept.contains(r#""save":"history""#), "the look's, the newest: {kept}");
}

#[test]
fn a_practice_run_s_saves_are_never_kept() {
    let (mut room, player, _) = alone(None);
    let mut page = Page::of(&room, player);
    page.run.act(&Act::PracticeVault);
    let said = page.run.drain();
    assert!(said.iter().any(|event| matches!(event, Event::Save { .. })), "practice says it saves: {said:?}");
    let mut page = Page::of(&room, player);
    room.input(player, page.play(doing(&[Act::PracticeVault]))).unwrap();
    room.tick();
    assert_eq!(room.players[&player].run.step, Step::Vault);
    assert_eq!(room.take_kept(player), None);
}
