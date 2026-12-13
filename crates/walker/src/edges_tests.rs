//! A body never ends a tick inside a block: walked, run, crept and jumped off and past every edge and corner of the
//! agreement's course, at every bearing. Blocks with an underside over the ground: slabs a body walks under, floors it
//! stands on, ceilings its head meets. And a vault or a mantle never carries a body into or through a block.

use crate::agreement::COURSE;
use crate::blocks::{Block, ground_at, under_ceiling};
use crate::body::{Body, Controls, HEIGHT, Mode, RADIUS, STEP, height, standing};
use crate::moves_tests::{FORWARD, HERE, LEAP, STILL, block, bodies};
use crate::step::step;
use core::f64::consts::{FRAC_PI_2, FRAC_PI_4, PI};

const SOUTH: Controls = Controls { forward: -1.0, ..STILL };

/// The block a body stands inside, if any, judged apart from the walker's own reckoning: its footprint within the
/// body's radius, its top over a step above the feet, its underside below the crown.
fn inside(blocks: &[Block], body: &Body) -> Option<Block> {
    blocks.iter().copied().find(|block| {
        block.top > body.z + STEP
            && block.bottom < body.z + height(body.crouched)
            && body.x > block.min_x - RADIUS
            && body.x < block.max_x + RADIUS
            && body.y > block.min_y - RADIUS
            && body.y < block.max_y + RADIUS
    })
}

/// Every tick of `ticks` from `start` under `held`, each on its feet or in the air checked clear of the blocks.
fn clear(start: Body, held: Controls, blocks: &[Block], ticks: u32) -> Vec<Body> {
    let bodies = bodies(start, held, ticks, blocks);
    for (tick, body) in bodies.iter().enumerate() {
        let free = matches!(body.mode, Mode::Ground | Mode::Air);
        assert_eq!(inside(blocks, body).filter(|_| free), None, "tick {tick} ends inside a block: {body:?}");
    }
    bodies
}

fn last(bodies: &[Body]) -> Body {
    bodies.last().copied().unwrap_or(HERE)
}

/// Points round a block, on its top and on the ground beside it, near each edge and corner.
fn round(block: &Block) -> Vec<(f64, f64, f64)> {
    let across = |low: f64, high: f64| {
        let middle = f64::midpoint(low, high);
        [low - RADIUS - 0.25, low - RADIUS - 0.01, low + 0.05, middle, high - 0.05, high + RADIUS + 0.01]
    };
    let (xs, ys) = (across(block.min_x, block.max_x), across(block.min_y, block.max_y));
    xs.iter().flat_map(|&x| ys.iter().map(move |&y| (x, y, block.top))).collect()
}

#[test]
fn off_every_edge_and_corner_of_the_course_the_body_never_ends_inside_a_block() {
    let course = &COURSE[..9];
    let yaws: Vec<f64> = (0..8).map(|eighth| f64::from(eighth) * FRAC_PI_4).chain([1.147, -1.147]).collect();
    let goings = [
        FORWARD,
        Controls { run: true, ..FORWARD },
        Controls { crouch: true, ..FORWARD },
        Controls { forward: 0.3, ..FORWARD },
        Controls { run: true, ..LEAP },
    ];
    let mut found = Vec::new();
    for (x, y, top) in course.iter().flat_map(round) {
        let start = Body { z: ground_at(course, x, y, top), ..standing(x, y, 0.0, 0.0) };
        if inside(course, &start).is_some() {
            continue;
        }
        for &yaw in &yaws {
            for going in goings {
                let mut body = Body { facing: yaw, ..start };
                for tick in 0..60 {
                    let held = Controls { yaw, jump: going.jump && tick == 0, ..going };
                    body = step(&body, &held, course);
                    let free = matches!(body.mode, Mode::Ground | Mode::Air);
                    if let Some(block) = inside(course, &body).filter(|_| free) {
                        found
                            .push(format!("from ({x}, {y}) at {yaw:.3}, {going:?}: tick {tick} {body:?} in {block:?}"));
                        break;
                    }
                }
            }
        }
    }
    assert!(
        found.is_empty(),
        "{} runs end inside a block, the first: {:#?}",
        found.len(),
        &found[..found.len().min(4)]
    );
}

#[test]
fn a_body_set_down_overlapping_a_block_is_pushed_out_the_shortest_way_and_walks_on() {
    let stair = block(16.0, -2.0, 18.0, -1.0, 0.8);
    let set_down = standing(18.04, -0.87, 0.0, 0.0);
    assert!(inside(&[stair], &set_down).is_some());
    let pushed = step(&set_down, &STILL, &[stair]);
    assert_eq!((pushed.x, pushed.y), (18.04, stair.max_y + RADIUS), "pushed straight south, its nearest way out");
    // North is the stair's face; every other way is open.
    for yaw in [FRAC_PI_2, PI, -FRAC_PI_2] {
        let walked = clear(set_down, Controls { yaw, ..FORWARD }, &[stair], 20);
        assert_ne!((walked[19].x, walked[19].y), (walked[0].x, walked[0].y), "facing {yaw} it sticks");
    }
}

#[test]
fn edging_slowly_off_a_ledge_almost_along_it_the_body_is_pushed_clear_as_it_falls_and_walks_away() {
    let platform = block(15.0, -8.0, 21.0, -3.0, 1.6);
    let start = standing(20.95, -6.0, 1.6, 0.0);
    // Sideways, a little east of north, too slowly to be clear of the ledge before the feet sink past its top.
    let creeping = Controls { sideways: 0.3, yaw: 0.15 - FRAC_PI_2, ..STILL };
    let landed = last(&clear(start, creeping, &[platform], 90));
    assert_eq!((landed.mode, landed.z), (Mode::Ground, 0.0));
    let east = clear(landed, Controls { yaw: FRAC_PI_2, ..FORWARD }, &[platform], 30);
    assert!(last(&east).x > landed.x + 2.0, "it walks away east from {landed:?} only to {:?}", last(&east));
}

#[test]
fn stepping_down_off_a_stair_beside_a_taller_ones_corner_the_body_is_held_clear_of_it_and_walks_on() {
    let low = block(0.0, -1.0, 2.0, 0.0, 0.4);
    let tall = block(2.0, -2.5, 4.0, -1.0, 0.8);
    let (x, y, yaw) = (1.6, -0.4, 1.147);
    for run in [true, false] {
        let bodies = clear(standing(x, y, 0.4, yaw), Controls { yaw, run, ..FORWARD }, &[low, tall], 60);
        let stopped = bodies.windows(2).position(|pair| (pair[0].x, pair[0].y) == (pair[1].x, pair[1].y));
        assert_eq!(stopped, None, "it sticks: {:?}", last(&bodies));
    }
}

#[test]
fn blocks_laid_side_by_side_hold_every_point_of_their_tops_their_seams_and_outer_edges_too() {
    // Far from the origin, where a sum lands on a seam exactly; and a step between two heights, where the higher holds
    // the seam.
    let (east, south) = (23817.0, -4120.0);
    let tiles = [
        Block { min_x: east, min_y: south, max_x: east + 0.5, max_y: south + 0.5, top: 2.2, bottom: 0.0 },
        Block { min_x: east + 0.5, min_y: south, max_x: east + 1.0, max_y: south + 0.5, top: 2.2, bottom: 0.0 },
        Block { min_x: east + 1.0, min_y: south, max_x: east + 1.5, max_y: south + 0.5, top: 2.4, bottom: 0.0 },
    ];
    for x in [east, east + 0.5, east + 0.25, east + 1.0, east + 1.5] {
        for y in [south, south + 0.25, south + 0.5] {
            let ground = ground_at(&tiles, x, y, f64::INFINITY);
            assert!(ground >= 2.2, "the tiles hold ({x}, {y}), not the ground under them: {ground}");
        }
    }
    assert_eq!(ground_at(&tiles, east + 1.0, south + 0.25, f64::INFINITY), 2.4, "the higher holds a seam");
}

#[test]
fn a_vault_met_slantwise_lands_past_the_wall_not_in_it() {
    let thin = block(-2.0, -1.3, 2.0, -1.0, 1.0);
    let slantwise = Controls { yaw: 0.7, ..FORWARD };
    let near = last(&clear(standing(-0.5, 0.0, 0.0, 0.0), slantwise, &[thin], 30));
    let over = clear(near, Controls { jump: true, ..slantwise }, &[thin], 40);
    assert!(over.iter().any(|body| body.mode == Mode::Vault), "it vaults the wall");
    let landed = over.iter().find(|body| body.mode == Mode::Ground && body.y < thin.min_y);
    let landed = landed.copied().unwrap_or(HERE);
    assert!(landed.y < thin.min_y - RADIUS, "it lands clear of the wall, not at y {}", landed.y);
}

#[test]
fn a_vault_never_carries_a_body_through_a_thin_tall_wall_flush_behind_the_low_block() {
    let low = block(0.0, -3.0, 0.8, 3.0, 1.0);
    let wall = block(0.8, -3.0, 0.95, 3.0, 3.0);
    let near_side = wall.min_x - RADIUS;
    for (tick, body) in
        bodies(standing(-0.4, 0.0, 0.0, 0.0), Controls { yaw: FRAC_PI_2, ..LEAP }, 60, &[low, wall]).iter().enumerate()
    {
        assert!(body.x <= near_side + 1e-9, "tick {tick} carries it to x {} past the wall at {near_side}", body.x);
    }
}

/// A slab across x -2..2 and the given run of y, from `bottom` to `top`.
fn slab(min_y: f64, max_y: f64, bottom: f64, top: f64) -> Block {
    Block { min_x: -2.0, min_y, max_x: 2.0, max_y, top, bottom }
}

#[test]
fn a_body_walks_under_a_slab_whose_underside_is_over_its_head() {
    let bridge = slab(-4.0, -1.0, HEIGHT + 0.4, HEIGHT + 0.7);
    let walked = clear(HERE, FORWARD, &[bridge], 90);
    assert!(last(&walked).y < -5.0, "it walked through to {:?}", last(&walked));
    assert!(walked.iter().all(|body| body.z == 0.0 && body.mode == Mode::Ground));
}

#[test]
fn a_slab_at_chest_height_stops_the_body_like_a_wall() {
    let rail = slab(-4.0, -1.0, 1.2, 1.5);
    let stopped = last(&clear(HERE, FORWARD, &[rail], 90));
    assert!(stopped.y > -1.0 && stopped.y < -1.0 + RADIUS + 0.1, "{stopped:?}");
}

#[test]
fn a_jump_under_a_low_ceiling_stops_at_it_and_falls_back() {
    let ceiling = slab(-4.0, 4.0, 2.0, 2.3);
    let first = step(&HERE, &Controls { jump: true, ..STILL }, &[ceiling]);
    let after = clear(first, STILL, &[ceiling], 60);
    let highest = after.iter().fold(0.0_f64, |high, body| libm::fmax(high, body.z));
    assert_eq!(highest, ceiling.bottom - HEIGHT, "the head meets the ceiling");
    let met = after.iter().position(|body| body.z == highest).unwrap_or(0);
    assert!(after[met].vz <= 0.0, "its upward speed ended: {:?}", after[met]);
    assert_eq!((last(&after).z, last(&after).mode), (0.0, Mode::Ground));
}

#[test]
fn a_body_on_an_upper_floor_walks_off_its_edge_and_falls_to_the_ground_below() {
    let floor = slab(-2.0, 2.0, 3.0, 3.3);
    let walked = clear(standing(0.0, 0.0, 3.3, 0.0), FORWARD, &[floor], 150);
    assert!(walked.iter().take(10).all(|body| body.z == 3.3 && body.mode == Mode::Ground));
    assert!(walked.iter().any(|body| body.mode == Mode::Air));
    assert_eq!(last(&walked).z, 0.0);
    assert!(last(&walked).y < -2.0);
}

#[test]
fn stairs_lead_up_to_a_floor_at_three_metres_and_down_again() {
    // Fourteen 0.2 m stairs from the ground, each 0.3 m deep going north, then the floor at 3 m beyond them.
    let mut course: Vec<Block> = (1..15_u32)
        .map(|stair| {
            let near = -0.3 * f64::from(stair);
            block(-1.0, near - 0.3, 1.0, near, 0.2 * f64::from(stair))
        })
        .collect();
    course.push(slab(-12.0, -4.5, 2.7, 3.0));
    let up = last(&clear(HERE, FORWARD, &course, 150));
    assert_eq!(up.z, 3.0, "{up:?}");
    assert!(up.y < -4.5);
    let down = last(&clear(up, SOUTH, &course, 200));
    assert_eq!(down.z, 0.0, "{down:?}");
    assert!(down.y > 0.0);
}

#[test]
fn a_lip_with_a_lintel_just_over_it_is_not_gone_over() {
    let sill = slab(-3.0, -2.0, 0.0, 1.0);
    let lintel = slab(-3.0, -2.0, 1.4, 3.0);
    let leapt = clear(HERE, LEAP, &[sill, lintel], 120);
    assert!(leapt.iter().all(|body| body.y > -2.0), "it never went into the slot: {:?}", last(&leapt));
}

#[test]
fn a_vault_never_lands_under_a_slab_too_low_to_stand() {
    let wall = block(-2.0, -2.0, 2.0, -1.7, 1.0);
    let low = slab(-6.0, -2.6, 1.2, 1.6);
    let leapt = clear(HERE, Controls { run: true, ..LEAP }, &[wall, low], 120);
    assert!(leapt.iter().all(|body| body.mode != Mode::Vault), "it vaulted into the slot: {:?}", last(&leapt));
}

#[test]
fn a_ceiling_never_holds_a_falling_body_up() {
    let high = slab(-4.0, 4.0, 2.5, 2.8);
    assert_eq!(under_ceiling(&[high], 0.0, 0.0, 1.0, 0.9, HEIGHT), 0.9);
    assert_eq!(under_ceiling(&[high], 0.0, 0.0, 0.0, 1.0, HEIGHT), high.bottom - HEIGHT);
}

#[test]
fn in_a_walled_room_under_a_ceiling_no_jump_or_walk_onto_a_table_too_high_to_stand_on_carries_the_body_out() {
    // A room 6 m across, walled to 3 m, its ceiling at 2.6 m spread over the walls too, and a table 0.9 m high in it:
    // a body standing on the table would have its head in the ceiling.
    let wall = |min_x, min_y, max_x, max_y| Block { min_x, min_y, max_x, max_y, top: 3.0, bottom: -1.0 };
    let blocks = [
        wall(-3.2, -3.2, 3.2, -3.0),
        wall(-3.2, 3.0, 3.2, 3.2),
        wall(-3.2, -3.0, -3.0, 3.0),
        wall(3.0, -3.0, 3.2, 3.0),
        Block { min_x: -3.2, min_y: -3.2, max_x: 3.2, max_y: 3.2, top: 3.6, bottom: 2.6 },
        block(-0.6, -1.6, 0.6, -1.0, 0.9),
    ];
    let within = |body: &Body| body.x.abs() < 3.0 && body.y.abs() < 3.0;
    for start in [[0.0, 0.0], [-1.0, 0.0], [1.0, 0.5], [0.0, -2.4]] {
        for turn in 0..8 {
            for run_on in [false, true] {
                let yaw = f64::from(turn) * FRAC_PI_4;
                let mut body = standing(start[0], start[1], 0.0, 0.0);
                for tick in 0..240 {
                    let controls = Controls { yaw, run: run_on, jump: tick % 30 == 5, ..FORWARD };
                    body = step(&body, &controls, &blocks);
                    assert!(within(&body), "from {start:?} at yaw {yaw:.2}, tick {tick}: out at {body:?}");
                    assert!(body.z + HEIGHT <= 2.6 + 1e-9, "its head in the ceiling: {body:?}");
                }
            }
        }
    }
}

#[test]
fn under_a_stair_no_mantle_lifts_the_body_through_the_tread_over_its_head() {
    // Under a stair's high end: over the body a tread with its underside at 2.1 m, and just north a lower one, its top
    // 1.8 m up, in reach. Its top has room to stand, but the way up to it runs through the tread overhead.
    let over = Block { min_x: -2.0, min_y: -0.4, max_x: 2.0, max_y: 0.6, top: 2.15, bottom: 2.1 };
    let tread = Block { min_x: -2.0, min_y: -1.0, max_x: 2.0, max_y: -0.4, top: 1.8, bottom: 1.75 };
    for controls in [FORWARD, LEAP, Controls { run: true, ..LEAP }] {
        let walked = bodies(HERE, controls, 120, &[tread, over]);
        assert!(walked.iter().all(|body| body.z < 0.6), "it rose through the tread: {:?}", last(&walked));
        let clear_of = |body: &Body| body.z + HEIGHT <= over.bottom + 1e-9 || body.y < over.min_y - RADIUS;
        assert!(walked.iter().all(clear_of), "its head in the tread: {:?}", last(&walked));
    }
}
