use crate::browser::{FromRoom, Welcome, hello_bytes, inputs_bytes, read_from_room, wire_input};
use crate::to_room::FROM_A_BROWSER;
use crate::wire::to_room::{
    Acts, ActsArgs, Inputs, InputsArgs, ToRoom as WireToRoom, ToRoomArgs, ToRoomBody, finish_to_room_buffer,
    root_as_to_room_with_opts,
};
use crate::{
    ACTS_MOST, MESSAGE_MOST, PROTOCOL, ToRoom, Unread, options_from_bits, read_to_room, stepped_bytes, welcome_bytes,
};
use flatbuffers::{FlatBufferBuilder, InvalidFlatbuffer};
use mission::{Act, Command, Held, Options};
use room::{Input, Stepped};
use rules::TICK_HZ;

/// Inputs numbered from `first`, each holding its own numbers, a zero below zero among them, each flag held, a look
/// on some and acts of every shape on others.
fn inputs(first: u32, count: u32) -> Vec<Input> {
    let acts = |n: u32| match n % 4 {
        0 => vec![Act::Command(Command::ALL[n as usize % Command::ALL.len()]), Act::Pause],
        1 => vec![
            Act::Look { look: [3, 5, 0, 1, 2, 3, 1] },
            Act::History { origin: 8, path: 5 },
            Act::Pledge { origin: 8, path: 5, foundry: 3 },
            Act::WearTitle { title: 26 },
        ],
        2 => vec![
            Act::Options(Options { assist: true, story: false, steady: true }),
            Act::Account { alias: "Kes".into() },
            Act::Commission { name: "Lost Signal".into(), livery: 47, interior: Some(31) },
            Act::Module { module: 2, level: 3 },
            Act::Ordnance { ordnance: 1, rank: 4 },
            Act::Wardrobe { outfit: 4, headset: 3 },
        ],
        _ if n % 8 == 3 => vec![Act::Call { piece: 2 }, Act::Bring { place: 3, ordnance: 5 }],
        _ => vec![],
    };
    let tick = |n: u32| mission::Input {
        held: Held {
            x: -0.0,
            z: f64::from(n) / 16.0,
            turn: f64::from(n) * 0.07,
            tilt: f64::from(n) * -0.015,
            sprint: n.is_multiple_of(2),
            aim: n.is_multiple_of(3),
            fire: n.is_multiple_of(5),
            interact: n.is_multiple_of(7),
            brake: n.is_multiple_of(11),
            mend: n.is_multiple_of(13),
            orbitals: n.is_multiple_of(17),
        },
        look: n.is_multiple_of(2).then(|| (f64::from(n) * 0.3, -0.0)),
        acts: acts(n),
    };
    (first..first + count).map(|n| Input { sequence: n, fingerprint: u64::from(n) << 40 | 7, tick: tick(n) }).collect()
}

/// An input as compared: its numbers by their bits, so a zero's sign counts.
type Bits = (u32, u64, [u64; 4], Option<[u64; 2]>, [bool; 7], Vec<Act>);

fn bits(inputs: &[Input]) -> Vec<Bits> {
    let read = |input: &Input| {
        let Held { x, z, turn, tilt, sprint, aim, fire, interact, brake, mend, orbitals } = input.tick.held;
        let look = input.tick.look.map(|(yaw, pitch)| [yaw.to_bits(), pitch.to_bits()]);
        let numbers = [x, z, turn, tilt].map(f64::to_bits);
        let keys = [sprint, aim, fire, interact, brake, mend, orbitals];
        (input.sequence, input.fingerprint, numbers, look, keys, input.tick.acts.clone())
    };
    inputs.iter().map(read).collect()
}

/// A message of `inputs`, with no acts of their own, and the acts given, as a page might write them or as none would.
fn with_acts(inputs: &[Input], acts: &[(u32, &str)]) -> Vec<u8> {
    let mut builder = FlatBufferBuilder::new();
    let wire: Vec<_> = inputs.iter().map(wire_input).collect();
    let made = Some(builder.create_vector(&wire));
    let acts: Vec<_> = acts
        .iter()
        .map(|(sequence, json)| {
            let json = Some(builder.create_string(json));
            Acts::create(&mut builder, &ActsArgs { sequence: *sequence, json })
        })
        .collect();
    let acts = Some(builder.create_vector(&acts));
    let body = Inputs::create(&mut builder, &InputsArgs { inputs: made, acts }).as_union_value();
    let message = WireToRoom::create(&mut builder, &ToRoomArgs { body_type: ToRoomBody::Inputs, body: Some(body) });
    finish_to_room_buffer(&mut builder, message);
    builder.finished_data().to_vec()
}

/// An input holding nothing.
fn bare(sequence: u32) -> Input {
    Input { sequence, ..Input::default() }
}

/// Acts of exactly `ACTS_MOST` bytes: an alias no run takes, padded.
fn longest_acts() -> String {
    let acts = format!("[{{\"account\":\"{}\"}}]", "x".repeat(ACTS_MOST - 16));
    assert_eq!(acts.len(), ACTS_MOST);
    acts
}

/// A ticket as the accounts write one: 64 hexadecimal digits.
const TICKET: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const OPTIONS: Options = Options { assist: true, story: false, steady: true };

#[test]
fn a_hello_is_read_as_the_page_wrote_it() {
    assert_eq!(
        read_to_room(&hello_bytes(PROTOCOL, TICKET, OPTIONS)),
        Ok(ToRoom::Hello { protocol: PROTOCOL, options: OPTIONS })
    );
    let alone = read_to_room(&hello_bytes(PROTOCOL, "", Options::default()));
    assert_eq!(alone, Ok(ToRoom::Hello { protocol: PROTOCOL, options: Options::default() }));
    for bits in 0..8 {
        let options = options_from_bits(bits);
        assert_eq!(
            read_to_room(&hello_bytes(PROTOCOL, TICKET, options)),
            Ok(ToRoom::Hello { protocol: PROTOCOL, options })
        );
    }
    assert_eq!(options_from_bits(0xff), Options { assist: true, story: true, steady: true }, "no other bit counts");
}

#[test]
fn a_hello_with_its_ticket_is_well_within_an_honest_message_s_size() {
    let hello = hello_bytes(PROTOCOL, TICKET, OPTIONS);
    assert!(hello.len() * 2 < FROM_A_BROWSER.max_apparent_size, "{} bytes", hello.len());
}

#[test]
fn inputs_are_read_as_the_page_wrote_them_to_the_bit() {
    let sent = inputs(41, 8);
    let Ok(ToRoom::Inputs(read)) = read_to_room(&inputs_bytes(&sent)) else { panic!("the inputs were not read") };
    assert_eq!(bits(&read), bits(&sent));
    assert!(read.iter().any(|input| input.tick.acts.len() == 2) && read.iter().any(|input| input.tick.look.is_none()));
}

#[test]
fn armory_and_blade_actions_reach_the_room_on_their_input_ticks() {
    let mut sent = inputs(31, 3);
    sent[0].tick.acts = vec![Act::Armory { foundry: mission::tables::Gun::Dorset, variant: 9, sight: 0 }];
    let moves = [Command::Quick, Command::Blade];
    for (input, command) in sent[1..].iter_mut().zip(moves) {
        input.tick.acts = vec![Act::Command(command)];
    }
    let browser = [
        (31, r#"[{"armory":{"foundry":"Dorset","variant":9,"sight":0}}]"#),
        (32, r#"["quick"]"#),
        (33, r#"["blade"]"#),
    ];
    for bytes in [inputs_bytes(&sent), with_acts(&sent, &browser)] {
        let Ok(ToRoom::Inputs(read)) = read_to_room(&bytes) else { panic!("unreadable weapon input") };
        assert_eq!(bits(&read), bits(&sent));
    }
}

#[test]
fn orbital_choices_and_throws_retain_their_individual_input_ticks() {
    let mut sent = inputs(17, 8);
    let actions = [
        Command::SelectGatling,
        Command::Ordnance,
        Command::SelectSupply,
        Command::CancelOrbital,
        Command::SelectStrike,
        Command::Ordnance,
        Command::SelectBoost,
        Command::Ordnance,
    ];
    for (input, command) in sent.iter_mut().zip(actions) {
        input.tick.acts = vec![Act::Command(command)];
    }
    let browser = [
        (17, r#"["selectGatling"]"#),
        (18, r#"["ordnance"]"#),
        (19, r#"["selectSupply"]"#),
        (20, r#"["cancelOrbital"]"#),
        (21, r#"["selectStrike"]"#),
        (22, r#"["ordnance"]"#),
        (23, r#"["selectBoost"]"#),
        (24, r#"["ordnance"]"#),
    ];
    for bytes in [inputs_bytes(&sent), with_acts(&sent, &browser)] {
        let Ok(ToRoom::Inputs(read)) = read_to_room(&bytes) else { panic!("unreadable orbital input") };
        assert_eq!(bits(&read), bits(&sent));
    }
}

#[test]
fn numbers_that_are_none_read_as_the_page_s_run_would_take_them_and_such_a_look_is_none() {
    let mut sent = bare(1);
    sent.tick.held = Held { x: f64::NAN, z: f64::INFINITY, turn: f64::NEG_INFINITY, tilt: 0.5, ..Held::default() };
    sent.tick.look = Some((f64::NAN, 0.0));
    let Ok(ToRoom::Inputs(read)) = read_to_room(&inputs_bytes(&[sent])) else { panic!("not read") };
    assert_eq!(
        (read[0].tick.held.x, read[0].tick.held.z, read[0].tick.held.turn, read[0].tick.held.tilt),
        (0.0, 0.0, 0.0, 0.5)
    );
    assert_eq!(read[0].tick.look, None);
}

#[test]
fn a_move_past_any_honest_page_s_is_held_where_the_run_stays_a_number() {
    let mut sent = bare(1);
    sent.tick.held = Held { x: f64::MAX, z: f64::MAX, turn: -f64::MAX, tilt: 1.5, ..Held::default() };
    let Ok(ToRoom::Inputs(read)) = read_to_room(&inputs_bytes(&[sent])) else { panic!("not read") };
    assert_eq!(
        (read[0].tick.held.x, read[0].tick.held.z, read[0].tick.held.turn, read[0].tick.held.tilt),
        (4.0, 4.0, -4.0, 1.5)
    );
}

#[test]
fn acts_no_page_s_run_took_are_refused() {
    let two = [bare(1), bare(2)];
    assert!(read_to_room(&with_acts(&two, &[(2, "[\"use\",{\"retry\":true}]")])).is_ok());
    for (acts, why) in [
        (vec![(3, "[\"use\"]")], "for an input the message does not hold"),
        (vec![(1, "[\"use\"]"), (1, "[\"pause\"]")], "a second for one input"),
        (vec![(1, "[\"use\"")], "not JSON"),
        (vec![(1, "[\"fly\"]")], "an act no run knows"),
        (vec![(1, "{\"use\":1}")], "not a list"),
    ] {
        assert_eq!(read_to_room(&with_acts(&two, &acts)), Err(Unread::NotActs), "{why}");
    }
    let longest = longest_acts();
    assert!(read_to_room(&with_acts(&two, &[(1, &longest)])).is_ok(), "the longest");
    let longer = format!("{} ", longest);
    assert_eq!(read_to_room(&with_acts(&two, &[(1, &longer)])), Err(Unread::NotActs), "a byte longer");
}

#[test]
fn a_welcome_is_read_as_the_room_wrote_it() {
    let welcome = |saved: Option<&str>| Welcome {
        protocol: PROTOCOL,
        player: 3,
        tick_hz: TICK_HZ,
        saved: saved.map(String::from),
        seed: 0xdead_beef,
    };
    let saved = "{\"version\":3,\"save\":\"vault\"}";
    assert_eq!(
        read_from_room(&welcome_bytes(3, Some(saved), 0xdead_beef)),
        Some(FromRoom::Welcome(welcome(Some(saved))))
    );
    assert_eq!(read_from_room(&welcome_bytes(3, None, 0xdead_beef)), Some(FromRoom::Welcome(welcome(None))));
}

#[test]
fn a_run_s_standing_is_read_as_the_room_wrote_it() {
    let stepped = Stepped { sequence: 0xffff_fffe, fingerprint: 0x8000_0000_0000_0001 };
    assert_eq!(read_from_room(&stepped_bytes(stepped)), Some(FromRoom::Stepped(stepped)));
}

#[test]
fn the_size_limit_is_an_honest_message_of_eight_inputs_with_the_longest_acts_exactly() {
    let eight: Vec<Input> = (1..=8).map(bare).collect();
    let longest = longest_acts();
    let acts: Vec<(u32, &str)> = (1..=8).map(|sequence| (sequence, longest.as_str())).collect();
    let most = with_acts(&eight, &acts);
    assert!(root_as_to_room_with_opts(&FROM_A_BROWSER, &most).is_ok());
    let tighter =
        flatbuffers::VerifierOptions { max_apparent_size: FROM_A_BROWSER.max_apparent_size - 1, ..FROM_A_BROWSER };
    let refused = root_as_to_room_with_opts(&tighter, &most).err();
    assert!(matches!(refused, Some(InvalidFlatbuffer::ApparentSizeTooLarge)), "{refused:?}");
    assert!(most.len() * 4 / 3 < MESSAGE_MOST, "8 inputs with the longest acts take {} bytes", most.len());
}

#[test]
fn a_ninth_input_or_a_ninth_acts_is_refused_before_any_is_read() {
    let refused = read_to_room(&inputs_bytes(&(1..=9).map(bare).collect::<Vec<_>>()));
    assert!(matches!(refused, Err(Unread::Refused(_) | Unread::TooMany(9))), "{refused:?}");
    let nine: Vec<(u32, &str)> = (1..=9).map(|_| (1, "[]")).collect();
    let refused = read_to_room(&with_acts(&[bare(1)], &nine));
    assert_eq!(refused, Err(Unread::Refused(InvalidFlatbuffer::TooManyTables)));
}

#[test]
fn a_vector_longer_than_its_message_is_refused() {
    let mut bytes = inputs_bytes(&[bare(0x5aa5_5aa5)]);
    let sequence = bytes.windows(4).position(|window| window == 0x5aa5_5aa5_u32.to_le_bytes()).unwrap();
    // The vector's length stands just before its first input.
    let length = sequence - 4;
    bytes[length..length + 4].copy_from_slice(&0x00ff_ffff_u32.to_le_bytes());
    assert!(matches!(read_to_room(&bytes), Err(Unread::Refused(_))), "{:?}", read_to_room(&bytes));
}

#[test]
fn a_message_over_the_most_bytes_is_refused_before_it_is_read() {
    let mut bytes = inputs_bytes(&[bare(1)]);
    bytes.resize(MESSAGE_MOST + 1, 0);
    assert_eq!(read_to_room(&bytes), Err(Unread::TooBig(MESSAGE_MOST + 1)));
}

#[test]
fn fewer_bytes_than_an_identifier_are_refused_without_a_panic() {
    let hello = hello_bytes(PROTOCOL, TICKET, OPTIONS);
    for length in 0..8 {
        assert_eq!(read_to_room(&hello[..length]), Err(Unread::NotToARoom), "{length} bytes");
    }
}

#[test]
fn a_room_s_own_message_is_not_read_as_one_to_a_room() {
    assert_eq!(read_to_room(&welcome_bytes(1, None, 2)), Err(Unread::NotToARoom));
}

#[test]
fn a_message_with_no_body_is_unknown() {
    let mut builder = FlatBufferBuilder::new();
    let message = WireToRoom::create(&mut builder, &ToRoomArgs { body_type: ToRoomBody::NONE, body: None });
    finish_to_room_buffer(&mut builder, message);
    assert_eq!(read_to_room(builder.finished_data()), Err(Unread::Unknown));
}

/// A hello as the pages of an older build wrote it, kept as bytes: protocol 0x1234_5678 and the ticket "t", with no
/// settings. The handshake never moves, so a room of any later build still reads which protocol a page of an older
/// one speaks, and has it reload.
const HELLO_OF_AN_OLDER_PAGE: [u8; 56] = [
    16, 0, 0, 0, 83, 71, 84, 82, 8, 0, 12, 0, 7, 0, 8, 0, 8, 0, 0, 0, 0, 0, 0, 1, 12, 0, 0, 0, 8, 0, 12, 0, 4, 0, 8, 0,
    8, 0, 0, 0, 120, 86, 52, 18, 4, 0, 0, 0, 1, 0, 0, 0, 116, 0, 0, 0,
];

#[test]
fn a_hello_from_a_page_of_an_older_build_is_still_read() {
    let read = read_to_room(&HELLO_OF_AN_OLDER_PAGE);
    assert_eq!(read, Ok(ToRoom::Hello { protocol: 0x1234_5678, options: Options::default() }));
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
    let bytes = welcome_bytes(7, Some("{}"), 9);
    let root = usize::try_from(u32_at(&bytes, 0)).unwrap();
    assert_eq!(bytes[field_at(&bytes, root, 0)], 1, "the welcome is the union's first member");
    let body = field_at(&bytes, root, 1);
    let welcome = body + usize::try_from(u32_at(&bytes, body)).unwrap();
    assert_eq!(u32_at(&bytes, field_at(&bytes, welcome, 0)), PROTOCOL, "and its protocol its first field");
}
