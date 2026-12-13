//! The rules agree to the bit wherever they run: the scripted run and the sweep move to the fingerprint pinned in
//! `crates/rules/agreed.txt`, which the page's test of the same through WebAssembly holds too.

use rules::agreement::{SCRIPT, SWEEP_CASES, fingerprint, run, sweep};
use rules::probe::{STOP_SPEED, TOP_SPEED};

/// The value pinned under `name` in the one file both languages read: lines of a name, a space, then the value.
fn pinned(name: &str) -> &'static str {
    let pins = include_str!("../agreed.txt");
    pins.lines().find_map(|line| line.strip_prefix(name)?.strip_prefix(' ')).expect(name)
}

fn speed(vx: f64, vy: f64) -> f64 {
    (vx * vx + vy * vy).sqrt()
}

#[test]
fn the_scripted_run_and_the_sweep_move_to_their_pinned_fingerprint() {
    // Both languages' tests hold this value; a change to what the rules do changes it in both, on purpose.
    assert_eq!(format!("{:016x}", fingerprint()), pinned("probe.agreement"));
}

#[test]
fn the_script_holds_the_probe_every_way_the_rules_can_act() {
    let run = run();
    let speeds: Vec<f64> = run.iter().map(|probe| speed(probe.vx, probe.vy)).collect();
    let pairs = || speeds.windows(2).map(|pair| (pair[0], pair[1]));
    assert!(pairs().any(|(was, is)| is > was), "it never speeds up");
    assert!(speeds.iter().any(|now| (now - TOP_SPEED).abs() < 1e-12), "it never reaches the top speed");
    assert!(pairs().any(|(was, is)| is < was && is >= STOP_SPEED), "it never coasts");
    assert!(pairs().any(|(was, is)| was > 0.0 && is == 0.0), "it never stops dead");
    let axes = || SCRIPT.iter().flat_map(|&(_, x, y)| [x, y]);
    assert!(axes().any(|axis| axis.is_finite() && axis.abs() > 1.0), "no axis past its range");
    assert!(axes().any(|axis| !axis.is_finite()), "no axis that is no number");
}

#[test]
fn the_sweep_reaches_what_the_script_never_does() {
    let sweep = sweep();
    assert_eq!(sweep.len(), SWEEP_CASES);
    let axes = || sweep.iter().flat_map(|(_, controls)| [controls.x, controls.y]);
    assert!(axes().filter(|axis| *axis != 0.0 && axis.abs() < 0.1).count() > 10, "too few small axes");
    assert!(axes().any(|axis| axis == 0.0), "no axis let go");
    let far = sweep.iter().filter(|(probe, _)| probe.x.abs() > 1e6 || probe.y.abs() > 1e6).count();
    assert!(far > SWEEP_CASES / 4, "too few far positions: {far}");
    let overflowing = sweep.iter().filter(|(probe, _)| probe.vx.abs() > 1e155 || probe.vy.abs() > 1e155).count();
    assert!(overflowing > SWEEP_CASES / 4, "too few speeds whose square overflows: {overflowing}");
    let slow = sweep.iter().filter(|(probe, _)| speed(probe.vx, probe.vy) < STOP_SPEED).count();
    assert!(slow > 0, "no probe slow enough to stop dead");
}
