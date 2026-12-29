//! Squadmates in a vehicle that was called down: getting in with the commander they follow, the roof gun, what gets
//! them out, and what becomes of them when the hull is lost.
mod common;

use common::field::{LANDING, hill, kits, land, orders};
use common::party::{Party, USE, down, gap};
use common::{IDLE, PLAIN, Rig, ticks};
use mission::json::{Value, parse};
use mission::land::Land;
use mission::operation::Operation;
use mission::ordnance::{MEERKAT_CANNON, PANTHER, PANTHER_SUPPLY};
use mission::squad::Kits;
use mission::tables::Kind;
use mission::vehicle::Vehicle;
use mission::{Act, Command, Held};

const AHEAD: Held = Held { z: 1., ..IDLE };
const WHEEL: u32 = 1;
const GUN: u32 = 2;
const LEFT: u32 = 4;
const RIGHT: u32 = 8;

fn hold(rig: &mut Rig, held: Held, seconds: f64) {
    for _ in 0..ticks(seconds) {
        rig.run.host.retain(|foe| foe.id >= 9000);
        rig.tick(held);
    }
}

/// A squad with its commander beside one of these vehicles, down and settled.
fn beside(piece: u32, mates: usize) -> Rig {
    beside_on(land(&[]), piece, mates)
}
fn beside_on(mut land: Land, piece: u32, mates: usize) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    let sortie = Operation::read(&orders(1), &mut land).expect("a sortie");
    rig.run.deploy(land, sortie);
    rig.run.muster(&Kits { mates: kits(mates), ..Default::default() });
    rig.run.support.calls.brought = [piece, 2, 3, 4];
    hold(&mut rig, IDLE, 0.2);
    rig.act(&Act::Call { piece });
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    hold(&mut rig, IDLE, 7.);
    let car = car(&rig);
    (rig.run.player.x, rig.run.player.z) = (car.x - car.frame.size()[0] - 1., car.z);
    hold(&mut rig, IDLE, 2.);
    rig
}
fn aboard(piece: u32, mates: usize) -> Rig {
    let mut rig = beside(piece, mates);
    hold(&mut rig, USE, 0.6);
    hold(&mut rig, IDLE, 3.);
    rig
}

fn car(rig: &Rig) -> Vehicle {
    *rig.run.vehicles.last().expect("it is down")
}
fn state(rig: &Rig) -> Value {
    parse(&rig.run.state_json()).expect("JSON")
}
fn crew(rig: &Rig) -> u32 {
    let Some(Value::Array(cars)) = state(rig).get("vehicles").cloned() else { panic!("no vehicles") };
    cars[0].get("roam").and_then(|roam| roam.get("crew")).and_then(Value::number).expect("a crew") as u32
}
fn mates(rig: &Rig) -> Vec<Value> {
    let squad = state(rig).get("squad").cloned().expect("a squad");
    let Some(Value::Array(mates)) = squad.get("mates").cloned() else { panic!("no mates") };
    mates
}
fn part(mate: &Value, key: &str) -> f64 {
    mate.get("p").and_then(|body| body.get(key)).and_then(Value::number).expect(key)
}
fn afoot(rig: &Rig) -> usize {
    mates(rig).iter().filter(|mate| mate.get("aboard").is_none()).count()
}
fn creature(rig: &mut Rig, x: f64, z: f64) -> u32 {
    let at = rig.run.spawn(Kind::Husk, x, z, 0.);
    let foe = &mut rig.run.host[at];
    (foe.id, foe.hp, foe.full, foe.t, foe.appearance) = (9000 + at as u32, 1e6, 1e6, 1., 1.);
    foe.id
}

#[test]
fn a_squad_gets_in_with_its_commander_and_out_with_them() {
    for count in 1..=3 {
        let mut rig = beside(PANTHER, count);
        assert_eq!((crew(&rig), afoot(&rig)), (0, count), "nobody gets in before their commander");
        hold(&mut rig, USE, 0.6);
        hold(&mut rig, IDLE, 3.);
        let seats = [GUN, LEFT, RIGHT][..count].iter().sum::<u32>();
        assert_eq!((crew(&rig), afoot(&rig)), (WHEEL + seats, 0));
        // They go where it goes.
        let from = car(&rig);
        hold(&mut rig, AHEAD, 4.);
        let now = car(&rig);
        assert!((now.z - from.z).abs() > 30.);
        assert!(mates(&rig).iter().all(|mate| now.gap(part(mate, "x"), part(mate, "z")) == 0.));
        hold(&mut rig, Held { brake: true, ..IDLE }, 3.);
        hold(&mut rig, USE, 0.6);
        hold(&mut rig, IDLE, 1.);
        assert_eq!((crew(&rig), afoot(&rig)), (seats, 0), "they wait while their commander stands beside it");
        rig.run.player.x -= 8.;
        hold(&mut rig, IDLE, 1.);
        assert_eq!((crew(&rig), afoot(&rig)), (0, count));
        let out: Vec<_> = mates(&rig).iter().map(|mate| [part(mate, "x"), part(mate, "z")]).collect();
        assert!(out.iter().all(|&[x, z]| car(&rig).gap(x, z) > 0.2), "{out:?}");
        for (n, one) in out.iter().enumerate() {
            assert!(out[..n].iter().all(|two| gap(*one, *two) > 0.4), "{out:?}");
        }
    }
}

#[test]
fn a_meerkat_has_no_seat_for_them_and_a_panther_supply_has_three() {
    assert_eq!(crew(&aboard(MEERKAT_CANNON, 3)), WHEEL);
    let mut rig = aboard(PANTHER_SUPPLY, 3);
    assert_eq!(crew(&rig), WHEEL + GUN + LEFT + RIGHT);
    let near = car(&rig);
    creature(&mut rig, near.x, near.z - 25.);
    hold(&mut rig, IDLE, 3.);
    assert_eq!(rig.log.count("turretShot"), 0, "it has no gun");
}

#[test]
fn a_squadmate_shoots_the_roof_gun_and_spends_its_rounds() {
    let mut rig = aboard(PANTHER, 1);
    let near = car(&rig);
    hold(&mut rig, IDLE, 2.);
    assert_eq!(rig.log.count("turretShot"), 0, "at nothing they do not shoot");
    let id = creature(&mut rig, near.x + 12., near.z - 22.);
    let (hurt, shake) = (rig.run.recoil, rig.run.trace);
    for _ in 0..ticks(8.) {
        // It comes no nearer.
        let foe = rig.run.host.iter_mut().find(|foe| foe.id == id).expect("it stands there");
        (foe.x, foe.z) = (near.x + 12., near.z - 22.);
        hold(&mut rig, IDLE, 1. / 60.);
    }
    let shots = rig.log.count("turretShot");
    assert!((14..50).contains(&shots), "{shots}");
    assert_eq!(car(&rig).turret.spent as usize, shots);
    assert!(!car(&rig).turret.locked);
    let foe = rig.run.host.iter().find(|foe| foe.id == id).expect("it stands there");
    let hits = (1e6 - foe.hp) / 1.3;
    assert!(hits > shots as f64 * 0.3 && hits < shots as f64, "{hits} of {shots}");
    assert_eq!((rig.run.recoil, rig.run.trace), (hurt, shake), "the driver's own hands do nothing");
    // With none left they are quiet.
    rig.run.vehicles[0].turret.spent = 600;
    hold(&mut rig, IDLE, 4.);
    assert_eq!((rig.log.count("turretShot"), rig.log.count("dryClick")), (shots, 0));
}

#[test]
fn a_commander_has_the_seat_they_want() {
    let mut rig = beside(PANTHER, 3);
    rig.command(Command::SeatGun);
    hold(&mut rig, IDLE, 3.);
    assert_eq!((crew(&rig), afoot(&rig)), (GUN + LEFT + RIGHT, 1), "none of them drives");
    // Their commander takes the wheel instead, and one of them has the gun at once.
    hold(&mut rig, USE, 0.6);
    rig.tick(IDLE);
    hold(&mut rig, USE, 0.6);
    hold(&mut rig, IDLE, 0.1);
    assert_eq!(crew(&rig) & (WHEEL + GUN), WHEEL + GUN);
    hold(&mut rig, IDLE, 3.);
    assert_eq!((crew(&rig), afoot(&rig)), (WHEEL + GUN + LEFT + RIGHT, 0));
    // And back again: whoever has it gives it up, and with every other seat taken gets out.
    hold(&mut rig, USE, 0.6);
    rig.tick(IDLE);
    rig.command(Command::SeatGun);
    hold(&mut rig, IDLE, 2.);
    assert_eq!((crew(&rig), afoot(&rig)), (GUN + LEFT + RIGHT, 1));
}

#[test]
fn those_told_to_hold_a_place_stay_there_until_they_are_called() {
    let mut rig = beside(PANTHER, 2);
    rig.command(Command::HoldPosition);
    hold(&mut rig, USE, 0.6);
    hold(&mut rig, IDLE, 3.);
    assert_eq!((crew(&rig), afoot(&rig)), (WHEEL, 2));
    hold(&mut rig, AHEAD, 2.);
    hold(&mut rig, Held { brake: true, ..IDLE }, 3.);
    let far = |rig: &Rig| {
        mates(rig).iter().map(|mate| car(rig).gap(part(mate, "x"), part(mate, "z"))).fold(99., mission::maths::min)
    };
    assert!(far(&rig) > 8., "{}", far(&rig));
    // Called from beside it, they come to its commander once that one is back in.
    hold(&mut rig, USE, 0.6);
    rig.tick(IDLE);
    rig.command(Command::Regroup);
    hold(&mut rig, USE, 0.6);
    hold(&mut rig, IDLE, 9.);
    assert_eq!((crew(&rig), afoot(&rig)), (WHEEL + GUN + LEFT, 0));
}

#[test]
fn what_hits_them_in_there_the_hull_takes() {
    let mut rig = aboard(PANTHER, 3);
    let hp = |rig: &Rig| mates(rig).iter().map(|mate| part(mate, "hp")).collect::<Vec<_>>();
    let (whole, hull) = (hp(&rig), car(&rig).hp);
    let near = car(&rig);
    for (east, south) in [(4., 0.), (-4., 0.), (0., 5.)] {
        creature(&mut rig, near.x + east, near.z + south);
    }
    hold(&mut rig, IDLE, 6.);
    assert_eq!(hp(&rig), whole);
    assert!(car(&rig).hp < hull, "it was not bitten");
}

/// One live hit, on foot or through the hull, then no more while we read the room.
fn bitten(rig: &mut Rig, x: f64, z: f64) {
    creature(rig, x, z);
    rig.until(5., IDLE, |run| run.hurt > 0.);
    rig.run.host.clear();
}

fn one_loss(rig: &Rig) -> f64 {
    let view = state(rig);
    let Some(Value::Array(hits)) = view.get("incoming") else { panic!("no hit") };
    assert_eq!(hits.len(), 1, "another bar's damage carried over: {hits:?}");
    hits[0].get("loss").and_then(Value::number).expect("damage taken")
}

#[test]
fn switching_between_a_soldier_and_a_hull_starts_a_new_damage_reading() {
    let mut rig = beside(PANTHER, 0);
    let me = rig.run.player;
    bitten(&mut rig, me.x - 1., me.z);
    assert_eq!(one_loss(&rig), me.hp - rig.run.player.hp);
    rig.command(Command::SeatGun);
    assert_eq!(crew(&rig), GUN);
    assert_eq!((rig.run.hurt, rig.run.from), (0., None));
    let before = car(&rig);
    bitten(&mut rig, before.x - 4., before.z);
    rig.tick(IDLE);
    let percent = 100. * (before.hp - car(&rig).hp) / before.full;
    assert!((one_loss(&rig) - percent).abs() < 1e-9, "the same hull keeps its hit");

    rig.command(Command::SeatGun);
    assert_eq!(crew(&rig), 0);
    assert_eq!((rig.run.hurt, rig.run.from), (0., None));
    let me = rig.run.player;
    bitten(&mut rig, me.x + 1., me.z);
    assert_eq!(one_loss(&rig), me.hp - rig.run.player.hp);
}

#[test]
fn a_wreck_reports_only_the_crash_in_hp_even_with_a_fresh_hull_hit() {
    let mut rig = aboard(PANTHER, 0);
    let before = car(&rig);
    let hp = rig.run.player.hp;
    bitten(&mut rig, before.x - 4., before.z);
    assert!(one_loss(&rig) > 0.);
    assert_eq!(rig.run.player.hp, hp);
    rig.run.vehicles[0].hp = 0.;
    rig.tick(IDLE);
    assert!(rig.run.player.hp < hp);
    assert_eq!(one_loss(&rig), hp - rig.run.player.hp);
}

#[test]
fn a_lost_hull_throws_them_out_hurt_and_on_their_feet() {
    let mut rig = aboard(PANTHER, 3);
    rig.run.vehicles[0].hp = 0.;
    hold(&mut rig, IDLE, 0.1);
    assert_eq!(afoot(&rig), 3);
    for mate in mates(&rig) {
        assert!((15. ..70.).contains(&part(&mate, "hp")), "{}", part(&mate, "hp"));
        assert!(matches!(mate.get("fall"), Some(Value::Null)));
    }
}

#[test]
fn a_commander_takes_a_squadmates_seat_and_everyone_gets_out_with_their_own() {
    let mut party = Party::new(2, &[0, 1]);
    party.run.seen_by(0, |run| run.support.calls.brought = [PANTHER, 2, 3, 4]);
    party.play(&[], &[(0, Act::Call { piece: PANTHER })]);
    party.command(0, Command::Ordnance);
    party.ticks(7., &[]);
    let car = |party: &Party| *party.run.vehicles.last().expect("it is down");
    let crew = |party: &mut Party| {
        let Some(Value::Array(cars)) = party.view(1).get("vehicles").cloned() else { panic!("no vehicles") };
        cars[0].get("roam").and_then(|roam| roam.get("crew")).and_then(Value::number).expect("a crew") as u32
    };
    let there = car(&party);
    party.put(0, [there.x - 2.4, there.z]);
    party.put(1, [there.x + 2.4, there.z + 1.]);
    party.ticks(2., &[]);
    party.ticks(0.6, &[(0, USE)]);
    party.ticks(3., &[]);
    assert_eq!(crew(&mut party), 1 + 2, "the driver's squadmate has the gun, and the other's waits for their own");
    party.command(1, Command::SeatGun);
    party.ticks(3., &[]);
    assert_eq!(crew(&mut party), 1 + 2 + 4 + 8);
    let ride = party.view(1).get("ride").and_then(|ride| ride.get("chair")).and_then(Value::text).map(String::from);
    assert_eq!(ride.as_deref(), Some("gun"));
    for pad in [2, 3] {
        assert!(party.other(1, pad).get("aboard").is_some());
    }
    // The one who called it gets out, and their squadmate with them. The other two stay.
    party.ticks(0.6, &[(0, USE)]);
    party.put(0, [there.x - 12., there.z]);
    party.ticks(1., &[]);
    assert_eq!(crew(&mut party).count_ones(), 2);
    assert!(party.other(1, 2).get("aboard").is_none() && party.other(1, 3).get("aboard").is_some());
    // A gunner whose page goes is out of their seat at once, and theirs, whom the other leads now, soon after.
    party.here[1] = false;
    party.ticks(1., &[]);
    assert_eq!(crew(&mut party), 0);
    party.here[1] = true;
    party.ticks(1., &[]);
    assert_eq!(crew(&mut party), 0);
}

#[test]
fn a_squad_that_loses_its_ride_fights_on_until_nobody_stands() {
    let mut party = Party::new(1, &[0, 0, 0]);
    party.run.seen_by(0, |run| run.support.calls.brought = [PANTHER, 2, 3, 4]);
    party.play(&[], &[(0, Act::Call { piece: PANTHER })]);
    party.command(0, Command::Ordnance);
    party.ticks(7., &[]);
    let there = *party.run.vehicles.last().expect("it is down");
    party.put(0, [there.x - 2.4, there.z]);
    party.ticks(2., &[]);
    party.ticks(0.6, &[(0, USE)]);
    party.ticks(3., &[]);
    party.run.vehicles[0].hp = 0.;
    party.ticks(0.5, &[]);
    assert!([1, 2, 3].iter().all(|&pad| party.other(0, pad).get("aboard").is_none()));
    party.put(0, [there.x - 6., there.z]);
    for (east, south) in [(3., 0.), (-3., 0.), (0., 3.), (0., -3.), (5., 5.), (-5., -5.)] {
        let at = party.run.spawn(Kind::Husk, there.x + east, there.z + south, 0.);
        let foe = &mut party.run.host[at];
        (foe.id, foe.hp, foe.full, foe.t, foe.appearance) = (9000 + at as u32, 1e6, 1e6, 1., 1.);
    }
    assert!(party.until(60., &[], |party| down(&party.squad(0))), "they never reached the one who drove");
    assert!(party.until(240., &[], |party| party.run.dead), "somebody still stands");
}

#[test]
fn on_a_hill_everyone_gets_in_and_changes_seats_as_on_the_flat() {
    const BRAKE: Held = Held { brake: true, ..IDLE };
    let mut rig = beside_on(hill(0.5), PANTHER, 3);
    let parked = &mut rig.run.vehicles[0];
    (parked.x, parked.y, parked.yaw) = (LANDING[0] + 70., 12. + 15.4, 1.57);
    let there = car(&rig);
    (rig.run.player.x, rig.run.player.z) = (there.x, there.z - there.frame.size()[0] - 1.);
    hold(&mut rig, IDLE, 1.);
    hold(&mut rig, USE, 0.6);
    hold(&mut rig, BRAKE, 20.);
    assert_eq!((crew(&rig), afoot(&rig)), (WHEEL + GUN + LEFT + RIGHT, 0));
    hold(&mut rig, Held { brake: true, ..USE }, 0.6);
    rig.tick(IDLE);
    rig.command(Command::SeatGun);
    hold(&mut rig, IDLE, 1.);
    assert_eq!((crew(&rig), afoot(&rig)), (GUN + LEFT + RIGHT, 1));
    // With nobody at the wheel it stays there.
    assert!((car(&rig).x - there.x).abs() < 1.5, "it rolled away");
}

#[test]
fn a_swarm_shares_one_hull_across_the_crew_and_eases_in_story_mode() {
    // A supply carrier has no roof gun to interrupt the attackers. Give each face
    // two ready Husks and observe just their first windup and contact.
    for (piece, passengers, story, blows) in [
        (PANTHER_SUPPLY, 0, false, 4.),
        (PANTHER_SUPPLY, 3, false, 4.),
        (PANTHER_SUPPLY, 3, true, 4.),
        (MEERKAT_CANNON, 0, false, 8.),
        (MEERKAT_CANNON, 0, true, 4.),
    ] {
        let mut rig = aboard(piece, passengers);
        assert_eq!(crew(&rig).count_ones() as usize, 1 + passengers);
        rig.run.options.story = story;
        let hull = car(&rig);
        let [half, _, long] = hull.frame.size();
        let me = rig.run.player.hp;
        for sign in [-1., 1.] {
            for offset in [-0.9, 0.9] {
                for [x, z] in [[sign * (half + 0.75), offset], [offset, sign * (long + 0.75)]] {
                    creature(&mut rig, hull.x + x, hull.z + z);
                    rig.run.host.last_mut().expect("a husk").cool = 0.;
                }
            }
        }
        hold(&mut rig, IDLE, 0.25);
        assert_eq!(car(&rig).hp, hull.hp, "the warning comes first");
        hold(&mut rig, IDLE, 0.35);
        let loss = hull.hp - car(&rig).hp;
        let expected = blows * 13. * if story { 0.45 } else { 1. };
        assert!((loss - expected).abs() < 1e-8, "{piece} {passengers} passengers story={story}: lost {loss}");
        assert_eq!(rig.run.player.hp, me);
    }
}
