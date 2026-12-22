//! What the room says of each player after its ticks: how their run stands, whether it came out otherwise than their
//! page said, and the files it saved.

use super::*;
use crate::players::WAITING_LIMIT;
use crate::room_tests::{AT_THE_BREACH, OPTIONS, Page, alone, doing};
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
    assert_eq!(play(doing(&[Act::Account { alias: "Kestrel".into() }])), Step::Survey);
    for step in [Step::Descent, Step::Wake, Step::Eyes, Step::Radio, Step::Search] {
        assert_eq!(play(doing(&[Act::Command(Command::Skip)])), step);
    }
    let kept = room.take_kept(player).expect("saved at account creation and the radio call");
    assert_eq!(kept, page.run.profile.json());
    assert_eq!(page.run.profile.save, Step::Search);
    assert!(page.run.profile.intro.is_some() && page.run.profile.starter.is_none());
    assert_eq!(room.take_kept(player), None);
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

#[test]
fn the_room_and_page_agree_on_hales_rescue_and_keep_the_completed_search() {
    let old = r#"{"version":3,"alias":"Returned","save":"search","starter":"Dorset"}"#;
    let (mut room, player, mut page) = alone(Some(old));
    let mut play = |input: mission::Input, count: usize| {
        for _ in 0..count {
            room.input(player, page.play(input.clone())).unwrap();
            room.tick();
        }
        assert!(!room.disagreed(player));
        page.run.rescue.map(|rescue| rescue.phase().name())
    };
    let idle = mission::Input::default();
    let press = doing(&[Act::Command(Command::Use)]);
    play(doing(&[Act::Begin]), 1);
    assert_eq!(play(idle.clone(), 30), Some("find"));
    let walk =
        |x, z| mission::Input { held: mission::Held { x, z, ..mission::Held::default() }, ..mission::Input::default() };
    play(walk(0., 1.), 35);
    assert_eq!(play(press.clone(), 1), Some("lift"));
    assert_eq!(play(idle.clone(), 125), Some("carry"));
    play(walk(-1., -1.), 130);
    assert_eq!(play(press.clone(), 1), Some("lower"));
    assert_eq!(play(idle.clone(), 113), Some("blast"));
    assert_eq!(play(idle.clone(), 216), Some("aid"));
    let mut hold = idle.clone();
    hold.held.interact = true;
    assert_eq!(play(press, 1), Some("aid"));
    assert_eq!(play(hold.clone(), 179), Some("revive"));
    assert_eq!(play(idle.clone(), 1), Some("aid"));
    assert_eq!(play(hold, 180), Some("loss"));
    assert_eq!(play(idle, 324), Some("done"));
    let kept = room.take_kept(player).expect("completed Search file");
    assert_eq!(kept, page.run.profile.json());
    assert!(kept.contains(r#""rescueDone":true"#));
    assert_eq!(room.take_kept(player), None);
}

#[test]
fn only_the_extracting_pilots_save_receives_their_field_haul() {
    // A legacy save can contain a plate stack. Keep its data separate from every active pickup.
    let saved = r#"{"version":3,"alias":"Kestrel","save":"extract","starter":"Crimson",
        "haul":{"bank":{"credits":15},"field":{"credits":22,"alloy":6,"plate":[0,0,1,0,0],"medkit":[0,1,0,0,0]},
        "claims":[1]}}"#;
    let (mut room, pilot, mut page) = alone(Some(saved));
    let second = room.join(Some(AT_THE_BREACH), OPTIONS).unwrap();
    let mut other = Page::of(&room, second);
    for _ in 0..300 {
        let input = match page.run.step {
            Step::Title => doing(&[Act::Begin]),
            Step::Extract => mission::Input {
                held: mission::Held { z: 1., ..mission::Held::default() },
                ..doing(&[Act::Command(Command::Use)])
            },
            Step::Meeting => break,
            _ => doing(&[]),
        };
        room.input(pilot, page.play(input)).unwrap();
        room.input(second, other.next()).unwrap();
        room.tick();
    }
    assert_eq!(page.run.step, Step::Meeting);
    assert!(!room.disagreed(pilot) && !room.disagreed(second));
    let kept = room.take_kept(pilot).unwrap();
    assert_eq!(kept, page.run.profile.json());
    assert!(room.take_kept(second).is_none());
    let haul = &page.run.profile.haul;
    assert_eq!((haul.bank.credits, haul.bank.alloy, haul.bank.plate[2]), (37, 6, 1));
    assert_eq!(haul.bank.medkit, [0, 1, 0, 0, 0]);
    assert_eq!(haul.field, mission::haul::Stock::default());
    let rejoined = room.join(Some(&kept), OPTIONS).unwrap();
    let file = room.players[&rejoined].run.saved.as_ref().unwrap();
    assert_eq!(file.save, Step::Orbit);
    assert_eq!(&file.haul, haul);
}

#[test]
fn commander_registration_saves_one_permanent_pledge_through_the_room_and_rejoin() {
    let history = r#"{"version":3,"alias":"Luna","save":"history","starter":"Crimson",
        "intro":{"seed":345,"vessel":"Aster","livery":27,"rack":0,"commander":false},
        "armory":{"foundry":"Crimson","variant":0,"sight":0}}"#;
    let (mut room, player, mut page) = alone(Some(history));
    room.input(player, page.play(doing(&[Act::Begin]))).unwrap();
    room.tick();
    while page.run.step == Step::Crossing {
        room.input(player, page.next()).unwrap();
        room.tick();
    }
    assert_eq!(page.run.step, Step::History);
    let _ = room.take_kept(player);
    let choose = Act::Pledge { origin: 2, path: 5, foundry: 1 };
    let repeat = Act::Pledge { origin: 1, path: 0, foundry: 2 };
    room.input(player, page.play(doing(&[choose, repeat.clone()]))).unwrap();
    room.tick();
    assert_eq!(page.run.step, Step::Meeting);
    assert!(!room.disagreed(player));
    let kept = room.take_kept(player).unwrap();
    assert_eq!(kept, page.run.profile.json());
    assert!(kept.contains(r#""pledge":"Jovian""#));
    assert!(room.take_kept(player).is_none());
    let (mut room, player, mut page) = alone(Some(&kept));
    room.input(player, page.play(doing(&[Act::Begin]))).unwrap();
    room.tick();
    while page.run.step == Step::Crossing {
        room.input(player, page.next()).unwrap();
        room.tick();
    }
    assert_eq!(page.run.step, Step::Orbit);
    assert_eq!(page.run.profile.json(), kept);
    room.input(player, page.play(doing(&[repeat]))).unwrap();
    room.tick();
    assert!(!room.disagreed(player));
    assert_eq!(page.run.profile.json(), kept);
    assert!(room.take_kept(player).is_none());
}
