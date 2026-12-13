//! What the rules agree on wherever they run: a scripted run, and a sweep of probes far from where the script goes.
//! Their fingerprint is pinned in `crates/rules/agreed.txt`, checked by the rules' own test and through the rules'
//! WebAssembly door by the door's, and is part of the protocol's version, so a change to what the rules do reaches
//! every page that predicts with them.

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

/// How many probes the sweep steps, each once.
pub const SWEEP_CASES: usize = 256;
/// The seed the sweep's numbers come from, so every run draws the same.
const SWEEP_SEED: u64 = 0x5747_7269_6d21_0001;
/// What a probe's numbers are drawn up to: slow, ordinary, far out where a step's fraction is lost, and past where a
/// speed's square overflows.
const SWEEP_SCALES: [f64; 6] = [0.01, 1.0, 1e3, 1e12, 1e160, 1e308];
/// What an axis is drawn up to: none, small pushes, the whole range, and past it.
const SWEEP_AXES: [f64; 4] = [0.0, 0.2, 1.0, 4.0];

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

/// The sweep: probes and controls drawn from a fixed seed at scales the script never reaches, so a change to how the
/// rules treat a small axis, a far position or a huge speed moves the fingerprint too.
#[must_use]
pub fn sweep() -> Vec<(Probe, Controls)> {
    let mut drawn = SWEEP_SEED;
    let mut draw = |scales: &[f64]| {
        let pick = next(&mut drawn);
        let scale = scales[usize::try_from(pick % scales.len() as u64).unwrap_or(0)];
        scale * between_ones(next(&mut drawn))
    };
    (0..SWEEP_CASES)
        .map(|_| {
            let probe = Probe {
                x: draw(&SWEEP_SCALES),
                y: draw(&SWEEP_SCALES),
                vx: draw(&SWEEP_SCALES),
                vy: draw(&SWEEP_SCALES),
            };
            (probe, Controls { x: draw(&SWEEP_AXES), y: draw(&SWEEP_AXES) })
        })
        .collect()
}

/// The fingerprint of the agreement: every probe of the run, tick after tick, then each of the sweep's stepped once,
/// every one's numbers in the layout's order.
#[must_use]
pub fn fingerprint() -> u64 {
    let swept = sweep().into_iter().map(|(probe, controls)| step(&probe, &controls));
    let floats: Vec<f64> = run().into_iter().chain(swept).flat_map(|probe| probe.to_floats()).collect();
    fingerprint_of(&floats)
}

/// The next number from SplitMix64, a small generator whose numbers are the same on every machine.
fn next(state: &mut u64) -> u64 {
    *state = state.wrapping_add(0x9e37_79b9_7f4a_7c15);
    let mut mixed = *state;
    mixed = (mixed ^ (mixed >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    mixed = (mixed ^ (mixed >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
    mixed ^ (mixed >> 31)
}

/// A number from -1 up to 1, exact: the top 53 bits as a float, which holds them whole, over 2^52, less one.
fn between_ones(bits: u64) -> f64 {
    (bits >> 11) as f64 / (1_u64 << 52) as f64 - 1.0
}
