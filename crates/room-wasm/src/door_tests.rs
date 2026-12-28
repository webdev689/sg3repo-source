use super::*;
use mission::json::parse;
use mission::profile::normalize;
use mission::{Act, Command, Event, Held, Run};
use protocol::browser::{FromRoom, Welcome, hello_bytes, inputs_bytes, read_from_room};
use room::{Input, PLAYERS_MOST, Stepped};
use rules::TICK_HZ;

/// Lends `bytes` to the module as a host does, into reserved bytes released after `call`.
fn lent<T>(bytes: &[u8], call: impl FnOnce(*const u8) -> T) -> T {
    let address = reserve(bytes.len());
    // SAFETY: bytes just reserved, released once below.
    unsafe { door::bytes_at_mut(address, bytes.len()) }.copy_from_slice(bytes);
    let answer = call(address);
    // SAFETY: what `reserve` returned, released once.
    unsafe { release(address, bytes.len()) };
    answer
}

/// Hands a message in through the door as a host does.
fn send(player: u32, message: &[u8]) -> u32 {
    // SAFETY: the lent bytes, which nothing writes during the call.
    lent(message, |address| unsafe { room_input(player, address, message.len()) })
}

/// Joins a player through the door with the hello's flags `options` and the file `saved`, as a host does.
fn joined(options: u32, saved: &str) -> u32 {
    // SAFETY: the lent bytes, which nothing writes during the call.
    lent(saved.as_bytes(), |address| unsafe { room_join(options, address, saved.len()) })
}

fn welcomed(player: u32) -> Welcome {
    let Some(FromRoom::Welcome(welcome)) = read_from_room(&super::welcome(player).unwrap()) else { panic!("none") };
    welcome
}

/// A file a run resumes at the breach.
const AT_THE_BREACH: &str = r#"{"version":3,"alias":"Returned","save":"breach","starter":"Dorset"}"#;
/// The settings as a hello's flags (aim assistance and the steadier camera), and as the run reads them.
const OPTIONS: u32 = 0b101;

/// One browser: its player, and its own run, made from what the welcome says the room made theirs from and stepped
/// with each input before it is sent; its fingerprint after each; and the file it saved last.
struct Browser {
    player: u32,
    run: Run,
    sent: Vec<Input>,
    prints: Vec<u64>,
    saved: Option<String>,
}

impl Browser {
    fn joined(saved: &str) -> Self {
        let player = joined(OPTIONS, saved);
        let welcome = welcomed(player);
        let file = welcome.saved.as_deref().and_then(parse);
        let options = options_from_bits(u8::try_from(OPTIONS).unwrap());
        let run = Run::at_title(file.as_ref().and_then(normalize), options, welcome.seed);
        Browser { player, prints: vec![run.fingerprint()], run, sent: Vec::new(), saved: None }
    }

    /// Plays a tick as the page does, its own run first. It sends the newest 8 inputs where a page sends one, so that
    /// the room is seen to pass over those it has.
    fn play(&mut self, tick: mission::Input) {
        self.run.tick(&tick);
        for event in self.run.drain() {
            if let Event::Save { profile } = event
                && !profile.contains(r#""practice":true"#)
            {
                self.saved = Some(profile);
            }
        }
        let fingerprint = self.run.fingerprint();
        self.prints.push(fingerprint);
        self.sent.push(Input { sequence: u32::try_from(self.sent.len()).unwrap() + 1, fingerprint, tick });
        let newest = &self.sent[self.sent.len().saturating_sub(8)..];
        assert_eq!(send(self.player, &inputs_bytes(newest)), Answer::Taken as u32);
    }
}

/// What a pilot does in tick `tick`: through the title and the forms, a reel's skip now and then, and in play a walk
/// that weaves, a look that wanders, the aim raised and fire held in turn, and a command a second.
fn piloted(run: &Run, tick: u32) -> mission::Input {
    let at = f64::from(tick) / f64::from(TICK_HZ);
    let acts = match run.step {
        mission::Step::Title => vec![Act::Begin],
        mission::Step::Account => vec![Act::Account { alias: "Kestrel".into() }],
        mission::Step::Create => vec![Act::Look { look: [1, 2, 3, 1, 2, 1, 0] }],
        mission::Step::History => vec![Act::History { origin: 2, path: 3 }],
        mission::Step::Commission => vec![Act::Commission { name: "Aster".into(), livery: 5, interior: None }],
        mission::Step::Pledge => vec![Act::Pledge { origin: 2, path: 3, foundry: 2 }],
        _ if tick.is_multiple_of(30) => vec![Act::Command(Command::Skip)],
        // Offset by one tick as in the browser. Otherwise the skip above shadows every command.
        _ if tick % 60 == 1 => vec![Act::Command(Command::ALL[(tick / 60) as usize % Command::ALL.len()])],
        _ => vec![],
    };
    let held = Held {
        x: f64::from(tick % 120) / 60.0 - 1.0,
        z: 1.0,
        turn: 0.4 - f64::from(tick % 50) / 62.5,
        tilt: -0.0,
        sprint: tick % 240 < 60,
        aim: tick % 120 < 60,
        fire: tick % 90 < 20,
        interact: tick % 420 < 180,
        brake: false,
        mend: false,
        orbitals: false,
    };
    let look = tick.is_multiple_of(3).then(|| (at * 0.7, f64::from(tick % 40) / 100.0 - 0.2));
    mission::Input { held, look, acts }
}

#[test]
fn a_page_s_run_is_the_room_s_to_the_bit_through_the_door_and_its_files_come_out() {
    room_open(41);
    let mut browsers = [Browser::joined(""), Browser::joined(AT_THE_BREACH)];
    assert_ne!(browsers[0].run.fingerprint(), browsers[1].run.fingerprint());
    for browser in &browsers {
        let hello = hello_bytes(PROTOCOL, "", options_from_bits(u8::try_from(OPTIONS).unwrap()));
        assert_eq!(send(browser.player, &hello), Answer::Taken as u32);
    }
    let mut answered = 0;
    let mut kept: [Option<String>; 2] = [None, None];
    for tick in 0..900 {
        for browser in &mut browsers {
            browser.play(piloted(&browser.run, tick));
        }
        if room_tick() == 1 {
            for (browser, kept) in browsers.iter().zip(&mut kept) {
                let Some(FromRoom::Stepped(stepped)) = read_from_room(&stepped_for(browser.player).unwrap()) else {
                    panic!("no answer")
                };
                let sequence = usize::try_from(stepped.sequence).unwrap();
                assert_eq!(stepped.fingerprint, browser.prints[sequence], "tick {tick}, input {sequence}");
                assert_eq!(room_disagreed(browser.player), 0);
                *kept = super::kept(browser.player).or(kept.take());
                answered += 1;
            }
        }
    }
    assert_eq!(answered, 900);
    let steps: Vec<_> = browsers.iter().map(|browser| browser.run.step).collect();
    assert!(steps.iter().all(|step| !matches!(step, mission::Step::Title | mission::Step::Crossing)), "{steps:?}");
    assert!(kept[0].as_deref().is_some_and(|file| file.contains(r#""alias":"Kestrel""#)), "{kept:?}");
    // The room keeps what the page's run saved last, up to the inputs the room has stepped: here, all but the newest.
    assert_eq!(kept[0], browsers[0].saved);
}

#[test]
fn a_run_that_came_out_otherwise_than_its_page_said_is_disagreed_through_the_door() {
    room_open(1);
    let player = joined(OPTIONS, "");
    let input = |sequence, fingerprint| Input { sequence, fingerprint, ..Input::default() };
    let mut page = Run::at_title(None, options_from_bits(u8::try_from(OPTIONS).unwrap()), welcomed(player).seed);
    page.tick(&mission::Input::default());
    send(player, &inputs_bytes(&[input(1, page.fingerprint())]));
    room_tick();
    assert_eq!(room_disagreed(player), 0);
    send(player, &inputs_bytes(&[input(2, page.fingerprint())]));
    room_tick();
    assert_eq!((room_disagreed(player), room_disagreed(player + 1)), (1, 0));
}

#[test]
fn each_answer_comes_back_as_the_number_the_host_reads() {
    room_open(1);
    let player = joined(OPTIONS, "");
    let input = |sequence| Input { sequence, ..Input::default() };
    let hello = |protocol| hello_bytes(protocol, "", Options::default());
    assert_eq!(send(player, &hello(PROTOCOL)), 0, "taken");
    assert_eq!(send(player, &[1, 2, 3]), 1, "not a message");
    assert_eq!(send(player, &inputs_bytes(&[input(1)])), 0, "taken");
    let fly =
        Input { sequence: 2, tick: mission::Input { acts: vec![Act::Begin], ..mission::Input::default() }, ..input(2) };
    let mut flying = inputs_bytes(&[fly]);
    let at = flying.windows(5).position(|window| window == b"begin").unwrap();
    flying[at..at + 5].copy_from_slice(b"fly!!");
    assert_eq!(send(player, &flying), 1, "acts no run takes");
    assert_eq!(send(player, &inputs_bytes(&[input(3)])), 2, "out of order");
    assert_eq!(send(player + 1, &inputs_bytes(&[input(1)])), 3, "no such player");
    assert_eq!(send(player + 1, &hello(PROTOCOL)), 3, "no such player");
    assert_eq!(send(player + 1, &inputs_bytes(&[])), 3, "no such player");
    assert_eq!(send(player, &vec![0; MESSAGE_MOST + 1]), 4, "too big");
    assert_eq!(send(player, &hello(PROTOCOL ^ 1)), 5, "refused");
}

#[test]
fn the_last_input_received_moves_only_with_an_input_the_room_had_not_had() {
    room_open(1);
    let player = joined(0, "");
    let input = |sequence| Input { sequence, ..Input::default() };
    assert_eq!(room_received(player), 0);
    send(player, &inputs_bytes(&[input(1), input(2)]));
    send(player, &inputs_bytes(&[input(2)]));
    send(player, &inputs_bytes(&[]));
    send(player, &hello_bytes(PROTOCOL, "", Options::default()));
    assert_eq!(room_received(player), 2);
    assert_eq!(room_received(player + 1), 0, "no such player");
}

#[test]
fn a_welcome_names_the_player_the_protocol_the_rate_the_file_and_the_seed() {
    room_open(1);
    let player = joined(OPTIONS, AT_THE_BREACH);
    let welcome = welcomed(player);
    let expected =
        Welcome { protocol: PROTOCOL, player, tick_hz: TICK_HZ, saved: Some(AT_THE_BREACH.into()), seed: welcome.seed };
    assert_eq!(welcome, expected);
    assert_eq!(super::welcome(player + 1), None);
    // A file that is no text, or no JSON, is none, as is no file.
    for saved in [&b""[..], b"\xff\xfe", b"not json"] {
        // SAFETY: the lent bytes, which nothing writes during the call.
        let other = lent(saved, |address| unsafe { room_join(OPTIONS, address, saved.len()) });
        assert_eq!(welcomed(other).saved, None, "{saved:?}");
        assert_ne!(welcomed(other).seed, welcome.seed, "each run's seed its own");
    }
}

#[test]
fn rooms_opened_with_other_seeds_seed_their_runs_otherwise() {
    let seeds = [5, 6, 5].map(|seed| {
        room_open(seed);
        welcomed(joined(0, "")).seed
    });
    assert_eq!((seeds[0] == seeds[2], seeds[0] == seeds[1]), (true, false));
}

#[test]
fn a_full_room_joins_no_one_and_leaving_answers_for_players_in_it() {
    room_open(1);
    let players: Vec<u32> = (0..PLAYERS_MOST).map(|_| joined(0, "")).collect();
    assert!(players.iter().all(|&player| player != 0));
    assert_eq!(joined(0, ""), 0, "full");
    assert_eq!((room_leave(players[0]), room_leave(players[0])), (1, 0));
}

#[test]
fn ticks_let_go_move_the_room_s_clock_on() {
    room_open(1);
    room_let_go(41);
    assert_eq!(room_tick(), 1, "tick 42 is an answer's");
    room_let_go(40);
    assert_eq!(room_tick(), 0, "tick 83 is not");
}

#[test]
fn opening_a_room_again_starts_it_empty() {
    room_open(1);
    let player = joined(0, "");
    room_tick();
    room_open(1);
    assert_eq!(stepped_for(player), None);
    assert_eq!(joined(0, ""), 1);
    let Some(FromRoom::Stepped(stepped)) = read_from_room(&stepped_for(1).unwrap()) else { panic!("none") };
    assert_eq!(stepped.sequence, 0, "a run not stepped yet");
    assert_eq!(Stepped { fingerprint: 0, ..stepped }, Stepped::default());
}

#[test]
fn a_room_never_opened_answers_for_no_one() {
    // A thread of its own, whose room no other test opened.
    std::thread::spawn(|| {
        assert_eq!(joined(0, ""), 0);
        assert_eq!(room_tick(), 0);
        room_let_go(5);
        assert_eq!(send(1, &inputs_bytes(&[Input::default()])), Answer::NoSuchPlayer as u32);
        assert_eq!((room_leave(1), room_disagreed(1), super::kept(1)), (0, 0, None));
        assert_eq!((stepped_for(1), super::welcome(1)), (None, None));
    })
    .join()
    .unwrap();
}

#[test]
fn the_layout_handed_over_is_the_protocol_the_most_bytes_and_the_tick_rate() {
    let numbers: Vec<u32> = layout().as_chunks::<4>().0.iter().map(|chunk| u32::from_le_bytes(*chunk)).collect();
    assert_eq!(numbers, [PROTOCOL, u32::try_from(MESSAGE_MOST).unwrap(), TICK_HZ]);
}
