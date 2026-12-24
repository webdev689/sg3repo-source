//! Soldiers who go down beside the player: keeping by them, their orders, their guns, whom the enemy goes for, and
//! what becomes of whoever falls. On 400 m of the tests' own level ground, with nobody on it but whom a test puts.
mod common;

use common::field::{DOCK, EXIT, LANDING, kits, land, orders};
use common::ground::Solid;
use common::{FIRE, IDLE, PLAIN, Rig, ticks};
use mission::armory::Loadout;
use mission::json::{Value, parse};
use mission::maths::hypot;
use mission::operation::Operation;
use mission::squad::Kits;
use mission::tables::{Gun, Kind};
use mission::{Act, Command, Held};

const USE: Held = Held { interact: true, ..IDLE };
const RUN: Held = Held { z: 1., sprint: true, ..IDLE };

fn walled(count: usize, level: i32, solids: &[Solid]) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    let mut land = land(solids);
    let sortie = Operation::read(&orders(level), &mut land).expect("a sortie");
    rig.run.deploy(land, sortie);
    rig.run.muster(&Kits { mates: kits(count), ..Default::default() });
    rig.tick(IDLE);
    rig
}
fn deployed(count: usize) -> Rig {
    walled(count, 1, &[])
}

fn squad(rig: &Rig) -> Value {
    parse(&rig.run.state_json()).expect("JSON").get("squad").expect("a squad").clone()
}
fn number(value: &Value, key: &str) -> f64 {
    value.get(key).and_then(Value::number).expect(key)
}
fn text(value: &Value, key: &str) -> String {
    value.get(key).and_then(Value::text).expect(key).into()
}
fn mates(rig: &Rig) -> Vec<Value> {
    let Some(Value::Array(mates)) = squad(rig).get("mates").cloned() else { panic!("no mates") };
    mates
}
fn place(mate: &Value) -> [f64; 2] {
    let body = mate.get("p").expect("a body");
    [number(body, "x"), number(body, "z")]
}
fn health(mate: &Value) -> f64 {
    number(mate.get("p").expect("a body"), "hp")
}
fn down(value: &Value) -> bool {
    !matches!(value.get("fall"), Some(Value::Null))
}
fn gap([x, z]: [f64; 2], [tx, tz]: [f64; 2]) -> f64 {
    hypot(&[x - tx, z - tz])
}
fn me(rig: &Rig) -> [f64; 2] {
    [rig.run.player.x, rig.run.player.z]
}
/// Ticks with every creature swept away as it comes.
fn quiet(rig: &mut Rig, seconds: f64, held: Held) {
    for _ in 0..ticks(seconds) {
        rig.run.host.clear();
        rig.tick(held);
    }
}
/// Ticks until something is so, and whether it came to be.
fn until(rig: &mut Rig, seconds: f64, held: Held, done: impl Fn(&Rig) -> bool) -> bool {
    for _ in 0..ticks(seconds) {
        if done(rig) {
            return true;
        }
        rig.run.host.retain(|foe| foe.id >= 9000);
        rig.tick(held);
    }
    done(rig)
}
/// A husk that nothing hurts, at a place.
fn husk(rig: &mut Rig, [x, z]: [f64; 2], hp: f64) -> usize {
    let at = rig.run.spawn(Kind::Husk, x, z, 0.);
    let id = 9000 + at as u32;
    let foe = &mut rig.run.host[at];
    (foe.id, foe.hp, foe.full, foe.t, foe.appearance) = (id, hp, hp, 1., 1.);
    at
}
/// Puts the player on the ground, by more at once than the others' rounds can keep from striking.
fn fell(rig: &mut Rig) {
    let [x, z] = me(rig);
    rig.run.player.hp = 1.;
    for (east, south) in [(0., -1.2), (1.2, 0.), (-1.2, 0.), (0., 1.2)] {
        husk(rig, [x + east, z + south], 1e6);
    }
    assert!(until(rig, 6., IDLE, |rig| rig.run.player.hp <= 0.), "none of them ever struck");
    rig.run.host.clear();
}
fn order(rig: &mut Rig, command: Command) {
    // At nobody in particular.
    rig.run.player.yaw = 0.;
    rig.command(command);
    rig.tick(IDLE);
}

#[test]
fn they_keep_by_the_player_at_a_run_and_stand_clear_of_everyone() {
    let mut rig = deployed(3);
    assert_eq!(mates(&rig).len(), 3);
    for _ in 0..4 {
        quiet(&mut rig, 5., RUN);
        for mate in mates(&rig) {
            assert!(gap(place(&mate), me(&rig)) < 14., "one was left {:?} from {:?}", place(&mate), me(&rig));
        }
    }
    quiet(&mut rig, 4., IDLE);
    let all: Vec<_> = mates(&rig).iter().map(place).chain([me(&rig)]).collect();
    for (n, one) in all.iter().enumerate() {
        assert!(gap(*one, me(&rig)) < 6.5);
        assert!(all[n + 1..].iter().all(|other| gap(*one, *other) > 0.8), "two stand in one place: {all:?}");
    }
}

#[test]
fn they_find_the_way_round_a_wall_to_the_player() {
    // A cup open to the north, with the player set down beyond its south side.
    let wall = |at: [f64; 3], size: [f64; 3]| -> Solid { (0, at, size, 0.) };
    let walls = [
        wall([0., 12., 162.], [40., 4., 1.]),
        wall([-20., 12., 145.], [1., 4., 34.]),
        wall([20., 12., 145.], [1., 4., 34.]),
    ];
    let mut rig = walled(3, 1, &walls);
    (rig.run.player.x, rig.run.player.z) = (0., 172.);
    let there = |rig: &Rig| mates(rig).iter().all(|mate| gap(place(mate), me(rig)) < 7.);
    assert!(!there(&rig));
    assert!(until(&mut rig, 30., IDLE, there), "{:?}", mates(&rig).iter().map(place).collect::<Vec<_>>());
}

#[test]
fn an_enemy_across_a_wall_from_one_of_them_goes_round_it() {
    // Thinner than two samples are apart, with one soldier up against it: the player, or a squadmate alone there.
    for (count, mine) in [(0, 141.6), (1, 141.6), (1, 175.)] {
        let mut rig = walled(count, 1, &[(0, [0., 12., 141.], [24., 4., 0.3], 0.)]);
        (rig.run.player.x, rig.run.player.z) = (0., 141.6);
        quiet(&mut rig, 3., IDLE);
        order(&mut rig, Command::HoldPosition);
        rig.run.player.z = mine;
        quiet(&mut rig, 0.5, IDLE);
        husk(&mut rig, [0., 140.2], 1e6);
        let round = |rig: &Rig| rig.run.host[0].z > 141.4;
        assert!(until(&mut rig, 25., IDLE, round), "{count} squadmates, the player at {mine}: it stood at the wall");
    }
}

#[test]
fn they_hold_where_they_are_told_and_come_when_they_are_called() {
    let mut rig = deployed(3);
    quiet(&mut rig, 2., IDLE);
    let before: Vec<_> = mates(&rig).iter().map(place).collect();
    order(&mut rig, Command::HoldPosition);
    quiet(&mut rig, 6., RUN);
    for (mate, was) in mates(&rig).iter().zip(&before) {
        assert_eq!(text(mate, "order"), "hold");
        assert!(gap(place(mate), *was) < 1.5);
    }
    order(&mut rig, Command::Regroup);
    let there = |rig: &Rig| mates(rig).iter().all(|mate| gap(place(mate), me(rig)) < 7.);
    assert!(until(&mut rig, 12., IDLE, there));
    quiet(&mut rig, 3., IDLE);
    assert!(mates(&rig).iter().all(|mate| text(mate, "order") == "follow"));
}

#[test]
fn two_of_them_walk_ahead_on_either_side_where_the_player_sees_them() {
    let mut rig = deployed(3);
    quiet(&mut rig, 6., Held { z: 1., ..IDLE });
    let [x, z] = me(&rig);
    let bearings: Vec<f64> = mates(&rig).iter().map(place).map(|[mx, mz]| libm::atan2(mx - x, z - mz)).collect();
    assert!(bearings[0] > 0.3 && bearings[0] < 1.1, "ahead and to the right: {bearings:?}");
    assert!(bearings[1] < -0.3 && bearings[1] > -1.1, "ahead and to the left: {bearings:?}");
    assert!(bearings[2].abs() > 1.6, "at the back: {bearings:?}");
}

#[test]
fn an_order_at_one_of_them_is_for_them_alone() {
    let mut rig = deployed(3);
    quiet(&mut rig, 2., IDLE);
    let [x, z] = place(&mates(&rig)[1]);
    rig.run.player.yaw = libm::atan2(x - rig.run.player.x, rig.run.player.z - z);
    rig.command(Command::HoldPosition);
    rig.tick(IDLE);
    let orders: Vec<_> = mates(&rig).iter().map(|mate| text(mate, "order")).collect();
    assert_eq!(orders, ["follow", "hold", "follow"]);
}

#[test]
fn they_shoot_what_comes_for_the_squad_and_the_kill_is_theirs() {
    let mut rig = deployed(3);
    rig.run.player.yaw = core::f64::consts::PI;
    for n in 0..3 {
        husk(&mut rig, [f64::from(n) * 3. - 3., 125.], 4.);
    }
    assert!(until(&mut rig, 25., IDLE, |rig| rig.run.host.iter().all(|foe| foe.hp <= 0.)), "they let one live");
    let kills: f64 = mates(&rig).iter().map(|mate| number(mate, "kills")).sum();
    assert!((kills - 3.).abs() < 1e-9);
    assert_eq!(rig.run.kills, 0);
    let told: f64 = after_all(&rig)[1..].iter().map(|one| number(one, "kills")).sum();
    assert!((told - 3.).abs() < 1e-9);
}

#[test]
fn an_enemy_goes_for_the_nearest_of_them_and_its_strike_is_for_that_one_alone() {
    let mut rig = deployed(1);
    order(&mut rig, Command::HoldPosition);
    quiet(&mut rig, 5., RUN);
    let there = place(&mates(&rig)[0]);
    husk(&mut rig, [there[0], there[1] - 4.], 1e6);
    assert!(until(&mut rig, 12., IDLE, |rig| health(&mates(rig)[0]) < 80.), "it never reached them");
    assert!((rig.run.player.hp - 100.).abs() < 1e-9);
    assert!(rig.run.near(rig.run.host[0].x, rig.run.host[0].z) > 15., "it went for the player");
}

#[test]
fn whoever_falls_is_brought_back_by_the_player_for_one_of_the_revives() {
    let mut rig = deployed(1);
    order(&mut rig, Command::HoldPosition);
    let there = place(&mates(&rig)[0]);
    husk(&mut rig, [there[0], there[1] - 1.5], 1e6);
    assert!(until(&mut rig, 90., Held { x: 0., z: -1., ..IDLE }, |rig| down(&mates(rig)[0])), "they never fell");
    rig.run.host.clear();
    let given = number(&squad(&rig), "charges");
    let [x, z] = place(&mates(&rig)[0]);
    (rig.run.player.x, rig.run.player.z) = (x + 1., z);
    quiet(&mut rig, 0.1, IDLE);
    assert_eq!(text(squad(&rig).get("aid").expect("aid"), "does"), "revive");
    quiet(&mut rig, 2.8, USE);
    assert!(down(&mates(&rig)[0]));
    quiet(&mut rig, 0.4, USE);
    assert!(!down(&mates(&rig)[0]));
    assert!((health(&mates(&rig)[0]) - 50.).abs() < 1e-9);
    assert!((number(&squad(&rig), "charges") - (given - 1.)).abs() < 1e-9);
}

#[test]
fn the_player_down_is_brought_back_by_the_others_and_does_nothing_meanwhile() {
    let mut rig = deployed(2);
    quiet(&mut rig, 2., IDLE);
    let given = number(&squad(&rig), "charges");
    fell(&mut rig);
    assert!(!rig.run.dead && down(&squad(&rig)));
    let (there, rounds) = (me(&rig), rig.run.rounds(rig.run.gun.expect("a gun")));
    quiet(&mut rig, 1., Held { z: 1., fire: true, ..IDLE });
    assert!(gap(me(&rig), there) < 0.01 && rig.run.rounds(rig.run.gun.expect("a gun")) == rounds);
    assert!(until(&mut rig, 12., IDLE, |rig| !down(&squad(rig))), "nobody came");
    assert!((rig.run.player.hp - 50.).abs() < 1.);
    assert!((number(&squad(&rig), "charges") - (given - 1.)).abs() < 1e-9);
}

/// Somebody of this skill and conditioning, as a crew's file has them.
fn person(skill: &str, conditioning: &str) -> String {
    format!(
        r#"{{"handling":"","skill":"{skill}","habit":"","conditioning":"{conditioning}","drills":[],"bionics":[],"effects":[]}}"#
    )
}

#[test]
fn everyone_who_goes_down_is_who_their_crew_says_they_are() {
    let gun = r#"{"foundry":"Dorset","variant":0,"sight":0}"#;
    // How long the player takes over whoever falls, in ticks.
    let raised = |skill: &str| {
        let mut rig = deployed(0);
        let (me, sturdy) = (person(skill, "C2"), person("", "C1"));
        let kits = format!(r#"{{"me":null,"mates":[{gun},{gun}],"soldiers":[{me},{sturdy},null]}}"#);
        rig.run.muster(&Kits::read(kits.as_bytes()).expect("three who are read"));
        rig.tick(IDLE);
        let most = |mate: &Value| number(mate.get("p").expect("a body"), "most");
        let others = mates(&rig);
        assert_eq!([rig.run.player.hp, health(&others[0]), health(&others[1])], [95., 110., 100.]);
        assert_eq!([most(&others[0]), most(&others[1])], [110., 100.]);
        order(&mut rig, Command::HoldPosition);
        let there = place(&mates(&rig)[0]);
        husk(&mut rig, [there[0], there[1] - 1.5], 1e6);
        assert!(until(&mut rig, 90., Held { z: -1., ..IDLE }, |rig| down(&mates(rig)[0])), "they never fell");
        let [x, z] = place(&mates(&rig)[0]);
        (rig.run.player.x, rig.run.player.z) = (x + 1., z);
        quiet(&mut rig, 0.1, IDLE);
        (0..ticks(4.)).position(|_| {
            quiet(&mut rig, 0.01, USE);
            !down(&mates(&rig)[0])
        })
    };
    let [usual, quick] = ["", "F1"].map(|skill| raised(skill).expect("nobody got up"));
    assert!((160..=164).contains(&(quick * 180 / usual)), "{quick} ticks against {usual}");
}

/// The player goes down as often as there are revives, so that none is left.
fn spend(rig: &mut Rig) {
    while number(&squad(rig), "charges") > 0. {
        fell(rig);
        assert!(until(rig, 15., IDLE, |rig| !down(&squad(rig))), "nobody came");
        quiet(rig, 3., IDLE);
    }
}

#[test]
fn in_last_stand_the_player_goes_on_as_one_still_standing() {
    let mut rig = deployed(2);
    quiet(&mut rig, 2., IDLE);
    let own = rig.run.gun;
    rig.act(&Act::Take { slot: 1 });
    assert_eq!(number(&squad(&rig), "me"), 0., "nobody is taken over while the player stands");
    spend(&mut rig);
    fell(&mut rig);
    quiet(&mut rig, 8., IDLE);
    assert!(down(&squad(&rig)), "there was no revive to give");
    let there = place(&mates(&rig)[0]);
    rig.act(&Act::Take { slot: 1 });
    rig.tick(IDLE);
    let after = squad(&rig);
    assert_eq!(number(&after, "me"), 1.);
    assert!(!down(&after) && gap(me(&rig), there) < 0.5);
    assert_eq!(rig.run.gun, Some(Gun::Dorset));
    // The one left behind is still there, with their own gun.
    let left = mates(&rig).into_iter().find(|mate| number(mate, "slot") == 0.).expect("the first soldier");
    assert!(down(&left));
    assert_eq!(text(&left, "gun"), own.expect("a gun").name());
    // And can be carried.
    let [x, z] = place(&left);
    (rig.run.player.x, rig.run.player.z) = (x + 1., z);
    quiet(&mut rig, 0.1, IDLE);
    assert_eq!(text(squad(&rig).get("aid").expect("aid"), "does"), "carry");
    quiet(&mut rig, 2.3, USE);
    quiet(&mut rig, 0.1, IDLE);
    quiet(&mut rig, 4., RUN);
    let carried = mates(&rig).into_iter().find(|mate| number(mate, "slot") == 0.).expect("the first soldier");
    assert!(gap(place(&carried), me(&rig)) < 0.01, "they were left behind");
    let far = gap(place(&carried), [x, z]);
    assert!((8.0..12.).contains(&far), "went {far} m in four seconds with somebody on their back");
    // Hands that fight let them go.
    quiet(&mut rig, 0.2, FIRE);
    quiet(&mut rig, 2., Held { z: -1., ..IDLE });
    let left = mates(&rig).into_iter().find(|mate| number(mate, "slot") == 0.).expect("the first soldier");
    assert!(gap(place(&left), me(&rig)) > 3.);
}

#[test]
fn with_nobody_standing_it_is_over_whatever_revives_are_left() {
    let mut rig = deployed(1);
    quiet(&mut rig, 1., IDLE);
    let [x, z] = place(&mates(&rig)[0]);
    husk(&mut rig, [x, z - 1.], 1e6);
    husk(&mut rig, [x + 1., z], 1e6);
    husk(&mut rig, [x - 1., z], 1e6);
    assert!(until(&mut rig, 120., IDLE, |rig| rig.run.dead));
    assert!(number(&squad(&rig), "charges") > 0.);
    let state = parse(&rig.run.state_json()).expect("JSON");
    assert_eq!(text(state.get("sortie").expect("a sortie"), "outcome"), "down");
}

/// The cell loaded, and the way out called.
fn call(rig: &mut Rig) {
    for (at, seconds) in [([LANDING[0] + 2., LANDING[1] + 1.], 2.), (DOCK, 4.), (EXIT, 2.)] {
        (rig.run.player.x, rig.run.player.z) = (at[0], at[1]);
        quiet(rig, 0.1, IDLE);
        quiet(rig, seconds, USE);
        quiet(rig, 0.1, IDLE);
    }
    let state = parse(&rig.run.state_json()).expect("JSON");
    let exit = state.get("sortie").and_then(|sortie| sortie.get("exit")).expect("a way out").clone();
    assert_eq!(text(&exit, "phase"), "arriving");
}

#[test]
fn once_the_way_out_is_called_they_carry_the_fallen_to_it_and_everyone_there_gets_out() {
    let mut rig = deployed(2);
    quiet(&mut rig, 2., IDLE);
    spend(&mut rig);
    fell(&mut rig);
    rig.act(&Act::Take { slot: 1 });
    rig.tick(IDLE);
    call(&mut rig);
    let out = |rig: &Rig| rig.run.stage.stand_down;
    assert!(until(&mut rig, 70., IDLE, out), "it never went");
    let after = squad(&rig);
    let got = |value: &Value| matches!(value.get("out"), Some(Value::Bool(true)));
    assert!(got(&after));
    assert!(mates(&rig).iter().all(got), "{:?}", mates(&rig).iter().map(place).collect::<Vec<_>>());
    assert!(mates(&rig).iter().any(down), "somebody was carried");
    // And that is what their crew hears: who came out on their feet, who over a shoulder, and whose shoulder it was.
    let [first, second, third] = &after_all(&rig)[..] else { panic!("not all of them") };
    assert_eq!([first, second, third].map(|one| text(one, "status")), ["carried", "standing", "standing"]);
    // Each fall took the last point `fell` leaves them.
    assert!(number(first, "downs") >= 2. && number(first, "damage") >= number(first, "downs"), "{first:?}");
    assert_eq!(text(first, "cause"), "Claws");
    let helped = |one: &Value| matches!(one.get("rescued"), Some(Value::Array(pads)) if pads == &[Value::Number(0.)]);
    assert!(helped(second) || helped(third), "nobody is thanked for them");
    assert!(!helped(first));
    let whole = parse(&rig.run.aftermath()).expect("JSON");
    assert!(matches!(whole.get("primary"), Some(Value::Bool(true))));
}

/// What the mission did to each of them, by pad.
fn after_all(rig: &Rig) -> Vec<Value> {
    let whole = parse(&rig.run.aftermath()).expect("JSON");
    let Some(Value::Array(team)) = whole.get("team").cloned() else { panic!("no team") };
    team
}

#[test]
fn whoever_a_mission_ends_on_is_left_behind_and_the_last_on_their_feet_is_known() {
    let mut rig = deployed(1);
    quiet(&mut rig, 1., IDLE);
    let fresh = after_all(&rig);
    assert!(
        fresh.iter().all(|one| number(one, "damage") + number(one, "downs") < 1e-9 && text(one, "cause").is_empty())
    );
    let [x, z] = place(&mates(&rig)[0]);
    for (east, south) in [(0., -1.), (1., 0.), (-1., 0.)] {
        husk(&mut rig, [x + east, z + south], 1e6);
    }
    assert!(until(&mut rig, 120., IDLE, |rig| rig.run.dead));
    let team = after_all(&rig);
    assert_eq!(team.iter().map(|one| text(one, "status")).collect::<Vec<_>>(), ["left", "left"]);
    assert!(team.iter().all(|one| number(one, "downs") >= 1.));
    let alone = |one: &Value| matches!(one.get("lastStand"), Some(Value::Bool(true)));
    assert_eq!(team.iter().filter(|one| alone(one)).count(), 1);
    assert!(matches!(parse(&rig.run.aftermath()).expect("JSON").get("primary"), Some(Value::Bool(false))));
}

#[test]
fn the_guns_a_squad_goes_down_with_are_read_whole_or_not_at_all() {
    let read = |text: &str| Kits::read(text.as_bytes());
    let gun = r#"{"foundry":"Dorset","variant":2,"sight":0}"#;
    assert_eq!(read(""), Some(Kits::default()));
    let two = read(&format!(r#"{{"me":{gun},"mates":[{gun}]}}"#)).expect("two guns");
    assert_eq!((two.me, two.mates.len()), (Loadout::new(Gun::Dorset, 2, 0), 1));
    assert_eq!(read(&format!(r#"{{"me":null,"mates":[{gun},{gun},{gun}]}}"#)).expect("three").mates.len(), 3);
    for wrong in [
        "{}".into(),
        r#"{"me":null,"mates":[{"foundry":"Gatling","variant":0,"sight":0}]}"#.into(),
        r#"{"me":null,"mates":[{"foundry":"Dorset","variant":99,"sight":0}]}"#.into(),
        format!(r#"{{"me":null,"mates":[{gun},{gun},{gun},{gun}]}}"#),
        format!(r#"{{"me":null,"mates":[{gun}],"soldiers":[null,{{"skill":"F1"}}]}}"#),
        format!(r#"{{"me":null,"mates":[{gun}],"soldiers":[null,null,null,null,null]}}"#),
    ] {
        assert_eq!(read(&wrong), None, "{wrong}");
    }
}

#[test]
fn the_same_squad_does_the_same_twice() {
    let play = || {
        let mut rig = deployed(3);
        for n in 0..5 {
            husk(&mut rig, [f64::from(n) * 4. - 8., 128.], 6.);
        }
        for _ in 0..8 {
            rig.ticks(ticks(1.), Held { fire: true, ..IDLE });
            rig.ticks(ticks(1.), RUN);
        }
        rig.run.fingerprint()
    };
    assert_eq!(play(), play());
}
