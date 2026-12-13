//! The scripted run the rules agree on wherever they run. Its fingerprint is pinned in `crates/rules/agreed.txt`,
//! checked by the rules' own test and through the rules' WebAssembly door by the door's, and is part of the
//! protocol's version, so a change to what the rules do reaches every page that predicts with them.

use crate::layout::fingerprint as fingerprint_of;
use crate::{Controls, Probe, step};
use alloc::vec::Vec;

/// Where the run starts: off the origin, so a position's sign and fraction both show in the fingerprint.
pub const START: Probe = Probe { x: 0.25, y: -0.5, vx: 0.0, vy: 0.0 };

/// Ticks, then the controls held for them: a push to the top speed, a coast to a dead stop, a slanting push, axes
/// past their range, axes that are no number, a push the other way at the top speed, and a last coast.
pub const SCRIPT: [(u32, f64, f64); 7] = [
    (90, 1.0, 0.0),
    (360, 0.0, 0.0),
    (60, -0.5, 0.75),
    (30, 7.0, -3.0),
    (10, f64::NAN, f64::INFINITY),
    (90, -1.0, -1.0),
    (45, 0.0, 0.0),
];

/// The probe after each tick of the script.
#[must_use]
pub fn run() -> Vec<Probe> {
    let mut probe = START;
    let mut run = Vec::new();
    for (ticks, x, y) in SCRIPT {
        for _ in 0..ticks {
            probe = step(&probe, &Controls { x, y });
            run.push(probe);
        }
    }
    run
}

/// The fingerprint of the run: every probe's numbers, tick after tick, in the layout's order.
#[must_use]
pub fn fingerprint() -> u64 {
    let floats: Vec<f64> = run().iter().flat_map(Probe::to_floats).collect();
    fingerprint_of(&floats)
}
