//! What each rank of a piece of ordnance changes on a mission, and that the vessel's ranks reach it.
mod common;

use common::deployed::{at, creature, deployed, ranked, state, wait};
use common::{IDLE, Rig, ticks};
use mission::json::Value;
use mission::ordnance::{
    ARTILLERY, BARRAGE, BEAM, FLAMETHROWER, LOBBER, MASTIFF, MASTIFF_AUTOCANNON, MASTIFF_CANNON, MASTIFF_LAUNCHER,
    MEERKAT_AUTOCANNON, MEERKAT_CANNON, MEERKAT_LAUNCHER, PACK, PANTHER, PANTHER_SUPPLY, RAILCANNON, STRAFE, WALKING,
    limit, ranks,
};
use mission::parts::{Action, Ordnance};
use mission::tables::Kind;
use mission::vehicle::Frame;
use mission::{Act, Command, Held};

const SUPPLY: u32 = 2;
const BOOST: u32 = 4;
const USE: Held = Held { interact: true, ..IDLE };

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
fn hold(rig: &mut Rig, held: Held, seconds: f64) {
    for _ in 0..ticks(seconds) {
        rig.tick(held);
    }
}
fn told(rig: &Rig, of: &str, key: &str) -> Option<f64> {
    state(rig).get(of)?.get(key)?.number()
}
/// Calls a piece, and says how many seconds go by before it can be called again.
fn waits(rig: &mut Rig, piece: u32) -> f64 {
    assert!(call(rig, piece), "{piece}");
    let thrown = rig.run.t;
    wait(rig, 5.);
    let Some(Value::Array(brought)) = state(rig).get("brought").cloned() else { panic!("nothing is brought") };
    let number = |piece: &Value, key: &str| piece.get(key).and_then(Value::number);
    let left = brought.iter().find(|one| number(one, "slot") == Some(f64::from(piece))).expect("it is brought");
    (number(left, "wait").expect("a wait") + rig.run.t - thrown).round()
}

#[test]
fn every_piece_waits_as_long_as_its_rank_says() {
    for (piece, table) in [
        (1, ranks::WEAPON_WAIT),
        (LOBBER, ranks::WEAPON_WAIT),
        (FLAMETHROWER, ranks::WEAPON_WAIT),
        (PACK, ranks::PACK_WAIT),
        (BOOST, ranks::PACK_WAIT),
        (PANTHER, ranks::PANTHER_WAIT),
        (PANTHER_SUPPLY, ranks::RACK_WAIT),
        (MASTIFF, ranks::MASTIFF_WAIT),
        (MASTIFF_AUTOCANNON, ranks::MASTIFF_WAIT),
        (MASTIFF_CANNON, ranks::MASTIFF_WAIT),
        (MASTIFF_LAUNCHER, ranks::MASTIFF_WAIT),
        (MEERKAT_AUTOCANNON, ranks::MEERKAT_WAIT),
        (MEERKAT_CANNON, ranks::MEERKAT_WAIT),
        (MEERKAT_LAUNCHER, ranks::MEERKAT_WAIT),
        (WALKING, ranks::WALKING_WAIT),
        (BEAM, ranks::BEAM_WAIT),
        (BARRAGE, ranks::BARRAGE_WAIT),
        (RAILCANNON, ranks::RAIL_WAIT),
        (SUPPLY, mission::refit::SUPPLY_WAIT),
    ] {
        for (rank, seconds) in (1..).zip(table) {
            let spare = if piece == SUPPLY { BOOST } else { SUPPLY };
            let mut rig = ranked(rank, [piece, ARTILLERY, STRAFE, spare]);
            assert!((waits(&mut rig, piece) - seconds).abs() < 1.5, "{piece} at rank {rank}");
        }
    }
}

#[test]
fn the_jet_brings_more_and_comes_back_sooner() {
    for (rank, bombs, runs) in [(1, 1, 3), (2, 1, 3), (3, 2, 4), (4, 2, 4)] {
        let mut rig = ranked(rank, [ARTILLERY, STRAFE, 2, 3]);
        for (piece, most) in [(ARTILLERY, bombs), (STRAFE, runs)] {
            let mut sent = 0;
            while sent < most {
                assert!(call(&mut rig, piece), "{piece} at rank {rank}, {sent} gone");
                sent += 1;
                wait(&mut rig, 2.);
                rig.run.t += 15.;
            }
        }
        // The last pass sent it away by itself, for as long as the slower rack needs.
        let away = [150., 135., 135., 135.][rank as usize - 1];
        rig.run.t += away - 20.;
        assert!(!call(&mut rig, ARTILLERY), "rank {rank}");
        rig.run.t += 5.;
        assert!(call(&mut rig, ARTILLERY), "rank {rank}");
    }
}

#[test]
fn the_vessels_guns_fire_more_salvos_and_then_closer_together() {
    for (piece, wide) in [(BARRAGE, 36.), (WALKING, 12.5)] {
        for (rank, shells, near) in [(1, 15, wide), (3, 18, wide), (4, 18, wide * 0.85)] {
            let mut rig = ranked(rank, [piece, 1, 2, 3]);
            assert!(call(&mut rig, piece));
            wait(&mut rig, 2.);
            let Some(Value::Array(works)) = state(&rig).get("works").cloned() else { panic!("nothing is at work") };
            let number = |key: &str| works[0].get(key).and_then(Value::number).expect("a number");
            assert_eq!((number("salvos"), number("reach")), (f64::from(shells / 3), near));
            // Well clear of them.
            rig.run.player.z = 150.;
            wait(&mut rig, 42.);
            assert_eq!(at(&rig, "shellHit").len(), shells as usize, "{piece} at rank {rank}");
        }
    }
}

#[test]
fn the_railcannon_finds_its_mark_from_farther_off() {
    for (rank, found) in [(2, false), (3, true)] {
        let mut rig = ranked(rank, [RAILCANNON, 1, 2, 3]);
        let id = creature(&mut rig, Kind::Husk, 0., -14.);
        assert!(call(&mut rig, RAILCANNON));
        wait(&mut rig, 2.);
        let Some(Value::Array(works)) = state(&rig).get("works").cloned() else { panic!("nothing is at work") };
        assert_eq!(works[0].get("target").and_then(Value::number), found.then_some(f64::from(id)), "rank {rank}");
    }
}

#[test]
fn a_weapon_and_the_pack_come_with_what_their_callers_rank_gives() {
    for (rank, spares, refills) in [(1, 2., 4.), (2, 2., 4.), (3, 3., 5.), (4, 4., 6.)] {
        let mut rig = ranked(rank, [LOBBER, PACK, 1, 2]);
        for piece in [LOBBER, PACK] {
            assert!(call(&mut rig, piece));
            wait(&mut rig, 5.);
            let landed = rig.run.works.landed[0];
            (rig.run.player.x, rig.run.player.z) = (landed.at[0], landed.at[1] + 1.);
            rig.command(Command::Use);
            wait(&mut rig, 1.);
        }
        assert_eq!((told(&rig, "heavy", "spares"), told(&rig, "heavy", "belt")), (Some(spares), Some(spares)));
        assert_eq!((told(&rig, "heavy", "pack"), told(&rig, "heavy", "packed")), (Some(refills), Some(refills)));
        // A single missing spare is topped up without exceeding capacity.
        hold(&mut rig, Held { fire: true, ..IDLE }, 0.1);
        hold(&mut rig, IDLE, 0.6);
        rig.command(Command::Reload);
        hold(&mut rig, IDLE, 2.8);
        assert_eq!(told(&rig, "heavy", "spares"), Some(spares - 1.));
        rig.command(Command::Refill);
        hold(&mut rig, IDLE, 1.6);
        assert_eq!(told(&rig, "heavy", "spares"), Some(spares));
        assert_eq!(told(&rig, "heavy", "pack"), Some(refills - 1.));
    }
}

#[test]
fn a_vehicle_comes_with_a_stronger_hull_and_then_more_to_fire() {
    for (piece, frame, stock) in [
        (MEERKAT_CANNON, Frame::Meerkat, [31., 31., 46., 46.]),
        (MASTIFF, Frame::Mastiff, [240., 240., 360., 360.]),
        (MASTIFF_AUTOCANNON, Frame::Mastiff, [120., 120., 180., 180.]),
        (MASTIFF_CANNON, Frame::Mastiff, [20., 20., 30., 30.]),
        (MASTIFF_LAUNCHER, Frame::Mastiff, [36., 36., 54., 54.]),
    ] {
        for ((rank, hull), rounds) in (1..).zip([1., 1.25, 1.25, 1.25]).zip(stock) {
            let mut rig = ranked(rank, [piece, 1, 2, 3]);
            assert!(call(&mut rig, piece));
            wait(&mut rig, 6.);
            let car = *rig.run.vehicles.last().expect("it is down");
            assert!((car.hp - frame.hull() * hull).abs() < 1e-9 && (car.full - car.hp).abs() < 1e-9);
            (rig.run.player.x, rig.run.player.z) = (car.x - car.frame.size()[0] - 1., car.z);
            hold(&mut rig, USE, 0.6);
            let Some(Value::Array(left)) = state(&rig).get("ride").and_then(|ride| ride.get("rounds")).cloned() else {
                panic!("nobody is at its gun")
            };
            assert_eq!(left[1].number(), Some(rounds), "rank {rank}");
        }
    }
}

#[test]
fn the_boost_pack_charges_faster_and_then_takes_less_out_of_a_soldier() {
    for (rank, ticks, stamina) in [(1, 180, 14.), (2, 150, 14.), (3, 150, 12.), (4, 135, 12.)] {
        let mut rig = ranked(rank, [BOOST, 1, 2, ARTILLERY]);
        assert!(call(&mut rig, BOOST));
        wait(&mut rig, 4.);
        let landed = rig.run.works.landed[0];
        assert_eq!((landed.piece, landed.rank), (BOOST, rank));
        assert!(state(&rig).get("profile").unwrap().get("boostPack").is_none());
        (rig.run.player.x, rig.run.player.z) = (landed.at[0], landed.at[1] + 1.);
        rig.command(Command::Use);
        wait(&mut rig, 0.5);
        assert_eq!(state(&rig).get("profile").unwrap().get("boostPack"), Some(&Value::Bool(true)));
        rig.command(Command::Jump);
        hold(&mut rig, IDLE, 0.25);
        let before = rig.run.player.stam;
        rig.command(Command::Jump);
        rig.tick(IDLE);
        assert!((before - rig.run.player.stam - stamina).abs() < 0.5, "rank {rank}");
        let charge = |rig: &Rig| {
            let motion = state(rig).get("p").and_then(|me| me.get("motion")).cloned().expect("a motion");
            motion.get("charge").and_then(Value::number).expect("a charge")
        };
        let mut waited = 1;
        while charge(&rig) < 1. {
            rig.tick(IDLE);
            waited += 1;
        }
        assert!((i32::abs(waited - ticks)) < 3, "{waited} ticks at rank {rank}");
        let motion = state(&rig).get("p").and_then(|me| me.get("motion")).cloned().expect("a motion");
        let told = |key| motion.get(key).and_then(Value::number);
        assert_eq!((told("recharge").unwrap_or(180.), told("takes").unwrap_or(14.)), (f64::from(ticks), stamina));
    }
}

#[test]
fn a_mission_starts_at_the_ranks_the_vessel_has() {
    let mut rig = deployed(&[], [1, 2, 3, 4]);
    let first = rig.run.support.calls.ranks;
    assert_eq!((first[0], first[PANTHER as usize - 1]), (1, 0), "nobody has bought anything");
    assert_eq!(limit(PANTHER, 0), limit(PANTHER, 1), "one brought to try is at its first rank");
    rig.run.support.calls.ranks[PANTHER as usize - 1] = 4;
    assert_ne!(limit(PANTHER, 4), limit(PANTHER, 1));
}

/// A Panther without a turret, down and settled, with the player behind it.
fn behind(rank: u32) -> Rig {
    let mut rig = ranked(rank, [PANTHER_SUPPLY, 2, 3, 4]);
    assert!(call(&mut rig, PANTHER_SUPPLY));
    wait(&mut rig, 6.);
    let car = *rig.run.vehicles.last().expect("it is down");
    let long = car.frame.size()[2];
    let me = &mut rig.run.player;
    (me.x, me.z) = (car.x - (long + 0.9) * libm::sin(car.yaw), car.z + (long + 0.9) * libm::cos(car.yaw));
    rig.tick(IDLE);
    rig
}

#[test]
fn whoever_stands_behind_the_rack_takes_supplies_until_it_is_bare() {
    for (rank, all) in [(1, 8), (3, 12)] {
        let mut rig = behind(rank);
        for left in (0..all).rev() {
            rig.run.frags = 0;
            assert_eq!(told(&rig, "tail", "left"), Some(f64::from(left + 1)));
            assert!(state(&rig).get("hatch").is_none(), "E is the rack's here");
            rig.command(Command::Use);
            hold(&mut rig, USE, 0.8);
            assert!(rig.run.frags > 0 && state(&rig).get("ride").is_none());
            wait(&mut rig, 0.1);
        }
        rig.run.frags = 0;
        rig.tick(IDLE);
        assert!(told(&rig, "tail", "left").is_none(), "nothing fills it again");
    }
}

#[test]
fn a_full_soldier_leaves_the_rack_alone_and_gets_in_instead() {
    let mut rig = behind(1);
    rig.command(Command::Use);
    wait(&mut rig, 0.1);
    assert!(told(&rig, "tail", "left").is_none(), "one share fills a soldier");
    hold(&mut rig, USE, 0.6);
    let ride = state(&rig).get("ride").cloned().expect("a seat");
    assert_eq!(ride.get("chair").and_then(Value::text), Some("wheel"));
}

#[test]
fn a_panther_without_a_turret_seats_four_fires_nothing_and_is_quicker() {
    let run = |piece: u32| {
        let mut rig = ranked(1, [piece, 2, 3, 4]);
        assert!(call(&mut rig, piece));
        wait(&mut rig, 6.);
        let car = *rig.run.vehicles.last().expect("it is down");
        (rig.run.player.x, rig.run.player.z) = (car.x - car.frame.size()[0] - 1., car.z);
        rig.command(Command::SeatGun);
        rig.tick(IDLE);
        hold(&mut rig, Held { fire: true, ..IDLE }, 0.5);
        let shots = rig.log.count("turretShot");
        rig.command(Command::SeatGun);
        wait(&mut rig, 0.5);
        hold(&mut rig, USE, 0.6);
        rig.tick(IDLE);
        hold(&mut rig, Held { z: 1., ..IDLE }, 5.);
        (shots, rig.run.vehicles.last().expect("it drives").motion.speed)
    };
    let ((armed, slow), (bare, fast)) = (run(PANTHER), run(PANTHER_SUPPLY));
    assert!(armed > 0 && bare == 0, "{armed} {bare}");
    assert!(fast > slow * 1.02 && fast < slow * 1.1, "{fast} against {slow}");
    let mut rig = behind(1);
    assert_eq!(rig.run.action, Action::Idle);
    rig.run.frags = 0;
    rig.tick(IDLE);
    let Some(Value::Array(cars)) = state(&rig).get("vehicles").cloned() else { panic!("no vehicle") };
    let roam = cars[0].get("roam").expect("it roams");
    assert_eq!(roam.get("arms").and_then(Value::text), Some("rack"));
    assert_eq!(roam.get("supplies"), Some(&Value::Array(vec![Value::Number(8.), Value::Number(8.)])));
}
