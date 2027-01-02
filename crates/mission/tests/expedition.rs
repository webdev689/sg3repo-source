//! The Last Shift, controlled by four seats. The field here has closed partitions spanning its width.
//! The first gap is by the relay, the second by the roll. The third gets the squad home from the far side.
mod common;

use common::ground::{self, Bytes, Ground};
use common::party::{Party, USE, number};
use common::{IDLE, PLAIN, SEED, file, ticks};
use mission::expedition::FORM;
use mission::json::{Value, parse};
use mission::land::Land;
use mission::maths::hypot;
use mission::operation::Operation;
use mission::rank::Rank;
use mission::squad::{Commander, Manifest, SEATS};
use mission::tables::{Gun, Kind};
use mission::{Act, Command, Input, Run};

const DROP: [f64; 2] = [-20., 20.];
const RELAY: [f64; 2] = [-20., -20.];
const ROLL: [f64; 2] = [12., -20.];
const RECORDER: [f64; 2] = [36., -20.];
const RELEASE: [f64; 2] = [12., 20.];
const CASE: [f64; 2] = [36., -16.];
const METAL: [f64; 2] = [-20., 0.];

fn field() -> Land {
    let wall = |x, z, depth| (0, [x, 0.5, z], [1., 8., depth], 0.);
    let parts =
        [wall(0., -36.5, 27.), wall(0., 0., 34.), wall(0., 36.5, 27.), wall(24., -36.5, 27.), wall(24., 16.5, 67.)];
    let bytes = ground::bytes(&Ground {
        west: -48,
        north: -48,
        side: 97,
        height: &|_, _| 0.5,
        flags: &|_, _| 2,
        sides: &[(0., 46.), (90., 46.), (180., 46.), (270., 46.)],
        solids: &parts,
    });
    Land::read(&bytes).expect("test ground")
}

fn orders(site: i32, level: i32) -> Vec<u8> {
    // Chart 31 needs a separate transmission after the roll is copied.
    survey(site, level, 31, RELAY)
}

fn survey(site: i32, level: i32, seed: i32, relay: [f64; 2]) -> Vec<u8> {
    let mut out = Bytes::default();
    for word in [FORM, seed, 4, level, site] {
        out.whole(word);
    }
    let point = |out: &mut Bytes, [x, z]: [f64; 2]| {
        out.metres(x);
        out.metres(z);
    };
    point(&mut out, DROP);
    out.turn(0.);
    for at in [DROP, relay, ROLL, RECORDER, RELEASE] {
        point(&mut out, at);
    }
    for at in [[0., -20.], [24., -20.], [0., 20.]] {
        point(&mut out, at);
        out.whole(0);
    }
    let rooms = [DROP, relay, ROLL, RECORDER, RELEASE, METAL, [-36., -20.], [12., 0.], [36., 0.]];
    out.whole(rooms.len() as i32);
    for (i, at) in rooms.into_iter().enumerate() {
        point(&mut out, at);
        out.whole(i.min(5) as i32);
    }
    out.whole(2);
    for (kind, count, at) in [(0, 3, METAL), (2, 1, CASE)] {
        out.whole(kind);
        out.whole(count);
        point(&mut out, at);
    }
    out.0
}

#[test]
fn the_intro_pack_cannot_follow_a_commander_underground() {
    let mut land = field();
    let op = Operation::read(&orders(1, 1), &mut land).expect("an expedition");
    let mut saved = file("Kestrel", Some(Gun::Crimson));
    saved.boost_pack = true;
    saved.cleared = true;
    saved.save = mission::Step::Orbit;
    assert!(!saved.normalized().unwrap().boost_pack);
    let mut run = Run::new(saved, None, PLAIN, SEED);
    run.deploy(land, op);
    assert!(!run.profile.boost_pack);
    assert_eq!(run.available_support(), [false; 4]);
    run.command(Command::SelectBoost);
    assert_eq!(run.support.selected, 0);
    assert!(!run.state_json().contains("boostPack"));
}

fn expedition(seats: usize, site: i32, level: i32) -> Party {
    deploy(seats, &orders(site, level))
}

fn deploy(seats: usize, bytes: &[u8]) -> Party {
    let mut land = field();
    let op = Operation::read(bytes, &mut land).expect("doors can be opened in order");
    let player = Commander { profile: file("Kestrel", Some(Gun::Crimson)), options: PLAIN, kit: None };
    let packs = vec![r#"{"width":6,"height":5,"items":[]}"#; seats].join(",");
    let gun = concat!(
        r#"{"id":"case-X","kind":"weapon","variant":0,"count":1,"width":2,"height":1,"#,
        r#""tier":0,"yield":[0,0,0]}"#
    );
    let guns = (0..seats).map(|seat| gun.replace('X', &seat.to_string())).collect::<Vec<_>>().join(",");
    let metal = r#"{"id":"alloy","kind":"alloy","count":1,"width":1,"height":1,"tier":0,"yield":[0,0,0]}"#;
    let stock = format!(r#"{{"packs":[{packs}],"weapons":[{guns}],"supplies":[{metal}],"perSeat":1}}"#);
    let manifest = Manifest {
        cargo: Some(parse(&stock).expect("field packs")),
        commanders: vec![player; seats],
        mates: Vec::new(),
        soldiers: Vec::new(),
        worlds: Default::default(),
        minds: Default::default(),
    };
    let run = Run::company(land, op, &manifest, SEED).expect("a Company");
    Party { run, seats, here: [true; SEATS], heard: Default::default() }
}

fn read(party: &mut Party, seat: usize) -> Value {
    party.view(seat).get("expedition").expect("an expedition").clone()
}
fn is(party: &mut Party, name: &str, want: bool) {
    for seat in 0..party.seats {
        assert_eq!(read(party, seat).get(name), Some(&Value::Bool(want)), "seat {seat} sees {name}");
    }
}

fn hold(party: &mut Party, seat: usize, at: [f64; 2], seconds: f64) {
    party.put(seat, at);
    party.tick(&[]);
    party.ticks(seconds, &[(seat, USE)]);
}

fn exit_phase(party: &mut Party, expected: &str) {
    for seat in 0..party.seats {
        let state = read(party, seat);
        let phase = state.get("exit").and_then(|exit| exit.get("phase")).and_then(Value::text);
        assert_eq!(phase, Some(expected), "seat {seat} sees the exit");
    }
}

fn transmit(party: &mut Party, seat: usize) {
    exit_phase(party, "locked");
    hold(party, seat, RELAY, 1.8);
    exit_phase(party, "ready");
}

fn collect(party: &mut Party, seat: usize, x: u32) {
    let state = read(party, seat);
    let cargo = state.get("cargo").expect("field pack");
    assert!(cargo.get("source").is_some());
    let pad = number(cargo, "pad") as u32;
    let revision = number(cargo, "revision") as u32;
    let word = (pad << 30) | ((revision & 8191) << 17) | (1 << 15) | 256 | x;
    party.play(&[], &[(seat, Act::Cargo(word))]);
}

fn weapon(state: &Value) -> Option<&Value> {
    let Value::Array(finds) = state.get("finds")? else { return None };
    finds.iter().find(|find| find.get("kind").and_then(Value::text) == Some("weapon"))
}
fn doors(party: &Party) -> [bool; 3] {
    let shut = |x, z| party.run.wall_hit([x - 2., 1.5, z], [1., 0., 0.], 4.).is_some();
    [shut(0., -20.), shut(24., -20.), shut(0., 20.)]
}
fn results(party: &Party) -> Value {
    parse(&party.run.result_json()).expect("results")
}

#[test]
fn the_orders_check_each_door_before_committing_a_crew() {
    let valid = orders(1, 1);
    for bytes in [orders(3, 1), orders(2, 5), valid[..valid.len() - 1].to_vec(), [valid.clone(), vec![0]].concat()] {
        assert!(Operation::read(&bytes, &mut field()).is_none());
    }
    for (word, new) in [(10, 300_000_i32), (16, 36_000), (19, 3), (20, 3), (27, 35), (30, 7), (33, 0)] {
        let mut bytes = valid.clone();
        bytes[4 * word..4 * word + 4].copy_from_slice(&new.to_le_bytes());
        assert!(Operation::read(&bytes, &mut field()).is_none(), "word {word}");
    }
}

#[test]
fn nobody_has_an_orbital_link_indoors() {
    let mut party = expedition(4, 0, 0);
    for seat in 0..4 {
        party.command(seat, Command::SelectSupply);
        party.command(seat, Command::Ordnance);
        party.run.seen_by(seat, |run| {
            assert_eq!(run.available_support(), [false; 4]);
            assert_eq!(run.support.selected, 0);
            assert!(run.support.flight.is_none());
        });
    }
}

#[test]
fn a_relay_charge_waits_for_someone_on_their_feet_and_another_seat_can_guard_it() {
    let mut party = expedition(4, 1, 2);
    assert_eq!(doors(&party), [true; 3]);
    hold(&mut party, 1, RELAY, 0.9);
    assert_eq!(read(&mut party, 0).get("charge"), Some(&Value::Null));
    party.tick(&[]);
    hold(&mut party, 2, RELAY, 0.8);
    assert_eq!(read(&mut party, 1).get("charge"), Some(&Value::Null));
    party.ticks(0.75, &[(2, USE)]);
    let left = number(&read(&mut party, 0), "charge");
    assert!((11.7..12.).contains(&left));
    let warning = read(&mut party, 3);
    assert!(number(warning.get("warning").expect("a warning"), "clock") > 2.);
    for seat in [1, 2] {
        party.put(seat, DROP);
    }
    party.ticks(12.5, &[]);
    assert_eq!(number(&read(&mut party, 3), "charge"), left);
    assert_eq!(doors(&party), [true; 3]);
    party.put(3, RELAY);
    party.ticks(12., &[]);
    is(&mut party, "powered", true);
    assert_eq!(doors(&party), [false, true, true]);
}

#[test]
fn four_seats_share_the_work_take_their_own_cases_and_leave_one_commander_behind() {
    let mut party = expedition(4, 2, 2);
    assert!(weapon(&read(&mut party, 0)).is_none());
    hold(&mut party, 2, ROLL, 3.);
    is(&mut party, "recovered", false);
    hold(&mut party, 1, RELAY, 14.);
    // The breaker and the alloy share a room. A release separates the two holds.
    hold(&mut party, 0, METAL, 2.6);
    hold(&mut party, 0, METAL, 0.6);
    collect(&mut party, 0, 0);
    assert_eq!(number(&results(&party), "alloy"), 3.);
    party.put(2, ROLL);
    party.put(3, RELEASE);
    party.tick(&[]);
    party.ticks(2.7, &[(2, USE), (3, USE)]);
    is(&mut party, "recovered", true);
    is(&mut party, "shortcut", true);
    assert_eq!(doors(&party), [false; 3]);
    transmit(&mut party, 1);
    let supply =
        |party: &mut Party, seat| party.view(seat).get("support").and_then(|support| support.get("crate")).cloned();
    for seat in 0..4 {
        party.put(seat, [RELEASE[0], RELEASE[1] - 6.]);
        assert!(matches!(supply(&mut party, seat), Some(Value::Object(_))));
        party.command(seat, Command::Use);
        assert_eq!(supply(&mut party, seat), Some(Value::Null));
    }
    hold(&mut party, 2, CASE, 1.);
    assert!(weapon(&read(&mut party, 2)).is_none());
    hold(&mut party, 1, RECORDER, 2.2);
    is(&mut party, "opened", true);
    for seat in [0, 1, 3] {
        hold(&mut party, seat, CASE, 0.55);
        collect(&mut party, seat, 1);
        assert!(weapon(&read(&mut party, seat)).expect("case").get("taken").and_then(Value::number).is_some());
    }
    assert_eq!(weapon(&read(&mut party, 2)).expect("case").get("taken"), Some(&Value::Null));
    for seat in [0, 1, 2] {
        party.put(seat, DROP);
    }
    hold(&mut party, 2, DROP, 1.1);
    party.ticks(20., &[]);
    assert_eq!(party.run.ended(), Some(true));
    let result = results(&party);
    assert_eq!(result.get("primary"), Some(&Value::Bool(true)));
    let Some(Value::Array(packs)) = result.get("cargo") else { panic!("cargo") };
    assert_eq!(packs.len(), 4);
    for (seat, pack) in packs.iter().enumerate() {
        let Some(Value::Array(items)) = pack.get("items") else { panic!("items") };
        let mut guns = items.iter().filter(|item| item.get("kind").and_then(Value::text) == Some("weapon"));
        if seat != 2 {
            let gun = guns.next().expect("collected case");
            assert_eq!(gun.get("id").and_then(Value::text), Some(format!("case-{seat}").as_str()));
        }
        assert!(guns.next().is_none());
        let state = read(&mut party, seat);
        let Some(Value::Array(visible)) = state.get("returned") else { panic!("returned") };
        for (pad, held) in visible.iter().enumerate() {
            if pad == seat {
                assert_eq!(Some(held), pack.get("items"));
            } else {
                assert_eq!(held, &Value::Array(Vec::new()));
            }
        }
    }
    let Some(Value::Array(team)) = result.get("team") else { panic!("team") };
    assert_eq!(team[3].get("status").and_then(Value::text), Some("left"));
    assert_eq!(team[2].get("status").and_then(Value::text), Some("standing"));
}

#[test]
fn the_optional_branch_is_optional_and_missing_the_transmat_keeps_the_primary() {
    for home in [true, false] {
        let mut party = expedition(1, 0, 0);
        hold(&mut party, 0, RELAY, 14.);
        // Isolate the breaker before copying. Otherwise the trip opens freight automatically.
        hold(&mut party, 0, METAL, 2.6);
        hold(&mut party, 0, ROLL, 3.);
        transmit(&mut party, 0);
        hold(&mut party, 0, DROP, 1.2);
        if !home {
            party.put(0, RELAY);
        }
        party.ticks(20., &[]);
        assert_eq!(party.run.ended(), Some(home));
        assert_eq!(results(&party).get("primary"), Some(&Value::Bool(true)));
        is(&mut party, "shortcut", false);
        is(&mut party, "opened", false);
        assert_eq!(doors(&party), [false, false, true]);
    }
}

#[test]
fn a_downed_commander_on_the_pad_needs_someone_standing_in_the_ring_to_bring_them_home() {
    for escort in [true, false] {
        let mut party = expedition(4, 0, 1);
        hold(&mut party, 0, RELAY, 14.);
        hold(&mut party, 1, ROLL, 3.);
        transmit(&mut party, 0);
        hold(&mut party, 2, DROP, 1.2);
        party.put(2, [DROP[0] + if escort { 8. } else { 8.1 }, DROP[1]]);
        party.put(3, [-36., 20.]);
        party.fell(3);
        party.put(3, DROP);
        party.ticks(20., &[]);
        assert_eq!(party.run.ended(), Some(escort));
        let result = results(&party);
        assert_eq!(result.get("primary"), Some(&Value::Bool(true)));
        assert_eq!(result.get("won"), Some(&Value::Bool(escort)));
        let Some(Value::Array(team)) = result.get("team") else { panic!("team") };
        let expected = if escort { ["left", "left", "standing", "carried"] } else { ["left"; 4] };
        for (seat, want) in expected.into_iter().enumerate() {
            assert_eq!(team[seat].get("status").and_then(Value::text), Some(want));
        }
    }
}

#[test]
fn the_recorder_calls_a_guard_after_the_warning_and_four_seats_see_the_same_breach() {
    let mut party = expedition(4, 2, 2);
    hold(&mut party, 2, RELAY, 14.);
    hold(&mut party, 1, ROLL, 3.);
    let roll = read(&mut party, 1);
    let alarm = roll.get("warning").expect("approaching the roll draws a patrol");
    hold(&mut party, 3, RECORDER, 2.1);
    let after = read(&mut party, 3);
    let pending = after.get("warning").expect("the first warning remains in place");
    let at = [number(alarm, "x"), number(alarm, "z")];
    assert_eq!([number(pending, "x"), number(pending, "z")], at);
    assert!(number(pending, "clock") < 0.5);
    // Block both the approaching patrol and the roll breach. Each job gets
    // a separate three seconds, even when different soldiers act together.
    for index in 0..2 {
        let active = read(&mut party, 0);
        let w = active.get("warning").expect("announced breach");
        let at = [number(w, "x"), number(w, "z")];
        assert!(at[0] < 24. && hypot(&[at[0] - ROLL[0], at[1] - ROLL[1]]) <= 13.01);
        party.put(0, at);
        if index == 1 {
            assert!(number(w, "clock") > 2.96);
            party.ticks(2.7, &[]);
            assert!(party.run.host.is_empty());
        }
        assert!(party.until(0.6, &[], |crew| {
            let state = read(crew, 0);
            state.get("warning").is_some_and(|w| w != &Value::Null && number(w, "clock") > 2.)
        }));
    }
    let room = read(&mut party, 0);
    let warning = room.get("warning").expect("recorder breach");
    assert!(number(warning, "clock") > 2.96);
    let x = number(warning, "x");
    let z = number(warning, "z");
    assert!(x > 24., "{warning:?}");
    for seat in 1..4 {
        assert_eq!(read(&mut party, seat).get("warning"), Some(warning));
    }
    let input = Input { held: IDLE, look: None, acts: Vec::new() };
    for _ in 0..ticks(2.5) {
        party.run.tick_company([Some(&input); 4]);
    }
    assert!(party.run.host.is_empty());
    for _ in 0..=ticks(0.5) {
        party.run.tick_company([Some(&input); 4]);
    }
    assert!(party.run.host.iter().any(|foe| foe.rank == Rank::Boss && foe.kind == Kind::Bulwark));
    assert!(party.run.host.iter().any(|foe| foe.flicker.is_some()));
    for foe in &party.run.host {
        assert!(foe.x > 24. && hypot(&[foe.x - x, foe.z - z]) < 3.7);
        assert!(hypot(&[foe.x - RECORDER[0], foe.z - RECORDER[1]]) >= 4.5);
    }
}

#[test]
fn a_second_commander_four_metres_from_the_breach_stops_the_whole_wave() {
    let mut party = expedition(4, 0, 2);
    hold(&mut party, 0, RELAY, 1.5);
    let room = read(&mut party, 0);
    let warning = room.get("warning").expect("a warning");
    let x = number(warning, "x");
    let z = number(warning, "z");
    party.put(2, [x + 4., z]);
    for seat in 0..4 {
        let state = read(&mut party, seat);
        let who = state.get("warning").unwrap().get("guard").and_then(Value::text);
        assert_eq!(who, Some(if seat == 2 { "self" } else { "mate" }));
    }
    let idle = Input::default();
    for _ in 0..ticks(3.2) {
        party.run.tick_company([Some(&idle); 4]);
    }
    assert_eq!(read(&mut party, 0).get("warning"), Some(&Value::Null));
    assert!(party.run.host.is_empty());
}

#[test]
fn a_shut_bulkhead_stops_fire_and_prevents_a_guard_on_the_wrong_side() {
    let relay = [-14., -20.];
    let mut party = deploy(4, &survey(0, 2, 31, relay));
    hold(&mut party, 0, relay, 1.5);
    let state = read(&mut party, 0);
    let breach = state.get("warning").unwrap();
    let [x, z] = [number(breach, "x"), number(breach, "z")];
    assert_eq!([x, z], [-1., -20.]);
    let far = 3.3;
    party.put(1, [far, z]);
    assert!(party.run.wall_hit([x, 1.5, z], [1., 0., 0.], far - x).is_some());
    assert!(party.run.wall_hit([far, 1.5, z], [-1., 0., 0.], far - x).is_some());
    for seat in 0..4 {
        assert_eq!(read(&mut party, seat).get("warning").unwrap().get("guard"), Some(&Value::Null));
    }
    assert!(party.until(3., &[], |crew| !crew.run.host.is_empty()));
    assert!(party.run.host.iter().all(|foe| foe.x < 0.));
}

#[test]
fn a_casualty_on_the_opening_gets_a_safe_distance_and_the_next_flank_gets_a_full_warning() {
    let mut party = expedition(4, 0, 2);
    party.fell(1);
    hold(&mut party, 0, RELAY, 1.5);
    let state = read(&mut party, 0);
    let first = state.get("warning").unwrap();
    let [x, z] = [number(first, "x"), number(first, "z")];
    party.put(1, [x, z]);
    assert_eq!(read(&mut party, 1).get("warning").unwrap().get("guard"), Some(&Value::Null));
    assert!(party.until(3., &[], |crew| {
        let state = read(crew, 0);
        let next = state.get("warning").unwrap();
        next != &Value::Null && number(next, "clock") > 2.96
    }));
    assert!(party.run.host.is_empty());
    let state = read(&mut party, 0);
    let next = state.get("warning").unwrap();
    assert!(hypot(&[number(next, "x") - x, number(next, "z") - z]) > 4.5);
    assert!(party.until(3.1, &[], |crew| !crew.run.host.is_empty()));
    assert!(party.run.host.iter().all(|foe| hypot(&[foe.x - x, foe.z - z]) > 4.5));
}

#[test]
fn a_commander_cannot_use_the_relay_through_a_shut_door() {
    let relay = [-1.2, -20.];
    let mut party = deploy(4, &survey(0, 2, 31, relay));
    hold(&mut party, 2, [1.2, -20.], 1.5);
    assert_eq!(read(&mut party, 0).get("charge"), Some(&Value::Null));
    hold(&mut party, 2, relay, 1.5);
    assert!(number(&read(&mut party, 0), "charge") > 11.);
}

#[test]
fn cold_orders_open_freight_before_the_roll_and_only_then_accept_the_relay() {
    for seed in 10..=12 {
        let mut party = deploy(4, &survey(0, 2, seed, RELAY));
        hold(&mut party, 0, RELAY, 1.5);
        assert_eq!(read(&mut party, 0).get("charge"), Some(&Value::Null));
        hold(&mut party, 1, METAL, 2.6);
        assert_eq!(doors(&party), [true, true, false]);
        hold(&mut party, 2, ROLL, 2.7);
        is(&mut party, "recovered", true);
        exit_phase(&mut party, "locked");
        hold(&mut party, 0, RELAY, 14.);
        is(&mut party, "powered", true);
        exit_phase(&mut party, "ready");
    }
}

#[test]
fn neighbouring_surveys_vary_the_first_flank_of_an_open_room() {
    let mut sides = [false; 4];
    // Compare twelve consecutive charts that start at the relay.
    for seed in 19..=30 {
        let mut party = deploy(4, &survey(0, 2, seed, RELAY));
        hold(&mut party, 0, RELAY, 1.5);
        let state = read(&mut party, 0);
        let w = state.get("warning").unwrap();
        let dx = number(w, "x") - RELAY[0];
        let dz = number(w, "z") - RELAY[1];
        let side = if dx.abs() > dz.abs() { usize::from(dx > 0.) } else { 2 + usize::from(dz > 0.) };
        sides[side] = true;
    }
    assert_eq!(sides, [true; 4]);
}

#[test]
fn each_difficulty_keeps_the_warning_time_and_uses_its_own_relay_pack() {
    for (level, expected) in [4, 7, 9, 11, 12].into_iter().enumerate() {
        let mut party = expedition(4, 1, level as i32);
        hold(&mut party, 0, RELAY, 1.5);
        let room = read(&mut party, 0);
        let remaining = number(room.get("warning").unwrap(), "clock");
        assert!((2.85..2.95).contains(&remaining));
        assert!(party.until(3., &[], |crew| !crew.run.host.is_empty()));
        assert_eq!(party.run.host.len(), expected, "level {level}");
        assert!(party.run.host.iter().all(|foe| foe.kind == Kind::Skitter));
    }
}

#[test]
fn an_enemy_at_the_drop_does_not_silence_a_split_squad_at_the_roll() {
    let mut party = expedition(4, 1, 2);
    hold(&mut party, 0, RELAY, 17.);
    party.put(1, ROLL);
    let at = party.run.spawn(Kind::Husk, DROP[0] + 6., DROP[1], 0.);
    party.run.host[at].id = 9000;
    let local = party.run.spawn(Kind::Husk, ROLL[0] + 6., ROLL[1], 0.);
    party.run.host[local].id = 9001;
    party.tick(&[]);
    assert_eq!(read(&mut party, 1).get("warning"), Some(&Value::Null));
    // The local threat moves behind the second seal, still within sixteen metres.
    party.run.host[local].x = 26.;
    party.tick(&[]);
    let state = read(&mut party, 1);
    let breach = state.get("warning").unwrap();
    assert!(number(breach, "clock") > 2.96);
    assert!(hypot(&[number(breach, "x") - ROLL[0], number(breach, "z") - ROLL[1]]) <= 13.01);
}

#[test]
fn a_full_host_delays_the_relay_warning_until_the_pack_has_space() {
    let mut party = expedition(4, 0, 0);
    hold(&mut party, 0, RELAY, 1.3);
    for n in 0..18 {
        let at = party.run.spawn(Kind::Husk, -40. + f64::from(n), 36., 0.);
        party.run.host[at].id = 9000 + n;
    }
    party.ticks(0.2, &[(0, USE)]);
    assert_eq!(read(&mut party, 0).get("warning"), Some(&Value::Null));
    party.run.host.clear();
    party.tick(&[]);
    assert!(number(read(&mut party, 0).get("warning").unwrap(), "clock") > 2.96);
}

#[test]
fn sideways_bulkheads_that_allow_early_entry_are_rejected_without_mutating_the_field() {
    let pristine = field();
    let mut land = pristine.clone();
    for axis in [20, 23, 26] {
        let mut wrong = orders(0, 2);
        wrong[axis * 4..axis * 4 + 4].copy_from_slice(&1_i32.to_le_bytes());
        assert!(Operation::read(&wrong, &mut land).is_none(), "door axis at {axis}");
        assert!(land == pristine, "a refused order left a barrier behind");
    }
    assert!(Operation::read(&orders(0, 2), &mut land).is_some());
}

#[test]
fn a_rejoining_commander_has_to_start_their_interrupted_relay_hold_again() {
    let mut party = expedition(4, 1, 2);
    hold(&mut party, 2, RELAY, 1.);
    party.here[2] = false;
    party.tick(&[]);
    party.here[2] = true;
    party.put(2, RELAY);
    party.ticks(0.6, &[(2, USE)]);
    let state = read(&mut party, 2);
    assert_eq!(state.get("charge"), Some(&Value::Null));
    assert!((0.55..0.65).contains(&number(state.get("use").expect("fresh hold"), "held")));
    party.ticks(0.9, &[(2, USE)]);
    assert!(number(&read(&mut party, 0), "charge") > 11.);
}

#[test]
fn a_recorder_read_during_an_extraction_warning_waits_its_turn_and_gets_a_full_warning() {
    let mut party = expedition(4, 2, 2);
    hold(&mut party, 0, RELAY, 14.);
    hold(&mut party, 1, ROLL, 3.);
    transmit(&mut party, 0);
    party.ticks(4., &[]);
    party.put(1, RECORDER);
    hold(&mut party, 0, DROP, 1.1);
    party.ticks(1.2, &[(1, USE)]);
    let position = |party: &mut Party, seat| {
        let state = read(party, seat);
        let warning = state.get("warning").expect("an advertised breach");
        [number(warning, "x"), number(warning, "z")]
    };
    let first = position(&mut party, 0);
    assert!(first[1] > 0., "the first threat should be by the exit");
    party.ticks(1., &[(1, USE)]);
    is(&mut party, "opened", true);
    for seat in 0..4 {
        assert_eq!(position(&mut party, seat), first, "the alarm moved while the squad was responding");
    }
    // Block the marked opening, then watch the next one without Party::tick clearing any spawns.
    party.put(2, first);
    let idle = Input::default();
    for _ in 0..ticks(1.9) {
        party.run.tick_company([Some(&idle); 4]);
    }
    assert!(party.run.host.is_empty());
    let next = position(&mut party, 1);
    assert!(next[0] > 24., "the deferred threat should be inside the recorder room, got {next:?}");
    let state = read(&mut party, 3);
    assert!(number(state.get("warning").expect("recorder warning"), "clock") > 2.7);
    for _ in 0..ticks(3.) {
        party.run.tick_company([Some(&idle); 4]);
    }
    assert!(party.run.host.iter().any(|foe| foe.rank == Rank::Boss && foe.kind == Kind::Bulwark));
}

#[test]
fn the_register_cannot_double_as_a_latch_and_the_case_is_personal() {
    // The two finds start at words 56 and 60. Word 28 is the first room centre.
    let valid = orders(0, 2);
    assert_eq!(valid.len(), 64 * 4);
    for (word, new) in [(17, -20_000_i32), (28, -19_000), (60, 0), (61, 2)] {
        let mut bytes = valid.clone();
        bytes[4 * word..4 * word + 4].copy_from_slice(&new.to_le_bytes());
        let mut land = field();
        let original = land.clone();
        assert!(Operation::read(&bytes, &mut land).is_none(), "word {word}");
        assert!(land == original);
    }
    let mut twice = valid;
    twice[56 * 4..57 * 4].copy_from_slice(&2_i32.to_le_bytes());
    twice[57 * 4..58 * 4].copy_from_slice(&1_i32.to_le_bytes());
    assert!(Operation::read(&twice, &mut field()).is_none());
}

#[test]
fn a_running_jump_on_expedition_keeps_each_commanders_own_pace() {
    use mission::Held;
    use mission::traversal::Travel;

    let mut party = expedition(2, 1, 0);
    let inputs = [(0, Held { z: 1., sprint: true, ..IDLE }), (1, Held { z: 1., ..IDLE })];
    party.ticks(0.5, &inputs);
    let speed = |party: &mut Party, seat| party.run.seen_by(seat, |run| hypot(&[run.player.vx, run.player.vz]));
    let before = [speed(&mut party, 0), speed(&mut party, 1)];
    assert!(before[0] > 6. && (3.9..4.).contains(&before[1]));
    party.play(&inputs, &[(0, Act::Command(Command::Jump)), (1, Act::Command(Command::Jump))]);
    party.ticks(0.3, &inputs);
    for (seat, start) in before.into_iter().enumerate() {
        party.run.seen_by(seat, |run| {
            assert_eq!(run.player.motion.kind, Travel::Jump);
            assert!(!run.sprint);
        });
        assert!((speed(&mut party, seat) - start).abs() < 0.01);
    }
}
