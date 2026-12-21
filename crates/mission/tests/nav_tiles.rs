//! The same geometry as one field and as tiles, including the connections across the cut.

const AGENT: mission::navigation::Agent =
    mission::navigation::Agent { radius: 0.35, climb: 0.5, max_slope: 0.7, ..mission::foes::mesh::AGENT };
use mission::navigation::{Agent, Block, Bounds, Cell, Collider, Flat, Ramp, Rise, Terrain, TileMap};

const COURT: Bounds = Bounds { min_x: 0., min_y: 0., max_x: 12., max_y: 8. };
const BODY: Agent = Agent { cell_height: 0.1, ..AGENT };

fn bake(bounds: Bounds, agent: Agent, side: usize, ground: &dyn Terrain, objects: &[Collider]) -> TileMap {
    let mut map = TileMap::new(bounds, agent, side).expect("valid tile layout");
    for index in (0..map.len()).rev() {
        assert!(map.rebuild(index, ground, objects));
    }
    map
}

fn same_ground(left: &TileMap, right: &TileMap) {
    assert_eq!(left.bounds(), right.bounds());
    assert_eq!((left.width(), left.height()), (right.width(), right.height()));
    let mut slots: Vec<_> =
        (0..left.len()).map(|at| vec![false; left.tile(at).expect("resident tile").len()]).collect();
    for y in 0..left.height() {
        for x in 0..left.width() {
            assert_eq!(left.layers(x, y), right.layers(x, y), "layers at {x}, {y}");
            for layer in 0..left.layers(x, y) {
                let cell = Cell { x, y, layer };
                let (tile, span) = left.slot(cell).expect("dense index");
                assert!(!slots[tile][span]);
                slots[tile][span] = true;
                let world = left.centre(cell).expect("walkable floor");
                assert_eq!(world.map(f64::to_bits), right.centre(cell).expect("walkable floor").map(f64::to_bits));
                assert_eq!(left.cell(world), Some(cell));
                for step in 0..4 {
                    let next = left.neighbour(cell, step);
                    assert_eq!(next, right.neighbour(cell, step), "step {step} at {cell:?}");
                    if let Some(next) = next {
                        assert_eq!(left.neighbour(next, step ^ 2), Some(cell));
                    }
                }
            }
        }
    }
    assert!(slots.into_iter().flatten().all(|used| used));
}

struct Ridge;

impl Terrain for Ridge {
    fn height_at(&self, x: f64, y: f64) -> f64 {
        0.27 * x + 0.16 * y - 2.763
    }

    fn stands_at(&self, x: f64, y: f64) -> bool {
        !(x > 1.8 && x < 3.4 && y > 0.3 && y < 2.7)
    }
}

#[test]
fn no_seams_on_a_negative_slope_with_uneven_edge_tiles_an_overpass_and_a_hole() {
    let bounds = Bounds { min_x: -7.08, min_y: -5.53, max_x: 6.81, max_y: 4.1 };
    let agent = Agent { cell_size: 0.2, cell_height: 0.09, radius: 0.81, ..BODY };
    let deck = Block { min_x: -6., max_x: 5.2, min_y: -4., max_y: -0.6, top: 2., bottom: 1.72 };
    let tree = Block { min_x: -1.17, max_x: -1.15, min_y: -1., max_y: 2.5, bottom: -8., top: 4.1 };
    let ramp = Ramp { min_x: -6., max_x: -3., min_y: 0., max_y: 3., low: -3., high: -1.2, rises: Rise::South };
    let objects = [Collider::Trunk(tree), Collider::Block(deck), Collider::Ramp(ramp)];
    let whole = bake(bounds, agent, 96, &Ridge, &objects);
    assert!(whole.tile(0).unwrap().len() > 1000);
    for side in [5, 11, 22, 32] {
        same_ground(&bake(bounds, agent, side, &Ridge, &objects), &whole);
    }
}

#[test]
fn a_seam_joins_the_same_deck_even_when_its_layer_number_changes() {
    let deck = Block { min_x: 1., max_x: 7., min_y: 1., max_y: 7., bottom: 2.2, top: 2.4 };
    let support = Block { min_x: 4., bottom: -1., ..deck };
    let map = bake(COURT, BODY, 16, &Flat, &[deck.into(), support.into()]);
    let left = map.cell([3.875, 3., 2.4]).unwrap();
    let right = map.cell([4.125, 3., 2.4]).unwrap();
    assert_eq!((left.layer, right.layer), (0, 0));
    // With no erosion the column under the bridge reaches all the way to the support.
    let exact = bake(COURT, Agent { radius: 0., ..BODY }, 16, &Flat, &[deck.into(), support.into()]);
    let left = exact.cell([3.875, 3., 2.4]).unwrap();
    let right = exact.cell([4.125, 3., 2.4]).unwrap();
    assert_eq!((left.layer, right.layer), (1, 0));
    assert_eq!(exact.neighbour(left, 0), Some(right));
    assert_eq!(exact.neighbour(right, 2), Some(left));
    let lower = exact.cell([3.875, 3., 0.]).unwrap();
    assert_eq!(exact.neighbour(lower, 0), None);
}

#[test]
fn the_gap_above_a_step_must_fit_the_whole_body_even_when_each_end_is_walkable() {
    let roof = Block { min_x: 0., max_x: 4., min_y: 1., max_y: 7., bottom: 2., top: 2.4 };
    let step = Block { min_x: 4., max_x: 8., min_y: 1., max_y: 7., bottom: 0., top: 0.4 };
    let body = Agent { radius: 0., ..BODY };
    let from = [3.875, 4., 0.];
    let to = [4.125, 4., 0.4];
    let sites = [roof.into(), step.into()];
    let map = bake(COURT, body, 16, &Flat, &sites);
    assert!(map.cell(to).is_some());
    assert_eq!(map.neighbour(map.cell(from).unwrap(), 0), None);
    let low = bake(COURT, Agent { height: 1.5, ..body }, 16, &Flat, &sites);
    assert_eq!(low.neighbour(low.cell(from).unwrap(), 0), low.cell(to));
    let short_step = bake(COURT, Agent { climb: 0.35, height: 1.5, ..body }, 16, &Flat, &sites);
    assert_eq!(short_step.neighbour(short_step.cell(from).unwrap(), 0), None);
}

struct Fence;

impl Terrain for Fence {
    fn height_at(&self, _: f64, _: f64) -> f64 {
        0.
    }

    fn walled(&self, (x, _): (f64, f64), (end, _): (f64, f64)) -> bool {
        (x < 4.) != (end < 4.)
    }
}

#[test]
fn an_edge_without_a_wall_sample_breaks_links_and_erodes_both_sides() {
    let map = bake(COURT, Agent { radius: 0., ..BODY }, 16, &Fence, &[]);
    let from = map.cell([3.875, 4., 0.]).unwrap();
    let to = map.cell([4.125, 4., 0.]).unwrap();
    assert_eq!(map.neighbour(from, 0), None);
    assert_eq!(map.neighbour(to, 2), None);
    let broad = bake(COURT, BODY, 16, &Fence, &[]);
    assert_eq!(broad.layers(from.x, from.y), 0);
    assert_eq!(broad.layers(to.x, to.y), 0);
}

#[test]
fn a_collider_edit_on_a_corner_rebuilds_the_aprons_and_nothing_else() {
    let mut map = bake(COURT, BODY, 16, &Flat, &[]);
    let original = map.clone();
    let gate = Block { min_x: 4.05, min_y: 4.05, max_x: 4.2, max_y: 4.7, bottom: 0., top: 2.1 };
    let bounds = Bounds { min_x: gate.min_x, max_x: gate.max_x, min_y: gate.min_y, max_y: gate.max_y };
    let changed = map.affected(bounds);
    assert_eq!(changed.collect::<Vec<_>>(), [0, 1, 3, 4]);
    for index in map.affected(bounds) {
        map.invalidate(index);
    }
    assert_eq!(map.epoch(), original.epoch() + 4);
    assert_eq!(map.cell([3.75, 3.75, 0.]), None);
    assert!(original.cell([3.75, 3.75, 0.]).is_some());
    assert_eq!(map.neighbour(map.cell([8.125, 1., 0.]).unwrap(), 2), None);
    for index in map.affected(bounds) {
        assert!(map.rebuild(index, &Flat, &[Collider::Trunk(gate)]));
    }
    let full = bake(COURT, BODY, 48, &Flat, &[Collider::Trunk(gate)]);
    same_ground(&map, &full);
    for index in map.affected(bounds) {
        assert!(map.rebuild(index, &Flat, &[]));
    }
    same_ground(&map, &original);
}

#[test]
fn a_trunk_top_cannot_become_floor_by_reordering_equal_blocks() {
    let block = Block { min_x: 2., min_y: 2., max_x: 6., max_y: 6., bottom: 0., top: 3. };
    let first = bake(COURT, BODY, 16, &Flat, &[Collider::Trunk(block), block.into()]);
    let last = bake(COURT, BODY, 16, &Flat, &[block.into(), Collider::Trunk(block)]);
    assert_eq!(first.cell([3., 3., 3.]), None);
    assert_eq!(first, last);
}

struct BadHeight;

impl Terrain for BadHeight {
    fn height_at(&self, _: f64, _: f64) -> f64 {
        f64::NAN
    }
}

#[test]
fn bad_dimensions_and_coordinates_fail_closed_without_growing_the_map() {
    assert!(TileMap::new(COURT, BODY, 0).is_none());
    assert!(TileMap::new(COURT, BODY, usize::MAX).is_none());
    assert!(TileMap::new(Bounds { min_x: f64::NAN, ..COURT }, BODY, 8).is_none());
    assert!(TileMap::new(Bounds { max_x: 1e20, ..COURT }, BODY, 16).is_none());
    assert!(TileMap::new(COURT, Agent { cell_size: 0., ..BODY }, 16).is_none());
    assert!(TileMap::new(COURT, Agent { height: -1., ..BODY }, 16).is_none());
    let mut map = bake(COURT, BODY, 16, &Flat, &[]);
    for invalid in [[f64::NAN, 2., 0.], [2., f64::INFINITY, 0.], [2., 2., 20.], [12., 2., 0.], [2., -1., 0.]] {
        assert!(map.cell(invalid).is_none());
    }
    assert_eq!(map.affected(Bounds { max_y: f64::NAN, ..COURT }).len(), 0);
    assert_eq!(map.affected(Bounds { min_x: 36., max_x: 37., ..COURT }).len(), 0);
    assert_eq!(map.slot(Cell { x: usize::MAX, y: 1, layer: 0 }), None);
    assert_eq!(map.neighbour(map.cell([2., 2., 0.]).unwrap(), usize::MAX), None);
    assert!(!map.rebuild(usize::MAX, &Flat, &[]));
    let bad = Block { min_x: 5., min_y: 0., max_x: 3., max_y: 8., top: 3., bottom: 0. };
    assert!(!map.rebuild(0, &Flat, &[bad.into()]));
    assert!(map.tile(0).is_none());
    assert!(!map.rebuild(1, &BadHeight, &[]));
    assert!(map.tile(1).is_none());
}

#[test]
fn a_grounded_ramp_reaches_a_second_floor_across_tile_boundaries() {
    let ramp = Ramp { min_x: 2., min_y: 0., max_x: 6., max_y: 8., low: 0., high: 2., rises: Rise::East };
    let deck = Block { min_x: 6., max_x: 12., min_y: 0., max_y: 8., bottom: 0., top: 2. };
    let objects = [Collider::Ramp(ramp), deck.into()];
    let map = bake(COURT, BODY, 8, &Flat, &objects);
    let from = [1.125, 4.125, 0.];
    let to = [10.125, 4.125, 2.];
    let mut cell = map.cell(from).unwrap();
    let mut steps = 0;
    while cell.x < map.cell(to).unwrap().x {
        cell = map.neighbour(cell, 0).expect("walk east");
        steps += 1;
    }
    assert_eq!(map.centre(cell), Some(to));
    assert_eq!(f64::from(steps) * BODY.cell_size, to[0] - from[0]);
}

#[test]
fn a_low_ceiling_requires_precise_headroom_even_between_voxel_boundaries() {
    let deck = Block { min_x: 0., max_x: 12., min_y: 2., max_y: 6., bottom: AGENT.height, top: 2.25 };
    let barely = bake(COURT, AGENT, 16, &Flat, &[deck.into()]);
    let too_low = bake(COURT, AGENT, 16, &Flat, &[Block { bottom: AGENT.height - 0.001, ..deck }.into()]);
    assert!(barely.cell([4., 4., 0.]).is_some());
    assert!(too_low.cell([4., 4., 0.]).is_none());
    assert!(too_low.cell([4., 4., deck.top]).is_some());

    let small = Agent { height: 0.15, climb: 0.05, ..AGENT };
    let crawlspace = Block { bottom: small.height, top: 0.2, ..deck };
    let low = bake(COURT, small, 16, &Flat, &[crawlspace.into()]);
    assert_eq!(low.layers(16, 16), 2);
}

#[test]
fn steps_use_the_actual_height_at_a_seam_when_climb_is_between_voxel_boundaries() {
    let agent = Agent { climb: 0.3, radius: 0., ..AGENT };
    let step = Block { min_x: 4., max_x: 8., min_y: 0., max_y: 8., bottom: 0., top: agent.climb };
    let map = bake(COURT, agent, 16, &Flat, &[step.into()]);
    let left = map.cell([3.875, 4., 0.]).unwrap();
    let right = map.cell([4.125, 4., step.top]).unwrap();
    assert_eq!(map.neighbour(left, 0), Some(right));
    assert_eq!(map.neighbour(right, 2), Some(left));
    let too_high = bake(COURT, agent, 16, &Flat, &[Block { top: agent.climb + 0.001, ..step }.into()]);
    assert_eq!(too_high.neighbour(left, 0), None);
    assert_eq!(too_high.neighbour(right, 2), None);
}

#[test]
fn the_polygon_graph_preserves_each_walkable_edge_and_every_island() {
    use mission::navigation::{Flow, NavMesh, Travel};
    let deck = Block { min_x: 0., min_y: 1., max_x: 12., max_y: 7., bottom: 2., top: 2.5 };
    let wall = Block { min_x: 5., max_x: 5.1, min_y: 0., max_y: 8., bottom: -1., top: 1.9 };
    for side in [7, 16, 64] {
        let map = bake(COURT, BODY, side, &Flat, &[deck.into(), Collider::Trunk(wall)]);
        let mesh = NavMesh::new(&map);
        let faces = mesh.polygons();
        let start = map.cell([2., 3., 0.]).expect("ground");
        let flood = Flow::to(&map, start, &Travel::default()).expect("start");
        assert!(!mesh.connected(start, map.cell([9., 3., 0.]).expect("behind wall")));
        assert!(!mesh.connected(start, map.cell([2., 3., 2.5]).expect("overhead")));
        assert!(mesh.connected(map.cell([2., 3., 2.5]).unwrap(), map.cell([9., 3., 2.5]).unwrap()));
        let mut counts = vec![0usize; faces.len()];
        for x in 0..map.width() {
            for y in 0..map.height() {
                for layer in 0..map.layers(x, y) {
                    let cell = Cell { x, y, layer };
                    let id = mesh.face(cell).expect("face");
                    let face = &faces[id];
                    let [east, south, feet] = map.centre(cell).expect("centre");
                    assert!((face.bounds.min_x..face.bounds.max_x).contains(&east));
                    assert!((face.bounds.min_y..face.bounds.max_y).contains(&south));
                    assert_eq!(face.height, feet);
                    assert_eq!(mesh.connected(start, cell), flood.cost(&map, cell).is_some());
                    counts[id] += 1;
                    for dir in 0..4 {
                        if let Some(next) = map.neighbour(cell, dir) {
                            let other = mesh.face(next).unwrap();
                            assert!(other == id || face.neighbours.contains(&other));
                        }
                    }
                }
            }
        }
        for (face, size) in faces.iter().zip(counts) {
            let b = face.bounds;
            assert_eq!((b.max_x - b.min_x) * (b.max_y - b.min_y), size as f64 * BODY.cell_size * BODY.cell_size);
        }
        if side == 64 {
            assert_eq!(faces.len(), 3);
        }
    }
}
