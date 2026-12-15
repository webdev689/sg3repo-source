use crate::browser::{FromRoom, Welcome, dress_bytes, hello_bytes, inputs_bytes, read_from_room};
use crate::to_room::FROM_A_BROWSER;
use crate::wire::to_room::{
    ToRoom as WireToRoom, ToRoomArgs, ToRoomBody, finish_to_room_buffer, root_as_to_room_with_opts,
};
use crate::{MESSAGE_MOST, PROTOCOL, ToRoom, Unread, read_to_room, snapshot_bytes, welcome_bytes};
use flatbuffers::{FlatBufferBuilder, InvalidFlatbuffer};
use room::{DRESS_MOST, Input, SNAPSHOT_EVERY};
use rules::TICK_HZ;
use walker::course::START;
use walker::{Body, Controls, Mode, Over};

/// Inputs numbered from `first`, each with its own controls, a zero of either sign and each flag held among them.
fn inputs(first: u32, count: u32) -> Vec<Input> {
    let controls = |n: u32| Controls {
        forward: -0.0,
        sideways: f64::from(n) / 8.0,
        yaw: f64::from(n) * 0.7,
        run: n.is_multiple_of(2),
        crouch: n.is_multiple_of(3),
        jump: n.is_multiple_of(5),
    };
    (first..first + count).map(|n| Input { sequence: n, seen: u64::from(n) * 3, controls: controls(n) }).collect()
}

fn bits(inputs: &[Input]) -> Vec<(u32, u64, [u64; 6])> {
    inputs.iter().map(|input| (input.sequence, input.seen, input.controls.to_floats().map(f64::to_bits))).collect()
}

/// A body going over a lip, every number its own, a zero below zero among them.
const OVER: Body = Body {
    x: -0.0,
    y: 1.5,
    z: 0.25,
    vx: 0.125,
    vy: -3.0,
    vz: 4.5,
    facing: -2.75,
    mode: Mode::Vault,
    crouched: true,
    settled: 3,
    over: Over { from: [1.0, 2.0, 3.0], to: [-4.0, -5.0, 6.0], lip: 1.2, elapsed: 7, ticks: 11 },
};

/// A ticket as the accounts write one: 64 hexadecimal digits.
const TICKET: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

#[test]
fn a_hello_is_read_as_the_page_wrote_it() {
    assert_eq!(read_to_room(&hello_bytes(PROTOCOL, TICKET)), Ok(ToRoom::Hello { protocol: PROTOCOL }));
    assert_eq!(read_to_room(&hello_bytes(PROTOCOL, "")), Ok(ToRoom::Hello { protocol: PROTOCOL }), "alone");
}

#[test]
fn a_hello_with_its_ticket_is_well_within_an_honest_message_s_size() {
    let hello = hello_bytes(PROTOCOL, TICKET);
    assert!(hello.len() * 2 < FROM_A_BROWSER.max_apparent_size, "{} bytes", hello.len());
}

#[test]
fn inputs_are_read_as_the_page_wrote_them_to_the_bit() {
    let sent = inputs(41, 8);
    let Ok(ToRoom::Inputs(read)) = read_to_room(&inputs_bytes(&sent)) else { panic!("the inputs were not read") };
    assert_eq!(bits(&read), bits(&sent));
}

#[test]
fn a_dress_is_read_as_the_page_wrote_it_and_the_longest_is_well_within_an_honest_message_s_size() {
    let dress = r#"{"body":"unisex","skin":"skin_mid","outfit":"usc_patrol","helmet":true,"sight":"optic"}"#;
    assert_eq!(read_to_room(&dress_bytes(dress)), Ok(ToRoom::Dress(dress.into())));
    let longest = dress_bytes(&"a".repeat(DRESS_MOST));
    assert!(longest.len() < FROM_A_BROWSER.max_apparent_size, "{} bytes", longest.len());
    assert!(matches!(read_to_room(&longest), Ok(ToRoom::Dress(read)) if read.len() == DRESS_MOST));
}

#[test]
fn a_welcome_is_read_as_the_room_wrote_it() {
    let welcome = Welcome { protocol: PROTOCOL, player: 3, tick_hz: TICK_HZ, snapshot_every: SNAPSHOT_EVERY };
    assert_eq!(read_from_room(&welcome_bytes(3)), Some(FromRoom::Welcome(welcome)));
}

#[test]
fn a_snapshot_is_read_as_the_room_wrote_it() {
    let snapshot = room::Snapshot {
        tick: 12,
        base: 8,
        acknowledged: 7,
        bodies: vec![(2, OVER), (5, START)],
        gone: vec![4, 9],
        dressed: vec![(2, r#"{"outfit":"meridian"}"#.into()), (5, String::new())],
    };
    let Some(FromRoom::Snapshot(read)) = read_from_room(&snapshot_bytes(&snapshot)) else { panic!("not read") };
    assert_eq!(read, snapshot);
    assert!(read.bodies[0].1.x.is_sign_negative(), "a negative zero came back positive");
}

#[test]
fn every_mode_crosses_and_a_snapshot_holding_a_body_that_is_none_is_not_read() {
    let holding = |body: Body| room::Snapshot {
        tick: 2,
        base: 0,
        acknowledged: 0,
        bodies: vec![(1, body)],
        gone: vec![],
        dressed: vec![],
    };
    for mode in Mode::ALL {
        let read = read_from_room(&snapshot_bytes(&holding(Body { mode, ..OVER })));
        let Some(FromRoom::Snapshot(read)) = read else { panic!("{mode:?} not read") };
        assert_eq!(read.bodies[0].1.mode, mode);
    }
    let mut bytes = snapshot_bytes(&holding(OVER));
    // The mode stands just before the crouch's flag, the last of the body's numbers before its padding.
    let ticks = bytes.windows(8).position(|window| window == [7, 0, 0, 0, 11, 0, 0, 0]).unwrap();
    assert_eq!(bytes[ticks + 8], Mode::Vault as u8);
    bytes[ticks + 8] = 4;
    assert_eq!(read_from_room(&bytes), None);
    let not_finite = holding(Body { over: Over { lip: f64::NAN, ..OVER.over }, ..OVER });
    assert_eq!(read_from_room(&snapshot_bytes(&not_finite)), None, "nor one holding a number that is not finite");
}

#[test]
fn the_size_limit_is_an_honest_message_of_eight_inputs_exactly() {
    let eight = inputs_bytes(&inputs(1, 8));
    assert!(root_as_to_room_with_opts(&FROM_A_BROWSER, &eight).is_ok());
    let tighter =
        flatbuffers::VerifierOptions { max_apparent_size: FROM_A_BROWSER.max_apparent_size - 1, ..FROM_A_BROWSER };
    let refused = root_as_to_room_with_opts(&tighter, &eight).err();
    assert!(matches!(refused, Some(InvalidFlatbuffer::ApparentSizeTooLarge)), "{refused:?}");
    assert!(eight.len() < MESSAGE_MOST / 2, "8 inputs take {} bytes", eight.len());
}

#[test]
fn a_ninth_input_is_refused_before_any_is_read() {
    let refused = read_to_room(&inputs_bytes(&inputs(1, 9)));
    assert_eq!(refused, Err(Unread::Refused(InvalidFlatbuffer::ApparentSizeTooLarge)));
}

#[test]
fn a_vector_longer_than_its_message_is_refused() {
    let mut bytes = inputs_bytes(&inputs(0x5aa5_5aa5, 1));
    let sequence = bytes.windows(4).position(|window| window == 0x5aa5_5aa5_u32.to_le_bytes()).unwrap();
    // The vector's length stands just before its first input.
    bytes[sequence - 4..sequence].copy_from_slice(&0x00ff_ffff_u32.to_le_bytes());
    assert!(matches!(read_to_room(&bytes), Err(Unread::Refused(_))), "{:?}", read_to_room(&bytes));
}

#[test]
fn a_message_over_the_most_bytes_is_refused_before_it_is_read() {
    let mut bytes = inputs_bytes(&inputs(1, 1));
    bytes.resize(MESSAGE_MOST + 1, 0);
    assert_eq!(read_to_room(&bytes), Err(Unread::TooBig(MESSAGE_MOST + 1)));
}

#[test]
fn fewer_bytes_than_an_identifier_are_refused_without_a_panic() {
    let hello = hello_bytes(PROTOCOL, TICKET);
    for length in 0..8 {
        assert_eq!(read_to_room(&hello[..length]), Err(Unread::NotToARoom), "{length} bytes");
    }
}

#[test]
fn a_room_s_own_message_is_not_read_as_one_to_a_room() {
    assert_eq!(read_to_room(&welcome_bytes(1)), Err(Unread::NotToARoom));
}

#[test]
fn a_message_with_no_body_is_unknown() {
    let mut builder = FlatBufferBuilder::new();
    let message = WireToRoom::create(&mut builder, &ToRoomArgs { body_type: ToRoomBody::NONE, body: None });
    finish_to_room_buffer(&mut builder, message);
    assert_eq!(read_to_room(builder.finished_data()), Err(Unread::Unknown));
}

/// A hello as this build's pages write it, kept as bytes: protocol 0x1234_5678 and the ticket "t". The handshake never
/// moves, so a room of any later build still reads which protocol a page of this one speaks, and has it reload.
const HELLO_OF_AN_OLDER_PAGE: [u8; 56] = [
    16, 0, 0, 0, 83, 71, 84, 82, 8, 0, 12, 0, 7, 0, 8, 0, 8, 0, 0, 0, 0, 0, 0, 1, 12, 0, 0, 0, 8, 0, 12, 0, 4, 0, 8, 0,
    8, 0, 0, 0, 120, 86, 52, 18, 4, 0, 0, 0, 1, 0, 0, 0, 116, 0, 0, 0,
];

#[test]
fn a_hello_from_a_page_of_an_older_build_is_still_read() {
    assert_eq!(read_to_room(&HELLO_OF_AN_OLDER_PAGE), Ok(ToRoom::Hello { protocol: 0x1234_5678 }));
}

fn u32_at(bytes: &[u8], at: usize) -> u32 {
    u32::from_le_bytes(bytes[at..at + 4].try_into().unwrap())
}

/// Where field `index` of the table at `table` stands, found by hand as FlatBuffers lays a table out, with no code
/// flatc made: the table starts with how far back its vtable is, and the vtable lists each field's offset after two
/// sizes.
fn field_at(bytes: &[u8], table: usize, index: usize) -> usize {
    let back = i64::from(i32::from_le_bytes(bytes[table..table + 4].try_into().unwrap()));
    let vtable = usize::try_from(i64::try_from(table).unwrap() - back).unwrap();
    let slot = vtable + 4 + 2 * index;
    let offset = u16::from_le_bytes(bytes[slot..slot + 2].try_into().unwrap());
    assert_ne!(offset, 0, "field {index} is left out");
    table + usize::from(offset)
}

#[test]
fn a_welcome_s_protocol_stands_where_a_page_of_any_build_reads_it() {
    let bytes = welcome_bytes(7);
    let root = usize::try_from(u32_at(&bytes, 0)).unwrap();
    assert_eq!(bytes[field_at(&bytes, root, 0)], 1, "the welcome is the union's first member");
    let body = field_at(&bytes, root, 1);
    let welcome = body + usize::try_from(u32_at(&bytes, body)).unwrap();
    assert_eq!(u32_at(&bytes, field_at(&bytes, welcome, 0)), PROTOCOL, "and its protocol its first field");
}
