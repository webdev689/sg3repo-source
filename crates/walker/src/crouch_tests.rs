//! The crouch: lower and slower, under what a standing body cannot pass, and held down while there is no room to stand.

use crate::blocks::Block;
use crate::body::{Body, CROUCHED_EYE, CROUCHED_HEIGHT, Controls, EYE, Mode, PLACEHOLDER_CROUCH_PACE, Pose, RADIUS};
use crate::moves_tests::{FORWARD, HERE, STILL, close, run};
use crate::step::step;
use rules::TICK_HZ;

const CROUCH: Controls = Controls { crouch: true, ..STILL };
const CREEP: Controls = Controls { crouch: true, ..FORWARD };

/// A slab across the way north, its underside at `bottom`.
fn slab(bottom: f64) -> Block {
    Block { min_x: -5.0, min_y: -6.0, max_x: 5.0, max_y: -1.0, top: bottom + 0.3, bottom }
}

#[test]
fn a_crouched_body_creeps_at_its_pace_whether_or_not_the_run_is_held_and_shows_so() {
    let crept = run(HERE, CREEP, TICK_HZ, &[], None);
    close(crept.y, -PLACEHOLDER_CROUCH_PACE, 1e-9);
    assert_eq!((crept.crouched, crept.pose()), (true, Pose::CrouchWalking));
    close(run(HERE, Controls { run: true, ..CREEP }, TICK_HZ, &[], None).y, -PLACEHOLDER_CROUCH_PACE, 1e-9);
    let still = step(&HERE, &CROUCH, &[]);
    assert_eq!((still.crouched, still.pose(), still.eye()), (true, Pose::Crouching, CROUCHED_EYE));
    let stood = step(&still, &STILL, &[]);
    assert_eq!((stood.crouched, stood.pose(), stood.eye()), (false, Pose::Standing, EYE));
}

#[test]
fn a_crouched_body_passes_under_a_slab_a_standing_one_is_stopped_by() {
    let low = slab(1.2);
    let standing_up = run(HERE, FORWARD, TICK_HZ, &[low], None);
    close(standing_up.y, -1.0 + RADIUS, 0.08);
    let crept = run(HERE, CREEP, 3 * TICK_HZ, &[low], None);
    assert!(crept.y < -3.0, "it crept under the slab, to {}", crept.y);
    let lower = slab(CROUCHED_HEIGHT.next_down());
    close(run(HERE, CREEP, TICK_HZ, &[lower], None).y, -1.0 + RADIUS, 0.04);
}

#[test]
fn under_a_slab_a_body_let_go_of_the_crouch_stays_crouched_until_it_has_room_to_stand() {
    let low = slab(1.2);
    let under = run(HERE, CREEP, 2 * TICK_HZ, &[low], None);
    let let_go = step(&under, &STILL, &[low]);
    assert_eq!((let_go.crouched, let_go.pose()), (true, Pose::Crouching));
    let south = Controls { yaw: core::f64::consts::PI, ..FORWARD };
    let out = run(under, south, 3 * TICK_HZ, &[low], None);
    assert!(out.y > -1.0 + RADIUS && !out.crouched, "it stood once out, at {}", out.y);
}

#[test]
fn a_jump_under_a_slab_too_low_to_stand_is_refused_and_one_out_from_under_it_stands_the_body_up() {
    let low = slab(1.2);
    let under = run(HERE, CREEP, 2 * TICK_HZ, &[low], None);
    let refused = step(&under, &Controls { jump: true, ..STILL }, &[low]);
    assert_eq!((refused.mode, refused.crouched), (Mode::Ground, true));
    let crouched = step(&HERE, &CROUCH, &[]);
    let leapt = step(&crouched, &Controls { jump: true, ..CROUCH }, &[]);
    assert_eq!((leapt.mode, leapt.crouched), (Mode::Air, false));
}

#[test]
fn a_crouched_body_falling_under_a_ceiling_stays_crouched_until_there_is_room() {
    let low = slab(1.2);
    let falling = Body { mode: Mode::Air, z: 0.1, crouched: true, ..run(HERE, CREEP, 2 * TICK_HZ, &[low], None) };
    let fell = step(&falling, &STILL, &[low]);
    assert!(fell.crouched);
    let open = Body { mode: Mode::Air, z: 0.1, crouched: true, ..HERE };
    assert!(!step(&open, &STILL, &[]).crouched);
}
