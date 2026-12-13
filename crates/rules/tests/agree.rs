//! The rules agree to the bit wherever they run: the scripted run moves to the fingerprint pinned in
//! `crates/rules/agreed.txt`, which the page's test of the same run through WebAssembly holds too.

use rules::agreement::{SCRIPT, fingerprint, run};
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
fn the_scripted_run_moves_to_its_pinned_fingerprint() {
    // Both languages' tests hold this value; a change to what the rules do changes it in both, on purpose.
    assert_eq!(format!("{:016x}", fingerprint()), pinned("probe.run"));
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
