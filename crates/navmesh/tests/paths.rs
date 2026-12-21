//! Paths over small courses on a 20 m field: around blocks and up steps, onto a top no step reaches only by a link
//! the movement rules cross, kept a body's radius from every wall, pulled taut, and steered by obstacles.

mod common;
mod measures;

use common::{AGENT, Rules};
use measures::{along, closest, ends_at, path};
use navmesh::{Block, Bounds, Collider, NavMesh, Ramp, Rise, Walker, Way};

fn block(min_x: f64, min_y: f64, max_x: f64, max_y: f64, top: f64) -> Block {
    Block { min_x, min_y, max_x, max_y, top, bottom: 0.0 }
}

/// A 20 x 20 m field of open ground around the origin.
const FIELD: Bounds = Bounds { min_x: -10.0, min_y: -10.0, max_x: 10.0, max_y: 10.0 };

fn bake(blocks: &[Block]) -> NavMesh {
    NavMesh::bake(blocks, FIELD, &AGENT, &Rules)
}

/// The tallest top under a point, edges included, else the open ground.
fn top_at(blocks: &[Block], x: f64, y: f64) -> f64 {
    blocks
        .iter()
        .filter(|block| x >= block.min_x && x <= block.max_x && y >= block.min_y && y <= block.max_y)
        .fold(0.0, |top, block| libm::fmax(top, block.top))
}

fn length(route: &[[f64; 3]]) -> f64 {
    route
        .windows(2)
        .map(|pair| {
            let (dx, dy) = (pair[1][0] - pair[0][0], pair[1][1] - pair[0][1]);
            (dx * dx + dy * dy).sqrt()
        })
        .sum()
}

#[test]
fn open_ground_is_one_straight_leg() {
    let navmesh = bake(&[]);
    let route = path(&navmesh, [-6.0, 0.0, 0.0], [6.0, 3.0, 0.0]);
    assert_eq!(route.len(), 2, "start and goal only: {route:?}");
    ends_at(&route, [6.0, 3.0, 0.0]);
}

#[test]
fn a_path_bends_around_a_wall_and_never_through_it() {
    let wall = block(-1.0, -4.0, 1.0, 4.0, 3.0);
    let route = path(&bake(&[wall]), [-5.0, 0.0, 0.0], [5.0, 0.0, 0.0]);
    assert!(closest(&route, &wall) >= AGENT.radius, "it keeps a body's radius off the wall: {route:?}");
    // The shortest way round: to the eroded edge's chamfered corners half a metre off the wall's end, and back.
    let shortest = 2.0 * (3.5_f64 * 3.5 + 4.0 * 4.0).sqrt() + 2.0 * 0.5_f64.sqrt() + 2.0;
    assert!(length(&route) <= shortest * 1.05, "near taut round the wall's end: {route:?}");
    ends_at(&route, [5.0, 0.0, 0.0]);
}

#[test]
fn a_pillar_in_the_open_is_a_hole_the_path_goes_round() {
    let pillar = block(-0.5, -0.5, 0.5, 0.5, 3.0);
    let route = path(&bake(&[pillar]), [-5.0, 0.0, 0.0], [5.0, 0.0, 0.0]);
    assert!(route.len() >= 3, "it bends: {route:?}");
    assert!(closest(&route, &pillar) >= AGENT.radius, "no leg crosses the pillar: {route:?}");
}

#[test]
fn a_gap_narrower_than_a_body_is_not_walked_and_a_wide_one_is() {
    let narrow = [block(-10.0, -0.5, -0.3, 0.5, 3.0), block(0.3, -0.5, 6.0, 0.5, 3.0)];
    let route = path(&bake(&narrow), [0.0, -4.0, 0.0], [0.0, 4.0, 0.0]);
    assert!(route.iter().any(|point| point[0] > 6.0), "round the wall's end, not through 0.6 m: {route:?}");
    for wall in &narrow {
        assert!(closest(&route, wall) >= AGENT.radius, "a radius off each wall: {route:?}");
    }
    let wide = [block(-10.0, -0.5, -1.0, 0.5, 3.0), block(1.0, -0.5, 6.0, 0.5, 3.0)];
    let route = path(&bake(&wide), [0.0, -4.0, 0.0], [0.0, 4.0, 0.0]);
    assert!(route.iter().all(|point| point[0] == 0.0), "straight through 2 m: {route:?}");
}

#[test]
fn steps_of_a_step_height_lead_up_to_a_platform() {
    let stairs = [block(2.0, -2.0, 3.0, 2.0, 0.5), block(3.0, -2.0, 4.0, 2.0, 1.0), block(4.0, -2.0, 8.0, 2.0, 1.5)];
    let goal = [6.0, 0.0, 1.5];
    let route = path(&bake(&stairs), [-5.0, 0.0, 0.0], goal);
    ends_at(&route, goal);
    let tops: Vec<f64> = along(&route).into_iter().map(|(x, y)| top_at(&stairs, x, y)).collect();
    assert!(tops.windows(2).all(|pair| (pair[1] - pair[0]).abs() <= 0.5 + 1e-9), "up a step at a time: {route:?}");
}

/// Whether a path goes up or down more than a step between two waypoints: across a link.
fn crosses_a_link(route: &[[f64; 3]]) -> bool {
    route.windows(2).any(|pair| (pair[1][2] - pair[0][2]).abs() > 0.5)
}

#[test]
fn a_block_one_step_high_is_walked_onto_and_one_higher_is_climbed() {
    let low = bake(&[block(2.0, -2.0, 6.0, 2.0, 0.5)]);
    let goal = [4.0, 0.0, 0.5];
    let route = path(&low, [-5.0, 0.0, 0.0], goal);
    ends_at(&route, goal);
    assert!(!crosses_a_link(&route) && low.links().next().is_none(), "a step is walked: {route:?}");
    let tall = bake(&[block(2.0, -2.0, 6.0, 2.0, 0.75)]);
    let goal = [4.0, 0.0, 0.75];
    let route = path(&tall, [-5.0, 0.0, 0.0], goal);
    ends_at(&route, goal);
    assert!(crosses_a_link(&route), "it goes up a link: {route:?}");
    assert!(tall.links().any(|link| link.jump && link.to[2] == 0.75), "jumped onto, as a mantle");
}

#[test]
fn a_platform_with_no_step_up_is_climbed_onto_and_dropped_off() {
    let island = block(2.0, -2.0, 6.0, 2.0, 2.0);
    let navmesh = bake(&[island]);
    let (ground, top) = ([-5.0, 0.0, 0.0], [4.0, 0.0, 2.0]);
    let up = path(&navmesh, ground, top);
    ends_at(&up, top);
    assert!(crosses_a_link(&up), "up its side: {up:?}");
    let down = path(&navmesh, top, [9.0, 0.0, 0.0]);
    assert!(crosses_a_link(&down), "off its edge: {down:?}");
    let reach = navmesh.reachable_from(ground).expect("the ground is on the mesh");
    assert!(reach.contains([8.0, 6.0, 0.0]), "the ground all round is reached");
    assert!(reach.contains(top), "and the platform's top");
    assert!(!reach.contains([8.0, 6.0, 2.0]), "but not a point 2 m over the ground");
    let beside = navmesh.nearest_point([6.2, 0.0, 0.0]).expect("the ground beside it is near");
    assert!(beside[0] - 6.0 >= AGENT.radius && beside[0] - 6.2 <= 0.5, "the mesh's edge beside it: {beside:?}");
    assert!(beside[2].abs() < 1e-9, "on the ground: {beside:?}");
    let route = path(&navmesh, ground, beside);
    ends_at(&route, beside);
    assert_eq!(navmesh.nearest_point([-5.0, 3.0, 0.0]), Some([-5.0, 3.0, 0.0]), "a point on the mesh is its own");
}

#[test]
fn a_path_s_length_counts_each_link_at_its_cost() {
    let navmesh = bake(&[block(2.0, -2.0, 6.0, 2.0, 2.0)]);
    let (ground, top) = ([-5.0, 0.0, 0.0], [4.0, 0.0, 2.0]);
    let route = path(&navmesh, ground, top);
    let up = navmesh.links().find(|link| route.iter().any(|point| (point[0] - link.to[0]).abs() < 1e-9)).unwrap();
    let measured = navmesh.path_length(ground, top).unwrap();
    let leg = libm::hypot(up.to[0] - up.from[0], up.to[1] - up.from[1]);
    assert!((measured - (length(&route) - leg + up.cost)).abs() < 1e-9, "{measured} for {route:?}");
    let level = [8.0, 6.0, 0.0];
    assert_eq!(navmesh.path_length(ground, level), Some(length(&path(&navmesh, ground, level))), "no link, no cost");
}

#[test]
fn a_walk_alone_reaches_ground_up_steps_but_never_a_top_only_a_link_reaches() {
    let platform = block(2.0, -2.0, 6.0, 2.0, 2.0);
    let stepped = [block(-8.0, -8.0, -6.0, -6.0, 0.25), block(-8.0, -6.0, -6.0, -4.0, 0.5)];
    let navmesh = bake(&[&[platform][..], &stepped].concat());
    let (ground, top, level) = ([-5.0, 0.0, 0.0], [4.0, 0.0, 2.0], [8.0, 6.0, 0.0]);
    assert!(navmesh.path_length(ground, top).is_some(), "a link climbs the platform");
    assert_eq!(navmesh.walk_length(ground, top), None, "but no walk does");
    assert_eq!(navmesh.walk_length(ground, level), navmesh.path_length(ground, level), "open ground walks alike");
    assert!(navmesh.walk_length(ground, [-7.0, -5.0, 0.5]).is_some(), "steps of a step's height are walked");
}

#[test]
fn a_walk_never_goes_up_a_side_a_hair_over_a_step_however_its_voxels_fall() {
    // On a dais 0.1 m high, a top 0.51 m over it is two voxels up, as a step's top is: only its true height shows a
    // body cannot walk up onto it. A top a step over the dais is walked onto as before.
    let dais = block(-9.0, -9.0, 9.0, 9.0, 0.1);
    let (on_dais, top) = ([-5.0, 0.0, 0.1], [4.0, 0.0, 0.61]);
    let navmesh = bake(&[dais, block(2.0, -2.0, 6.0, 2.0, 0.61)]);
    assert_eq!(navmesh.walk_length(on_dais, top), None, "a hair over a step is never walked");
    let navmesh = bake(&[dais, block(2.0, -2.0, 6.0, 2.0, 0.6)]);
    assert!(navmesh.walk_length(on_dais, [4.0, 0.0, 0.6]).is_some(), "a step's height is");
    // A step's height between heights that are no whole steps of the float's, as 1.1 - 0.6 is a hair over 0.5.
    let dais = block(-9.0, -9.0, 9.0, 9.0, 0.6);
    let navmesh = bake(&[dais, block(2.0, -2.0, 6.0, 2.0, 1.1)]);
    assert!(navmesh.walk_length([-5.0, 0.0, 0.6], [4.0, 0.0, 1.1]).is_some(), "a step's height off the floor's");
}

#[test]
fn every_link_starts_square_to_a_side_and_costs_the_walk_of_its_crossing_time() {
    let navmesh = bake(&[block(2.0, -2.0, 6.0, 2.0, 2.0)]);
    let links: Vec<_> = navmesh.links().collect();
    assert!(!links.is_empty());
    for link in links {
        let ahead = link.ahead_of(link.from);
        let way = libm::atan2(ahead[0] - link.from[0], -(ahead[1] - link.from[1]));
        assert_eq!(way.to_bits(), link.bearing.to_bits(), "square along its bearing: {link:?}");
        let ticks = link.cost / (AGENT.walk_pace * Rules.tick_seconds());
        assert!(ticks >= 1.0 && (ticks - ticks.round()).abs() < 1e-6, "a walk of whole ticks: {link:?}");
        assert!(link.from[2] == 0.0 || link.from[2] == 2.0, "from the ground or the top: {link:?}");
    }
}

#[test]
fn a_gentle_ramp_walks_up_and_a_steep_one_does_not() {
    let ramp = |length: f64| {
        let ramp =
            Ramp { min_x: 4.0 - length, min_y: -2.0, max_x: 4.0, max_y: 2.0, rises: Rise::East, low: 0.0, high: 1.5 };
        [Collider::Ramp(ramp), Collider::Block(block(4.0, -2.0, 8.0, 2.0, 1.5))]
    };
    let goal = [6.0, 0.0, 1.5];
    let gentle = NavMesh::bake_colliders(&ramp(4.0), FIELD, &AGENT, &Rules);
    let route = path(&gentle, [-5.0, 0.0, 0.0], goal);
    ends_at(&route, goal);
    assert!(route.iter().all(|point| point[2] >= 0.0 && point[2] <= 1.5), "on the ramp's plane: {route:?}");
    // The steep ramp is not walked up; the block it leans on is climbed from its other sides.
    let steep = NavMesh::bake_colliders(&ramp(1.0), FIELD, &AGENT, &Rules);
    let reach = steep.reachable_from([-5.0, 0.0, 0.0]).expect("the ground is on the mesh");
    assert!(!reach.contains([3.5, 0.0, 0.75]), "no floor on the steep ramp");
    assert!(crosses_a_link(&path(&steep, [-5.0, 0.0, 0.0], goal)), "the block is climbed instead");
}

#[test]
fn a_ramp_stands_on_the_ground_beneath_it_and_nothing_walks_under_it() {
    // Its lower end 2 m up: were it solid only from there, a body would fit under it.
    let ramp = Ramp { min_x: -1.0, min_y: -4.0, max_x: 1.0, max_y: 4.0, rises: Rise::East, low: 2.0, high: 2.5 };
    let navmesh = NavMesh::bake_colliders(&[Collider::Ramp(ramp)], FIELD, &AGENT, &Rules);
    let route = path(&navmesh, [-5.0, 0.0, 0.0], [5.0, 0.0, 0.0]);
    assert!(closest(&route, &block(-1.0, -4.0, 1.0, 4.0, 2.5)) >= AGENT.radius, "round it, not under it: {route:?}");
    let reach = navmesh.reachable_from([-5.0, 0.0, 0.0]).expect("the ground is on the mesh");
    assert!(!reach.contains([0.0, 0.0, 0.0]), "no floor under it");
}

#[test]
fn an_end_off_the_mesh_has_no_path() {
    let navmesh = bake(&[]);
    assert_eq!(navmesh.find_path([0.0, 0.0, 0.0], [30.0, 0.0, 0.0]), None);
    assert!(navmesh.reachable_from([30.0, 0.0, 0.0]).is_none());
    let empty = NavMesh::bake(&[], Bounds { min_x: 0.0, min_y: 0.0, max_x: 0.5, max_y: 0.5 }, &AGENT, &Rules);
    assert_eq!(empty.find_path([0.25, 0.25, 0.0], [0.3, 0.3, 0.0]), None, "too small to stand on");
}

/// A wall across the field with a 2 m gap at each end of its middle stretch.
fn two_gaps() -> NavMesh {
    bake(&[block(-10.0, -0.5, -6.0, 0.5, 3.0), block(-4.0, -0.5, 4.0, 0.5, 3.0), block(6.0, -0.5, 10.0, 0.5, 3.0)])
}

fn through_west_gap(route: &[[f64; 3]]) -> bool {
    along(route).iter().any(|&(x, y)| y.abs() < 0.5 && x < -4.0)
}

#[test]
fn an_obstacle_turns_a_path_and_its_own_foe_walks_through_it() {
    let mut navmesh = two_gaps();
    let (from, to) = ([-5.0, -5.0, 0.0], [-5.0, 5.0, 0.0]);
    assert!(through_west_gap(&path(&navmesh, from, to)), "the near gap");
    assert_eq!(navmesh.epoch(), 0);
    navmesh.add_obstacle(7, -5.0, 0.0, 1.0);
    assert_eq!(navmesh.epoch(), 1);
    let turned = path(&navmesh, from, to);
    assert!(!through_west_gap(&turned), "the far gap: {turned:?}");
    assert!(along(&turned).iter().any(|&(x, y)| y.abs() < 0.5 && x > 4.0), "the far gap: {turned:?}");
    let own = navmesh.find_path_ignoring(from, to, 7).expect("a path through its own body");
    assert!(through_west_gap(&own), "the near gap: {own:?}");
    navmesh.remove_obstacle(7);
    assert_eq!(navmesh.epoch(), 2);
    assert!(through_west_gap(&path(&navmesh, from, to)), "the near gap again");
    navmesh.remove_obstacle(7);
    assert_eq!(navmesh.epoch(), 2, "removing what is not there changes nothing");
}

#[test]
fn obstacles_steer_a_path_but_never_sever_it() {
    let mut navmesh = two_gaps();
    navmesh.add_obstacle(1, -5.0, 0.0, 1.0);
    navmesh.add_obstacle(2, 5.0, 0.0, 1.0);
    let route = path(&navmesh, [-5.0, -5.0, 0.0], [-5.0, 5.0, 0.0]);
    ends_at(&route, [-5.0, 5.0, 0.0]);
}

#[test]
fn a_foe_standing_in_an_obstacle_walks_out_of_it() {
    let mut navmesh = two_gaps();
    navmesh.add_obstacle(3, -5.0, -5.0, 1.5);
    navmesh.add_obstacle(4, 5.0, 0.0, 1.0);
    let route = path(&navmesh, [-5.0, -5.0, 0.0], [-5.0, 5.0, 0.0]);
    assert!(through_west_gap(&route), "straight out by the near gap: {route:?}");
}

#[test]
fn a_kept_way_holds_its_gap_until_the_goal_moves_a_metre_or_an_obstacle_changes() {
    let mut navmesh = two_gaps();
    let from = [0.0, -5.0, 0.0];
    let kept = |navmesh: &NavMesh, way: &mut Way, x: f64| navmesh.find_path_kept(way, from, [x, 5.0, 0.0]).unwrap();
    let mut way = Way::default();
    let first = kept(&navmesh, &mut way, -0.5);
    assert_eq!(Some(first.clone()), navmesh.find_path(from, [-0.5, 5.0, 0.0]), "a new way is a fresh search");
    assert!(through_west_gap(&first), "the west gap, for a goal west of the middle");
    assert!(!through_west_gap(&path(&navmesh, from, [0.4, 5.0, 0.0])), "a fresh search goes east for one east of it");
    let held = kept(&navmesh, &mut way, 0.4);
    assert!(through_west_gap(&held), "the way holds while its goal moves under a metre: {held:?}");
    ends_at(&held, [0.4, 5.0, 0.0]);
    assert!(!through_west_gap(&kept(&navmesh, &mut way, 0.6)), "searched afresh once it moves further");
    let mut way = Way::default();
    assert!(through_west_gap(&kept(&navmesh, &mut way, -0.5)));
    navmesh.add_obstacle(1, -5.0, 0.0, 1.0);
    assert!(!through_west_gap(&kept(&navmesh, &mut way, -0.5)), "an obstacle laid in the gap: searched afresh");
}

#[test]
fn the_same_course_bakes_and_paths_the_same_twice() {
    let course = [block(-1.0, -4.0, 1.0, 4.0, 3.0), block(2.0, -2.0, 3.0, 2.0, 0.5), block(3.0, -2.0, 6.0, 2.0, 1.0)];
    let (first, second) = (bake(&course), bake(&course));
    assert_eq!(first, second);
    let ends = ([-5.0, 0.0, 0.0], [5.0, 0.0, 1.0]);
    assert_eq!(first.find_path(ends.0, ends.1), second.find_path(ends.0, ends.1));
}

#[test]
fn a_bridge_over_a_bodys_head_is_walked_under_and_a_wall_from_the_ground_is_not() {
    let bridge = Block { bottom: AGENT.height, ..block(-1.0, -10.0, 1.0, 10.0, AGENT.height + 0.3) };
    let route = path(&bake(&[bridge]), [-5.0, 0.0, 0.0], [5.0, 0.0, 0.0]);
    assert_eq!(route.len(), 2, "straight under it: {route:?}");
    // A body's head meets a lower one, so the way across is over it: up onto its deck and off the far side.
    let low = Block { bottom: AGENT.height - 0.1, ..bridge };
    let over = path(&bake(&[low]), [-5.0, 0.0, 0.0], [5.0, 0.0, 0.0]);
    assert!(over.iter().any(|point| point[2] == low.top), "a body's head meets it: {over:?}");
}

/// Two upper floors 3 m up either side of a way running north and south, a bridge between them over the way, and
/// stairs of eight steps up onto the western floor from the south.
fn decks() -> Vec<Block> {
    let deck = |min_x: f64, max_x: f64| Block { bottom: 2.5, ..block(min_x, -3.0, max_x, 3.0, 3.0) };
    let mut blocks = vec![deck(-8.0, -1.0), deck(1.0, 8.0), Block { bottom: 2.5, ..block(-1.0, -1.0, 1.0, 1.0, 3.0) }];
    blocks.extend((0..8).map(|step| {
        let north = -3.0 - 0.5 * f64::from(step);
        block(-6.0, north - 0.5, -3.0, north, 3.0 - 0.375 * f64::from(step))
    }));
    blocks
}

#[test]
fn a_path_climbs_stairs_onto_an_upper_floor_and_crosses_a_bridge_over_a_way() {
    let navmesh = bake(&decks());
    let goal = [5.0, 0.0, 3.0];
    let route = path(&navmesh, [-4.5, -9.0, 0.0], goal);
    ends_at(&route, goal);
    assert!(route.iter().any(|point| point[2] > 0.0 && point[2] < 3.0), "up the stairs: {route:?}");
    let across = path(&navmesh, [-5.0, 0.0, 3.0], goal);
    ends_at(&across, goal);
    assert!(across.iter().all(|point| (point[2] - 3.0).abs() < 1e-9), "across on the floors: {across:?}");
}

#[test]
fn a_path_along_the_way_runs_under_the_bridge_and_under_the_floors() {
    let navmesh = bake(&decks());
    let under = path(&navmesh, [0.0, -9.0, 0.0], [0.0, 9.0, 0.0]);
    assert_eq!(under.len(), 2, "straight along the way: {under:?}");
    assert!(under.iter().all(|point| point[2].abs() < 1e-9), "on the ground: {under:?}");
    let beneath = path(&navmesh, [5.0, -9.0, 0.0], [5.0, 0.0, 0.0]);
    ends_at(&beneath, [5.0, 0.0, 0.0]);
    assert!(beneath.iter().all(|point| point[2].abs() < 1e-9), "under the eastern floor: {beneath:?}");
}

#[test]
fn a_path_that_runs_under_the_bridge_and_climbs_onto_it_ends_on_its_deck() {
    let goal = [0.0, 0.0, 3.0];
    let route = path(&bake(&decks()), [0.0, 9.0, 0.0], goal);
    ends_at(&route, goal);
}

#[test]
fn a_slab_thinner_than_a_voxel_at_a_body_s_chest_is_no_way_under() {
    // The way across is over it, onto its top.
    let slab = Block { bottom: 1.05, ..block(-1.0, -10.0, 1.0, 10.0, 1.2) };
    let over = path(&bake(&[slab]), [-5.0, 0.0, 0.0], [5.0, 0.0, 0.0]);
    assert!(over.iter().any(|point| point[2] == slab.top), "a body's chest meets it: {over:?}");
}

#[test]
fn a_goal_by_a_wall_under_an_upper_floor_is_found_on_its_own_floor_not_the_one_over_it() {
    // A floor 3 m up over the ground west of a wall it rests on: the ground's mesh keeps a body's radius off the wall,
    // the floor over it holds a point in that margin.
    let wall = block(0.0, -10.0, 0.5, 10.0, 2.5);
    let floor = Block { bottom: 2.5, ..block(-6.0, -4.0, 2.0, 4.0, 3.0) };
    let goal = [-0.2, 0.0, 0.0];
    let route = path(&bake(&[wall, floor]), [-8.0, 0.0, 0.0], goal);
    assert!(route.iter().all(|point| point[2].abs() < 1e-9), "along the ground beneath the floor: {route:?}");
    assert!((route.last().expect("a way")[0] - goal[0]).abs() < 0.5, "to the wall: {route:?}");
}

#[test]
fn a_goal_by_a_wall_off_every_poly_beside_a_decks_rim_over_it_is_set_on_its_own_floor() {
    // A deck 3 m up runs to a tall wall over a floor that runs to it too: by the wall both keep a body's radius off it,
    // so a point there is on no poly, as near the deck's rim above as the floor's beneath.
    let wall = block(0.0, -10.0, 0.5, 10.0, 4.0);
    let deck = Block { bottom: 2.5, ..block(-6.0, -4.0, 0.0, 4.0, 3.0) };
    let route = path(&bake(&[wall, deck]), [-8.0, 0.0, 0.0], [-0.2, 0.0, 0.0]);
    assert!(route.iter().all(|point| point[2].abs() < 1e-9), "along the floor beneath the deck: {route:?}");
}

#[test]
fn both_ends_of_a_long_narrow_ramp_are_found_on_it() {
    // 14 m long and 1.4 m wide, 4 m up at its high end: a poly along it is far longer than a body is tall in rise.
    let ramp = Ramp { min_x: -8.0, min_y: -0.7, max_x: 6.0, max_y: 0.7, rises: Rise::East, low: 0.0, high: 4.0 };
    let colliders = [Collider::Ramp(ramp), Collider::Block(block(6.0, -2.0, 9.0, 2.0, 4.0))];
    let navmesh = NavMesh::bake_colliders(&colliders, FIELD, &AGENT, &Rules);
    let along = |x: f64| 4.0 * (x + 8.0) / 14.0;
    for x in [-7.6, 5.6] {
        let goal = [x, 0.0, along(x)];
        let route = path(&navmesh, [-9.5, 0.0, 0.0], goal);
        ends_at(&route, goal);
        let end = route.last().expect("a way");
        assert!((end[2] - along(x)).abs() < 0.3, "on the ramp at {x}: {route:?}");
    }
}

#[test]
fn a_trunk_is_a_solid_gone_round_and_no_way_leads_up_or_off_it() {
    // The platform above, 2 m high and 4 m across, as a tree's trunk: as solid, but never climbed.
    let trunk = block(2.0, -2.0, 6.0, 2.0, 2.0);
    let navmesh = NavMesh::bake_colliders(&[Collider::Trunk(trunk)], FIELD, &AGENT, &Rules);
    assert_eq!(navmesh.links().count(), 0, "no link up or off it");
    let reach = navmesh.reachable_from([-5.0, 0.0, 0.0]).expect("the ground is on the mesh");
    assert!(reach.contains([8.0, 6.0, 0.0]), "the ground all round is reached");
    assert!(!reach.contains([4.0, 0.0, 2.0]), "never its top");
    let round = path(&navmesh, [-5.0, 0.0, 0.0], [9.0, 0.0, 0.0]);
    ends_at(&round, [9.0, 0.0, 0.0]);
    assert!(round.iter().all(|point| point[2].abs() < 1e-9), "round it on the ground: {round:?}");
}
