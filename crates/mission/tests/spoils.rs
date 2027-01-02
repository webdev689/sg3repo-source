//! What a mission has to be found, and what it says of itself once it is over: who came back and how, for the room to
//! pay and the crew's debrief to read. On the squad tests' own field.
mod common;

use common::field::{ALLOY, DOCK, EXIT, LANDING, SHARDS, WEAPON, kits, land, orders};
use common::{FIRE, IDLE, PLAIN, SEED, file, ticks};
use mission::armory::Loadout;
use mission::json::{Value, parse};
use mission::operation::Operation;
use mission::soldier::Soldier;
use mission::squad::{Commander, Manifest};
use mission::tables::{Gun, Kind};
use mission::worlds::Worlds;
use mission::{Act, Held, Input, Run};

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
        &Manifest {
            cargo: parse(
                r#"{
          "packs": [{"width":5,"height":4,"items":[{"id":"g1","kind":"weapon","count":1,"tier":1,
                      "variant":0,"x":0,"y":0,"width":4,"height":2,"yield":[2,0,0],"locked":true}]},
                    {"width":6,"height":5,"items":[]},{"width":7,"height":6,"items":[]}],
          "weapons": [
            {"id":"field-w0","kind":"weapon","count":1,"tier":3,"variant":2,"width":5,"height":2,"yield":[4,1,0]},
            {"id":"field-w1","kind":"weapon","count":1,"tier":4,"variant":6,"width":3,"height":2,"yield":[5,2,1]}],
          "lots": [{"alloy":[],"shards":[],"weapon":[]},{"alloy":[],"shards":[],"weapon":[[
            {"id":"field-l1-weapon0-0","kind":"silencer","count":1,"tier":2,"width":1,"height":1,"yield":[0,0,0]}]]}],
          "supplies": [
            {"id":"field","kind":"alloy","count":1,"tier":0,"width":2,"height":1,"yield":[1,0,0]},
            {"id":"field","kind":"material","count":1,"tier":0,"width":1,"height":1,"yield":[0,0,0]},
            {"id":"field","kind":"highGrade","count":1,"tier":0,"width":1,"height":1,"yield":[0,0,0]},
            {"id":"field","kind":"anomalous","count":1,"tier":0,"width":1,"height":1,"yield":[0,0,0]},
            {"id":"field","kind":"shards","count":1,"tier":0,"width":1,"height":1,"yield":[1,0,0]}
          ]}"#,
            ),
            commanders,
            mates,
            soldiers: vec![Soldier::default(); 3],
            worlds: Worlds::default(),
            minds: Default::default(),
        },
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

fn cargo(run: &mut Run, seat: usize) -> Value {
    let state = parse(&run.seen_by(seat, |run| run.state_json())).expect("state JSON");
    state.get("sortie").and_then(|sortie| sortie.get("cargo")).expect("sortie inventory").clone()
}

fn items<'a>(state: &'a Value, which: &str) -> &'a [Value] {
    let Some(Value::Array(rows)) = state.get(which).and_then(|grid| grid.get("items")) else { panic!("no {which}") };
    rows
}

fn order(run: &mut Run, seat: usize, revision: u32, bits: u32) {
    let word = ((seat as u32) << 30) | (revision << 17) | bits;
    run.seen_by(seat, |run| run.act(&Act::Cargo(word)));
}
const FETCH: u32 = (1 << 15) | (1 << 8);

#[test]
fn taking_spends_pack_space_and_only_the_bearer_has_it() {
    let mut run = squad_from(WITH_SHARDS);
    let old = run.profile.haul.clone();
    put(&mut run, 1, ALLOY);
    play(&mut run, 0.2, [IDLE, USE]);
    assert!(cargo(&mut run, 1).get("source").is_none());
    assert_eq!(target(&mut run, 1).get("ore").and_then(Value::text), Some("intact"));
    play(&mut run, 0.5, [IDLE, USE]);
    assert_eq!(target(&mut run, 1).get("ore").and_then(Value::text), Some("broken"));
    assert_eq!(number(&items(&cargo(&mut run, 1), "source")[0], "count"), 3.);
    assert!(items(&cargo(&mut run, 1), "pack").is_empty());
    order(&mut run, 1, 1, FETCH | 5);
    assert!(items(&cargo(&mut run, 1), "pack").is_empty(), "two cells past the edge");
    order(&mut run, 1, 1, FETCH);
    order(&mut run, 1, 1, FETCH);
    assert_eq!(receipts(&mut run, 1), [("alloy".into(), 3)]);
    assert_eq!(receipts(&mut run, 0), []);
    assert_eq!(items(&cargo(&mut run, 1), "pack").len(), 1);
    assert!(items(&cargo(&mut run, 1), "source").is_empty());
    put(&mut run, 0, SHARDS);
    play(&mut run, 0.1, [IDLE; 2]);
    assert!(target(&mut run, 0).get("ore").is_none());
    play(&mut run, 1., [USE, IDLE]);
    order(&mut run, 0, 1, FETCH);
    assert_eq!(items(&cargo(&mut run, 0), "pack").len(), 1, "cannot overlap g1");
    order(&mut run, 0, 1, FETCH | 4);
    assert_eq!(items(&cargo(&mut run, 0), "pack").len(), 2);
    assert_eq!(run.profile.haul, old, "no currency reached the wallet before extraction");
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
fn a_visible_gun_keeps_its_roll_and_cannot_be_claimed_remotely_or_twice() {
    let mut run = squad();
    put(&mut run, 1, WEAPON);
    play(&mut run, 1., [IDLE, USE]);
    let first = cargo(&mut run, 1);
    let weapon = &items(&first, "source")[0];
    assert_eq!(number(weapon, "tier"), 4.);
    put(&mut run, 1, LANDING);
    order(&mut run, 1, 1, FETCH);
    assert!(items(&cargo(&mut run, 1), "pack").is_empty());
    put(&mut run, 1, WEAPON);
    order(&mut run, 1, 1, FETCH | 64);
    let after = cargo(&mut run, 1);
    assert_eq!(items(&after, "pack")[0].get("id"), weapon.get("id"));
    assert_eq!(number(&items(&after, "pack")[0], "variant"), 6.);
    assert_eq!(receipts(&mut run, 1), [("weapon".into(), 1)]);
    assert!(items(&after, "source").iter().all(|item| item.get("id") != weapon.get("id")));
    order(&mut run, 1, 2, 2 << 15);
    order(&mut run, 1, 3, 3 << 15);
    assert_eq!(items(&cargo(&mut run, 1), "pack")[0].get("locked"), Some(&Value::Bool(true)));
    order(&mut run, 1, 3, 2 << 15);
    order(&mut run, 1, 4, 3 << 15);
    let parts = cargo(&mut run, 1);
    let counts = |state: &Value| items(state, "pack").iter().map(|item| number(item, "count")).collect::<Vec<_>>();
    assert_eq!(counts(&parts), [5., 2., 1.]);
    order(&mut run, 1, 5, 3 << 15);
    assert_eq!(cargo(&mut run, 1), parts, "materials cannot be broken down again");
    let Some(Value::Array(packs)) = result(&run).get("cargo").cloned() else { panic!("packs missing") };
    assert_eq!(packs[1].get("items"), parts.get("pack").unwrap().get("items"));
    assert_eq!(packs[0].get("deployed"), Some(&Value::Array(vec![Value::Text("g1".into())])));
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
    // Spend the revives first. A surviving squadmate can otherwise bring the first
    // soldier back under fire, giving both a legitimate turn as the last one up.
    let charges = |run: &Run| number(parse(&run.state_json()).expect("state").get("squad").expect("squad"), "charges");
    for _ in 0..charges(&run) as usize {
        fell(&mut run, 0);
        play(&mut run, 8., [IDLE; 2]);
        assert!(run.player.hp > 0.);
    }
    assert_eq!(charges(&run), 0.);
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

fn target(run: &mut Run, seat: usize) -> Value {
    let state = parse(&run.seen_by(seat, |run| run.state_json())).expect("JSON");
    let Some(Value::Array(finds)) = state.get("sortie").and_then(|sortie| sortie.get("finds")) else {
        panic!("no finds")
    };
    let mut selected = finds.iter().filter(|one| one.get("target") == Some(&Value::Bool(true)));
    let found = selected.next().expect("a reachable search target").clone();
    assert!(selected.next().is_none());
    found
}

const STOW: u32 = (1 << 15) | (1 << 7);
const BREAK_DOWN: u32 = (3 << 15) | (1 << 8);

#[test]
fn a_changed_pile_reports_its_actual_contents_and_cannot_grant_repeat_receipts() {
    let mut run = squad();
    put(&mut run, 1, ALLOY);
    play(&mut run, 0.7, [IDLE, USE]);
    order(&mut run, 1, 1, FETCH);
    order(&mut run, 1, 2, STOW);
    order(&mut run, 1, 3, FETCH);
    assert_eq!(receipts(&mut run, 1), [("alloy".into(), 3)]);
    order(&mut run, 1, 4, STOW);
    order(&mut run, 1, 5, BREAK_DOWN);
    let actual = target(&mut run, 1);
    assert_eq!(actual.get("ore").and_then(Value::text), Some("broken"));
    let parts = actual.get("item").expect("scrap where the Alloy was");
    assert_eq!(parts.get("kind").and_then(Value::text), Some("material"));
    assert_eq!(number(parts, "count"), 1.);
    assert_eq!(parts, &items(&cargo(&mut run, 1), "source")[0]);
    assert!(items(&cargo(&mut run, 1), "pack").is_empty());
}

#[test]
fn stepping_away_or_disconnect_closes_the_source_without_rerolling_the_stock() {
    let mut run = squad();
    put(&mut run, 1, WEAPON);
    play(&mut run, 0.7, [IDLE, USE]);
    let first = cargo(&mut run, 1);
    put(&mut run, 1, LANDING);
    play(&mut run, 0.1, [IDLE; 2]);
    put(&mut run, 1, WEAPON);
    order(&mut run, 1, 1, FETCH);
    let closed = cargo(&mut run, 1);
    assert!(closed.get("source").is_none());
    assert_eq!(number(&closed, "revision"), 2.);
    play(&mut run, 0.7, [IDLE, USE]);
    assert_eq!(cargo(&mut run, 1).get("source"), first.get("source"));
    order(&mut run, 1, 1, FETCH);
    assert!(items(&cargo(&mut run, 1), "pack").is_empty());
    run.tick_company([Some(&Input::default()), None, None, None]);
    play(&mut run, 0.1, [IDLE; 2]);
    assert!(cargo(&mut run, 1).get("source").is_none());
    assert_eq!(number(&cargo(&mut run, 1), "revision"), 4.);
}

#[test]
fn a_commanders_moves_never_change_the_other_pages_predicted_scrap_serial() {
    let mut room = squad();
    put(&mut room, 0, ALLOY);
    put(&mut room, 1, WEAPON);
    play(&mut room, 0.7, [USE; 2]);
    let mut page = room.clone();
    order(&mut room, 0, 1, FETCH | (2 << 3));
    for run in [&mut room, &mut page] {
        order(run, 1, 1, BREAK_DOWN);
        order(run, 1, 2, FETCH);
    }
    let expected = cargo(&mut page, 1);
    assert_eq!(number(&items(&expected, "pack")[0], "count"), 5.);
    assert_eq!(cargo(&mut room, 1), expected);
}

#[test]
fn a_manifest_requires_one_valid_pack_per_pad_and_never_repeats_a_crews_serial() {
    use mission::squad::Kits;
    let load = |a: &str, b: &str| {
        let text = format!(
            r#"{{"mates":[{{"foundry":"Dorset","variant":2,"sight":0}}],
            "cargo":{{"weapons":[],"supplies":[],"packs":[{a}{b}]}}}}"#,
        );
        Kits::read(text.as_bytes())
    };
    let pack = r#"{"width":5,"height":4,"items":[{"id":"i1","kind":"frag","width":1,"height":1,
        "count":2,"tier":0,"yield":[2,0,0],"x":2,"locked":true}]}"#;
    let empty = r#",{"width":5,"height":4,"items":[]}"#;
    assert!(load(pack, empty).is_some());
    assert!(load(pack, "").is_none());
    assert!(load(pack, &format!(",{pack}")).is_none());
    for invalid in [
        pack.replace("i1", "field-0"),
        pack.replace("true", "1"),
        pack.replace(r#""x":2"#, r#""x":-1"#),
        pack.replace("frag", "parts"),
        pack.replace("frag", "weapon"),
    ] {
        assert!(load(&invalid, empty).is_none(), "{invalid}");
    }
}

#[test]
fn a_locked_gun_cannot_be_left_behind_and_a_mixed_pile_is_one_searchable_bag() {
    let mut run = squad();
    put(&mut run, 0, ALLOY);
    play(&mut run, 0.7, [USE, IDLE]);
    let before = cargo(&mut run, 0);
    order(&mut run, 0, 1, STOW);
    order(&mut run, 0, 1, 3 << 15);
    assert_eq!(cargo(&mut run, 0), before);

    // Move the Alloy into the fifth column so the unlocked gun fits beside it.
    order(&mut run, 0, 1, 2 << 15);
    order(&mut run, 0, 2, FETCH | (1 << 7) | (1 << 6) | 4);
    order(&mut run, 0, 3, STOW);
    let bag = target(&mut run, 0);
    assert_eq!(bag.get("container").and_then(Value::text), Some("satchel"));
    assert_eq!(items(&cargo(&mut run, 0), "source").len(), 2);
    order(&mut run, 0, 4, FETCH | (1 << 9));
    assert_eq!(items(&cargo(&mut run, 0), "pack")[0].get("id").and_then(Value::text), Some("g1"));
    assert!(receipts(&mut run, 0).is_empty());
}

#[test]
fn a_gun_lies_with_its_lot_and_nobody_brings_home_what_they_left_beside_it() {
    let mut run = squad();
    put(&mut run, 1, WEAPON);
    play(&mut run, 0.7, [IDLE, USE]);
    let source = cargo(&mut run, 1);
    let there = |state: &Value, which| {
        items(state, which)
            .iter()
            .map(|item| item.get("id").and_then(Value::text).unwrap().to_owned())
            .collect::<Vec<_>>()
    };
    assert_eq!(there(&source, "source"), ["field-w1", "field-l1-weapon0-0"]);
    assert_eq!(target(&mut run, 1).get("item").and_then(|item| item.get("id")), Some(&Value::Text("field-w1".into())));
    order(&mut run, 1, 1, FETCH | (1 << 9));
    order(&mut run, 1, 2, 3 << 15);
    assert_eq!(there(&cargo(&mut run, 1), "pack"), ["field-l1-weapon0-0"], "a part does not break down");
    let Some(Value::Array(packs)) = result(&run).get("cargo").cloned() else { panic!("packs missing") };
    let Some(Value::Array(home)) = packs[1].get("items") else { panic!("no items") };
    assert_eq!((home.len(), home[0].get("kind").and_then(Value::text)), (1, Some("silencer")));
    assert_eq!(number(&home[0], "tier"), 2.);
}

#[test]
fn the_squad_s_alloy_is_one_haul_and_a_pile_both_commanders_took_counts_once() {
    let mut run = squad();
    let haul = |run: &Run| number(&result(run), "alloy");
    assert_eq!(haul(&run), 0.);
    put(&mut run, 1, ALLOY);
    play(&mut run, 1., [IDLE, USE]);
    order(&mut run, 1, 1, FETCH);
    let pile = haul(&run);
    assert!(pile > 0.);
    put(&mut run, 1, LANDING);
    put(&mut run, 0, ALLOY);
    play(&mut run, 1., [USE, IDLE]);
    order(&mut run, 0, 1, FETCH | (2 << 3));
    assert_eq!(items(&cargo(&mut run, 0), "pack").len(), 2, "each commander has their own pile there");
    assert_eq!(haul(&run), pile);
}

#[test]
fn quick_loot_on_both_pads_recovers_one_shared_haul_and_keeps_the_original_weapon() {
    let mut run = mission(SEED, true);
    for seat in 0..2 {
        put(&mut run, seat, ALLOY);
    }
    play(&mut run, 0.7, [USE; 2]);
    // Wrong pad, unknown operand, stale search and a commander outside reach.
    run.seen_by(1, |run| run.act(&Act::Cargo((1 << 17) | 2)));
    order(&mut run, 1, 1, 3);
    order(&mut run, 1, 0, 2);
    put(&mut run, 1, LANDING);
    order(&mut run, 1, 1, 2);
    put(&mut run, 1, ALLOY);
    assert!(items(&cargo(&mut run, 1), "pack").is_empty());
    // Use the wire decoder and the live squad tick. Both commanders can keep
    // firing while collecting the same deposit in one frame.
    let inputs = [0u32, 1].map(|seat| {
        let word = (seat << 30) | (1 << 17) | 2;
        let raw = format!(r#"{{"fire":true,"acts":[{{"cargo":{word}}}]}}"#);
        Input::from_json(&parse(&raw).expect("input JSON")).expect("quick loot")
    });
    run.tick_company([Some(&inputs[0]), Some(&inputs[1]), None, None]);
    for seat in 0..2 {
        assert_eq!(number(&soldier(&run, seat), "shots"), 1.);
        assert!(items(&cargo(&mut run, seat), "source").is_empty());
        assert_eq!(receipts(&mut run, seat), [("alloy".into(), 3)]);
    }
    assert_eq!(number(&result(&run), "alloy"), 3.);
    put(&mut run, 1, WEAPON);
    play(&mut run, 0.2, [IDLE; 2]);
    play(&mut run, 0.7, [IDLE, USE]);
    let shown = cargo(&mut run, 1);
    let revision = number(&shown, "revision") as u32;
    let original = items(&shown, "source");
    assert_eq!(original.len(), 2);
    order(&mut run, 1, 1, 2);
    assert_eq!(cargo(&mut run, 1), shown);
    order(&mut run, 1, revision, 2);
    let after = cargo(&mut run, 1);
    assert!(items(&after, "source").is_empty());
    for item in original {
        assert!(
            items(&after, "pack")
                .iter()
                .any(|row| row.get("id") == item.get("id") && row.get("tier") == item.get("tier"))
        );
    }
    order(&mut run, 1, revision, 2);
    assert_eq!(cargo(&mut run, 1), after);
    assert_eq!(receipts(&mut run, 1), [("alloy".into(), 3), ("weapon".into(), 1)]);
}
