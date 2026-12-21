//! Crossings, closures, edits and cost fields that must produce the same answers across tile seams.

const AGENT: mission::navigation::Agent =
    mission::navigation::Agent { radius: 0.35, climb: 0.5, max_slope: 0.7, ..mission::foes::mesh::AGENT };
use mission::navigation::{Bounds, Cell, Flat, Flow, TileMap, Travel};

const AREA: Bounds = Bounds { min_x: 0., min_y: 0., max_x: 12., max_y: 9. };
const START: [f64; 3] = [1., 4.5, 0.];
const GOAL: [f64; 3] = [11., 4.5, 0.];

fn floor(side: usize) -> (TileMap, Cell, Cell) {
    let mut map = TileMap::new(AREA, AGENT, side).expect("valid course");
    for tile in 0..map.len() {
        assert!(map.rebuild(tile, &Flat, &[]));
    }
    let start = map.cell(START).expect("start");
    let goal = map.cell(GOAL).expect("goal");
    (map, start, goal)
}

#[test]
fn avoid_expensive_terrain_in_either_direction_and_never_waive_a_closure() {
    let (map, start, goal) = floor(8);
    let fire = Bounds { min_x: 4., min_y: 1., max_x: 8., max_y: 6. };
    let mut travel = Travel::default();
    let direct = Flow::to(&map, goal, &travel).expect("field").cost(&map, start).expect("route");
    travel.zone(fire, 0., 1., 16);
    for factor in [1, 3] {
        travel.zone(Bounds { min_x: 10., ..AREA }, -1., 1., factor);
        let back = Flow::to(&map, goal, &travel).expect("field");
        let out = Flow::from(&map, start, &travel).expect("field");
        assert_eq!(back.cost(&map, start), out.cost(&map, goal));
        assert!(back.cost(&map, start).expect("detour") > direct);
        for route in [back.path(&map, start), out.path(&map, goal)] {
            let steps = route.expect("around the fire");
            assert_eq!(steps.first(), Some(&start));
            assert_eq!(steps.last(), Some(&goal));
            assert!(steps.iter().all(|&cell| travel.multiplier(map.centre(cell).expect("feet")) < 16));
        }
    }
    let gate = Bounds { min_x: 5., max_x: 7., ..AREA };
    travel.zone(gate, -1., 1., 0);
    travel.zone(gate, -1., 1., 8);
    assert_eq!(Flow::to(&map, goal, &travel).expect("field").path(&map, start), None);
    assert!(Flow::to(&map, map.cell([6., 3., 0.]).expect("in gate"), &travel).is_none());
}

#[test]
fn a_diagonal_cannot_cut_the_corner_of_a_closed_cell() {
    let (map, start, _) = floor(4);
    let mut travel = Travel::default();
    for dir in 0..4 {
        let neighbour = map.neighbour(start, dir).expect("side");
        let [x, y, _] = map.centre(neighbour).expect("point");
        travel.zone(Bounds { min_x: x, min_y: y, max_x: x, max_y: y }, 0., 0., 0);
    }
    let diagonal = Cell { x: start.x + 1, y: start.y + 1, ..start };
    assert!(Flow::to(&map, diagonal, &travel).expect("field").cost(&map, start).is_none());
}

#[test]
fn one_way_movement_carries_the_same_cost_in_both_searches() {
    let (map, start, goal) = floor(9);
    let mut travel = Travel::default();
    assert!(!travel.connect(START, GOAL, -1.));
    assert!(!travel.connect(START, GOAL, f64::INFINITY));
    assert!(travel.connect(START, GOAL, 2.3));
    let direct = Flow::to(&map, goal, &travel).expect("back");
    let forward = Flow::from(&map, start, &travel).expect("out");
    assert_eq!(direct.cost(&map, start), Some(2300));
    assert_eq!(direct.cost(&map, start), forward.cost(&map, goal));
    assert_eq!(direct.path(&map, start), Some(vec![start, goal]));
    assert_eq!(direct.path(&map, start), forward.path(&map, goal));
    assert_eq!(Flow::to(&map, start, &travel).expect("return").cost(&map, goal), Some(10_000));
    // The exact departure is forbidden even though its cell centre is clear.
    travel.zone(Bounds { min_x: 1., max_x: 1., min_y: 4.5, max_y: 4.5 }, -1., 0., 0);
    assert_eq!(Flow::to(&map, goal, &travel).expect("back").cost(&map, start), Some(10_000));
}

#[test]
fn a_snapshot_cannot_run_on_a_changed_or_foreign_map_with_the_same_epoch() {
    let (mut map, start, goal) = floor(16);
    let (other, ..) = floor(16);
    let mut field = Flow::to(&map, goal, &Travel::default()).expect("field");
    let copy = map.clone();
    assert_eq!(map.epoch(), other.epoch());
    assert!(field.current(&copy));
    assert!(!field.current(&other));
    assert_eq!(field.path(&other, start), None);
    map.invalidate(0);
    assert!(map.rebuild(0, &Flat, &[]));
    assert_eq!(field.advance(&map, 5), 0);
    assert_eq!(field.path(&map, start), None);
    assert_eq!(field.cost(&map, start), None);
    assert_eq!(field.next(&map, start), None);
    assert!(field.path(&copy, start).is_some());
}

#[test]
fn slicing_and_tile_size_never_change_a_path_or_publish_tentative_costs() {
    let (full, start, goal) = floor(64);
    let travel = Travel::default();
    let reference = Flow::to(&full, goal, &travel).expect("whole");
    for side in [5, 8, 13, 32] {
        let (map, ..) = floor(side);
        let mut flood = Flow::begin(&map, goal, &travel).expect("field");
        assert_eq!(flood.advance(&map, 0), 0);
        assert_eq!(flood.cost(&map, goal), None);
        assert_eq!(flood.advance(&map, 1), 1);
        assert_eq!(flood.cost(&map, goal), Some(0));
        assert_eq!(flood.cost(&map, map.neighbour(goal, 2).expect("adjacent")), None);
        while !flood.complete() {
            assert!((1..=17).contains(&flood.advance(&map, 17)));
        }
        for x in start.x..=goal.x {
            for y in 4..30 {
                let cell = Cell { x, y, layer: 0 };
                let actual = flood.path(&map, cell).expect("walkable");
                assert_eq!(Some(actual.clone()), reference.path(&full, cell));
                for leg in actual.windows(2) {
                    assert!(flood.cost(&map, leg[0]) > flood.cost(&map, leg[1]));
                }
            }
        }
    }
}

#[test]
fn even_the_most_expensive_walk_is_still_reachable() {
    let area = Bounds { max_x: 80., max_y: 3., ..AREA };
    let mut map = TileMap::new(area, AGENT, 32).expect("long deck");
    for tile in 0..map.len() {
        assert!(map.rebuild(tile, &Flat, &[]));
    }
    let start = map.cell([1., 1., 0.]).expect("start");
    let goal = map.cell([79., 1., 0.]).expect("goal");
    let mut travel = Travel::default();
    travel.zone(area, -1., 1., u16::MAX);
    let cost = Flow::to(&map, goal, &travel).expect("back").cost(&map, start);
    assert_eq!(cost, Some(78_000 * u64::from(u16::MAX)));
    assert_eq!(cost, Flow::from(&map, start, &travel).expect("forward").cost(&map, goal));
}

#[test]
fn diagonal_steps_fit_the_shared_opening_and_climb_in_one_move() {
    use mission::navigation::{Block, Collider};
    let block =
        |x, y, bottom, top| Collider::Block(Block { min_x: x, min_y: y, max_x: x + 4., max_y: y + 4., bottom, top });
    for side in [2, 4, 16] {
        for (climb, roof, cost) in [(0.25, 4., 2000), (0.5, 2.1, 2000), (0.5, 2.4, 1414)] {
            let agent = mission::navigation::Agent { radius: 0., cell_size: 1., climb, ..AGENT };
            let mut map = TileMap::new(AREA, agent, side).expect("map");
            let solids =
                [block(4., 0., 0., 0.25), block(0., 4., 0., 0.25), block(4., 4., 0., 0.5), block(0., 0., roof, 5.)];
            for tile in 0..map.len() {
                assert!(map.rebuild(tile, &Flat, &solids));
            }
            let a = map.cell([3.5, 3.5, 0.]).expect("lower");
            let b = map.cell([4.5, 4.5, 0.5]).expect("upper");
            for (from, to) in [(a, b), (b, a)] {
                let field = Flow::to(&map, to, &Travel::default()).expect("field");
                assert_eq!(field.cost(&map, from), Some(cost), "side {side} climb {climb} roof {roof}");
            }
        }
    }
}
