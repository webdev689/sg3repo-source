//! Who is in a room, what each player's run is made from, and the order their inputs are taken in.

use super::*;
use mission::json::parse;
use mission::profile::normalize;
use mission::{Act, Held, Run, Step};

/// The settings the runs in these tests are made with: the steadier camera's shorter films keep them short.
pub(crate) const OPTIONS: Options = Options { assist: true, story: false, steady: true };

/// A file saved at the breach, as the mission writes one.
pub(crate) const AT_THE_BREACH: &str = r#"{"version":3,"alias":"Returned","save":"breach","starter":"Dorset"}"#;

/// A player's page: a run of its own, made as the room made the player's, stepped with each input before it is sent.
pub(crate) struct Page {
    pub(crate) run: Run,
    pub(crate) sent: u32,
}

impl Page {
    /// The page of `player`, its run made from what the room says it made theirs from.
    pub(crate) fn of(room: &Room, player: PlayerId) -> Self {
        let (saved, seed) = room.start(player).unwrap();
        let file = saved.and_then(parse);
        Page { run: Run::at_title(file.as_ref().and_then(normalize), OPTIONS, seed), sent: 0 }
    }

    /// The next input, holding and doing what `tick` says, stepped on the page's own run first.
    pub(crate) fn play(&mut self, tick: mission::Input) -> Input {
        self.sent += 1;
        self.run.tick(&tick);
        self.run.drain();
        Input { sequence: self.sent, fingerprint: self.run.fingerprint(), tick }
    }

    /// The next input, holding nothing.
    pub(crate) fn next(&mut self) -> Input {
        self.play(mission::Input::default())
    }
}

/// A tick's input that does `acts` and holds nothing.
pub(crate) fn doing(acts: &[Act]) -> mission::Input {
    mission::Input { acts: acts.to_vec(), ..mission::Input::default() }
}

/// A room with one player in it, and their page.
pub(crate) fn alone(saved: Option<&str>) -> (Room, PlayerId, Page) {
    let mut room = Room::new(7);
    let player = room.join(saved, OPTIONS).unwrap();
    let page = Page::of(&room, player);
    (room, player, page)
}

fn fingerprint(room: &Room, player: PlayerId) -> u64 {
    room.players[&player].run.fingerprint()
}

#[test]
fn players_join_with_numbers_and_runs_of_their_own_at_the_title_and_leave() {
    let mut room = Room::new(7);
    let (first, second) = (room.join(None, OPTIONS).unwrap(), room.join(None, OPTIONS).unwrap());
    assert_ne!(first, second);
    assert_eq!(room.players[&first].run.step, Step::Title);
    let ((_, one), (_, other)) = (room.start(first).unwrap(), room.start(second).unwrap());
    assert_ne!(one, other, "each run's seed drawn anew");
    assert!(room.leave(first));
    assert!(!room.leave(first), "gone already");
    assert!(!room.contains(first) && room.contains(second));
    assert_eq!(room.start(first), None);
    assert_eq!(room.input(first, Input { sequence: 1, ..Input::default() }), Err(Refused::NoSuchPlayer));
}

#[test]
fn a_number_is_never_given_twice_while_the_room_lives() {
    let mut room = Room::default();
    let first = room.join(None, OPTIONS).unwrap();
    room.leave(first);
    assert_ne!(room.join(None, OPTIONS), Some(first));
    room.joins = u32::MAX - 1;
    assert_eq!(room.join(None, OPTIONS), Some(u32::MAX));
    room.players.clear();
    assert_eq!(room.join(None, OPTIONS), None, "every number given, none again");
}

#[test]
fn a_full_room_turns_others_away() {
    let mut room = Room::default();
    for _ in 0..PLAYERS_MOST {
        room.join(None, OPTIONS).unwrap();
    }
    assert_eq!(room.join(None, OPTIONS), None);
}

#[test]
fn a_run_is_made_from_the_file_the_player_saved_which_the_crossing_resumes() {
    let (mut room, player, mut page) = alone(Some(AT_THE_BREACH));
    assert_eq!(room.start(player).unwrap().0, Some(AT_THE_BREACH), "the file, as it was handed in");
    room.input(player, page.play(doing(&[Act::Begin]))).unwrap();
    room.tick();
    while room.players[&player].run.step == Step::Crossing {
        room.input(player, page.next()).unwrap();
        room.tick();
    }
    let run = &room.players[&player].run;
    assert_eq!((run.step, run.profile.alias.as_str()), (Step::Breach, "Returned"));
    assert!(!room.disagreed(player), "and the page's run, made alike, came out the same");
}

#[test]
fn text_that_is_not_json_or_no_file_makes_a_run_with_none_and_the_page_is_told_of_none_only_for_text() {
    for (saved, told) in [("{not json", None), (r#"{"version":2}"#, Some(r#"{"version":2}"#)), ("", None)] {
        let (room, player, _) = alone(Some(saved));
        assert_eq!(room.players[&player].run.saved, None, "{saved}");
        assert_eq!(room.start(player).unwrap().0, told, "{saved}");
    }
}

#[test]
fn each_input_steps_the_run_once_as_the_page_steps_its_own_and_is_acknowledged() {
    let (mut room, player, mut page) = alone(None);
    let walk = mission::Input { held: Held { z: 1.0, turn: 0.25, sprint: true, ..Held::default() }, ..doing(&[]) };
    for sequence in 1..=240 {
        let tick = match sequence {
            1 => doing(&[Act::Begin]),
            40 => doing(&[Act::Account { alias: "Kestrel".into() }]),
            _ => walk.clone(),
        };
        room.input(player, page.play(tick)).unwrap();
        room.tick();
        assert_eq!(fingerprint(&room, player), page.run.fingerprint(), "after input {sequence}");
        assert!(room.players[&player].waiting.is_empty(), "input {sequence} taken");
        assert_eq!(room.stepped(player), Some(Stepped { sequence, fingerprint: page.run.fingerprint() }));
    }
    assert_eq!(room.players[&player].run.profile.alias, "Kestrel", "the acts applied");
    assert!(!room.disagreed(player));
}

#[test]
fn an_input_that_skips_one_is_refused() {
    let (mut room, player, mut page) = alone(None);
    room.input(player, page.next()).unwrap();
    page.next();
    let third = page.next();
    assert_eq!(room.input(player, third), Err(Refused::OutOfOrder { expected: 2, got: 3 }));
    assert_eq!(room.input(player, Input { sequence: 2, ..Input::default() }), Ok(()));
}

#[test]
fn an_input_the_room_already_has_is_passed_over_so_a_resend_is_harmless() {
    let (mut room, player, mut page) = alone(None);
    let sent: Vec<Input> = (0..3).map(|_| page.next()).collect();
    for input in &sent {
        room.input(player, input.clone()).unwrap();
    }
    for input in &sent {
        let other = Input { tick: doing(&[Act::Begin]), ..input.clone() };
        assert_eq!(room.input(player, other), Ok(()));
    }
    assert_eq!(room.players[&player].waiting.iter().cloned().collect::<Vec<_>>(), sent, "the first of each kept");
    assert_eq!(room.input(player, page.next()), Ok(()), "and the next follows on");
}

#[test]
fn input_numbers_wrap_past_the_largest_and_keep_their_order() {
    let (mut room, player, _) = alone(None);
    room.players.get_mut(&player).unwrap().received = u32::MAX - 1;
    let input = |sequence| Input { sequence, ..Input::default() };
    for sequence in [u32::MAX, 0, 1] {
        assert_eq!(room.input(player, input(sequence)), Ok(()));
    }
    assert_eq!(room.input(player, input(u32::MAX)), Ok(()), "from before the wrap: passed over");
    assert_eq!(room.input(player, input(3)), Err(Refused::OutOfOrder { expected: 2, got: 3 }));
    assert_eq!(room.players[&player].waiting.len(), 3);
}

#[test]
fn a_player_who_sends_nothing_has_their_run_wait_while_the_clock_runs() {
    let mut room = Room::new(7);
    let (idle, playing) = (room.join(None, OPTIONS).unwrap(), room.join(None, OPTIONS).unwrap());
    let (before, mut page) = (fingerprint(&room, idle), Page::of(&room, playing));
    room.input(playing, page.next()).unwrap();
    for _ in 0..100 {
        room.tick();
    }
    assert_eq!(room.clock(), 100);
    assert_eq!(fingerprint(&room, idle), before);
    assert_eq!(fingerprint(&room, playing), page.run.fingerprint(), "stepped once, by its one input");
}
