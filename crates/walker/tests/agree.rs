//! The walker agrees to the bit wherever it runs: the scripted run and the sweep move to the fingerprint pinned in
//! `crates/walker/agreed.txt`, which the page's test of the same through WebAssembly holds too.

use walker::agreement::{COURSE, SCRIPT, START, SWEEP_CASES, edges, fingerprint, run, sweep};
use walker::body::{CROUCHED_HEIGHT, HEIGHT, PLACEHOLDER_CROUCH_PACE, RUN_PACE, STEP};
use walker::{Body, Mode, Pose, step};

/// The value pinned under `name` in the one file both languages read: lines of a name, a space, then the value.
fn pinned(name: &str) -> &'static str {
    let pins = include_str!("../agreed.txt");
    pins.lines().find_map(|line| line.strip_prefix(name)?.strip_prefix(' ')).expect(name)
}

/// The run's bodies, each after the one before it, with the controls of the phase that stepped it.
fn ticks() -> Vec<(Body, Body, walker::Controls)> {
    let run = run();
    let phases = SCRIPT.iter().flat_map(|phase| (0..phase.0).map(|_| walker::agreement::controls_of(phase)));
    let before = std::iter::once(START).chain(run.iter().copied());
    before.zip(run.iter().copied()).zip(phases).map(|((was, is), controls)| (was, is, controls)).collect()
}

#[test]
fn the_scripted_run_and_the_sweep_move_to_their_pinned_fingerprint() {
    // Both languages' tests hold this value; a change to what the walker does changes it in both, on purpose.
    assert_eq!(format!("{:016x}", fingerprint()), pinned("walker.agreement"));
}

#[test]
fn the_script_shows_every_pose_and_holds_every_mode() {
    let run = run();
    for pose in Pose::ALL {
        assert!(run.iter().any(|body| body.pose() == pose), "never {}", pose.name());
    }
    for mode in Mode::ALL {
        assert!(run.iter().any(|body| body.mode == mode), "never {mode:?}");
    }
}

#[test]
fn the_script_goes_over_lips_every_way_and_leaps_at_one_too_high_in_vain() {
    let ticks = ticks();
    let began = |from: Mode, to: Mode| ticks.iter().filter(|(was, is, _)| was.mode == from && is.mode == to).count();
    assert_eq!(began(Mode::Ground, Mode::Mantle), 1, "a mantle from the ground");
    assert_eq!(began(Mode::Air, Mode::Mantle), 1, "a mantle caught in the air");
    assert_eq!(began(Mode::Ground, Mode::Vault), 1, "a vault");
    let leapt_at_the_ledge = ticks.iter().any(|(was, is, controls)| {
        controls.jump && was.mode == Mode::Ground && is.mode == Mode::Air && is.x > 9.0 && is.y < -12.0
    });
    assert!(leapt_at_the_ledge, "no leap at the ledge too high");
}

#[test]
fn the_script_steps_up_and_down_meets_walls_and_a_ceiling_and_runs_and_creeps_at_their_paces() {
    let ticks = ticks();
    let on_feet = |body: &Body| body.mode == Mode::Ground;
    assert!(ticks.iter().any(|(was, is, _)| on_feet(was) && on_feet(is) && is.z > was.z && is.z - was.z <= STEP));
    assert!(ticks.iter().any(|(was, is, _)| on_feet(was) && on_feet(is) && is.z < was.z));
    let pressed_still = |(_, is, controls): &&(Body, Body, walker::Controls)| {
        controls.forward > 0.0 && on_feet(is) && is.speed() == 0.0 && controls.forward.is_finite()
    };
    assert!(ticks.iter().any(|tick| pressed_still(&tick)), "never stopped by a wall");
    let canopy = COURSE[7];
    assert!(ticks.iter().any(|(_, is, _)| is.z == canopy.bottom - HEIGHT), "the head never meets the canopy");
    let slid = ticks.iter().any(|(_, is, controls)| controls.yaw > 0.5 && on_feet(is) && is.vx == 0.0 && is.vy != 0.0);
    assert!(slid, "never slid along a wall");
    let at = |body: &Body, pace: f64| (body.speed() - pace).abs() < 1e-9;
    assert!(ticks.iter().any(|(_, is, _)| on_feet(is) && at(is, RUN_PACE)), "never ran");
    let crept = ticks.iter().any(|(_, is, controls)| controls.run && is.crouched && at(is, PLACEHOLDER_CROUCH_PACE));
    assert!(crept, "never crept with the run held");
}

#[test]
fn the_script_holds_a_crouch_the_player_let_go_and_refuses_a_jump_with_no_room_to_stand() {
    let ticks = ticks();
    assert!(ticks.iter().any(|(_, is, controls)| !controls.crouch && is.crouched && is.mode == Mode::Ground));
    let refused = ticks.iter().any(|(was, is, controls)| {
        controls.jump && was.settled >= 6 && was.mode == Mode::Ground && is.mode == Mode::Ground && is.crouched
    });
    assert!(refused, "no jump refused under the slab");
    let axes = || SCRIPT.iter().flat_map(|phase| [phase.1, phase.2, phase.3]);
    assert!(axes().any(|axis| axis.is_finite() && axis.abs() > 1.0), "no axis past its range");
    assert!(axes().any(|axis| !axis.is_finite()), "no axis that is no number");
}

#[test]
fn the_sweep_draws_every_mode_and_every_swept_step_is_a_finite_body() {
    let sweep = sweep();
    assert!(sweep.len() > SWEEP_CASES);
    for mode in Mode::ALL {
        assert!(sweep.iter().filter(|(body, _)| body.mode == mode).count() > SWEEP_CASES / 8, "{mode:?}");
    }
    assert!(sweep.iter().any(|(body, _)| body.crouched) && sweep.iter().any(|(body, _)| !body.crouched));
    let far = sweep.iter().filter(|(body, _)| body.x.abs() > 1e6 || body.y.abs() > 1e6).count();
    assert!(far > SWEEP_CASES / 8, "too few far places: {far}");
    for (body, controls) in &sweep {
        let next = step(body, controls, &COURSE);
        assert!(next.is_finite(), "{body:?} under {controls:?} steps to {next:?}");
    }
}

#[test]
fn the_sweeps_rows_at_the_edges_fall_either_side_of_each() {
    let rows = edges();
    let stepped: Vec<Body> = rows.iter().map(|(body, controls)| step(body, controls, &COURSE)).collect();
    let modes: Vec<Mode> = stepped.iter().map(|body| body.mode).collect();
    assert_eq!(modes[..4], [Mode::Mantle, Mode::Air, Mode::Vault, Mode::Mantle], "the reach and the vault's depth");
    assert!(stepped[4].y < rows[4].0.y && stepped[5].y == rows[5].0.y, "a step's height");
    assert!(stepped[6].y < rows[6].0.y && stepped[7].y == rows[7].0.y, "a crouch's height");
    assert_eq!((rows[6].0.crouched, CROUCHED_HEIGHT), (true, COURSE[15].bottom));
    assert_eq!(modes[8..14], [Mode::Air, Mode::Ground, Mode::Air, Mode::Vault, Mode::Air, Mode::Mantle]);
    assert_eq!(stepped[10].vz, 0.0, "the fall's speed ends on the tick");
    assert_eq!(modes[14..18], [Mode::Ground, Mode::Mantle, Mode::Ground, Mode::Vault], "a way's last tick");
}
