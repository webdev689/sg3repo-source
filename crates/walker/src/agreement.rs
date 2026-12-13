//! What the walker agrees on wherever it runs: a scripted run over a small course, through every way it moves a body,
//! and a sweep of bodies the script never makes, each stepped once on the same course. Their fingerprint is pinned in
//! `crates/walker/agreed.txt`, checked by the walker's own test and through its WebAssembly door by the page's.

use crate::blocks::Block;
use crate::body::{
    CROUCHED_HEIGHT, GRAVITY, MANTLE_REACH, Mode, Over, RADIUS, SETTLE_TICKS, STEP, VAULT_DEPTH, VAULT_HEIGHT, standing,
};
use crate::layout::fingerprint as fingerprint_of;
use crate::{Body, Controls, step};
use alloc::vec::Vec;
use core::f64::consts::{FRAC_PI_2, PI};
use rules::TICK_SECONDS;

const fn block(min_x: f64, min_y: f64, max_x: f64, max_y: f64, bottom: f64, top: f64) -> Block {
    Block { min_x, min_y, max_x, max_y, top, bottom }
}

/// Where the edges' blocks stand, far east of the script's way, each in a lane of its own.
const EDGES_X: f64 = 200.0;
const LANE: f64 = 10.0;

/// The course: a stair, a step to walk over, a crate to mantle, a thin wall to vault, a block to mantle from the air,
/// a ledge too high to reach, a slab only a crouch passes under, a canopy over the head, and a wall to slide along.
/// Then the edges' blocks: a lip at a mantle's reach and one a hair past it, a block a vault's height and depth and
/// one a hair deeper, a step at a step's height and one a hair higher, a slab at a crouch's height and one a hair
/// lower, and a lip a hair short of a mantle's reach.
pub const COURSE: [Block; 18] = [
    block(-2.0, -6.0, 2.0, -3.0, 0.0, 0.4),
    block(8.0, -12.0, 10.0, -11.0, 0.0, 0.3),
    block(-2.0, -9.0, 2.0, -6.0, 0.0, 2.0),
    block(-3.0, -14.0, 3.0, -13.7, 0.0, 1.0),
    block(4.0, -16.5, 7.0, -12.5, 0.0, 1.7),
    block(10.0, -18.0, 13.0, -12.0, 0.0, 2.3),
    block(8.0, -10.0, 14.0, -6.0, 1.2, 1.5),
    block(8.0, -4.5, 14.0, -1.0, 2.1, 2.4),
    block(16.0, -20.0, 16.5, 2.0, 0.0, 3.0),
    edge(0.0, -3.0, 0.0, MANTLE_REACH),
    edge(1.0, -3.0, 0.0, MANTLE_REACH.next_up()),
    edge(2.0, -VAULT_DEPTH, 0.0, VAULT_HEIGHT),
    edge(3.0, -VAULT_DEPTH.next_up(), 0.0, VAULT_HEIGHT),
    edge(4.0, -3.0, 0.0, STEP),
    edge(5.0, -3.0, 0.0, STEP.next_up()),
    edge(6.0, -3.0, CROUCHED_HEIGHT, 1.5),
    edge(7.0, -3.0, CROUCHED_HEIGHT.next_down(), 1.5),
    edge(8.0, -3.0, 0.0, MANTLE_REACH.next_down()),
];

/// An edge's block in lane `lane`, 4 m wide, from `north` to 0 m south, `bottom` to `top`.
const fn edge(lane: f64, north: f64, bottom: f64, top: f64) -> Block {
    block(EDGES_X + lane * LANE, north, EDGES_X + lane * LANE + 4.0, 0.0, bottom, top)
}

/// Where the run starts: off the origin, so a position's sign and fraction both show in the fingerprint.
pub const START: Body = standing(0.25, 0.5, 0.0, 0.0);

/// Ticks, then the controls held for them: forward, sideways, the look's bearing, the run, the crouch, the jump.
pub type Phase = (u32, f64, f64, f64, bool, bool, bool);

/// North up the stair to the crate and over it, off its far side and on at a run to the thin wall, over that; east
/// at a run, leaping early so the block there is mantled from the air, and off its far side to the ledge too high to
/// reach, leapt at all the same; south over the step to the slab, under it crouched with the run held, the crouch
/// let go and a jump pressed where there is no room to stand, out from under it and under the canopy, a jump there;
/// then controls past their range, controls that are no number, and a slanting walk into the wall, sliding along it.
pub const SCRIPT: [Phase; 24] = [
    (90, 1.0, 0.0, 0.05, false, false, false),
    (1, 1.0, 0.0, 0.05, false, false, true),
    (50, 0.0, 0.0, 0.05, false, false, false),
    (70, 1.0, 0.0, 0.0, true, false, false),
    (1, 1.0, 0.0, 0.0, true, false, true),
    (40, 0.0, 0.0, 0.0, false, false, false),
    (8, 1.0, 0.0, FRAC_PI_2, true, false, false),
    (1, 1.0, 0.0, FRAC_PI_2, true, false, true),
    (90, 1.0, 0.0, FRAC_PI_2, true, false, false),
    (60, 1.0, 0.0, FRAC_PI_2, false, false, false),
    (1, 1.0, 0.0, FRAC_PI_2, false, false, true),
    (50, 1.0, 0.0, FRAC_PI_2, false, false, false),
    (90, 1.0, 0.0, PI, false, false, false),
    (60, 1.0, 0.0, PI, true, true, false),
    (10, 0.0, 0.0, PI, false, true, false),
    (10, 0.0, 0.0, PI, false, false, false),
    (10, 0.0, 0.0, PI, false, false, true),
    (110, 1.0, 0.0, PI, false, false, false),
    (1, 0.0, 0.0, PI, false, false, true),
    (40, 0.0, 0.0, PI, false, false, false),
    (30, 7.0, -3.0, 40.0, false, false, false),
    (10, f64::NAN, f64::INFINITY, f64::NAN, true, false, false),
    (60, 1.0, 0.3, FRAC_PI_2 - 0.6, false, false, false),
    (20, 0.0, 0.0, 0.0, false, false, false),
];

/// The controls of a phase.
#[must_use]
pub const fn controls_of(phase: &Phase) -> Controls {
    let (_, forward, sideways, yaw, run, crouch, jump) = *phase;
    Controls { forward, sideways, yaw, run, crouch, jump }
}

/// The body after each tick of the script.
#[must_use]
pub fn run() -> Vec<Body> {
    let mut body = START;
    let mut run = Vec::new();
    for phase in &SCRIPT {
        for _ in 0..phase.0 {
            body = step(&body, &controls_of(phase), &COURSE);
            run.push(body);
        }
    }
    run
}

/// How many bodies the sweep draws, each stepped once, after its rows at the edges.
pub const SWEEP_CASES: usize = 512;
/// The seed the sweep's numbers come from, so every run draws the same.
const SWEEP_SEED: u64 = 0x5747_7761_6c6b_0001;
/// What a place's numbers are drawn up to: tiny, about a body, about the course, past it, and far out where a tick's
/// move is lost in the place's last digits.
const PLACES: [f64; 7] = [1e-6, 0.5, 3.0, 10.0, 30.0, 1e6, 1e12];
/// What the feet's height is drawn up to, below the ground as well as over it.
const HEIGHTS: [f64; 7] = [0.0, 0.3, 1.0, 2.0, 4.0, 1e3, 1e12];
/// What a velocity is drawn up to: none, a creep, a run, a long fall, and far past any.
const SPEEDS: [f64; 6] = [0.0, 0.1, 5.0, 20.0, 1e3, 1e6];
/// What a bearing is drawn up to, out where wrapping it loses every turn but its last digits.
const BEARINGS: [f64; 4] = [1.0, 10.0, 1e6, 1e300];
/// What an axis is drawn up to: none, pushes ever smaller down below the smallest normal number, the whole range, and
/// past it.
const AXES: [f64; 8] = [0.0, 1e-310, 1e-12, 1e-3, 0.2, 1.0, 1.0, 4.0];
/// What a flag's number is drawn from: let go, held, at a half and a hair over it, and no number.
const FLAGS: [f64; 6] = [0.0, 1.0, 1.0, 0.5, 0.500_000_000_000_000_1, f64::NAN];

/// The sweep: rows at the edges where the walker compares, then bodies and controls drawn from a fixed seed, so a
/// change to how it treats a body anywhere, in any mode, at any speed or bearing, moves the fingerprint too.
#[must_use]
pub fn sweep() -> Vec<(Body, Controls)> {
    let mut draw = Draw(SWEEP_SEED);
    let mut sweep = edges();
    sweep.extend((0..SWEEP_CASES).map(|_| draw.case()));
    sweep
}

/// Numbers drawn from SplitMix64, a small generator whose numbers are the same on every machine.
#[derive(Debug)]
struct Draw(u64);

impl Draw {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut mixed = self.0;
        mixed = (mixed ^ (mixed >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        mixed = (mixed ^ (mixed >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        mixed ^ (mixed >> 31)
    }

    /// One of `count` choices.
    fn pick(&mut self, count: usize) -> usize {
        usize::try_from(self.next() % count as u64).unwrap_or(0)
    }

    /// One of `scales`, times a number from -1 up to 1, exact: the top 53 bits as a float, which holds them whole,
    /// over 2^52, less one.
    fn scaled(&mut self, scales: &[f64]) -> f64 {
        let scale = scales[self.pick(scales.len())];
        scale * ((self.next() >> 11) as f64 / (1_u64 << 52) as f64 - 1.0)
    }

    fn count(&mut self, below: u32) -> u32 {
        u32::try_from(self.pick(below as usize)).unwrap_or(0)
    }

    fn flag(&mut self) -> bool {
        FLAGS[self.pick(FLAGS.len())] > 0.5
    }

    /// One body and its controls, drawn: any mode, crouched or not, settled or not, on its way over a lip near it.
    fn case(&mut self) -> (Body, Controls) {
        let (x, y, z) = (self.scaled(&PLACES), self.scaled(&PLACES), self.scaled(&HEIGHTS));
        let (vx, vy, vz) = (self.scaled(&SPEEDS), self.scaled(&SPEEDS), self.scaled(&SPEEDS));
        let facing = self.scaled(&BEARINGS);
        let from = [x + self.scaled(&[1.0]), y + self.scaled(&[1.0]), z + self.scaled(&[1.0])];
        let to = [x + self.scaled(&[2.0]), y + self.scaled(&[2.0]), z + self.scaled(&[2.0])];
        let over = Over { from, to, lip: z + self.scaled(&[2.0]), elapsed: self.count(48), ticks: self.count(48) };
        let (mode, crouched, settled) =
            (Mode::ALL[self.pick(Mode::ALL.len())], self.flag(), self.count(SETTLE_TICKS + 3));
        let body = Body { x, y, z, vx, vy, vz, facing, mode, crouched, settled, over };
        let (forward, sideways, yaw) = (self.scaled(&AXES), self.scaled(&AXES), self.scaled(&BEARINGS));
        (body, Controls { forward, sideways, yaw, run: self.flag(), crouch: self.flag(), jump: self.flag() })
    }
}

/// The rows at the edges, each on the course's edges' blocks or in the open: a lip at a mantle's reach and a hair past
/// it, a block a vault's height and depth and a hair deeper, a step at a step's height and a hair higher, a slab at a
/// crouch's height and a hair lower; feet a tick short of settling and two; a fall's speed that ends exactly on the
/// tick; a vault caught in the air, and a lip at a mantle's reach over the floor and a hair short of it, met in the
/// air; a way over a lip ending on this tick and the next; and the axes at the edges of how they are held.
#[must_use]
pub fn edges() -> Vec<(Body, Controls)> {
    let leap = Controls { forward: 1.0, jump: true, ..Controls::default() };
    let walk = Controls { forward: 1.0, ..Controls::default() };
    let crouch = Controls { crouch: true, ..walk };
    // Looking north at its lane's block from 0.5 m south of it, where the wall ahead is found; or just short of
    // walking into it.
    let facing = |lane: f64| standing(EDGES_X + lane * LANE + 2.0, 0.5, 0.0, 0.0);
    let short = |lane: f64| Body { y: RADIUS + 0.01, ..facing(lane) };
    let crouched = |lane: f64| Body { crouched: true, ..short(lane) };
    let mut edges = Vec::from([
        (facing(0.0), leap),
        (facing(1.0), leap),
        (facing(2.0), leap),
        (facing(3.0), leap),
        (short(4.0), walk),
        (short(5.0), walk),
        (crouched(6.0), crouch),
        (crouched(7.0), crouch),
        (Body { settled: SETTLE_TICKS - 1, ..START }, leap),
        (Body { settled: SETTLE_TICKS - 2, ..START }, leap),
        (Body { mode: Mode::Air, z: 3.0, vz: GRAVITY * TICK_SECONDS, ..START }, walk),
        (Body { mode: Mode::Air, z: 0.5, ..facing(2.0) }, walk),
        (Body { mode: Mode::Air, z: 0.1, ..facing(0.0) }, walk),
        (Body { mode: Mode::Air, z: 0.1, ..facing(8.0) }, walk),
    ]);
    let over = Over { from: [0.0, 0.0, 0.0], to: [0.0, -1.0, 1.0], lip: 1.0, elapsed: 0, ticks: 20 };
    for (mode, elapsed) in [(Mode::Mantle, 19), (Mode::Mantle, 18), (Mode::Vault, 19), (Mode::Vault, 18)] {
        edges.push((Body { mode, over: Over { elapsed, ..over }, ..START }, walk));
    }
    for axis in [0.0, 1.0, 1.0 + f64::EPSILON, 1.0 - f64::EPSILON / 2.0, f64::MIN_POSITIVE] {
        edges.push((START, Controls { forward: axis, sideways: -axis, ..walk }));
        edges.push((START, Controls { forward: -axis, sideways: axis, ..walk }));
    }
    edges
}

/// The fingerprint of the agreement: every body of the run, tick after tick, then each of the sweep's stepped once
/// on the course, every one's numbers in the layout's order.
#[must_use]
pub fn fingerprint() -> u64 {
    let swept = sweep().into_iter().map(|(body, controls)| step(&body, &controls, &COURSE));
    let floats: Vec<f64> = run().into_iter().chain(swept).flat_map(|body| body.to_floats()).collect();
    fingerprint_of(&floats)
}
