use super::*;
use protocol::browser::{FromRoom, Welcome, hello_bytes, inputs_bytes, read_from_room};
use room::{Input, PLAYERS_MOST, SNAPSHOT_EVERY};
use rules::layout::PROBE_FLOATS;
use rules::{Controls, Probe, TICK_HZ};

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

fn bits(probe: &Probe) -> [u64; PROBE_FLOATS] {
    probe.to_floats().map(f64::to_bits)
}

/// One browser: its player, the inputs it sent, the probe it foresaw after each (from none), and the tick of the
/// newest snapshot it holds. It foresees with the rules crate's step, which the rules' own door matches to the bit
/// (its tests).
struct Browser {
    player: u32,
    sent: Vec<Input>,
    foreseen: Vec<Probe>,
    seen: u64,
}

#[test]
fn a_page_s_prediction_is_the_room_s_own_body_to_the_bit_through_the_door() {
    room_open();
    let mut browsers: Vec<Browser> = (0..2)
        .map(|_| Browser { player: room_join(), sent: Vec::new(), foreseen: vec![Probe::default()], seen: 0 })
        .collect();
    for browser in &browsers {
        assert_eq!(send(browser.player, &hello_bytes(PROTOCOL, "")), Answer::Taken as u32);
    }
    // Pushes, a slant, axes past their range and one that is no number, and letting go.
    let held = [(1.0, 0.0), (0.3, -0.7), (7.0, f64::NAN), (0.0, -0.0)];
    let mut checked = 0;
    for tick in 0..180 {
        for (index, browser) in browsers.iter_mut().enumerate() {
            let (x, y) = held[(tick / 20 + index) % held.len()];
            let controls = Controls { x, y };
            let sequence = u32::try_from(browser.sent.len()).unwrap() + 1;
            let next = rules::step(browser.foreseen.last().unwrap(), &controls);
            browser.foreseen.push(next);
            browser.sent.push(Input { sequence, seen: browser.seen, controls });
            // The newest 8 again each time, as a page on a lossy link sends them.
            let newest = &browser.sent[browser.sent.len().saturating_sub(8)..];
            assert_eq!(send(browser.player, &inputs_bytes(newest)), Answer::Taken as u32);
        }
        if room_tick() == 1 {
            for browser in &mut browsers {
                let message = snapshot_for(browser.player).unwrap();
                let Some(FromRoom::Snapshot(snapshot)) = read_from_room(&message) else { panic!("no snapshot") };
                let own = snapshot.bodies.iter().find(|(player, _)| *player == browser.player).unwrap();
                let foreseen = &browser.foreseen[usize::try_from(snapshot.acknowledged).unwrap()];
                assert_eq!(bits(&own.1), bits(foreseen), "tick {}", snapshot.tick);
                browser.seen = snapshot.tick;
                checked += 1;
            }
        }
    }
    assert_eq!(checked, 2 * 180 / SNAPSHOT_EVERY);
}

#[test]
fn each_answer_comes_back_as_the_number_the_host_reads() {
    room_open();
    let player = room_join();
    let input = |sequence| Input { sequence, ..Input::default() };
    assert_eq!(send(player, &hello_bytes(PROTOCOL, "")), 0, "taken");
    assert_eq!(send(player, &[1, 2, 3]), 1, "not a message");
    assert_eq!(send(player, &inputs_bytes(&[input(1)])), 0, "taken");
    assert_eq!(send(player, &inputs_bytes(&[input(3)])), 2, "out of order");
    assert_eq!(send(player + 1, &inputs_bytes(&[input(1)])), 3, "no such player");
    assert_eq!(send(player + 1, &hello_bytes(PROTOCOL, "")), 3, "no such player");
    assert_eq!(send(player + 1, &inputs_bytes(&[])), 3, "no such player");
    assert_eq!(send(player, &vec![0; MESSAGE_MOST + 1]), 4, "too big");
    assert_eq!(send(player, &hello_bytes(PROTOCOL ^ 1, "")), 5, "refused");
}

#[test]
fn the_last_input_received_moves_only_with_an_input_the_room_had_not_had() {
    room_open();
    let player = room_join();
    let input = |sequence| Input { sequence, ..Input::default() };
    assert_eq!(room_received(player), 0);
    send(player, &inputs_bytes(&[input(1), input(2)]));
    send(player, &inputs_bytes(&[input(2)]));
    send(player, &inputs_bytes(&[]));
    send(player, &hello_bytes(PROTOCOL, ""));
    assert_eq!(room_received(player), 2);
    assert_eq!(room_received(player + 1), 0, "no such player");
}

#[test]
fn a_welcome_names_the_player_the_protocol_and_the_room_s_rates() {
    room_open();
    let player = room_join();
    let welcome = Welcome { protocol: PROTOCOL, player, tick_hz: TICK_HZ, snapshot_every: SNAPSHOT_EVERY };
    assert_eq!(read_from_room(&super::welcome(player).unwrap()), Some(FromRoom::Welcome(welcome)));
    assert_eq!(super::welcome(player + 1), None);
}

#[test]
fn a_full_room_joins_no_one_and_leaving_answers_for_players_in_it() {
    room_open();
    let players: Vec<u32> = (0..PLAYERS_MOST).map(|_| room_join()).collect();
    assert!(players.iter().all(|&player| player != 0));
    assert_eq!(room_join(), 0, "full");
    assert_eq!((room_leave(players[0]), room_leave(players[0])), (1, 0));
}

#[test]
fn ticks_let_go_move_the_room_s_clock_on() {
    room_open();
    let player = room_join();
    room_let_go(41);
    assert_eq!(room_tick(), 1);
    let Some(FromRoom::Snapshot(snapshot)) = read_from_room(&snapshot_for(player).unwrap()) else { panic!("none") };
    assert_eq!(snapshot.tick, 42);
}

#[test]
fn opening_a_room_again_starts_it_empty() {
    room_open();
    let player = room_join();
    room_tick();
    room_open();
    assert_eq!(snapshot_for(player), None);
    assert_eq!(room_join(), 1);
}

#[test]
fn a_room_never_opened_answers_for_no_one() {
    // A thread of its own, whose room no other test opened.
    std::thread::spawn(|| {
        assert_eq!(room_join(), 0);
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
