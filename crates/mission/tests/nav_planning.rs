//! Validate mission stages and select tactical positions from the same directed routes the squad can take.

mod common;

use common::{PLAIN, Rig};
use mission::foes::mesh::{APRON_BOUNDS, Apron, Body, apron_colliders};
use mission::navigation::planning::Endpoint::{Extraction, Objective, Spawn};
use mission::navigation::planning::Issue::{Blocked, NoRoute, NoSpawns, Unplaced};
use mission::navigation::planning::{Order, Probe, Spot, Tactic, check_stage, position, survey, validate};
use mission::navigation::{Agent, Block, Bounds, Collider, Flat, Terrain, TileMap, Travel};
use mission::{Command, Step};

const AGENT: Agent = Agent {
    radius: 0.35,
    height: 1.8,
    climb: 0.5,
    max_slope: 0.7,
    cell_size: 0.25,
    cell_height: 0.25,
    ..mission::foes::mesh::AGENT
};

const FIELD: Bounds = Bounds { min_x: -8., min_y: -8., max_x: 8., max_y: 8. };
const DOOR: Block = Block { min_x: -1., min_y: -0.5, max_x: 1., max_y: 0.5, top: 3., bottom: 0. };
const SOUTH: [f64; 3] = [0., 5., 0.];
const NORTH: [f64; 3] = [0., -5., 0.];

fn bake(agent: Agent, blocks: &[Block]) -> TileMap {
    let mut map = TileMap::new(FIELD, agent, 16).expect("valid bounds");
    let colliders: Vec<_> = blocks.iter().copied().map(Collider::from).collect();
    for index in 0..map.len() {
        assert!(map.rebuild(index, &Flat, &colliders));
    }
    map
}

fn screen() -> [Block; 2] {
    [Block { min_x: -8., max_x: -1., ..DOOR }, Block { min_x: 1., max_x: 8., ..DOOR }]
}

#[test]
fn a_generator_checks_every_spawn_for_each_body_and_the_doors_actual_state() {
    let [west, east] = screen();
    let mut map = bake(AGENT, &[west, east, DOOR]);
    let travel = Travel::default();
    let starts = [SOUTH, [5., 5., 0.], NORTH];
    // The spawn on the exit side is valid even before the door opens.
    let failures = [NoRoute { from: Spawn(0), to: Extraction }, NoRoute { from: Spawn(1), to: Extraction }];
    assert_eq!(check_stage(&map, &travel, &starts, NORTH), failures);
    let dirty = Bounds { min_x: DOOR.min_x, max_x: DOOR.max_x, min_y: DOOR.min_y, max_y: DOOR.max_y };
    for tile in map.affected(dirty) {
        assert!(map.rebuild(tile, &Flat, &[west.into(), east.into()]));
    }
    assert!(check_stage(&map, &travel, &starts, NORTH).is_empty());
    let wide = bake(Agent { radius: 1.2, ..AGENT }, &[west, east]);
    assert_eq!(check_stage(&wide, &travel, &starts, NORTH), failures);
}

#[test]
fn a_one_way_drop_can_reach_the_objective_but_strand_the_squad_before_extraction() {
    let deck = Block { min_x: -3., min_y: -3., max_x: 3., max_y: 3., bottom: 2.5, top: 3. };
    let map = bake(AGENT, &[deck]);
    let top = [0., 2., 3.];
    let below = [0., 2., 0.];
    let mut travel = Travel::default();
    assert!(travel.connect(top, SOUTH, 3.0));
    assert!(validate(&map, &travel, &[top], &[SOUTH, below], NORTH).is_empty());
    assert_eq!(validate(&map, &travel, &[top], &[SOUTH, below], top), [NoRoute { from: Objective(1), to: Extraction }]);
    // Two distinct mission legs share the exact same destination. Check both in their actual direction.
    assert_eq!(
        validate(&map, &travel, &[SOUTH], &[top, below], top),
        [NoRoute { from: Spawn(0), to: Objective(0) }, NoRoute { from: Objective(1), to: Extraction }]
    );
}

#[test]
fn invalid_points_are_not_snapped_or_reported_again_as_unreachable() {
    let map = bake(AGENT, &[]);
    let mut travel = Travel::default();
    // An exclusion narrower than a cell at the exact feet, and another covering only the destination cell centre.
    assert!(travel.zone(Bounds { min_x: -0.01, max_x: 0.01, min_y: 4.9, max_y: 5.1 }, -0.1, 0.1, 0));
    assert!(travel.zone(Bounds { min_x: 0.1, max_x: 0.2, min_y: -4.9, max_y: -4.8 }, -0.1, 0.1, 0));
    let air = [2., 2., 7.];
    let invalid = [f64::NAN, 1., 0.];
    assert_eq!(check_stage(&map, &travel, &[], air), [NoSpawns, Unplaced(Extraction)]);
    assert_eq!(
        validate(&map, &travel, &[invalid, SOUTH], &[air, [9., 3., 0.]], NORTH),
        [Unplaced(Spawn(0)), Blocked(Spawn(1)), Unplaced(Objective(0)), Unplaced(Objective(1)), Blocked(Extraction)]
    );
}

fn order(tactic: Tactic) -> Order {
    Order { origin: SOUTH, threat: [0., 0., 0.], tactic, spacing: 2. }
}

fn spot(point: [f64; 3]) -> Spot {
    Spot { point, cover: 0, lanes: 0 }
}

#[test]
fn a_squad_can_take_each_flank_and_reserve_positions_without_stacking() {
    let map = bake(AGENT, &[]);
    let travel = Travel::default();
    let spots = [spot([0., 3., 0.]), spot([-3., 0., 0.]), spot([3., 0., 0.]), spot([-5.5, 0., 0.])];
    let select = |tactic, reserved: &[[f64; 3]]| position(&map, &travel, order(tactic), reserved, &spots, |_, _| true);
    let left = select(Tactic::FlankLeft, &[]).expect("left flank");
    assert_eq!(left.spot, spots[1]);
    assert_eq!(left.path.first().copied(), map.cell(SOUTH));
    assert_eq!(left.path.last().copied(), map.cell(left.spot.point));
    assert_eq!(select(Tactic::FlankRight, &[]).expect("right flank").spot, spots[2]);
    assert_eq!(select(Tactic::FlankLeft, &[left.spot.point]).expect("second position").spot, spots[3]);
    assert!(select(Tactic::FlankLeft, &[left.spot.point, spots[3].point]).is_none());
    assert_eq!(select(Tactic::FlankLeft, &[[-3., 0., 3.]]).expect("another floor").spot, left.spot);
}

#[test]
fn reachability_and_current_sight_take_priority_over_a_surveyed_lane() {
    let map = bake(AGENT, &[Block { min_x: -8., max_x: 8., ..DOOR }]);
    let mut travel = Travel::default();
    let north = Spot { lanes: u8::MAX, ..spot(NORTH) };
    let south = spot([-4., 2., 0.]);
    let spots = [north, south];
    let select = |travel: &Travel| position(&map, travel, order(Tactic::Fire), &[], &spots, |feet, _| feet == NORTH);
    assert!(select(&travel).is_none());
    assert!(travel.connect(NORTH, SOUTH, 5.));
    assert!(select(&travel).is_none(), "a crossing in the wrong direction cannot enable a shot");
    assert!(travel.connect(SOUTH, NORTH, 5.));
    assert_eq!(select(&travel).expect("can reach north").spot, north);
    assert!(position(&map, &travel, order(Tactic::Fire), &[], &spots, |_, _| false).is_none());
}

#[test]
fn a_safe_position_beats_a_hazardous_one_even_if_the_latter_has_a_covered_lane() {
    let map = bake(AGENT, &[]);
    let mut travel = Travel::default();
    // The shelter to the left of north is bit 7. Turning through north wraps the mask.
    let post = Spot { point: [0., 1., 0.], cover: 1 << 7, lanes: 1 };
    let near = spot([0., 3., 0.]);
    let spots = [near, post];
    let select = |travel: &Travel| position(&map, travel, order(Tactic::Fire), &[], &spots, |_, _| true).expect("post");
    let picked = select(&travel);
    assert_eq!(picked.spot, post);
    assert!(picked.covered && picked.lane);
    assert!(travel.zone(Bounds { min_x: -1., max_x: 1., min_y: 0.5, max_y: 1.5 }, -1., 1., 5));
    assert_eq!(select(&travel).spot, near);
    assert!(travel.zone(FIELD, -1., 1., 0));
    assert!(position(&map, &travel, order(Tactic::Fire), &[], &spots, |_, _| true).is_none());
}

#[test]
fn cover_and_lanes_come_from_the_scene_and_a_hide_order_rechecks_live_sight() {
    let wall = Block { min_x: -8., max_x: 8., ..DOOR };
    let map = bake(AGENT, &[wall]);
    let travel = Travel::default();
    let hide = Order { threat: NORTH, ..order(Tactic::Hide) };
    let area = Bounds { min_x: -0.5, max_x: 0.5, min_y: 1.25, max_y: 2.25 };
    let clear = |from: [f64; 3], to: [f64; 3]| {
        assert!(from[1] > wall.max_y);
        to[1] > wall.max_y
    };
    let spots = survey(&map, area, Probe { every: 2, cover: 2.5, lane: 4. }, clear);
    assert_eq!(spots.len(), 4);
    assert!(spots.iter().all(|spot| spot.cover & 1 != 0 && spot.lanes & (1 << 4) != 0));
    let picked = position(&map, &travel, hide, &[], &spots, clear).expect("a screened spot on this side");
    assert!(picked.covered && !picked.lane);
    assert!(position(&map, &travel, hide, &[], &spots, |_, _| true).is_none(), "the wall was destroyed");
}

#[test]
fn surveys_align_across_regions_and_include_only_loaded_floors() {
    let deck = Block { min_x: -3., min_y: -3., max_x: 3., max_y: 3., bottom: 2.5, top: 3. };
    let mut map = bake(AGENT, &[deck]);
    let probe = Probe { every: 4, cover: 1., lane: 3. };
    let centre = Bounds { min_x: -0.51, max_x: 1.125, min_y: 0.125, max_y: 1.0 };
    let spots = survey(&map, centre, probe, |_, _| true);
    assert_eq!(spots.len(), 2);
    assert_eq!(spots[0].point, [0.125, 0.125, 0.]);
    assert_eq!(spots[1].point, [0.125, 0.125, 3.]);
    assert!(spots.iter().all(|spot| spot.cover == 0 && spot.lanes == u8::MAX));
    let whole = survey(&map, FIELD, probe, |_, _| true);
    assert!(whole.windows(2).any(|pair| pair == spots));
    assert!(whole.iter().any(|spot| spot.point[1] < -6. && spot.lanes & 1 == 0 && spot.cover == 0));
    map.invalidate(map.tile_at(32, 32));
    assert!(survey(&map, centre, probe, |_, _| true).is_empty());
    for invalid in [Probe { every: 0, ..probe }, Probe { lane: f64::NAN, ..probe }, Probe { lane: 0.5, ..probe }] {
        assert!(survey(&map, FIELD, invalid, |_, _| true).is_empty());
    }
}

#[test]
fn a_sparse_survey_preserves_the_rows_and_stride_of_the_full_map() {
    let full = bake(AGENT, &[]);
    let mut sparse = TileMap::new(FIELD, AGENT, 11).expect("uneven edge tiles");
    for index in [1, 3, 5, 12, 34] {
        assert!(sparse.rebuild(index, &Flat, &[]));
    }
    let probe = Probe { every: 3, cover: 1., lane: 3. };
    let mut expected = survey(&full, FIELD, probe, |_, _| true);
    expected.retain(|spot| sparse.cell(spot.point).is_some());
    assert!(!expected.is_empty());
    assert_eq!(survey(&sparse, FIELD, probe, |_, _| true), expected);
}

#[test]
fn equally_good_posts_keep_input_order_until_the_cost_of_a_route_changes() {
    let map = bake(AGENT, &[]);
    let mut travel = Travel::default();
    let fire = Order { origin: [0.125, 5.125, 0.], threat: [0.125, 0.125, 0.], ..order(Tactic::Fire) };
    let east = spot([3.125, 0.125, 0.]);
    let west = spot([-2.875, 0.125, 0.]);
    let choose =
        |travel: &Travel, posts: &[Spot]| position(&map, travel, fire, &[], posts, |_, _| true).expect("an open lane");
    let first = choose(&travel, &[east, west]);
    assert_eq!(first.spot, east);
    assert_eq!(choose(&travel, &[west, east]).spot, west);
    // Both posts are still on safe ground. Only the direct route to the eastern post crosses danger.
    assert!(travel.zone(Bounds { min_x: 0.3, max_x: 8., min_y: 0.25, max_y: 5. }, 0., 1., 7));
    assert_eq!(choose(&travel, &[east, west]).spot, west);
    assert!(choose(&travel, &[east]).cost > first.cost);
}

#[test]
fn the_yard_spawn_and_perimeter_can_reach_both_relays_in_either_order_then_the_extraction_ring() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Pad);
    let run = &rig.run;
    let ground = Apron(run);
    let panels = apron_colliders(run);
    let mut map = TileMap::new(APRON_BOUNDS, Body::Soldier.agent(), 32).expect("relay yard");
    for index in 0..map.len() {
        assert!(map.rebuild(index, &ground, &panels));
    }
    let feet = |[x, z]: [f64; 2]| [x, z, ground.height_at(x, z)];
    let mut starts = vec![feet([run.player.x, run.player.z])];
    starts.extend(run.host.iter().map(|guard| feet([guard.x, guard.z])));
    assert!(starts.len() > 1);
    let [west, east] = run.route.sites(run.step).expect("relays").map(feet);
    let ring = feet([0., -101.]);
    for relays in [[west, east], [east, west]] {
        let issues = validate(&map, &Travel::default(), &starts, &relays, ring);
        assert!(issues.is_empty(), "yard with {relays:?} from {starts:?}: {issues:?}");
    }
    // Exercise the mission's own interaction to confirm that the navigation goal is a place the player reaches.
    rig.start(Step::Repair);
    rig.ticks(6 * 60, mission::Held::default());
    (rig.run.player.x, rig.run.player.z) = (ring[0], ring[1]);
    rig.command(Command::Use);
    assert!(rig.run.tool.is_some());
}
