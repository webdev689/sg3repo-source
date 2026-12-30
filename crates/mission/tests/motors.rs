//! The vehicles a commander calls down: their drop, their seats, their guns and what they come to.
mod common;

use common::deployed::{LEVEL, at, creature, deployed, ranked, state, wait};
use common::ground::Solid;
use common::{IDLE, Rig};
use mission::json::Value;
use mission::maths::max;
use mission::ordnance::{
    FLAMETHROWER, Landed, MASTIFF, MASTIFF_AUTOCANNON, MASTIFF_CANNON, MASTIFF_LAUNCHER, MEERKAT_AUTOCANNON,
    MEERKAT_CANNON, MEERKAT_LAUNCHER, PANTHER, PANTHER_SUPPLY,
};
use mission::parts::Ordnance;
use mission::tables::{Gun, Kind};
use mission::vehicle::{Frame, Vehicle};
use mission::{Act, Command, Held};

const USE: Held = Held { interact: true, ..IDLE };
const AHEAD: Held = Held { z: 1., ..IDLE };
const FIRE: Held = Held { fire: true, ..IDLE };

fn hold(rig: &mut Rig, held: Held, seconds: f64) {
    for _ in 0..common::ticks(seconds) {
        rig.tick(held);
    }
}

fn call(rig: &mut Rig, piece: u32) -> bool {
    rig.act(&Act::Call { piece });
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    let thrown = rig.run.ordnance == Ordnance::Inbound;
    if !thrown {
        rig.command(Command::CancelOrbital);
    }
    thrown
}

fn car(rig: &Rig) -> Vehicle {
    *rig.run.vehicles.last().expect("it is down")
}

/// One that is down, awake and settled, with whoever called it beside it.
fn delivered(piece: u32) -> Rig {
    delivered_among(&[], piece)
}
fn delivered_among(solids: &[Solid], piece: u32) -> Rig {
    let mut rig = deployed(solids, [piece, 2, 3, 4]);
    assert!(call(&mut rig, piece), "there is level ground here");
    wait(&mut rig, 6.);
    let car = car(&rig);
    (rig.run.player.x, rig.run.player.z) = (car.x - car.frame.size()[0] - 1., car.z);
    rig
}

fn seated(piece: u32) -> Rig {
    seated_among(&[], piece)
}
fn seated_among(solids: &[Solid], piece: u32) -> Rig {
    let mut rig = delivered_among(solids, piece);
    hold(&mut rig, USE, 0.6);
    assert!(state(&rig).get("ride").is_some(), "{:?}", state(&rig).get("hatch"));
    rig.tick(IDLE);
    rig
}

#[test]
fn it_comes_down_in_its_frame_on_level_ground() {
    let mut rig = deployed(&[], [PANTHER, 2, 3, 4]);
    assert!(call(&mut rig, PANTHER));
    wait(&mut rig, 1.5);
    let falls = state(&rig).get("falls").cloned().expect("it is on its way");
    assert!(matches!(falls, Value::Array(ref falls) if falls.len() == 1));
    assert!(rig.run.vehicles.is_empty() && rig.run.ordnance == Ordnance::Spent, "the hand is free again");
    wait(&mut rig, 2.4);
    assert_eq!((rig.log.count("dropCall"), rig.log.count("dropLand")), (1, 1));
    assert!(!car(&rig).running, "its engine turns once the frame has let go");
    wait(&mut rig, 1.2);
    let car = car(&rig);
    assert!(car.running && car.frame == Frame::Panther && (car.y - LEVEL).abs() < 0.1, "{car:?}");
    assert!((car.hp - Frame::Panther.hull()).abs() < 1e-9);
}

#[test]
fn a_mastiff_called_after_a_tank_gives_both_drop_frames_room_and_keeps_its_arm() {
    for (piece, arm) in
        [(MASTIFF, "machine"), (MASTIFF_AUTOCANNON, "repeater"), (MASTIFF_CANNON, "siege"), (MASTIFF_LAUNCHER, "salvo")]
    {
        let mut rig = deployed(&[], [MEERKAT_CANNON, piece, 2, 4]);
        assert!(call(&mut rig, MEERKAT_CANNON));
        wait(&mut rig, 1.5);
        assert!(call(&mut rig, piece));
        wait(&mut rig, 1.5);
        let Some(Value::Array(falls)) = state(&rig).get("falls").cloned() else { panic!("no drops") };
        assert_eq!(falls.len(), 2);
        let mech = &falls[1];
        assert_eq!(mech.get("frame").and_then(Value::text), Some("mastiff"));
        assert_eq!(mech.get("arms").and_then(Value::text), Some(arm));
        let z = |drop: &Value| drop.get("z").and_then(Value::number).expect("a position");
        assert!(z(mech) - z(&falls[0]) >= Frame::Meerkat.size()[2] + Frame::Mastiff.size()[2] + 1.);
        wait(&mut rig, 4.);
        let walker = car(&rig);
        assert_eq!(walker.frame, Frame::Mastiff);
        (rig.run.player.x, rig.run.player.z) = (walker.x - walker.frame.size()[0] - 1., walker.z);
        hold(&mut rig, USE, 0.6);
        // Fire out of the landing lane so the first round is still in the air.
        rig.run.player.yaw = core::f64::consts::FRAC_PI_2;
        hold(&mut rig, IDLE, 1.);
        rig.tick(FIRE);
        let seen = state(&rig);
        let Some(Value::Array(vehicles)) = seen.get("vehicles") else { panic!("no vehicles") };
        let crew = vehicles.last().and_then(|car| car.get("roam")).expect("walker gear");
        assert_eq!(crew.get("arms").and_then(Value::text), Some(arm));
        let Some(Value::Array(rounds)) = seen.get("rounds") else { panic!("no round") };
        assert_eq!(rounds[0].get("arms").and_then(Value::text), Some(arm));
    }
}

#[test]
fn none_comes_down_in_a_cut_it_cannot_drive_out_of() {
    // A cut this wide, from a caller inside it to `north` of them, with the ground open past that end.
    let cut = |wide: f64, north: f64| {
        let side = |x: f64| (0, [x, LEVEL, (60. + north) / 2.], [2., 6., 60. - north], 0.);
        [side(-wide / 2. - 1.), side(wide / 2. + 1.)]
    };
    let taken = |solids: &[Solid], piece| {
        let mut rig = deployed(solids, [piece, 2, 3, 4]);
        rig.act(&Act::Call { piece });
        rig.tick(IDLE);
        assert_eq!(rig.run.support.selected, piece);
        rig.command(Command::Ordnance);
        assert_eq!(rig.run.support.selected, 0, "the release returns the hand even when the landing fails");
        if rig.run.ordnance == Ordnance::Inbound {
            return true;
        }
        assert!(rig.run.support.flight.is_none());
        wait(&mut rig, 0.4);
        assert_eq!(rig.run.action, mission::parts::Action::Idle);
        rig.act(&Act::Call { piece });
        assert_eq!(rig.run.support.selected, piece, "the rejected call is still available");
        false
    };
    // It fits, and that was once enough: a tank stood in six metres of rock with nowhere to turn.
    assert!(!taken(&cut(5., -60.), MEERKAT_CANNON), "no wider than itself");
    assert!(!taken(&cut(6., -60.), MEERKAT_CANNON), "it could roll, and never turn");
    assert!(taken(&cut(6., -60.), PANTHER), "a car turns where a tank does not");
    assert!(taken(&cut(6., 14.), MEERKAT_CANNON), "the open ground is just ahead");
    let wall = (0, [0., LEVEL, 14.], [40., 6., 2.], 0.);
    assert!(taken(&[wall], MEERKAT_CANNON), "it backs away from a wall");
}

#[test]
fn each_type_comes_only_three_times_even_after_its_cooldown() {
    for piece in [
        PANTHER,
        PANTHER_SUPPLY,
        MEERKAT_AUTOCANNON,
        MEERKAT_CANNON,
        MEERKAT_LAUNCHER,
        MASTIFF,
        MASTIFF_AUTOCANNON,
        MASTIFF_CANNON,
        MASTIFF_LAUNCHER,
    ] {
        let mut rig = deployed(&[], [piece, 2, 3, 4]);
        for left in [true, true, true, false] {
            assert_eq!(call(&mut rig, piece), left, "{piece}");
            wait(&mut rig, 6.);
            rig.run.vehicles.clear();
            assert!(!call(&mut rig, piece));
            rig.run.t += 420.;
        }
    }
}

#[test]
fn the_panther_is_driven_from_one_seat_and_fired_from_another() {
    let mut rig = seated(PANTHER);
    let from = car(&rig);
    assert_eq!(state(&rig).get("ride").and_then(|ride| ride.get("chair")).and_then(Value::text), Some("wheel"));
    hold(&mut rig, AHEAD, 2.);
    let went = car(&rig);
    assert!(from.z - went.z > 8. && went.motion.speed > 7., "{went:?}");
    assert!((rig.run.player.x - went.x).abs() < 1. && (rig.run.player.z - went.z).abs() < 1.);
    hold(&mut rig, FIRE, 0.5);
    assert_eq!(rig.log.count("turretShot"), 0, "whoever drives it has no gun");
    // It stops by itself once nobody is at the wheel.
    hold(&mut rig, USE, 0.6);
    assert!(state(&rig).get("ride").is_none());
    wait(&mut rig, 3.);
    assert!(car(&rig).motion.speed.abs() < 0.1);
    assert!(car(&rig).gap(rig.run.player.x, rig.run.player.z) > 0.3, "out beside it");
    let near = car(&rig);
    (rig.run.player.x, rig.run.player.z) = (near.x - 2.2, near.z);
    rig.command(Command::SeatGun);
    hold(&mut rig, FIRE, 0.4);
    assert!(rig.log.count("turretShot") >= 3);
    let still = car(&rig);
    hold(&mut rig, AHEAD, 1.);
    assert!((car(&rig).z - still.z).abs() < 0.05, "whoever has the gun does not drive");
}

#[test]
fn a_solo_gunner_hits_what_they_look_at() {
    for (piece, sound) in [
        (MASTIFF, "mastiffShot"),
        (MASTIFF_AUTOCANNON, "autocannon"),
        (MASTIFF_CANNON, "cannon"),
        (MASTIFF_LAUNCHER, "launcher"),
        (MEERKAT_CANNON, "cannon"),
        (MEERKAT_AUTOCANNON, "autocannon"),
        (MEERKAT_LAUNCHER, "launcher"),
    ] {
        let mut rig = seated(piece);
        let car = car(&rig);
        let mut ahead = |far: f64| creature(&mut rig, Kind::Husk, car.x, car.z - far);
        let id = ahead(22.);
        let hp = |rig: &Rig| rig.run.host.iter().find(|foe| foe.id == id).map_or(0., |foe| foe.hp);
        let whole = hp(&rig);
        for _ in 0..common::ticks(5.) {
            // Use the view packet the player receives, including the periscope's actual height.
            let seen = state(&rig);
            let foe = rig.run.host.iter().find(|foe| foe.id == id).map(|foe| [foe.x, LEVEL + 1., foe.z]);
            let Some(foe) = foe else { break };
            let Some(Value::Array(boom)) = seen.get("ride").and_then(|ride| ride.get("boom")) else {
                panic!("missing sight");
            };
            assert_eq!(boom.len(), 4);
            for axis in [0, 1, 3] {
                assert_eq!(boom[axis].number(), Some(0.), "gun sight should be centred");
            }
            let car = rig.run.vehicles[0];
            let eye = [car.x, car.y + boom[2].number().expect("eye height"), car.z];
            let way = [foe[0] - eye[0], foe[1] - eye[1], foe[2] - eye[2]];
            let look = [libm::atan2(way[0], -way[2]), libm::atan2(way[1], libm::hypot(way[0], way[2]))];
            [rig.run.player.yaw, rig.run.player.pitch] = look;
            rig.tick(FIRE);
        }
        assert!(rig.log.count(sound) > 0, "{sound}");
        assert!(hp(&rig) < whole, "{sound}: {whole}");
    }
}

#[test]
fn the_panthers_circle_is_where_its_rounds_land() {
    let mut rig = delivered(PANTHER);
    rig.command(Command::SeatGun);
    rig.tick(IDLE);
    let told = |rig: &Rig, key: &str| match state(rig).get("ride").and_then(|ride| ride.get(key)) {
        Some(Value::Array(at)) => [0, 1, 2].map(|i| at[i].number().expect("a number")),
        other => panic!("{key}: {other:?}"),
    };
    for (yaw, pitch) in [(0., -0.05), (0.7, -0.1), (2.4, -0.2), (-1.5, -0.3)] {
        (rig.run.player.yaw, rig.run.player.pitch) = (yaw, pitch);
        rig.tick(IDLE);
        rig.tick(FIRE);
        let (falls, target) = (told(&rig, "falls"), told(&rig, "target"));
        let mark = car(&rig).turret.mark;
        let gap = |a: [f64; 3], b: [f64; 3]| (0..3).map(|i| (a[i] - b[i]).abs()).fold(0., mission::maths::max);
        assert!(gap(falls, mark) < 1e-6, "{falls:?} against {mark:?}");
        assert!(gap(falls, target) < 0.3, "{falls:?} against {target:?}");
        wait(&mut rig, 0.3);
    }
}

/// The rounds the gun of the vehicle the player is in has left, of how many it came with.
fn rounds(rig: &Rig) -> [f64; 2] {
    match state(rig).get("ride").and_then(|ride| ride.get("rounds")) {
        Some(Value::Array(told)) => [0, 1].map(|i| told[i].number().expect("a number")),
        _ => panic!("no rounds: {:?}", state(rig).get("ride")),
    }
}

#[test]
fn each_gun_comes_down_with_its_rounds_and_gets_no_more() {
    let guns = [
        (MASTIFF, 240., "mastiffShot"),
        (MASTIFF_AUTOCANNON, 120., "autocannon"),
        (MASTIFF_CANNON, 20., "cannon"),
        (MASTIFF_LAUNCHER, 36., "launcher"),
        (MEERKAT_AUTOCANNON, 200., "autocannon"),
        (MEERKAT_CANNON, 31., "cannon"),
        (MEERKAT_LAUNCHER, 48., "launcher"),
    ];
    for (piece, all, sound) in guns {
        let mut rig = seated(piece);
        assert_eq!(rounds(&rig), [all, all]);
        // All but two of them are gone.
        rig.run.vehicles[0].turret.spent = all as u32 - 2;
        hold(&mut rig, FIRE, 6.);
        assert_eq!((rounds(&rig), rig.log.count(sound)), ([0., all], 2), "{sound}");
        assert!(rig.log.count("dryClick") >= 2, "it clicks");
        // It still drives, and whoever comes back to it finds it as they left it.
        let from = car(&rig);
        hold(&mut rig, AHEAD, 2.);
        assert!(from.z - car(&rig).z > 1., "{sound}");
        hold(&mut rig, USE, 0.6);
        rig.tick(IDLE);
        hold(&mut rig, USE, 0.6);
        assert_eq!(rounds(&rig), [0., all]);
    }
}

#[test]
fn each_mastiff_belt_runs_dry_through_heat_locks_and_stays_empty_after_reload_and_resupply() {
    for (rank, belt) in [(1, 240), (3, 360)] {
        let mut rig = ranked(rank, [MASTIFF, 2, 3, 4]);
        assert!(call(&mut rig, MASTIFF));
        wait(&mut rig, 6.);
        let walker = car(&rig);
        (rig.run.player.x, rig.run.player.z) = (walker.x - walker.frame.size()[0] - 1., walker.z);
        hold(&mut rig, USE, 0.6);
        let full = f64::from(belt);
        assert_eq!(rounds(&rig), [full, full]);

        // Hold the trigger through every lockout. Only live shots spend rounds.
        for _ in 0..common::ticks(90.) {
            let before = car(&rig).turret;
            rig.tick(FIRE);
            let after = car(&rig).turret;
            if before.locked && after.locked {
                assert_eq!(after.spent, before.spent);
            }
            if after.spent == belt {
                break;
            }
        }
        assert!(rig.log.count("turretHot") > 1);
        assert_eq!(rounds(&rig), [0., full]);
        let last = car(&rig).turret.fired;
        hold(&mut rig, FIRE, 5.);
        assert!(rig.log.count("dryClick") >= 2);

        hold(&mut rig, AHEAD, 2.);
        hold(&mut rig, Held { brake: true, ..IDLE }, 3.);
        rig.command(Command::Reload);
        rig.command(Command::Refill);
        assert_eq!(rounds(&rig), [0., full]);
        hold(&mut rig, USE, 0.6);
        assert!(state(&rig).get("ride").is_none());
        rig.tick(IDLE);
        rig.run.frags = 0;
        rig.run.support.supplies = Some([rig.run.player.x, rig.run.player.z]);
        rig.command(Command::Use);
        assert!(rig.run.frags > 0 && rig.run.support.supplies.is_none());
        hold(&mut rig, USE, 0.6);
        let clicks = rig.log.count("dryClick");
        hold(&mut rig, FIRE, 1.);
        assert!(rig.log.count("dryClick") > clicks);
        assert_eq!(rounds(&rig), [0., full]);
        assert_eq!((car(&rig).turret.spent, car(&rig).turret.fired), (belt, last));
        assert_eq!(rig.log.count("mastiffShot"), belt as usize);
        assert_eq!(rig.log.count("turretShot"), 0);
    }
}

#[test]
fn nothing_the_player_carries_fills_a_vehicles_gun() {
    let mut rig = delivered(PANTHER);
    rig.command(Command::SeatGun);
    rig.tick(IDLE);
    hold(&mut rig, FIRE, 0.5);
    let left = rounds(&rig);
    assert!(left[0] < 600. && left[1] == 600., "{left:?}");
    rig.command(Command::Refill);
    rig.command(Command::Reload);
    wait(&mut rig, 3.);
    assert_eq!(rounds(&rig), left);
}

#[test]
fn the_seats_somebody_has_are_told() {
    let crew = |rig: &Rig| match state(rig).get("vehicles") {
        Some(Value::Array(cars)) => cars[0].get("roam").and_then(|roam| roam.get("crew")).and_then(Value::number),
        _ => None,
    };
    let mut rig = delivered(PANTHER);
    assert_eq!(crew(&rig), Some(0.));
    rig.command(Command::SeatGun);
    rig.tick(IDLE);
    assert_eq!(crew(&rig), Some(2.));
    assert_eq!(crew(&seated(PANTHER)), Some(1.));
}

#[test]
fn it_goes_through_a_crowd_and_what_bites_it_bites_the_hull() {
    let mut rig = seated(PANTHER);
    let start = car(&rig);
    let crowd = [14., 18., 22.].map(|far| creature(&mut rig, Kind::Husk, start.x, start.z - far));
    hold(&mut rig, AHEAD, 3.);
    let left = |rig: &Rig| rig.run.host.iter().filter(|foe| crowd.contains(&foe.id) && foe.hp > 0.).count();
    assert!(left(&rig) < 3 && !at(&rig, "crush").is_empty(), "{}", left(&rig));
    assert!(car(&rig).hp < start.hp, "a collision takes hull before any bite");
    hold(&mut rig, Held { brake: true, ..IDLE }, 2.);
    let (hull, me) = (car(&rig).hp, rig.run.player.hp);
    let place = car(&rig);
    creature(&mut rig, Kind::Husk, place.x + 5., place.z);
    wait(&mut rig, 6.);
    assert!(car(&rig).hp < hull, "it was not bitten");
    assert!((rig.run.player.hp - me).abs() < 1e-9, "its driver is safe inside");
}

#[test]
fn a_lost_hull_throws_its_riders_out_and_burns_out() {
    let mut rig = seated(MEERKAT_CANNON);
    rig.run.vehicles[0].hp = 0.;
    rig.tick(IDLE);
    assert!(state(&rig).get("ride").is_none() && !car(&rig).alive());
    assert!((15. ..70.).contains(&rig.run.player.hp), "{}", rig.run.player.hp);
    assert_eq!(rig.log.count("wreck"), 1);
    wait(&mut rig, 23.);
    assert!(rig.run.vehicles.is_empty());
}

#[test]
fn a_dented_hull_requires_the_equipped_drill_outside_the_vehicle() {
    let mut rig = delivered(PANTHER);
    let raw = br#"{"mates":[],"soldiers":[{"handling":"","skill":"","habit":"","conditioning":"",
        "drills":[],"effects":[],"bionics":[],"utility":"repairTool"}]}"#;
    rig.run.muster(&mission::squad::Kits::read(raw).unwrap());
    hold(&mut rig, USE, 0.6);
    let place = car(&rig);
    creature(&mut rig, Kind::Husk, place.x + 3., place.z);
    wait(&mut rig, 4.);
    rig.run.host.clear();
    let damage = |rig: &Rig| match chassis(rig).get("sides") {
        Some(Value::Array(sides)) => (car(rig).hp, sides.iter().filter_map(Value::number).sum::<f64>()),
        _ => panic!("no sides"),
    };
    let before = damage(&rig);
    assert!(before.1 > 0.02 && state(&rig).get("ride").is_some());
    rig.command(Command::Utility);
    hold(&mut rig, Held { mend: true, fire: true, ..IDLE }, 2.);
    assert_eq!(damage(&rig), before, "legacy repair input cannot mend at the wheel");
    hold(&mut rig, USE, 0.6);
    assert_eq!(damage(&rig), before, "Use only gets out");
    (rig.run.player.x, rig.run.player.z) = (place.x - place.frame.size()[0] - 0.8, place.z);
    rig.command(Command::Utility);
    hold(&mut rig, FIRE, 20.);
    assert_eq!(damage(&rig), (place.full, 0.));
}

fn chassis(rig: &Rig) -> Value {
    let value = state(rig);
    let Some(Value::Array(cars)) = value.get("vehicles") else { panic!("no vehicle") };
    cars[0].get("roam").expect("called vehicle").clone()
}

fn gauge(rig: &Rig, name: &str) -> f64 {
    chassis(rig).get(name).and_then(Value::number).expect("Mastiff readout")
}

#[test]
fn only_a_mastiff_pilot_can_ignite_the_boosters() {
    let mut empty = delivered(MASTIFF);
    empty.command(Command::Jump);
    wait(&mut empty, 0.6);
    assert_eq!(gauge(&empty, "jet"), 0.);
    for piece in [PANTHER, MEERKAT_CANNON] {
        let mut rig = seated(piece);
        rig.command(Command::Jump);
        wait(&mut rig, 0.6);
        assert!((car(&rig).y - LEVEL).abs() < 0.1 && chassis(&rig).get("jet").is_none());
    }
    let mut rig = seated(MASTIFF);
    rig.run.vehicles[0].y += 6.;
    rig.tick(IDLE);
    assert_eq!(gauge(&rig, "contact"), 0.);
    rig.command(Command::Jump);
    wait(&mut rig, 0.2);
    assert_eq!(gauge(&rig, "jet"), 0., "falling with a full charge still cannot jump");
    assert!(gauge(&rig, "vy") < 0.);
}

#[test]
fn a_boost_crouches_once_follows_gravity_and_recharges_from_ignition() {
    let mut rig = seated(MASTIFF);
    let landings = at(&rig, "landed").len();
    for tick in 1..=6 {
        rig.command(Command::Jump);
        rig.tick(IDLE);
        assert!((gauge(&rig, "windup") - f64::from(tick) / 6.).abs() < 1e-6);
        assert_eq!(gauge(&rig, "jet"), 0.);
        assert!((car(&rig).y - LEVEL).abs() < 0.01);
    }
    rig.tick(IDLE);
    assert_eq!(gauge(&rig, "jet"), 5.);
    assert_eq!(gauge(&rig, "windup"), 0.);
    assert_eq!(gauge(&rig, "contact"), 0.);
    let vy = gauge(&rig, "vy");
    assert!((11. ..12.).contains(&vy));
    let (mut high, mut landing) = (0_f64, None);
    for tick in 1..=300 {
        // Spamming jump cannot add thrust or queue another launch. Holding E cannot put a pilot out in midair.
        rig.command(Command::Jump);
        rig.tick(if tick <= 35 { USE } else { IDLE });
        high = max(high, car(&rig).y - LEVEL);
        if tick == 30 {
            assert!(state(&rig).get("ride").is_some());
            assert!((gauge(&rig, "vy") - vy + 8.).abs() < 0.01);
        }
        let impact = gauge(&rig, "impact");
        if impact > 0. && landing.is_none() {
            assert!(gauge(&rig, "contact") > 0.);
            landing = Some(tick);
        }
        if let Some(hit) = landing {
            let wanted = max(0., 1. - f64::from(tick - hit) / 30.);
            assert!((impact - wanted).abs() < 1e-6, "{tick}: {impact}");
            assert_eq!(gauge(&rig, "settle"), impact, "a leap on the level lands at full strength");
        }
        assert!((gauge(&rig, "jet") - f64::from(300 - tick) / 60.).abs() < 1e-6);
        assert_eq!(gauge(&rig, "windup"), 0.);
    }
    assert!((high - 4.2).abs() < 0.02, "rose {high} m");
    assert!(landing.is_some_and(|tick| (80..90).contains(&tick)));
    assert_eq!(at(&rig, "landed").len(), landings + 1);
    assert_eq!(car(&rig).hp, car(&rig).full);
    assert!((car(&rig).y - LEVEL).abs() < 0.01);
    let body = chassis(&rig);
    let Some(Value::Array(sides)) = body.get("sides") else { panic!("no armour") };
    assert!(sides.iter().all(|side| side.number() == Some(0.)), "{sides:?}");
    rig.command(Command::Jump);
    wait(&mut rig, 0.2);
    assert!(gauge(&rig, "vy") > 8., "it can lift again");
}

#[test]
fn it_faces_along_the_throw_and_lands_where_it_was_last_shown_clear_of_its_caller() {
    // A long wall close to the east, as the look comes round to it before the beacon leaves the hand, or after.
    let wall = (0, [5., LEVEL, 40.], [2., 8., 60.], 0.);
    for released in [false, true] {
        let mut rig = deployed(&[wall], [PANTHER, 2, 3, 4]);
        assert!(call(&mut rig, PANTHER));
        if released {
            rig.until(1., IDLE, |run| run.thrown.is_some());
        }
        for _ in 0..12 {
            rig.run.player.yaw += core::f64::consts::FRAC_PI_2 / 12.;
            rig.tick(IDLE);
        }
        let shown = rig.run.support.flight.expect("it is in the air");
        let caller = [rig.run.player.x, rig.run.player.z];
        wait(&mut rig, 5.);
        let car = car(&rig);
        let [east, north] = [car.x - caller[0], caller[1] - car.z];
        assert!((car.x - shown.x).abs() < 0.1 && (car.z - shown.z).abs() < 0.1, "{car:?} shown at {shown:?}");
        assert!(libm::hypot(east, north) > 6.4, "it came down on its caller: {east} {north}");
        assert!((car.yaw - libm::atan2(east, north)).abs() < 0.01, "it faces {}", car.yaw);
    }
}

#[test]
fn a_flamethrower_goes_out_and_a_press_is_forgotten_as_its_owner_gets_in() {
    let fire = Held { fire: true, ..IDLE };
    let press = |rig: &Rig| state(rig).get("heavy").and_then(|heavy| heavy.get("press")).and_then(Value::number);
    for key in [false, true] {
        let mut rig = deployed(&[], [PANTHER, FLAMETHROWER, 3, 4]);
        assert!(call(&mut rig, PANTHER));
        wait(&mut rig, 6.);
        let born = rig.run.t - 3.;
        let at = [rig.run.player.x, rig.run.player.z];
        rig.run.works.landed.push(Landed { piece: FLAMETHROWER, rank: 1, at, born });
        rig.command(Command::Use);
        wait(&mut rig, 1.);
        let car = car(&rig);
        (rig.run.player.x, rig.run.player.z) = (car.x - car.frame.size()[0] - 1., car.z);
        hold(&mut rig, fire, 1.);
        assert!(press(&rig).is_some_and(|press| press > 0.9), "it burns");
        if key {
            rig.command(Command::SeatGun);
        } else {
            hold(&mut rig, Held { interact: true, ..fire }, 0.6);
        }
        wait(&mut rig, 1.);
        assert!(state(&rig).get("ride").is_some());
        assert_eq!((press(&rig), rig.log.count("flameStop")), (Some(0.), 1), "by the key: {key}");
    }
}

#[test]
fn a_press_still_owed_out_of_a_sprint_is_forgotten_in_the_seat() {
    for seated in [false, true] {
        let mut rig = delivered(PANTHER);
        let car = car(&rig);
        (rig.run.player.x, rig.run.player.z) = (car.x - car.frame.size()[0] - 1., car.z + 3.);
        rig.run.gun = Some(Gun::Dorset);
        rig.run.ammo.push((Gun::Dorset, 20));
        hold(&mut rig, Held { sprint: true, ..AHEAD }, 0.5);
        rig.tick(FIRE);
        assert_eq!(rig.run.rounds(Gun::Dorset), Some(20), "the gun is not up yet");
        if seated {
            rig.command(Command::SeatGun);
            wait(&mut rig, 1.);
            rig.command(Command::SeatGun);
            assert!(state(&rig).get("ride").is_none());
        }
        wait(&mut rig, 1.);
        assert_eq!(rig.run.rounds(Gun::Dorset), Some(if seated { 20 } else { 19 }), "seated: {seated}");
    }
}

/// A Mastiff with its pilot, moved to where a leap could have taken it.
fn raised(solids: &[Solid], [x, high, z]: [f64; 3]) -> Rig {
    let mut rig = seated_among(solids, MASTIFF);
    let walker = &mut rig.run.vehicles[0];
    (walker.x, walker.y, walker.z) = (x, LEVEL + high, z);
    rig
}

/// Whether the player stands inside one of these solids, all of them square to the map.
fn inside(rig: &Rig, solids: &[Solid]) -> bool {
    let me = rig.run.player;
    solids.iter().any(|(_, [x, base, z], [wide, high, deep], _)| {
        let over = (me.x - x).abs() < wide / 2. && (me.z - z).abs() < deep / 2.;
        over && me.motion.height < base + high - 0.1
    })
}

#[test]
fn a_pilot_gets_out_on_top_of_what_the_walker_stands_on_and_walks_away() {
    let mut rig = raised(&[(0, [30., LEVEL, 0.], [10., 3., 10.], 0.)], [30., 3., 0.]);
    wait(&mut rig, 1.);
    assert!((car(&rig).y - LEVEL - 3.).abs() < 0.05, "it stands on the block");
    hold(&mut rig, USE, 0.6);
    assert!(state(&rig).get("ride").is_none());
    let out = rig.run.player;
    assert!((out.motion.height - LEVEL - 3.).abs() < 0.05, "out at {}", out.motion.height - LEVEL);
    rig.run.player.yaw = 0.;
    hold(&mut rig, AHEAD, 1.);
    assert!(out.z - rig.run.player.z > 1.5, "held in place");
}

#[test]
fn a_pilot_beside_a_crate_gets_out_on_the_other_side_and_not_onto_it() {
    let mut rig = raised(&[(0, [27.8, LEVEL, 0.], [1.4, 1., 6.], 0.)], [30., 0., 0.]);
    hold(&mut rig, USE, 0.6);
    assert!(state(&rig).get("ride").is_none());
    assert!(rig.run.player.x > 31. && (rig.run.player.motion.height - LEVEL).abs() < 0.01);
}

#[test]
fn a_pilot_whose_walker_is_lost_in_the_air_beside_a_wall_lands_clear_of_it() {
    let wall = (0, [27., LEVEL, 0.], [2.4, 8., 12.], 0.);
    let mut rig = raised(&[wall], [30., 3., 0.]);
    rig.run.vehicles[0].hp = 0.;
    rig.tick(IDLE);
    assert!(state(&rig).get("ride").is_none() && !inside(&rig, &[wall]), "{:?}", rig.run.player);
    assert!(rig.run.player.motion.height - LEVEL < 0.1);
}

#[test]
fn a_pilot_with_no_room_on_any_side_gets_out_where_the_walker_is() {
    let around = [[-2., 0., 1.4, 9.], [2., 0., 1.4, 9.], [0., -2.2, 9., 1.4], [0., 2.2, 9., 1.4]];
    let walls = around.map(|[x, z, wide, deep]| (0, [30. + x * 1.1, LEVEL, z], [wide, 6., deep], 0.));
    let mut rig = raised(&walls, [30., 0., 0.]);
    rig.run.vehicles[0].hp = 0.;
    rig.tick(IDLE);
    assert!(state(&rig).get("ride").is_none() && !inside(&rig, &walls), "{:?}", rig.run.player);
}

#[test]
fn a_walker_astride_a_narrow_wall_can_be_walked_off_it_boosted_off_it_and_left() {
    // Only its belly reaches the wall. Both feet hang beside it.
    let astride = || {
        let mut rig = raised(&[(0, [30., LEVEL, 0.], [6., 3., 1.], 0.)], [30., 3., 0.]);
        wait(&mut rig, 1.);
        assert!((car(&rig).y - LEVEL - 2.68).abs() < 0.01, "it lies at {}", car(&rig).y - LEVEL);
        rig
    };
    let mut rig = astride();
    hold(&mut rig, AHEAD, 2.);
    assert!(car(&rig).z < -2. && car(&rig).y - LEVEL < 0.1, "it hangs at {:?}", car(&rig));
    let mut rig = astride();
    rig.command(Command::Jump);
    wait(&mut rig, 0.3);
    assert!(car(&rig).y - LEVEL > 4., "it never left the wall");
    let mut rig = astride();
    hold(&mut rig, USE, 0.6);
    assert!(state(&rig).get("ride").is_none(), "its pilot is sealed in");
}

#[test]
fn a_leap_at_a_run_lands_on_the_step_it_left_off_on() {
    let mut rig = seated(MASTIFF);
    hold(&mut rig, AHEAD, 1.);
    rig.command(Command::Jump);
    hold(&mut rig, AHEAD, 0.5);
    let walked = car(&rig).motion.travel[0];
    while gauge(&rig, "impact") == 0. {
        assert_eq!(car(&rig).motion.travel[0], walked);
        hold(&mut rig, AHEAD, 1. / 60.);
    }
    hold(&mut rig, AHEAD, 0.2);
    assert!(car(&rig).motion.travel[0] > walked + 1. && gauge(&rig, "settle") > 0.5);
    assert!((gauge(&rig, "trod") - walked).abs() < 1e-6);
}

#[test]
fn a_walker_lost_in_mid_leap_comes_down_where_it_was_lost() {
    let mut rig = seated(MASTIFF);
    hold(&mut rig, AHEAD, 1.);
    rig.command(Command::Jump);
    hold(&mut rig, AHEAD, 0.5);
    let high = car(&rig);
    assert!(gauge(&rig, "contact") == 0. && high.y - LEVEL > 2.);
    rig.run.vehicles[0].hp = 0.;
    wait(&mut rig, 2.);
    let wreck = car(&rig);
    assert!(!wreck.alive() && (wreck.y - LEVEL).abs() < 0.05, "it hangs {} m up", wreck.y - LEVEL);
    assert!((wreck.x - high.x).abs() < 0.2 && (wreck.z - high.z).abs() < 0.2);
}

#[test]
fn a_hull_lost_at_a_run_stops_there_and_a_walker_puts_its_feet_down() {
    for piece in [PANTHER, MASTIFF] {
        let mut rig = seated(piece);
        hold(&mut rig, AHEAD, 1.5);
        let ran = car(&rig);
        assert!(ran.motion.speed > 5.);
        rig.run.vehicles[0].hp = 0.;
        rig.tick(IDLE);
        let lost = car(&rig);
        wait(&mut rig, 2.);
        let wreck = car(&rig);
        assert_eq!([wreck.x, wreck.z, wreck.motion.speed], [lost.x, lost.z, 0.]);
        assert!((ran.z - lost.z).abs() < 0.3 && (wreck.y - lost.y).abs() < 0.05);
        if piece == MASTIFF {
            assert!(matches!(chassis(&rig).get("legs"), Some(Value::Array(legs)) if legs[0].number() == Some(0.)));
        } else {
            assert_eq!([wreck.y, wreck.motion.pitch], [lost.y, lost.motion.pitch], "it lies as it was hit");
        }
    }
}

#[test]
fn a_walker_lost_as_it_crouches_or_lands_still_straightens_its_legs() {
    for landing in [false, true] {
        let mut rig = seated(MASTIFF);
        rig.command(Command::Jump);
        rig.tick(IDLE);
        for _ in 0..common::ticks(if landing { 3. } else { 0. }) {
            if gauge(&rig, "settle") > 0. {
                break;
            }
            rig.tick(IDLE);
        }
        let bends = |rig: &Rig| ["windup", "settle", "impact"].map(|name| gauge(rig, name));
        assert!(bends(&rig)[usize::from(landing)] > 0., "it bends: {:?}", bends(&rig));
        rig.run.vehicles[0].hp = 0.;
        wait(&mut rig, 1.);
        assert!(!car(&rig).alive() && (car(&rig).y - LEVEL).abs() < 0.05);
        assert_eq!(bends(&rig), [0.; 3]);
    }
}

#[test]
fn a_creature_comes_round_a_parked_hull_to_whoever_is_behind_it() {
    for piece in [PANTHER, MEERKAT_CANNON, MASTIFF] {
        for (kind, held) in [(Kind::Husk, false), (Kind::Skitter, false), (Kind::Husk, true), (Kind::Skitter, true)] {
            for [across, back] in [[0., 2.5], [0.4, 0.45], [-0.9, 1.], [1.45, -0.6]] {
                let mut rig = delivered(piece);
                let hull = car(&rig);
                let [half, _, long] = hull.frame.size();
                // Beside it, the soldier is at one side and the creature comes from the other.
                let beside = across > 1.;
                let to = if beside { [half + 0.43, back] } else { [across, long + back] };
                let far = if held { 0.3 } else { 5. };
                let from = if beside { [-half - far, 0.2] } else { [across * 0.5, -long - far] };
                (rig.run.player.x, rig.run.player.z) = (hull.x + to[0], hull.z + to[1]);
                creature(&mut rig, kind, hull.x + from[0], hull.z + from[1]);
                let struck = (0..common::ticks(12.)).any(|_| {
                    rig.tick(IDLE);
                    rig.run.player.hp < 100.
                });
                assert!(struck, "{kind:?} from {from:?} of a {:?} never got to {to:?}", hull.frame);
            }
        }
    }
}

#[test]
fn a_surrounded_vehicle_loses_hull_to_multiple_flanks_without_hurting_the_driver() {
    for piece in [PANTHER, MEERKAT_CANNON, MASTIFF] {
        let mut rig = seated(piece);
        let hull = car(&rig);
        let [half, _, long] = hull.frame.size();
        let me = rig.run.player.hp;
        for sign in [-1., 1.] {
            for offset in [-0.9, 0.9] {
                creature(&mut rig, Kind::Husk, hull.x + sign * (half + 0.65), hull.z + offset);
                creature(&mut rig, Kind::Skitter, hull.x + offset, hull.z + sign * (long + 0.65));
            }
        }
        wait(&mut rig, 3.);
        let lost = hull.hp - car(&rig).hp;
        assert!(lost > hull.hp * 0.1 && lost < hull.hp * 0.85, "{piece}: {lost} in 3 seconds");
        assert_eq!(rig.run.player.hp, me);
    }
}
