//! A door, a rolling window and a missing floor exercise withdrawal, recovery and fixed tile budgets.

const AGENT: mission::navigation::Agent =
    mission::navigation::Agent { radius: 0.35, climb: 0.5, max_slope: 0.7, ..mission::foes::mesh::AGENT };
use mission::navigation::{Block, Bounds, Collider, Flat, Flow, Ramp, Rise, Stream, Terrain, TileMap, Travel};

const FLOOR: Bounds = Bounds { min_x: 0., min_y: 0., max_x: 32., max_y: 8. };
const START: [f64; 3] = [2., 4., 0.];
const GOAL: [f64; 3] = [30., 4., 0.];
const DOOR: Block = Block { min_x: 15.9, max_x: 16.1, min_y: 0., max_y: 8., top: 4., bottom: -1. };

fn strip(west: f64, east: f64) -> Bounds {
    Bounds { min_x: west, max_x: east, ..FLOOR }
}

fn stream() -> Stream {
    let map = TileMap::new(FLOOR, AGENT, 32).expect("four 8 m tiles");
    let mut stream = Stream::new(map);
    stream.focus(FLOOR);
    assert_eq!(stream.advance(&Flat, 4), 4);
    stream
}

fn route(map: &TileMap) -> bool {
    let goal = map.cell(GOAL).expect("eastern end stays open");
    let start = map.cell(START).expect("western end stays open");
    Flow::to(map, goal, &Travel::default()).expect("goal").path(map, start).is_some()
}

#[test]
fn closing_a_door_invalidates_both_sides_before_the_next_budget() {
    let mut world = stream();
    let map = world.map();
    let start = map.cell(START).expect("start");
    let flow = Flow::to(map, map.cell(GOAL).expect("goal"), &Travel::default()).expect("open route");
    assert!(flow.path(map, start).is_some());

    world.sync(&[DOOR.into()]);
    assert_eq!(world.pending(), 2);
    assert!(world.map().tile(1).is_none() && world.map().tile(2).is_none());
    assert!(flow.path(world.map(), start).is_none());
    assert!(!route(world.map()));
    assert_eq!(world.advance(&Flat, 0), 0);
    assert_eq!(world.advance(&Flat, 1), 1);
    assert!(!route(world.map()));
    assert_eq!(world.advance(&Flat, 5), 1);
    assert!(!route(world.map()));
    world.sync(&[]);
    assert_eq!(world.advance(&Flat, 1), 1);
    assert!(!route(world.map()));
    assert_eq!(world.advance(&Flat, 1), 1);
    assert!(route(world.map()));
}

#[test]
fn moving_and_resizing_a_solid_repairs_exactly_the_affected_tiles() {
    let mut world = stream();
    let west = Block { min_x: 3., max_x: 5., ..DOOR };
    let east = Block { min_x: 27., max_x: 29., ..DOOR };
    let centre = Block { min_x: 11., max_x: 13., ..DOOR };
    world.sync(&[west.into(), centre.into()]);
    assert_eq!(world.advance(&Flat, usize::MAX), 2);
    let epoch = world.map().epoch();
    world.sync(&[centre.into(), west.into(), centre.into()]);
    world.sync(&[west.into(), centre.into()]);
    assert_eq!(world.pending(), 0);
    assert_eq!(world.map().epoch(), epoch);
    world.sync(&[centre.into(), east.into()]);
    assert_eq!(world.pending(), 2);
    assert!(world.map().tile(1).is_some() && world.map().tile(2).is_some());
    assert_eq!(world.advance(&Flat, 2), 2);
    assert!(world.map().cell([4., 4., 0.]).is_some());
    assert!(world.map().cell([28., 4., 0.]).is_none());
    world.sync(&[centre.into(), Block { bottom: 2.5, ..east }.into()]);
    assert_eq!(world.advance(&Flat, 2), 1);
    assert!(world.map().cell([28., 4., 0.]).is_some());
    world.sync(&[Collider::Trunk(centre), Block { bottom: 2.5, ..east }.into()]);
    assert_eq!(world.advance(&Flat, 2), 1);
    assert!(world.map().cell([12., 4., centre.top]).is_none());
}

#[test]
fn the_window_moves_while_work_is_pending_and_frequent_edits_cannot_starve_it() {
    let mut stream = Stream::new(TileMap::new(FLOOR, AGENT, 32).expect("course"));
    stream.focus(strip(3., 11.));
    assert_eq!(stream.pending(), 2);
    stream.focus(strip(10., 20.));
    assert_eq!(stream.pending(), 2);
    assert_eq!(stream.advance(&Flat, 1), 1);
    assert!(stream.map().tile(0).is_none() && stream.map().tile(1).is_some());
    let clone = stream.clone();
    stream.focus(strip(11., 19.));
    assert_eq!(clone, stream);
    for _ in 0..10 {
        stream.dirty(strip(11., 12.));
    }
    assert_eq!(stream.pending(), 2);
    assert_eq!(stream.advance(&Flat, 1), 1);
    assert!(stream.map().tile(1).is_none() && stream.map().tile(2).is_some());
    stream.focus(strip(40., 41.));
    assert_eq!(stream.pending(), 0);
    assert!((0..4).all(|index| stream.map().tile(index).is_none()));
    stream.sync(&[DOOR.into()]);
    stream.focus(FLOOR);
    assert_eq!(stream.advance(&Flat, 9), 4);
    assert!(!route(stream.map()));
}

#[test]
fn a_change_batch_orders_work_by_tile_even_if_the_input_is_permuted() {
    let west = Block { min_x: 3., max_x: 5., ..DOOR };
    let east = Block { min_x: 27., max_x: 29., ..DOOR };
    let mut a = stream();
    let mut b = a.clone();
    a.sync(&[west.into(), east.into()]);
    b.sync(&[east.into(), west.into()]);
    for _ in 0..2 {
        assert_eq!(a.advance(&Flat, 1), 1);
        assert_eq!(b.advance(&Flat, 1), 1);
        assert_eq!(a.map(), b.map());
    }
}

#[test]
fn ramp_direction_survives_permutations_duplicates_and_signed_zero() {
    let mut world = stream();
    let east = Ramp { min_x: 0., min_y: 0., max_x: 6., max_y: 6., rises: Rise::East, low: 0., high: 2. };
    let south = Collider::Ramp(Ramp { rises: Rise::South, ..east });
    let west_edge = Collider::Ramp(Ramp { min_x: -0., ..east });
    world.sync(&[Collider::Ramp(east), south, west_edge]);
    assert_eq!(world.advance(&Flat, 4), 1);
    let epoch = world.map().epoch();
    world.sync(&[south, west_edge]);
    assert_eq!(world.pending(), 0);
    assert_eq!(world.map().epoch(), epoch);
    world.sync(&[Collider::Ramp(east)]);
    assert_eq!(world.advance(&Flat, 4), 1);
    let mut fresh = TileMap::new(FLOOR, AGENT, 32).expect("course");
    assert!(fresh.rebuild(0, &Flat, &[Collider::Ramp(east)]));
    assert_eq!(world.map().tile(0), fresh.tile(0));
}

#[test]
fn duplicate_slabs_count_once_and_repairing_an_over_budget_snapshot_reopens_the_tile() {
    let bounds = Bounds { max_x: 64., max_y: 64., ..FLOOR };
    let slab = |top| Collider::Trunk(Block { min_x: 0., min_y: 0., max_x: 64., max_y: 64., bottom: 2., top });
    let mut world = Stream::new(TileMap::new(bounds, AGENT, 256).expect("one full tile"));
    world.focus(bounds);
    world.sync(&[slab(4.); 5]);
    assert_eq!(world.advance(&Flat, 1), 1);
    assert!(world.map().cell([32., 32., 0.]).is_some());
    let epoch = world.map().epoch();
    world.sync(&[slab(4.)]);
    assert_eq!((world.pending(), world.failed()), (0, 0));
    assert_eq!(world.map().epoch(), epoch);

    // Five distinct slabs across 256 x 256 columns still exceed the overlap budget.
    world.sync(&[slab(4.), slab(5.), slab(6.), slab(7.), slab(8.)]);
    assert_eq!(world.advance(&Flat, 1), 1);
    assert_eq!((world.pending(), world.failed()), (0, 1));
    world.sync(&[slab(4.); 5]);
    assert_eq!(world.advance(&Flat, 1), 1);
    assert_eq!((world.pending(), world.failed()), (0, 0));
    assert!(world.map().cell([32., 32., 0.]).is_some());
}

#[test]
fn partial_edge_cells_match_a_fresh_bake_after_an_edit_beyond_the_map() {
    let bounds = Bounds { max_x: 1.9, max_y: 1.9, ..FLOOR };
    let outside = Collider::Trunk(Block { min_x: 1.91, max_x: 2., max_y: 2., ..DOOR });
    let mut fresh = TileMap::new(bounds, mission::foes::mesh::AGENT, 8).expect("partial last cell");
    let mut world = Stream::new(fresh.clone());
    world.focus(bounds);
    assert_eq!(world.advance(&Flat, 1), 1);
    world.sync(&[outside]);
    world.advance(&Flat, 1);
    assert!(fresh.rebuild(0, &Flat, &[outside]));
    assert_eq!(world.map().tile(0), fresh.tile(0));
}

#[test]
fn moving_diagonally_with_edits_never_exposes_a_stale_or_unrequested_tile() {
    let bounds = Bounds { min_x: -8., min_y: -7., max_x: 7.25, max_y: 8.25 };
    let mut fresh = TileMap::new(bounds, AGENT, 8).expect("partial edge tiles");
    let mut world = Stream::new(fresh.clone());
    for tick in 0..32 {
        let x = f64::from((tick * 3) % 37) * 0.5 - 9.;
        let y = f64::from((tick * 2) % 31) * 0.5 - 7.;
        let view = Bounds { min_x: x - 3., max_x: x + 3., min_y: y - 2., max_y: y + 2. };
        let mut solids = vec![Block { min_x: x - 0.1, max_x: x + 0.1, min_y: y - 1., max_y: y + 1., ..DOOR }.into()];
        if tick % 5 != 0 {
            solids.push(Block { min_x: -2., max_x: 2., min_y: -1., max_y: 1., ..DOOR }.into());
        }
        if tick % 2 == 0 {
            world.focus(view);
            world.sync(&solids);
        } else {
            solids.reverse();
            world.sync(&solids);
            world.focus(view);
        }
        let budget = (tick % 6) as usize * 3;
        let attempts = world.pending().min(budget);
        assert_eq!(world.advance(&Flat, budget), attempts);
        let mut active = fresh.affected(view).peekable();
        let mut missing = 0;
        for index in 0..fresh.len() {
            let tile = world.map().tile(index);
            if active.next_if_eq(&index).is_none() {
                assert!(tile.is_none(), "tick {tick}, tile {index} should have left the window");
            } else if tile.is_none() {
                missing += 1;
            } else {
                assert!(fresh.rebuild(index, &Flat, &solids));
                assert_eq!(tile, fresh.tile(index), "tick {tick}, tile {index}");
            }
        }
        assert_eq!((world.pending(), world.failed()), (missing, 0));
    }
}

struct Gap;
impl Terrain for Gap {
    fn height_at(&self, _: f64, _: f64) -> f64 {
        0.
    }
    fn stands_at(&self, x: f64, _: f64) -> bool {
        !(15.0..17.0).contains(&x)
    }
}

#[test]
fn a_bridge_collapse_matches_a_fresh_bake_including_its_clearance_margin() {
    let mut world = stream();
    world.dirty(strip(15., 17.));
    assert!(!route(world.map()));
    assert_eq!(world.advance(&Gap, 8), 2);
    assert!(!route(world.map()));
    let mut full = TileMap::new(FLOOR, AGENT, 32).expect("course");
    for index in 0..full.len() {
        assert!(full.rebuild(index, &Gap, &[]));
        assert_eq!(full.tile(index), world.map().tile(index));
    }
    world.dirty(strip(15., 17.));
    assert_eq!(world.advance(&Flat, 8), 2);
    assert!(route(world.map()));
}

struct Fault;
impl Terrain for Fault {
    fn height_at(&self, x: f64, _: f64) -> f64 {
        if (3.0..5.0).contains(&x) { f64::NAN } else { 0. }
    }
}

#[test]
fn bad_geometry_closes_tiles_and_leaves_no_endless_queue() {
    let mut world = stream();
    world.dirty(strip(3., 5.));
    assert_eq!(world.advance(&Fault, 1), 1);
    assert_eq!((world.failed(), world.pending()), (1, 0));
    assert!(world.map().tile(0).is_none());
    assert!(world.map().tile(1).is_some());
    world.dirty(strip(3., 5.));
    assert_eq!(world.advance(&Flat, 1), 1);
    assert_eq!(world.failed(), 0);
    world.dirty(strip(15., 17.));
    world.sync(&[Block { top: f64::NAN, ..DOOR }.into()]);
    assert_eq!(world.failed(), 4);
    assert_eq!(world.advance(&Flat, 4), 0);
    assert!((0..4).all(|index| world.map().tile(index).is_none()));
    world.focus(strip(10., 12.));
    assert_eq!(world.failed(), 1);
    world.focus(Bounds { min_y: f64::NAN, ..FLOOR });
    assert_eq!((world.pending(), world.failed()), (0, 0));
    world.focus(FLOOR);
    assert_eq!((world.pending(), world.failed()), (0, 4));
    world.sync(&[]);
    assert_eq!(world.advance(&Flat, 4), 4);
    assert!(route(world.map()));
}
