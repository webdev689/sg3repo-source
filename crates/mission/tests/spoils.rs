//! What a mission has to be found, and what it says of itself once it is over: who came back and how, for the room to
//! pay and the crew's debrief to read. On the squad tests' own field.
mod common;

use common::field::{ALLOY, CASE, DOCK, EXIT, LANDING, SHARDS, kits, land, orders};
use common::{FIRE, IDLE, PLAIN, SEED, file, ticks};
use mission::armory::Loadout;
use mission::json::{Value, parse};
use mission::operation::Operation;
use mission::soldier::Soldier;
use mission::squad::{Commander, Manifest};
use mission::tables::{Gun, Kind};
use mission::worlds::Worlds;
use mission::{Held, Input, Run};

const USE: Held = Held { interact: true, ..IDLE };

/// The seed of a mission that has Shards on its ground.
const WITH_SHARDS: u32 = 1845;

/// Two commanders, the first with a squadmate of their own.
fn squad() -> Run {
    squad_from(SEED)
}

/// The same on the mission `seed` makes.
fn squad_from(seed: u32) -> Run {
    mission(seed, false)
}

fn mission(seed: u32, fitted: bool) -> Run {
    let mut land = land(&[]);
    let operation = Operation::read(&orders(1), &mut land).expect("a sortie");
    let commander = |gun| Commander {
        profile: file("Kestrel", Some(gun)),
        options: PLAIN,
        kit: fitted.then(|| Loadout::new(gun, 0, 0).expect("a carbine")),
    };
    let commanders = vec![commander(Gun::Crimson), commander(Gun::Jovian)];
    let mates = vec![(0, kits(1)[0])];
    Run::company(
        land,
        operation,
        &Manifest { commanders, mates, soldiers: vec![Soldier::default(); 3], worlds: Worlds::default() },
        seed,
    )
    .expect("a Company")
}

/// Both commanders do this for a time, with nothing there but the tests' own creatures.
fn play(run: &mut Run, seconds: f64, held: [Held; 2]) {
    let inputs = held.map(|held| Input { held, look: None, acts: Vec::new() });
    for _ in 0..ticks(seconds) {
        run.host.retain(|foe| foe.id >= 9000);
        run.tick_company([Some(&inputs[0]), Some(&inputs[1]), None, None]);
    }
}

fn put(run: &mut Run, seat: usize, [x, z]: [f64; 2]) {
    run.seen_by(seat, |run| (run.player.x, run.player.z) = (x, z));
}

/// Claws at a commander until they are down.
fn fell(run: &mut Run, seat: usize) {
    let [x, z] = run.seen_by(seat, |run| {
        run.player.hp = 5.;
        [run.player.x, run.player.z]
    });
    for (east, south) in [(0., -1.2), (1.2, 0.), (-1.2, 0.), (0., 1.2)] {
        let at = run.spawn(Kind::Husk, x + east, z + south, 0.);
        let foe = &mut run.host[at];
        (foe.id, foe.hp, foe.full, foe.t, foe.appearance) = (9000 + at as u32, 1e6, 1e6, 1., 1.);
    }
    for _ in 0..ticks(6.) {
        if run.dead || run.seen_by(seat, |run| run.player.hp) <= 0. {
            break;
        }
        play(run, 0.02, [IDLE; 2]);
    }
    run.host.clear();
    assert!(run.dead || run.seen_by(seat, |run| run.player.hp) <= 0., "nothing ever struck");
}

fn result(run: &Run) -> Value {
    parse(&run.result_json()).expect("JSON")
}
fn number(value: &Value, key: &str) -> f64 {
    value.get(key).and_then(Value::number).unwrap_or_else(|| panic!("{key} in {value:?}"))
}
fn soldier(run: &Run, pad: usize) -> Value {
    let Some(Value::Array(team)) = result(run).get("team").cloned() else { panic!("no team") };
    team[pad].clone()
}
fn statuses(run: &Run) -> Vec<String> {
    (0..3).map(|pad| soldier(run, pad).get("status").and_then(Value::text).expect("a status").into()).collect()
}
fn receipts(run: &mut Run, seat: usize) -> Vec<(String, u32)> {
    let state = parse(&run.seen_by(seat, |run| run.state_json())).expect("JSON");
    let Some(Value::Array(rows)) = state.get("loot").and_then(|loot| loot.get("receipts")).cloned() else {
        return Vec::new();
    };
    rows.iter()
        .map(|row| (row.get("kind").and_then(Value::text).expect("a kind").into(), number(row, "count") as u32))
        .collect()
}

/// The job done and the way out called, with a while until it goes.
fn called(run: &mut Run) {
    put(run, 0, [LANDING[0] + 2., LANDING[1]]);
    play(run, 1., [USE, IDLE]);
    put(run, 0, DOCK);
    play(run, 0.1, [IDLE; 2]);
    play(run, 2., [USE, IDLE]);
    put(run, 0, EXIT);
    play(run, 0.1, [IDLE; 2]);
    play(run, 1.5, [USE, IDLE]);
    let exit = parse(&run.state_json()).expect("JSON").get("sortie").and_then(|sortie| sortie.get("exit").cloned());
    assert_eq!(exit.expect("a way out").get("phase").and_then(Value::text), Some("arriving"));
}

#[test]
fn what_one_takes_up_everyone_has_once() {
    let mut run = squad_from(WITH_SHARDS);
    let pack = run.seen_by(0, |run| run.profile.haul.clone());
    assert_eq!((number(&result(&run), "alloy"), number(&result(&run), "shards")), (0., 0.));
    assert_eq!(result(&run).get("credits"), Some(&Value::Array(vec![Value::Number(0.); 2])), "one count for each");
    put(&mut run, 1, ALLOY);
    play(&mut run, 0.2, [USE, USE]);
    assert_eq!(number(&result(&run), "alloy"), 0., "taken without a moment's work");
    play(&mut run, 0.5, [USE, USE]);
    assert_eq!(number(&result(&run), "alloy"), 3.);
    for seat in [0, 1] {
        assert_eq!(receipts(&mut run, seat), [("alloy".into(), 3)], "commander {seat} was told");
    }
    play(&mut run, 0.1, [IDLE; 2]);
    play(&mut run, 1., [USE, USE]);
    assert_eq!(number(&result(&run), "alloy"), 3., "the same one twice");
    put(&mut run, 0, SHARDS);
    play(&mut run, 0.1, [IDLE; 2]);
    play(&mut run, 1., [USE, IDLE]);
    assert_eq!((number(&result(&run), "alloy"), number(&result(&run), "shards")), (3., 10.));
    assert_eq!(run.seen_by(0, |run| run.profile.haul.clone()), pack, "the squad's went into a pack");
}

#[test]
fn one_mission_in_four_has_shards_and_every_one_has_its_alloy() {
    let has = |seed, kind: &str| {
        let state = parse(&squad_from(seed).state_json()).expect("JSON");
        let Some(Value::Array(finds)) = state.get("sortie").and_then(|sortie| sortie.get("finds")).cloned() else {
            panic!("no finds")
        };
        finds.iter().any(|find| find.get("kind").and_then(Value::text) == Some(kind))
    };
    assert_eq!((0..64).filter(|&seed| has(seed, "shards")).count(), 16);
    assert!((0..8).all(|seed| has(seed, "alloy") && has(seed, "weapon")));
}

#[test]
fn a_weapon_case_holds_one_for_each_commander() {
    let mut run = squad();
    let armed = |run: &Run| result(run).get("weapons").cloned();
    let left = |run: &mut Run, seat| {
        let state = parse(&run.seen_by(seat, |run| run.state_json())).expect("JSON");
        let finds = state.get("sortie").and_then(|sortie| sortie.get("finds")).cloned();
        let Some(Value::Array(finds)) = finds else { panic!("no finds") };
        let case = finds.iter().find(|find| find.get("kind").and_then(Value::text) == Some("weapon")).cloned();
        case.expect("a case").get("taken").and_then(Value::number).is_none()
    };
    assert_eq!(armed(&run), Some(Value::Array(vec![])));
    put(&mut run, 1, CASE);
    play(&mut run, 0.1, [IDLE; 2]);
    play(&mut run, 1., [IDLE, USE]);
    assert_eq!(armed(&run), Some(Value::Array(vec![Value::Number(1.)])));
    assert_eq!((left(&mut run, 0), left(&mut run, 1)), (true, false), "the other's own still lies there");
    assert_eq!(receipts(&mut run, 1), [("weapon".into(), 1)]);
    assert_eq!(receipts(&mut run, 0), [], "told of what another took for themselves");
    play(&mut run, 0.1, [IDLE; 2]);
    play(&mut run, 1., [IDLE, USE]);
    assert_eq!(receipts(&mut run, 1), [("weapon".into(), 1)], "a second one from the same case");
    put(&mut run, 0, CASE);
    play(&mut run, 0.1, [IDLE; 2]);
    play(&mut run, 1., [USE, IDLE]);
    assert_eq!(armed(&run), Some(Value::Array(vec![Value::Number(0.), Value::Number(1.)])));
}

#[test]
fn a_mission_says_what_it_did_to_each_who_went() {
    let mut run = squad();
    assert_eq!(statuses(&run), ["standing"; 3], "and while it goes on, those who stand get back");
    put(&mut run, 1, [LANDING[0] + 60., LANDING[1]]);
    put(&mut run, 0, [LANDING[0] - 60., LANDING[1]]);
    fell(&mut run, 1);
    let hurt = soldier(&run, 1);
    assert_eq!(hurt.get("cause").and_then(Value::text), Some("Claws"));
    assert_eq!((number(&hurt, "damage"), number(&hurt, "downs"), number(&hurt, "maxHp")), (5., 1., 100.));
    assert_eq!(statuses(&run)[1], "left", "whoever is down as the last of them goes is left there");
    // The other brings them back.
    let at = run.seen_by(1, |run| [run.player.x, run.player.z]);
    put(&mut run, 0, [at[0] + 1., at[1]]);
    play(&mut run, 6., [USE, IDLE]);
    assert_eq!(soldier(&run, 0).get("rescued"), Some(&Value::Array(vec![Value::Number(1.)])));
    assert_eq!(statuses(&run), ["standing"; 3]);
    let won = result(&run);
    assert_eq!((won.get("won"), won.get("primary")), (Some(&Value::Bool(false)), Some(&Value::Bool(false))));
    called(&mut run);
    put(&mut run, 1, [EXIT[0] + 2., EXIT[1]]);
    play(&mut run, 58., [IDLE; 2]);
    assert_eq!(run.ended(), None);
    // One goes down in the ring and is taken along, and the squadmate is kept from it.
    fell(&mut run, 1);
    play(&mut run, 6., [IDLE; 2]);
    assert_eq!(run.ended(), Some(true));
    let won = result(&run);
    assert_eq!((won.get("won"), won.get("primary")), (Some(&Value::Bool(true)), Some(&Value::Bool(true))));
    let out = statuses(&run);
    assert_eq!(out[0], "standing");
    assert!(out[1] == "carried" || out[1] == "standing", "{out:?}");
}

#[test]
fn whoever_has_an_enemy_near_as_the_last_of_them_goes_does_not_walk_away_from_it() {
    let mut run = squad();
    put(&mut run, 1, [LANDING[0] + 90., LANDING[1]]);
    let [x, z] = run.seen_by(1, |run| [run.player.x, run.player.z]);
    let at = run.spawn(Kind::Husk, x + 29., z, 0.);
    (run.host[at].hp, run.host[at].t) = (10., -1.);
    assert_eq!(statuses(&run), ["standing"; 3], "one that has yet to appear is no enemy");
    run.host[at].t = 1.;
    assert_eq!(statuses(&run), ["standing", "carried", "standing"]);
    assert_eq!(soldier(&run, 1).get("rescued"), Some(&Value::Array(vec![])));
    run.host[at].x = x + 31.;
    assert_eq!(statuses(&run), ["standing"; 3], "nobody is near them");
    (run.host[at].x, run.host[at].hp) = (x + 5., 0.);
    assert_eq!(statuses(&run), ["standing"; 3], "nor is one that is dead");
}

#[test]
fn nobody_out_leaves_everyone_behind_and_the_last_to_fall_stood_alone() {
    let mut run = squad();
    put(&mut run, 0, [LANDING[0] - 60., LANDING[1]]);
    put(&mut run, 1, [LANDING[0] + 60., LANDING[1]]);
    for _ in 0..12 {
        if run.dead {
            break;
        }
        let state = parse(&run.state_json()).expect("JSON");
        let up = run.seen_by(0, |run| run.player.hp) > 0.;
        if up {
            fell(&mut run, 0);
        } else if run.seen_by(1, |run| run.player.hp) > 0. {
            fell(&mut run, 1);
        } else {
            // The squadmate is the last.
            let Some(Value::Array(mates)) = state.get("squad").and_then(|squad| squad.get("mates")).cloned() else {
                panic!("no mates")
            };
            let body = mates.iter().find(|mate| number(mate, "slot") > 1.5).and_then(|mate| mate.get("p")).cloned();
            let body = body.expect("a body");
            for (n, (east, south)) in [(0., -1.2), (1.2, 0.), (-1.2, 0.), (0., 1.2)].into_iter().enumerate() {
                let at = run.spawn(Kind::Husk, number(&body, "x") + east, number(&body, "z") + south, 0.);
                let foe = &mut run.host[at];
                (foe.id, foe.hp, foe.full, foe.t, foe.appearance) = (9500 + n as u32, 1e6, 1e6, 1., 1.);
            }
            play(&mut run, 20., [IDLE; 2]);
        }
    }
    assert!(run.dead, "someone still stands");
    assert_eq!(statuses(&run), ["left"; 3]);
    assert_eq!(soldier(&run, 2).get("lastStand"), Some(&Value::Bool(true)));
    assert_eq!(soldier(&run, 0).get("lastStand"), Some(&Value::Bool(false)));
    assert_eq!(result(&run).get("won"), Some(&Value::Bool(false)));
}

#[test]
fn only_committed_primary_rounds_count_against_the_correct_deployment_pad() {
    let mut run = mission(SEED, true);
    play(&mut run, 1., [IDLE; 2]);
    let shots = |run: &Run, pad| number(&soldier(run, pad), "shots") as u32;
    let rounds = |run: &mut Run| run.seen_by(1, |run| run.rounds(Gun::Jovian).unwrap());
    let before = rounds(&mut run);
    play(&mut run, 0.5, [IDLE, FIRE]);
    let spent = before - rounds(&mut run);
    assert!(spent > 0 && spent < 30, "the trigger was held for thirty ticks");
    assert_eq!([0, 1, 2].map(|pad| shots(&run, pad)), [0, spent, 0]);
    play(&mut run, 0.5, [FIRE, IDLE]);
    assert!(shots(&run, 0) > 0);
    assert_eq!(shots(&run, 1), spent);
    let target = run.spawn(Kind::Husk, 4., 125., 0.);
    let foe = &mut run.host[target];
    (foe.id, foe.hp, foe.full, foe.t, foe.appearance) = (9000, 1e6, 1e6, 1., 1.);
    play(&mut run, 4., [IDLE; 2]);
    assert!(shots(&run, 2) > 0, "an NPC's gun belongs to its own pad");
    assert_eq!(shots(&run, 1), spent);
    let mut starter = squad();
    play(&mut starter, 1., [FIRE; 2]);
    assert_eq!([0, 1].map(|pad| shots(&starter, pad)), [0; 2]);
}

#[test]
fn each_seat_is_paid_the_lots_it_saw_and_took_once() {
    let mut run = squad_from(WITH_SHARDS);
    let preview = |run: &mut Run, seat, kind: &str| {
        let state = parse(&run.seen_by(seat, |run| run.state_json())).unwrap();
        let Some(Value::Array(finds)) = state.get("sortie").and_then(|job| job.get("finds")) else { panic!() };
        let find = finds.iter().find(|row| row.get("kind").and_then(Value::text) == Some(kind)).unwrap();
        number(find, "seed") as u32
    };
    let paid = |run: &Run, seat: usize| {
        let report = result(run);
        let Some(Value::Array(caches)) = report.get("caches") else { panic!() };
        let Value::Array(own) = &caches[seat] else { panic!() };
        own.iter()
            .map(|one| (one.get("kind").and_then(Value::text).unwrap().to_owned(), number(one, "seed") as u32))
            .collect::<Vec<_>>()
    };
    let alloy = [0, 1].map(|seat| preview(&mut run, seat, "alloy"));
    let case = preview(&mut run, 1, "weapon");
    assert_ne!(alloy[0], alloy[1]);
    assert!(paid(&run, 0).is_empty() && paid(&run, 1).is_empty());
    put(&mut run, 0, ALLOY);
    put(&mut run, 1, CASE);
    play(&mut run, 0.2, [USE; 2]);
    assert!(paid(&run, 0).is_empty() && paid(&run, 1).is_empty());
    play(&mut run, 1., [USE; 2]);
    let one = paid(&run, 0);
    let two = paid(&run, 1);
    assert_eq!(one, vec![("alloy".to_owned(), alloy[0])]);
    assert_eq!(two.len(), 2);
    assert!(two.contains(&("alloy".to_owned(), alloy[1])) && two.contains(&("weapon".to_owned(), case)));
    play(&mut run, 0.1, [IDLE; 2]);
    play(&mut run, 1., [USE; 2]);
    assert_eq!(paid(&run, 1), two);
    let mut replay = squad_from(WITH_SHARDS);
    assert_eq!(preview(&mut replay, 1, "weapon"), case, "the same mission on reconnect");
}
