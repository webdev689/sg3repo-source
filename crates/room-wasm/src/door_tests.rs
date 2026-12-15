use super::*;
use combat::layout::{ARMS_LANDED, FIGHTER_ARMS};
use combat::{ArmsControls, Ask, Button, Controls, Fighter, Weapon};
use core::f64::consts::FRAC_PI_2;
use protocol::browser::{FromRoom, Welcome, dress_bytes, hello_bytes, inputs_bytes, read_from_room};
use room::{Input, PLAYERS_MOST, SNAPSHOT_EVERY};
use rules::TICK_HZ;
use walker::course::{COURSE, START};

/// Hands a message in through the door as a host does: into reserved bytes, read by the room, released.
fn send(player: u32, message: &[u8]) -> u32 {
    let address = reserve(message.len());
    // SAFETY: bytes just reserved, released once below.
    unsafe { door::bytes_at_mut(address, message.len()) }.copy_from_slice(message);
    // SAFETY: the same bytes, which nothing writes during the call.
    let answer = unsafe { room_input(player, address, message.len()) };
    // SAFETY: what `reserve` returned, released once.
    unsafe { release(address, message.len()) };
    answer
}

/// A fighter's state as it crosses, to the bit: everything but what its arms did in a tick.
fn bits(fighter: &Fighter) -> Vec<u64> {
    fighter.to_floats()[..FIGHTER_ARMS + ARMS_LANDED].iter().map(|number| number.to_bits()).collect()
}

/// One browser: its player, the inputs it sent, the fighter it foresaw after each (from the course's start), and the
/// tick of the newest snapshot it holds. It foresees with combat's step on the course, which combat's own door
/// matches to the bit (its tests).
struct Browser {
    player: u32,
    sent: Vec<Input>,
    foreseen: Vec<Fighter>,
    seen: u64,
}

#[test]
fn a_page_s_prediction_is_the_room_s_own_fighter_to_the_bit_through_the_door() {
    room_open();
    let start = Fighter::standing(START);
    let mut browsers: Vec<Browser> =
        (0..2).map(|_| Browser { player: room_join(0), sent: Vec::new(), foreseen: vec![start], seen: 0 }).collect();
    for browser in &browsers {
        assert_eq!(send(browser.player, &hello_bytes(PROTOCOL, "", false)), Answer::Taken as u32);
    }
    // A walk, a slanting run, a crouch, axes past their range and one that is no number, a leap, and letting go; and
    // each weapon drawn, swung, fired held, aimed, reloaded and put away.
    let walk = walker::Controls { forward: 1.0, yaw: -FRAC_PI_2, ..walker::Controls::default() };
    let held = [
        walk,
        walker::Controls { sideways: -0.7, run: true, ..walk },
        walker::Controls { crouch: true, ..walk },
        walker::Controls { forward: 7.0, sideways: f64::NAN, ..walk },
        walker::Controls { jump: true, ..walk },
        walker::Controls { forward: -0.0, ..walker::Controls::default() },
    ];
    let press = Button { pressed: true, held: true };
    let arms = [
        ArmsControls { ask: Ask::Key(Weapon::Blade), ..ArmsControls::IDLE },
        ArmsControls { swing: Button { pressed: false, held: true }, ..ArmsControls::IDLE },
        ArmsControls { ask: Ask::Key(Weapon::Rifle), swing: press, ..ArmsControls::IDLE },
        ArmsControls { fire: Button { pressed: false, held: true }, aim: true, ..ArmsControls::IDLE },
        ArmsControls { fire: press, reload: true, ..ArmsControls::IDLE },
        ArmsControls { ask: Ask::Ready, ..ArmsControls::IDLE },
    ];
    let mut checked = 0;
    for tick in 0..360 {
        for (index, browser) in browsers.iter_mut().enumerate() {
            let walker = held[(tick / 20 + index) % held.len()];
            // An ask or a press once, as its key goes down; a button held for as long as the walker's controls are.
            let arms = arms[(tick / 60 + index) % arms.len()];
            let once = tick % 60 == 0;
            let arms = ArmsControls {
                ask: if once { arms.ask } else { Ask::Nothing },
                swing: Button { pressed: once && arms.swing.pressed, ..arms.swing },
                fire: Button { pressed: once && arms.fire.pressed, ..arms.fire },
                reload: once && arms.reload,
                ..arms
            };
            let controls = Controls { walker, arms };
            let sequence = u32::try_from(browser.sent.len()).unwrap() + 1;
            let next = combat::step(browser.foreseen.last().unwrap(), &controls, &COURSE);
            browser.foreseen.push(next);
            browser.sent.push(Input { sequence, seen: browser.seen, controls: controls.into() });
            // The newest 8 again each time, as a page on a lossy link sends them.
            let newest = &browser.sent[browser.sent.len().saturating_sub(8)..];
            assert_eq!(send(browser.player, &inputs_bytes(newest)), Answer::Taken as u32);
        }
        if room_tick() == 1 {
            for browser in &mut browsers {
                let message = snapshot_for(browser.player).unwrap();
                let Some(FromRoom::Snapshot(snapshot)) = read_from_room(&message) else { panic!("no snapshot") };
                let own = snapshot.fighters.iter().find(|(player, _)| *player == browser.player).unwrap();
                let foreseen = &browser.foreseen[usize::try_from(snapshot.acknowledged).unwrap()];
                assert_eq!(bits(&own.1), bits(foreseen), "tick {}", snapshot.tick);
                browser.seen = snapshot.tick;
                checked += 1;
            }
        }
    }
    assert_eq!(checked, 2 * 360 / SNAPSHOT_EVERY);
    let foreseen = || browsers.iter().flat_map(|browser| &browser.foreseen);
    for weapon in Weapon::ALL {
        assert!(foreseen().any(|fighter| fighter.arms.ready() == Some(weapon)), "{weapon:?} never came to hand");
    }
    assert!(foreseen().any(|fighter| fighter.arms.did.landed), "no blow landed");
    assert!(foreseen().any(|fighter| fighter.arms.did.shot), "no shot left");
    assert!(foreseen().any(|fighter| fighter.arms.rifle.reloading()), "no magazine changed");
}

/// A world as it crosses, to the bit: all but its hits and what its craft shows, which each step draws anew.
fn crossing(world: &flight::World) -> Vec<u64> {
    use flight::layout::{CRAFT_BEAM, CRAFT_THRUST, HITS_AT};
    let floats = world.to_floats();
    let shown = |at: &usize| (CRAFT_THRUST..=CRAFT_BEAM).contains(at);
    (0..HITS_AT).filter(|at| !shown(at)).map(|at| floats[at].to_bits()).collect()
}

#[test]
fn a_page_s_ship_is_the_room_s_own_world_to_the_bit_through_the_door_and_a_walker_s_input_from_it_is_not_a_message() {
    room_open();
    let pilot = room_join(1);
    let mut foreseen = vec![flight::start()];
    let mut sent = Vec::new();
    let mut checked = 0;
    for tick in 0..240_u32 {
        let held = flight::Controls {
            forward: 1.0,
            yaw: if tick < 120 { 0.3 } else { -0.4 },
            boost: tick % 90 < 30,
            blaster: true,
            missile: tick % 60 == 0,
            ..flight::Controls::default()
        };
        foreseen.push(flight::step(foreseen.last().unwrap(), &held));
        sent.push(Input { sequence: tick + 1, seen: 0, controls: held.into() });
        assert_eq!(send(pilot, &inputs_bytes(&sent[sent.len().saturating_sub(8)..])), Answer::Taken as u32);
        if room_tick() == 1 {
            let Some(FromRoom::Snapshot(snapshot)) = read_from_room(&snapshot_for(pilot).unwrap()) else { panic!() };
            let acknowledged = usize::try_from(snapshot.acknowledged).unwrap();
            let own = crossing(snapshot.world.as_ref().and_then(room::OwnWorld::whole).unwrap());
            assert_eq!(own, crossing(&foreseen[acknowledged]), "tick {}", snapshot.tick);
            checked += 1;
        }
    }
    assert_eq!(checked, 240 / SNAPSHOT_EVERY);
    assert!(
        foreseen.last().unwrap().targets.iter().any(|drone| drone.hp < flight::targets::FULL_HP),
        "no drone struck"
    );
    let walking = Input { sequence: 241, ..Input::default() };
    assert_eq!(send(pilot, &inputs_bytes(&[walking])), Answer::NotAMessage as u32);
}

#[test]
fn each_answer_comes_back_as_the_number_the_host_reads() {
    room_open();
    let player = room_join(0);
    let input = |sequence| Input { sequence, ..Input::default() };
    assert_eq!(send(player, &hello_bytes(PROTOCOL, "", false)), 0, "taken");
    assert_eq!(send(player, &[1, 2, 3]), 1, "not a message");
    assert_eq!(send(player, &inputs_bytes(&[input(1)])), 0, "taken");
    assert_eq!(send(player, &inputs_bytes(&[input(3)])), 2, "out of order");
    assert_eq!(send(player + 1, &inputs_bytes(&[input(1)])), 3, "no such player");
    assert_eq!(send(player + 1, &hello_bytes(PROTOCOL, "", false)), 3, "no such player");
    assert_eq!(send(player + 1, &inputs_bytes(&[])), 3, "no such player");
    assert_eq!(send(player, &vec![0; MESSAGE_MOST + 1]), 4, "too big");
    assert_eq!(send(player, &hello_bytes(PROTOCOL ^ 1, "", false)), 5, "refused");
}

#[test]
fn a_dress_sent_through_the_door_reaches_the_others_snapshots_and_one_no_page_writes_is_not_a_message() {
    room_open();
    let (one, two) = (room_join(0), room_join(0));
    let dress = r#"{"outfit":"meridian"}"#;
    assert_eq!(send(one, &dress_bytes(dress)), Answer::Taken as u32);
    assert_eq!(send(one, &dress_bytes("")), Answer::NotAMessage as u32);
    assert_eq!(send(one + 2, &dress_bytes(dress)), Answer::NoSuchPlayer as u32);
    while room_tick() == 0 {}
    let Some(FromRoom::Snapshot(snapshot)) = read_from_room(&snapshot_for(two).unwrap()) else { panic!("none") };
    assert_eq!(snapshot.dressed, [(one, String::from(dress))]);
}

#[test]
fn the_last_input_received_moves_only_with_an_input_the_room_had_not_had() {
    room_open();
    let player = room_join(0);
    let input = |sequence| Input { sequence, ..Input::default() };
    assert_eq!(room_received(player), 0);
    send(player, &inputs_bytes(&[input(1), input(2)]));
    send(player, &inputs_bytes(&[input(2)]));
    send(player, &inputs_bytes(&[]));
    send(player, &hello_bytes(PROTOCOL, "", false));
    assert_eq!(room_received(player), 2);
    assert_eq!(room_received(player + 1), 0, "no such player");
}

#[test]
fn a_welcome_names_the_player_the_protocol_and_the_room_s_rates() {
    room_open();
    let player = room_join(0);
    let welcome = Welcome { protocol: PROTOCOL, player, tick_hz: TICK_HZ, snapshot_every: SNAPSHOT_EVERY };
    assert_eq!(read_from_room(&super::welcome(player).unwrap()), Some(FromRoom::Welcome(welcome)));
    assert_eq!(super::welcome(player + 1), None);
}

#[test]
fn a_full_room_joins_no_one_and_leaving_answers_for_players_in_it() {
    room_open();
    let players: Vec<u32> = (0..PLAYERS_MOST).map(|_| room_join(0)).collect();
    assert!(players.iter().all(|&player| player != 0));
    assert_eq!(room_join(0), 0, "full");
    assert_eq!((room_leave(players[0]), room_leave(players[0])), (1, 0));
}

#[test]
fn ticks_let_go_move_the_room_s_clock_on() {
    room_open();
    let player = room_join(0);
    room_let_go(41);
    assert_eq!(room_tick(), 1);
    let Some(FromRoom::Snapshot(snapshot)) = read_from_room(&snapshot_for(player).unwrap()) else { panic!("none") };
    assert_eq!(snapshot.tick, 42);
}

#[test]
fn opening_a_room_again_starts_it_empty() {
    room_open();
    let player = room_join(0);
    room_tick();
    room_open();
    assert_eq!(snapshot_for(player), None);
    assert_eq!(room_join(0), 1);
}

#[test]
fn a_room_never_opened_answers_for_no_one() {
    // A thread of its own, whose room no other test opened.
    std::thread::spawn(|| {
        assert_eq!(room_join(0), 0);
        assert_eq!(room_tick(), 0);
        room_let_go(5);
        assert_eq!(send(1, &inputs_bytes(&[Input::default()])), Answer::NoSuchPlayer as u32);
        assert_eq!(room_leave(1), 0);
        assert_eq!((snapshot_for(1), super::welcome(1)), (None, None));
    })
    .join()
    .unwrap();
}

#[test]
fn the_layout_handed_over_is_the_protocol_the_most_bytes_and_the_tick_rate() {
    let numbers: Vec<u32> = layout().as_chunks::<4>().0.iter().map(|chunk| u32::from_le_bytes(*chunk)).collect();
    assert_eq!(numbers, [PROTOCOL, u32::try_from(MESSAGE_MOST).unwrap(), TICK_HZ]);
}
