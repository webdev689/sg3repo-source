//! What the navmesh tests share: the body they bake for, and the movement rules that cross its links, as a `Walker`
//! of their own: walking and running, jumping and falling, catching a lip to hang, mantle or vault, and climbing a
//! wall too high to grab, among blocks on any ground. The tests outside the crate and those inside it read this one
//! file, which names the crate `navmesh` in both.

mod blocks;
mod step;

use navmesh::{Agent, Blocks, Terrain, Walker};
use step::{Body, Controls, Mode, TICK_SECONDS, TUNING, standing, step_body};

/// The body the tests bake for: its radius, step, standing height and paces from the rules. Cells are 0.25 m. A voxel
/// is half the step, so a step is two voxels, and the welding of corners within two voxels still joins the floors on
/// either side of every step a body climbs.
pub const AGENT: Agent = Agent {
    radius: TUNING.radius,
    height: TUNING.height,
    climb: TUNING.step,
    max_slope: 0.7,
    cell_size: 0.25,
    cell_height: TUNING.step / 2.0,
    walks_to_drops: false,
    walk_pace: TUNING.walk,
    run_pace: TUNING.run,
    climb_pace: TUNING.climb,
};

/// Across, a body stands still this many ticks and must stay on its feet.
const STEADY_TICKS: u32 = 6;

/// The rules, crossing a link as a foe does: walking on along the way, and pressing jump while it stands if the link
/// is jumped.
#[derive(Clone, Copy, Debug)]
pub struct Rules;

impl Walker for Rules {
    fn crossed(
        &self,
        blocks: &Blocks,
        floor: &dyn Terrain,
        start: [f64; 3],
        (way, jump): ([f64; 2], bool),
        budget: u32,
        stepped: &mut u32,
    ) -> Option<([f64; 3], u32)> {
        let yaw = libm::atan2(way[0], -way[1]);
        let mut body = Body { z: start[2], facing: yaw, ..standing(start[0], start[1]) };
        let mut left = false;
        for tick in 1..=budget {
            let controls = Controls { forward: 1.0, yaw, jump: jump && !left, ..Controls::default() };
            body = step_body(&body, &controls, blocks, floor, TICK_SECONDS);
            if body.mode != Mode::Ground {
                left = true;
            } else if left {
                *stepped += tick + STEADY_TICKS;
                return steady(blocks, floor, &body, yaw).then_some(([body.x, body.y, body.z], tick));
            }
        }
        *stepped += budget;
        None
    }

    fn tick_seconds(&self) -> f64 {
        TICK_SECONDS
    }
}

/// Whether a body just set down stays on its feet, at its height, standing still a few ticks.
fn steady(blocks: &Blocks, floor: &dyn Terrain, body: &Body, yaw: f64) -> bool {
    let still = Controls { yaw, ..Controls::default() };
    let mut stood = *body;
    (0..STEADY_TICKS).all(|_| {
        stood = step_body(&stood, &still, blocks, floor, TICK_SECONDS);
        stood.mode == Mode::Ground && (stood.z - body.z).abs() <= TUNING.step
    })
}
