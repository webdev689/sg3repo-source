//! Test the physical routes against the geometry sent to the client. Use the actual
//! 60 Hz inputs and projectile clock instead of comparing render-only samples.
mod common;

use common::{IDLE, PLAIN, Rig};
use core::f64::consts::FRAC_PI_2;
use mission::json::{Value, parse};
use mission::maze::deck;
use mission::tables::Kind;
use mission::traversal::Travel;
use mission::{Command, Held, Step};

const LANES: [(Step, f64, f64, f64); 4] = [
    (Step::Breach, -1., 200.7, 1.15),
    (Step::Breach, 1., 192.4, 1.15),
    (Step::Survivors, -1., 70., 1.35),
    (Step::Survivors, 1., 70., 1.35),
];
const RUN: Held = Held { z: 1., sprint: true, ..IDLE };

fn quiet(step: Step, x: f64, z: f64) -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(step);
    if step == Step::Survivors {
        rig.at_archive();
    }
    rig.run.host.clear();
    rig.run.route.alerted = [true; 2];
    (rig.run.player.x, rig.run.player.z) = (x, z);
    rig.run.player.yaw = FRAC_PI_2 * x.signum();
    rig
}

#[test]
fn the_displayed_decks_share_the_simulated_cross_sections() {
    let rig = quiet(Step::Breach, 0., 293.);
    let state = parse(&rig.run.state_json()).expect("state");
    let Some(Value::Array(faces)) = state.get("ramps") else { panic!("missing deck data") };
    assert_eq!(faces.len(), 12);
    for face in faces {
        let number = |key: &str| face.get(key).and_then(Value::number).expect("face coordinate");
        let (x0, x1) = (number("x0"), number("x1"));
        let (y0, y1) = (number("y0"), number("y1"));
        let (z0, z1) = (number("z0"), number("z1"));
        assert!(x0 < x1 && z0 < z1);
        assert!(((y1 - y0) / (x1 - x0)).abs() < 0.4);
        for z in [z0, (z0 + z1) * 0.5, z1] {
            for fraction in [0., 0.25, 0.5, 0.75, 1.] {
                let y = deck(x0 + fraction * (x1 - x0), z);
                assert!((y - (y0 + fraction * (y1 - y0))).abs() < 1e-9);
            }
        }
    }
    let outside = quiet(Step::Pad, 0., -110.);
    let state = parse(&outside.run.state_json()).expect("field");
    assert!(matches!(state.get("ramps"), Some(Value::Array(planes)) if planes.is_empty()));
}

#[test]
fn pilots_run_both_ways_over_all_four_crests_without_a_mantle_or_false_landing() {
    for (step, side, z, rise) in LANES {
        for direction in [-1., 1.] {
            let start = if direction < 0. { 19.3 } else { 10.65 };
            let mut rig = quiet(step, side * start, z);
            rig.run.player.yaw *= direction;
            let mut peak = 0.0_f64;
            let mut previous = 0.;
            for _ in 0..100 {
                rig.tick(RUN);
                let me = rig.run.player;
                assert_eq!(me.motion.kind, Travel::Ground);
                assert_eq!(me.motion.height, deck(me.x, me.z));
                assert!((me.motion.height - previous).abs() < 0.045);
                previous = me.motion.height;
                if previous > peak {
                    peak = previous;
                }
                if direction * (me.x.abs() - start) >= 8.60 {
                    break;
                }
            }
            assert!(direction * (rig.run.player.x.abs() - start) >= 8.60);
            assert_eq!(previous, 0.);
            assert!((peak - rise).abs() < 1e-9);
        }
    }
}

#[test]
fn creatures_follow_the_same_grade_and_only_low_rays_are_blocked_by_the_crest() {
    for (step, side, z, rise) in LANES {
        let mut rig = quiet(step, side * 10.65, z);
        let low = [side * 10.65, rise / 2., z];
        let across = [side, 0., 0.];
        let hit = rig.run.wall_hit(low, across, 8.65).expect("rising deck");
        assert!((hit - 1.85).abs() < 1e-9);
        assert!(rig.run.wall_hit(low, across, 1.8).is_none());
        assert!(rig.run.wall_hit([low[0], rise + 0.01, z], across, 8.65).is_none());
        let id = rig.run.spawn(Kind::Husk, side * 17.3, z, 0.);
        let mut reached = false;
        for _ in 0..380 {
            let foe = &rig.run.host[id];
            assert!((foe.lift - deck(foe.x, foe.z)).abs() < 1e-9);
            reached |= foe.lift >= rise - 1e-9;
            if foe.x.abs() < 12. {
                break;
            }
            rig.tick(IDLE);
        }
        assert!(reached && rig.run.host[id].x.abs() < 12.);
    }
}

#[test]
fn grenades_rebound_downhill_and_stay_above_the_near_and_far_slopes() {
    for (step, side, z, _) in LANES {
        for (offset, downhill) in [(12.5, -1.), (17.3, 1.)] {
            let x = side * offset;
            let mut rig = quiet(step, x, z);
            rig.command(Command::Frag);
            rig.ticks(42, IDLE);
            let flying = rig.run.frag.as_mut().expect("released");
            (flying.x, flying.y, flying.z) = (x, deck(x, z) + 0.09, z);
            (flying.vx, flying.vy, flying.vz) = (0., -4., 0.);
            for _ in 0..24 {
                rig.tick(IDLE);
                let flying = rig.run.frag.as_ref().expect("bouncing");
                assert!(flying.y >= deck(flying.x, flying.z) + 0.08 - 1e-9);
                assert!(flying.vx * side * downhill > 0.);
            }
        }
    }
}

#[test]
fn an_extended_throwing_hand_cannot_pass_through_the_contact_door() {
    let mut rig = quiet(Step::Breach, 0., 284.42);
    rig.run.player.yaw = 0.;
    rig.run.player.pitch = 0.;
    rig.command(Command::Frag);
    rig.ticks(42, IDLE);
    let flying = rig.run.frag.as_ref().expect("released");
    assert!(rig.run.contact_closed());
    assert!(flying.origin[2] >= 284.26 - 1e-9);
    assert!(flying.vz > 0. && flying.z > 284.26);
}

#[test]
fn a_ruptured_cell_hits_the_open_aisle_but_spares_the_pack_alcove() {
    let mut rig = quiet(Step::Breach, -1.89, 201.8);
    rig.run.player.yaw = 0.;
    rig.run.player.pitch = -0.4;
    let visible = rig.run.spawn(Kind::Husk, -5.8, 199.8, 0.);
    let sheltered = rig.run.spawn(Kind::Husk, -5.3, 198., 0.);
    rig.tick(common::FIRE);
    assert_eq!(rig.log.count("rupture"), 1);
    let host = &rig.run.host;
    assert_eq!(host[visible].hp, host[visible].full - 2.);
    assert_eq!(host[sheltered].hp, host[sheltered].full);
}
