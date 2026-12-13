//! The body's moves as the player plays them: paces, the jump, steps and walls, vaults and mantles, and what a body
//! shows. Each runs at the rules' tick.

use crate::blocks::Block;
use crate::body::{
    Body, Controls, GRAVITY, JUMP_SPEED, MANTLE_REACH, Mode, OVER_SECONDS, OVER_SECONDS_A_METRE, Pose, RADIUS,
    RUN_PACE, SETTLE_TICKS, TAKEOFF_CARRY, WALK_PACE, standing,
};
use crate::step::{step, wrap};
use core::f64::consts::{FRAC_PI_2, FRAC_PI_4, PI};
use rules::TICK_HZ;

pub(crate) const STILL: Controls =
    Controls { forward: 0.0, sideways: 0.0, yaw: 0.0, run: false, crouch: false, jump: false };
pub(crate) const FORWARD: Controls = Controls { forward: 1.0, ..STILL };
pub(crate) const LEAP: Controls = Controls { forward: 1.0, jump: true, ..STILL };

/// A body standing at the origin, settled, facing north.
pub(crate) const HERE: Body = standing(0.0, 0.0, 0.0, 0.0);

/// The body after `ticks` ticks under `held`, with `first` held on the first tick instead.
pub(crate) fn run(body: Body, held: Controls, ticks: u32, blocks: &[Block], first: Option<Controls>) -> Body {
    (0..ticks).fold(body, |now, tick| {
        let controls = if tick == 0 { first.unwrap_or(held) } else { held };
        step(&now, &controls, blocks)
    })
}

/// Every body of `ticks` ticks under `held`.
pub(crate) fn bodies(body: Body, held: Controls, ticks: u32, blocks: &[Block]) -> Vec<Body> {
    let mut now = body;
    (0..ticks)
        .map(|_| {
            now = step(&now, &held, blocks);
            now
        })
        .collect()
}

pub(crate) fn close(actual: f64, expected: f64, within: f64) {
    assert!((actual - expected).abs() < within, "{actual} is not within {within} of {expected}");
}

/// A block standing on the ground.
pub(crate) fn block(min_x: f64, min_y: f64, max_x: f64, max_y: f64, top: f64) -> Block {
    Block { min_x, min_y, max_x, max_y, top, bottom: 0.0 }
}

#[test]
fn the_body_walks_and_runs_at_their_paces_forward_being_where_it_looks() {
    let walked = run(HERE, FORWARD, TICK_HZ, &[], None);
    close(walked.y, -WALK_PACE, 1e-9);
    close(walked.x, 0.0, 1e-9);
    close(run(HERE, Controls { run: true, ..FORWARD }, TICK_HZ, &[], None).y, -RUN_PACE, 1e-9);
    close(run(HERE, Controls { yaw: FRAC_PI_2, ..FORWARD }, TICK_HZ, &[], None).x, WALK_PACE, 1e-9);
    let slantwise = run(HERE, Controls { sideways: 1.0, ..FORWARD }, TICK_HZ, &[], None);
    close(libm::hypot(slantwise.x, slantwise.y), WALK_PACE, 1e-9);
}

#[test]
fn a_jump_rises_by_its_speed_against_the_pull_and_lands_again() {
    let mut body = step(&HERE, &Controls { jump: true, ..STILL }, &[]);
    assert_eq!((body.mode, body.vz), (Mode::Air, JUMP_SPEED));
    let mut highest: f64 = 0.0;
    for _ in 0..120 {
        if body.mode != Mode::Air {
            break;
        }
        body = step(&body, &STILL, &[]);
        highest = libm::fmax(highest, body.z);
    }
    close(highest, JUMP_SPEED * JUMP_SPEED / (2.0 * GRAVITY), 0.01);
    assert_eq!((body.mode, body.z, body.settled), (Mode::Ground, 0.0, 0));
}

#[test]
fn a_running_jump_carries_the_body_on_a_little_faster_than_it_ran() {
    let running = run(HERE, Controls { run: true, ..FORWARD }, 30, &[], None);
    let leapt = step(&running, &Controls { run: true, ..LEAP }, &[]);
    assert_eq!(leapt.mode, Mode::Air);
    close(leapt.speed(), RUN_PACE * TAKEOFF_CARRY, 1e-9);
}

#[test]
fn the_body_steps_up_onto_a_block_no_higher_than_a_step_and_is_stopped_by_a_taller_one() {
    let stair = block(-1.0, -10.0, 1.0, -1.0, 0.4);
    assert_eq!(run(HERE, FORWARD, TICK_HZ, &[stair], None).z, 0.4);
    let wall = Block { top: 3.0, ..stair };
    let stopped = run(HERE, FORWARD, TICK_HZ, &[wall], None);
    close(stopped.y, -1.0 + RADIUS, 0.08);
    assert_eq!(stopped.speed(), 0.0);
}

#[test]
fn the_feet_follow_a_step_down_and_fall_off_a_higher_edge() {
    let stair = block(-1.0, -1.0, 1.0, 1.0, 0.4);
    let south = Controls { yaw: PI, ..FORWARD };
    let down = run(standing(0.0, 0.0, 0.4, PI), south, 30, &[stair], None);
    assert_eq!((down.mode, down.z), (Mode::Ground, 0.0));
    let ledge = Block { top: 2.0, ..stair };
    let off = bodies(standing(0.0, 0.0, 2.0, PI), south, 60, &[ledge]);
    assert!(off.iter().any(|body| body.mode == Mode::Air && body.pose() == Pose::Falling));
    let landed = off.last().copied().unwrap_or(HERE);
    assert_eq!((landed.mode, landed.z), (Mode::Ground, 0.0));
}

#[test]
fn jumping_at_a_low_thin_wall_vaults_it_and_at_a_low_deep_one_mantles_onto_it() {
    let thin = block(-2.0, -1.3, 2.0, -1.0, 1.0);
    let near = run(HERE, FORWARD, 18, &[thin], None);
    let vaulting = step(&near, &LEAP, &[thin]);
    assert_eq!((vaulting.mode, vaulting.pose()), (Mode::Vault, Pose::Vaulting));
    let over = run(vaulting, FORWARD, 60, &[thin], None);
    assert_eq!((over.mode, over.z), (Mode::Ground, 0.0));
    assert!(over.y < -1.3 - RADIUS, "{} is past the wall", over.y);
    let deep = Block { min_y: -4.0, ..thin };
    let mantling = step(&run(HERE, FORWARD, 18, &[deep], None), &LEAP, &[deep]);
    assert_eq!((mantling.mode, mantling.pose()), (Mode::Mantle, Pose::Mantling));
    assert_eq!(run(mantling, STILL, 60, &[deep], None).z, 1.0);
}

#[test]
fn a_lip_in_reach_from_the_ground_is_mantled_straight_over_in_time_with_its_rise() {
    let crate_block = block(-5.0, -4.0, 5.0, -1.0, 1.7);
    let near = run(HERE, FORWARD, 18, &[crate_block], None);
    let mantling = step(&near, &LEAP, &[crate_block]);
    assert_eq!((mantling.mode, mantling.over.lip, mantling.progress()), (Mode::Mantle, 1.7, 0.0));
    let seconds = OVER_SECONDS + OVER_SECONDS_A_METRE * 1.7;
    assert_eq!(f64::from(mantling.over.ticks), (seconds * f64::from(TICK_HZ)).ceil());
    let way = bodies(mantling, STILL, mantling.over.ticks, &[crate_block]);
    // Through the way and on its feet on the last tick, the way done.
    let progress: Vec<f64> = way.iter().map(Body::progress).collect();
    assert!(progress[..progress.len() - 1].windows(2).all(|pair| pair[1] > pair[0]), "{progress:?}");
    let landed = way.last().copied().unwrap_or(HERE);
    assert_eq!((landed.mode, landed.z, landed.pose(), landed.progress()), (Mode::Ground, 1.7, Pose::Landing, 0.0));
    assert!(landed.y < -1.0, "it stands on the crate, at {}", landed.y);
}

#[test]
fn a_mantle_held_from_as_far_back_as_the_look_ahead_reaches_still_sets_the_body_on_the_top() {
    let crate_block = block(-5.0, -4.0, 5.0, -1.0, 1.7);
    let far_back = standing(0.0, -1.0 + RADIUS + 0.49, 0.0, 0.0);
    let mantling = step(&far_back, &LEAP, &[crate_block]);
    assert_eq!(mantling.mode, Mode::Mantle);
    let landed = run(mantling, STILL, 60, &[crate_block], None);
    assert_eq!((landed.mode, landed.z), (Mode::Ground, 1.7));
}

#[test]
fn a_lip_past_a_mantles_reach_is_leapt_at_and_never_gone_over() {
    let ledge = block(-5.0, -4.0, 5.0, -1.0, MANTLE_REACH + 0.3);
    let near = run(HERE, FORWARD, 18, &[ledge], None);
    let leapt = step(&near, &LEAP, &[ledge]);
    let after = bodies(leapt, FORWARD, 90, &[ledge]);
    assert_eq!(leapt.mode, Mode::Air);
    assert!(after.iter().all(|body| matches!(body.mode, Mode::Air | Mode::Ground)));
    assert_eq!(after.last().map(|body| body.z), Some(0.0));
}

#[test]
fn a_jump_waits_until_the_feet_have_settled() {
    let jumping = Controls { jump: true, ..STILL };
    let landed = Body { settled: 0, ..HERE };
    assert_eq!(step(&landed, &jumping, &[]).mode, Mode::Ground);
    let settled = run(landed, STILL, SETTLE_TICKS, &[], None);
    assert_eq!(step(&settled, &jumping, &[]).mode, Mode::Air);
    // Landing from a jump starts the wait again, so jumps cannot be chained without a pause.
    let mut body = step(&settled, &jumping, &[]);
    while body.mode == Mode::Air {
        body = step(&body, &STILL, &[]);
    }
    assert_eq!(step(&body, &jumping, &[]).mode, Mode::Ground);
}

#[test]
fn a_jump_held_from_landing_lifts_once_the_feet_have_stood_a_tenth_of_a_second() {
    let jumping = Controls { jump: true, ..STILL };
    let mut body = Body { settled: 0, ..HERE };
    let mut ticks = 0;
    while body.mode == Mode::Ground && ticks < 60 {
        assert_eq!(body.pose(), Pose::Landing, "tick {ticks}");
        body = step(&body, &jumping, &[]);
        ticks += 1;
    }
    assert_eq!(ticks, SETTLE_TICKS, "lifted on tick {ticks}");
}

#[test]
fn in_the_air_a_lip_is_caught_only_while_pressing_forward() {
    let low = block(-5.0, -4.0, 5.0, -1.0, 1.5);
    let near = run(HERE, FORWARD, 18, &[low], None);
    let leapt = Body { mode: Mode::Air, vz: JUMP_SPEED, settled: 0, ..near };
    let jumped = run(leapt, Controls { sideways: 1.0, ..STILL }, 60, &[low], None);
    assert_eq!((jumped.mode, jumped.z), (Mode::Ground, 0.0));
    let pressed = bodies(leapt, FORWARD, 60, &[low]);
    assert!(pressed.iter().any(|body| body.mode == Mode::Mantle));
    assert_eq!(pressed.last().map(|body| body.z), Some(1.5));
}

#[test]
fn walking_into_a_corner_the_body_slides_along_its_face() {
    let wall = block(0.5, -3.0, 3.0, -1.0, 3.0);
    let stepped = step(&standing(0.1, -0.62, 0.0, 0.0), &Controls { yaw: FRAC_PI_4, ..FORWARD }, &[wall]);
    assert!(stepped.x > 0.1, "it moves east along the face");
    close(stepped.y, -0.62, 1e-12);
}

#[test]
fn controls_out_of_range_are_held_to_it_and_a_control_that_is_not_a_number_counts_as_none() {
    let pushed = Controls { forward: 1e200, ..STILL };
    close(run(HERE, pushed, TICK_HZ, &[], None).y, -WALK_PACE, 1e-9);
    let broken = Controls { forward: f64::NAN, sideways: f64::INFINITY, yaw: f64::NAN, ..STILL };
    let body = run(HERE, broken, TICK_HZ, &[], None);
    assert_eq!((body.x, body.y), (0.0, 0.0));
    assert!(body.is_finite());
}

#[test]
fn the_body_faces_the_way_it_moves_and_keeps_its_facing_standing_still() {
    let east = step(&HERE, &Controls { yaw: FRAC_PI_2, ..FORWARD }, &[]);
    close(east.facing, FRAC_PI_2, 1e-12);
    assert_eq!(step(&east, &STILL, &[]).facing, east.facing);
    close(wrap(3.0 * PI), PI, 1e-12);
    assert_eq!(wrap(-PI), PI);
    close(wrap(1e6), libm::remainder(1e6, 2.0 * PI), 1e-6);
}

#[test]
fn a_body_shows_standing_walking_running_rising_and_falling_as_it_moves_each_by_a_move_the_forge_draws() {
    assert_eq!(HERE.pose(), Pose::Standing);
    assert_eq!(step(&HERE, &FORWARD, &[]).pose(), Pose::Walking);
    assert_eq!(step(&HERE, &Controls { run: true, ..FORWARD }, &[]).pose(), Pose::Running);
    let rising = step(&HERE, &Controls { jump: true, ..STILL }, &[]);
    assert_eq!(rising.pose(), Pose::Rising);
    assert_eq!(run(rising, STILL, 20, &[], None).pose(), Pose::Falling);
    let names: Vec<&str> = Pose::ALL.iter().map(|pose| pose.name()).collect();
    let moves = ["idle", "walk", "run", "crouch", "crouch_walk", "jump", "fall", "land", "mantle", "vault"];
    assert_eq!(names, moves);
}
