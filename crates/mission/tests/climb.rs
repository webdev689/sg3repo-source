//! Nothing a pilot can get up on is out of reach of the Lattice or of a soldier's blade: they climb it as the pilot
//! does, go over what is in their way and drop off the far side of it.
mod common;

use common::ground::{self, Ground, Solid};
use common::{IDLE, PLAIN, Rig, ticks};
use mission::Held;
use mission::land::Land;
use mission::stage::Stage;
use mission::tables::Kind;

const LEVEL: f64 = 20.;
const AT: f64 = 50.;

/// A pilot stood `up` metres over level ground at its middle, among these solids.
fn on(solids: &[Solid], up: f64) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.run.stage =
        Stage { play: true, combat: true, outside: true, field_support: true, mission: 1, ..Stage::default() };
    let mut land = Land::read(&ground::bytes(&Ground {
        west: 0,
        north: 0,
        side: 101,
        height: &|_, _| LEVEL,
        flags: &|_, _| 0,
        sides: &[(0., 0.), (90., 100.), (180., 100.), (270., 0.)],
        solids,
    }))
    .expect("a ground");
    land.lead(AT, AT, 2.);
    rig.run.stand_on(land);
    let me = &mut rig.run.player;
    (me.x, me.z, me.yaw, me.pitch) = (AT, AT, 0., 0.);
    me.motion.height = LEVEL + up;
    rig.tick(IDLE);
    assert!((rig.run.player.motion.height - LEVEL - up).abs() < 0.01, "the pilot is not up there");
    rig
}

const fn block(x: f64, z: f64, size: [f64; 3], turn: f64) -> Solid {
    (0, [x, LEVEL, z], size, turn)
}

/// Whether one of a kind that starts from here hurts the pilot within so many seconds, and how high it was then.
fn reaches(rig: &mut Rig, kind: Kind, [x, z]: [f64; 2], seconds: f64) -> Option<f64> {
    let index = rig.run.spawn(kind, x, z, 0.);
    for _ in 0..ticks(seconds) {
        let before = rig.run.host[index].clone();
        rig.tick(IDLE);
        let foe = &rig.run.host[index];
        let went = libm::hypot(foe.x - before.x, foe.z - before.z);
        assert!(went < 0.2 && (foe.lift - before.lift).abs() < 0.4, "{kind:?} jumped from place to place");
        if rig.run.player.hp < 100. {
            return Some(rig.run.host[index].lift - LEVEL);
        }
    }
    None
}

#[test]
fn nowhere_a_pilot_can_stand_is_safe_from_the_lattice() {
    let perches: [(&str, f64, Vec<Solid>); 7] = [
        ("a crate", 1.3, vec![block(AT, AT, [1.4, 1.3, 1.4], 0.3)]),
        ("a container", 2.6, vec![block(AT, AT, [6., 2.6, 2.4], 0.7)]),
        ("a roof", 4.4, vec![block(AT, AT, [16., 4.4, 12.], 0.)]),
        ("the top of a thin wall", 2.2, vec![block(AT, AT, [8., 2.2, 0.3], 1.1)]),
        (
            "a roof with a storey over the first",
            6.4,
            vec![block(AT, AT, [8., 3.3, 8.], 0.), (0, [AT, LEVEL + 3.3, AT], [8., 3.1, 8.], 0.)],
        ),
        (
            "a canopy",
            2.4,
            vec![
                (0, [AT, LEVEL + 2.1, AT], [5., 0.3, 4.], 0.2),
                block(AT - 2., AT, [0.2, 2.1, 0.2], 0.2),
                block(AT + 2., AT, [0.2, 2.1, 0.2], 0.2),
            ],
        ),
        (
            "a crate between two walls",
            1.5,
            vec![
                block(AT, AT, [2., 1.5, 2.], 0.),
                block(AT - 1.8, AT, [1.4, 7., 6.], 0.),
                block(AT + 1.8, AT, [1.4, 7., 6.], 0.),
            ],
        ),
    ];
    for (name, up, solids) in perches {
        for kind in [Kind::Skitter, Kind::Husk] {
            for from in [[AT, AT + 14.], [AT - 14., AT - 3.]] {
                let mut rig = on(&solids, up);
                let high = reaches(&mut rig, kind, from, 40.);
                assert!(high.is_some(), "{kind:?} from {from:?} never got to a pilot on {name}");
            }
        }
    }
}

#[test]
fn a_hop_on_the_spot_keeps_nobody_off_a_crate() {
    let mut rig = on(&[block(AT, AT, [2.4, 1.8, 2.4], 0.)], 1.8);
    rig.run.spawn(Kind::Skitter, AT, AT + 6., 0.);
    for _ in 0..ticks(20.) {
        rig.command(mission::Command::Jump);
        rig.tick(IDLE);
    }
    assert!(rig.run.player.hp < 100.);
}

#[test]
fn one_goes_over_a_wall_it_can_climb_and_round_one_it_cannot() {
    let takes = |high: f64| {
        let mut rig = on(&[block(AT, AT + 5., [60., high, 1.], 0.)], 0.);
        let index = rig.run.spawn(Kind::Husk, AT, AT + 10., 0.);
        let mut top = 0_f64;
        for tick in 0..ticks(60.) {
            rig.tick(IDLE);
            let lift = rig.run.host[index].lift - LEVEL;
            top = if lift > top { lift } else { top };
            if rig.run.player.hp < 100. {
                return (tick, top);
            }
        }
        panic!("never came past a wall {high} m high");
    };
    let ((over, top), (round, ground)) = (takes(1.8), takes(3.));
    assert!((top - 1.8).abs() < 0.01 && ground < 0.01, "{top} {ground}");
    assert!(over * 3 < round, "{over} ticks over, {round} round");
}

#[test]
fn one_comes_round_a_wall_that_ends_forty_five_metres_off() {
    let mut rig = on(&[block(AT, AT + 5., [90., 3., 1.], 0.)], 0.);
    let up = reaches(&mut rig, Kind::Husk, [AT, AT + 10.], 60.);
    assert!(up.is_some_and(|up| up < 0.01), "{up:?}");
}

#[test]
fn whoever_loses_what_they_hold_or_stand_on_falls_and_the_dead_do_not_hang_on() {
    let mut rig = on(&[block(AT, AT, [3., 1.8, 3.], 0.)], 1.8);
    let index = rig.run.spawn(Kind::Husk, AT, AT + 4., 0.);
    rig.until(20., IDLE, |run| run.host[index].lift - LEVEL > 0.6);
    let foe = &mut rig.run.host[index];
    assert!(foe.lift - LEVEL < 1.8);
    foe.hp = 0.;
    rig.ticks(ticks(1.), IDLE);
    assert_eq!(rig.run.host[index].lift, LEVEL);

    // A crate that a blast can break, with one on it already.
    let mut rig = on(&[(1, [AT, LEVEL, AT + 20.], [1.2, 1.2, 1.2], 0.)], 0.);
    let index = rig.run.spawn(Kind::Husk, AT, AT + 20., 0.);
    rig.run.host[index].lift = LEVEL + 1.2;
    rig.run.host[index].cool = 99.;
    rig.tick(IDLE);
    assert!(rig.run.host[index].lift > LEVEL + 1.1, "it fell through the crate");
    rig.until(20., IDLE, |run| run.host[index].lift == LEVEL);
    assert!(rig.run.host[index].z < AT + 20.);
}

#[test]
fn a_soldier_climbs_after_a_pilot_over_him_with_his_blade() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.enter(mission::tables::Step::Siege);
    rig.run.host.clear();
    // On the high end of one of the yard's barricades.
    let panel = (-43..43).map(f64::from).find_map(|x| {
        let edge = |z: f64| (rig.run.cover_at(x, z) > 1.5).then_some((x, z));
        (-1300..-950).map(|z| f64::from(z) * 0.1).find_map(edge)
    });
    let (x, z) = panel.expect("a barricade");
    let me = &mut rig.run.player;
    (me.x, me.z) = (x, z + 0.3);
    me.motion.height = 1.8;
    rig.tick(IDLE);
    let index = rig.run.spawn(Kind::Soldier, x, z + 2.8, 0.);
    let climbed = |run: &mission::Run| run.host.get(index).is_some_and(|foe| (foe.lift - 1.8).abs() < 0.01);
    rig.until(12., Held { ..IDLE }, climbed);
    assert!(climbed(&rig.run));
    rig.until(6., IDLE, |run| run.player.hp < 100.);
    assert!(rig.run.player.hp < 100.);
}

#[test]
fn nothing_stands_still_at_the_corner_of_a_block_on_the_way_to_a_soldier() {
    // One that goes over the long block meets its corner, and has to try further along it.
    let (square, long) = (([1.9, 1.5, 1.9], 0.), ([4., 1.2, 1.], 0.4));
    for kind in [Kind::Husk, Kind::Skitter] {
        for ((size, turn), past) in [(square, 8.), (square, 16.), (long, 4.)] {
            for degrees in (0..180).step_by(5) {
                let (sin, cos) =
                    (libm::sin(f64::from(degrees).to_radians()), libm::cos(f64::from(degrees).to_radians()));
                // The pilot is `past` metres from its middle, and the creature 3 on the far side of it.
                let mut rig = on(&[block(AT + sin * past, AT + cos * past, size, turn)], 0.);
                let from = [AT + sin * (past + 3.), AT + cos * (past + 3.)];
                let came = reaches(&mut rig, kind, from, 30.);
                assert!(came.is_some(), "{kind:?} at {degrees} degrees, {past} m from the block");
            }
        }
    }
}
