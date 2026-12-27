//! Hand-driven checks of the playable interior and its choke points.
mod common;

use common::{FIRE, IDLE, PLAIN, Rig};
use core::f64::consts::FRAC_PI_2;
use mission::json::{Value, parse};
use mission::maze::{Structure, WALLS};
use mission::{Command, Held, Step};

fn pilot(stage: Step, x: f64, z: f64) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(stage);
    if stage == Step::Survivors {
        rig.at_archive();
    }
    rig.run.host.clear();
    rig.run.player.x = x;
    rig.run.player.z = z;
    rig.run.player.yaw = FRAC_PI_2 * x.signum();
    rig.run.player.pitch = -0.28;
    rig
}

#[test]
fn a_real_throw_shears_the_seal_and_the_lockers_stop_dispensing() {
    for (x, pitch) in [(-16., -0.28), (-15., 0.), (-17., -0.4)] {
        let mut rig = pilot(Step::Breach, x, 196.);
        rig.run.player.pitch = pitch;
        rig.run.frags = 0;
        rig.tick(IDLE);
        assert_eq!(rig.run.frags, 1);
        assert!(rig.run.can_frag());
        rig.command(Command::Frag);
        rig.ticks(240, IDLE);
        assert!(rig.run.breach_at.is_some(), "{x} {pitch}");
        assert_eq!(rig.run.frags, 0);
        assert_eq!(rig.run.wall_at(-21., 196., 0.), 0.);
        assert!(rig.run.wall_at(-21., 192., 0.) > 4.);
        let again = pilot(Step::Survivors, 0., 189.);
        assert_eq!(again.run.wall_at(-21., 196., 0.), 0.);
    }
}

#[test]
fn a_failed_throw_refills_and_gunfire_cannot_open_a_frag_seal() {
    let mut rig = pilot(Step::Breach, -16., 196.);
    rig.run.player.pitch = 0.;
    rig.ticks(30, FIRE);
    let shot = rig.run.trace.as_ref().unwrap();
    assert!((shot.x + 20.275).abs() < 0.001);
    assert_eq!(rig.run.breach_at, None);
    // Throw away from the seal and the new return wall.
    rig.run.player.yaw = FRAC_PI_2;
    rig.run.frags = 1;
    rig.ticks(70, IDLE);
    rig.command(Command::Frag);
    rig.ticks(240, IDLE);
    assert_eq!(rig.run.breach_at, None);
    assert_eq!(rig.run.frags, 1);
}

#[test]
fn maintained_seals_block_walking_and_the_east_archive_has_a_service_gap() {
    for wall in WALLS.iter().filter(|wall| wall.kind != Structure::Hull) {
        let step = if wall.kind == Structure::Climb { Step::Survivors } else { Step::Breach };
        let mut rig = pilot(step, wall.x.signum() * 18., wall.z);
        let forward = Held { z: 1., sprint: true, ..IDLE };
        rig.ticks(45, forward);
        assert!(rig.run.player.x.abs() < 20.28);
        for i in -60..=60 {
            let z = wall.z + f64::from(i) / 10.;
            let service_gap = wall.kind == Structure::Climb && wall.x > 0. && z > 73.1;
            assert_eq!(rig.run.wall_at(wall.x, z, 0.) > 1.1, !service_gap);
        }
        if wall.kind != Structure::Frag {
            rig.command(Command::Jump);
            rig.ticks(126, forward);
            assert!(rig.run.player.x.abs() > 22.7, "{:?} {:?}", wall.kind, rig.run.player);
        }
    }
}

#[test]
fn impact_checks_respect_height_and_segment_length() {
    let rig = pilot(Step::Breach, 0., 288.);
    let dir = [1., 0., 0.];
    assert!(rig.run.wall_hit([17., 1.6, 196.], dir, 8.).is_none());
    assert_eq!(rig.run.wall_hit([17., 1., 196.], dir, 2.), None);
    assert!(rig.run.wall_hit([17., 1., 196.], dir, 8.).is_some());
    assert!(rig.run.wall_hit([17., 1.6, 70.], dir, 8.).is_some());
}

#[test]
fn intact_bulkheads_shield_the_player_from_a_live_frag() {
    for x in [6., 8.45] {
        let mut rig = pilot(Step::Breach, x, 193.5);
        rig.command(Command::Frag);
        rig.ticks(50, IDLE);
        let frag = rig.run.frag.as_mut().unwrap();
        (frag.x, frag.y, frag.z) = (6.5, 0.08, 193.5);
        (frag.vx, frag.vy, frag.vz) = (0., 0., 0.);
        rig.ticks(100, IDLE);
        assert_eq!(rig.run.player.hp < 100., x < 7.);
    }
}

#[test]
fn wall_at_looks_wherever_the_room_stands_a_wall() {
    // `wall_at` answers nothing outside its own z bands: a wall beyond them would still block bodies and shots.
    let mut rig = pilot(Step::Search, 0., 300.);
    rig.run.fall_at = Some(rig.run.t);
    let state = parse(&rig.run.state_json()).expect("state");
    let Some(Value::Array(walls)) = state.get("walls") else { panic!("missing walls") };
    assert_eq!(walls.len(), WALLS.len() + 2, "the walls, the turbine's well and the fallen rack");
    for wall in walls {
        let number = |key: &str| wall.get(key).and_then(Value::number).expect("wall dimension");
        let (x, z, depth, high) = (number("x"), number("z"), number("d"), number("high"));
        // A hair of padding: the turbine's gate in `wall_at` ends exactly on its screens' outer faces.
        for end in [-0.5, 0., 0.5] {
            assert!(rig.run.wall_at(x, z + end * depth, 1e-6) >= high, "the wall at {x}, {z}");
        }
    }
    assert!(rig.run.contact_closed());
    assert!(rig.run.wall_at(0., 284., 0.) > 4., "the closed shutter, which the room draws apart");
}

#[test]
fn the_throw_prompt_waits_for_the_support_drop_even_after_the_hand_is_idle() {
    let mut rig = pilot(Step::Breach, -13., 196.);
    rig.run.age = 28.;
    rig.run.route.alerted = [true, true];
    rig.run.frags = 1;
    rig.ticks(10, IDLE);
    rig.command(Command::SelectBoost);
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    let mut marks = Vec::new();
    for tick in 1..=144 {
        let walk = if rig.run.player.x > -13.89 { Held { z: 1., ..IDLE } } else { IDLE };
        rig.tick(walk);
        let state = parse(&rig.run.state_after(&mut marks)).expect("mission state");
        assert_eq!(state.get("canFrag"), Some(&Value::Bool(rig.run.can_frag())));
        if tick == 90 {
            assert_eq!(state.get("action").and_then(Value::text), Some("idle"));
            assert!(!rig.run.can_frag());
            rig.command(Command::Frag);
            assert!(!rig.run.live_frag());
        }
    }
    assert!(rig.run.can_frag());
    rig.command(Command::Frag);
    assert!(rig.run.live_frag());
    rig.ticks(144, IDLE);
    assert!(rig.run.breach_at.is_some());
    assert!(parse(&rig.run.state_json()).unwrap().get("canFrag").is_none());
}

#[test]
fn the_yellow_line_supplies_a_frag_and_a_standing_throw_does_not_damage_the_recruit() {
    // The centre and limits of atLine in client/src/mission/demolition.ts.
    for x in [-14.35, -14., -13.6] {
        for z in [194.9, 196., 197.1] {
            for pitch in [-0.54, -0.42, -0.32, -0.28, -0.18, -0.1, 0., 0.1, 0.23, 0.35] {
                let mut rig = pilot(Step::Breach, x, z);
                rig.run.player.pitch = pitch;
                rig.run.frags = 0;
                rig.ticks(10, IDLE);
                assert_eq!(rig.run.frags, 1);
                let before = rig.run.player.hp;
                rig.command(Command::Frag);
                rig.ticks(136, IDLE);
                assert!(rig.run.breach_at.is_some(), "missed at {x} {z} {pitch}");
                assert_eq!(rig.run.player.hp, before, "splash at {x} {z} {pitch}");
            }
        }
    }
}
