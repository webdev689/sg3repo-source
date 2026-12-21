//! Collision faces from outside the mission's heightfield, exercised through the production bake and stream.

use mission::navigation::{
    Agent, Bounds, Cell, Flat, Flow, Stream, Terrain, TileMap, Travel, TrianglePatch, Triangles,
};

const WORLD: Bounds = Bounds { min_x: 0., min_y: 0., max_x: 8., max_y: 8. };
const BODY: Agent = Agent {
    radius: 0.,
    height: 1.8,
    climb: 0.4,
    max_slope: 0.7,
    cell_size: 0.25,
    cell_height: 0.1,
    ..mission::foes::mesh::AGENT
};
const QUAD: [[u32; 3]; 2] = [[0, 1, 2], [0, 2, 3]];

fn bake(surface: &dyn Terrain, agent: Agent, side: usize) -> TileMap {
    let mut map = TileMap::new(WORLD, agent, side).expect("tile map");
    for index in 0..map.len() {
        assert!(map.rebuild(index, surface, &[]));
    }
    map
}

fn route(map: &TileMap, a: [f64; 3], b: [f64; 3]) -> bool {
    let start = map.cell(a).expect("start");
    let goal = map.cell(b).expect("goal");
    Flow::to(map, goal, &Travel::default()).expect("flow").path(map, start).is_some()
}

#[test]
fn a_bridge_and_a_cave_floor_can_both_lie_below_zero_with_void_around_them() {
    let vertices = [
        [2., 0., -5.],
        [6., 0., -5.],
        [6., 8., -5.],
        [2., 8., -5.],
        [0., 2., -2.5],
        [8., 2., -2.5],
        [8., 6., -2.5],
        [0., 6., -2.5],
    ];
    let faces = [[0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7]];
    let bridge = Triangles::new(&vertices, &faces).unwrap();
    let map = bake(&bridge, Agent { radius: 0.25, ..BODY }, 8);
    assert_eq!(map.layers(16, 16), 2);
    assert_eq!(map.layers(4, 4), 0);
    assert_eq!(map.cell([4., 4., 0.]), None);
    assert!(route(&map, [4., 1., -5.], [4., 7., -5.]));
    assert!(route(&map, [1., 4., -2.5], [7., 4., -2.5]));
    assert!(!route(&map, [1., 4., -2.5], [4., 7., -5.]));

    let empty = Triangles::new(&[], &[]).unwrap();
    assert!(bake(&empty, BODY, 32).tile(0).unwrap().is_empty());
}

#[test]
fn a_rotated_ramp_uses_the_actual_plane_across_tile_and_triangle_seams() {
    let elevation = |x: f64, y: f64| -3. + x * 0.25 + y * 0.125;
    let vertices = [[2., 0.], [8., 2.], [6., 8.], [0., 6.]].map(|[x, y]| [x, y, elevation(x, y)]);
    let ramp = Triangles::new(&vertices, &QUAD).unwrap();
    let reversed = [QUAD[1], QUAD[0]];
    let other = Triangles::new(&vertices, &reversed).unwrap();
    let map = bake(&ramp, BODY, 5);
    assert_eq!(map, bake(&other, BODY, 5));
    let full = bake(&ramp, BODY, 32);
    for y in 0..map.height() {
        for x in 0..map.width() {
            let cell = Cell { x, y, layer: 0 };
            assert_eq!(map.centre(cell), full.centre(cell));
            if let Some([east, south, z]) = map.centre(cell) {
                assert!((elevation(east, south) - z).abs() < 1e-12);
                for direction in 0..4 {
                    assert_eq!(map.neighbour(cell, direction), full.neighbour(cell, direction));
                }
            }
        }
    }
    assert_eq!(map.layers(0, 0), 0);
    assert!(route(&map, [2., 2., elevation(2., 2.)], [6., 6., elevation(6., 6.)]));
    let steep = bake(&ramp, Agent { max_slope: 0.25, ..BODY }, 32);
    assert!(steep.tile(0).unwrap().is_empty());
    let underside = Triangles::new(&vertices, &[[0, 2, 1], [0, 3, 2]]).unwrap();
    assert!(bake(&underside, BODY, 32).tile(0).unwrap().is_empty());
}

struct Mixed<'a>(Triangles<'a>);

impl Terrain for Mixed<'_> {
    fn height_at(&self, _x: f64, _y: f64) -> f64 {
        0.
    }

    fn triangles(&self, patch: &mut TrianglePatch) {
        let region = patch.bounds();
        if region.min_x <= 4.25 && region.max_x >= 3.4 {
            patch.add(self.0);
        }
    }
}

#[test]
fn an_exact_wall_does_not_vanish_when_the_decimal_cell_boundary_rounds_up() {
    // The wall at x = 3.4 and the boundary 17 * 0.2 name the same grid line but have different f64 values.
    let vertices = [[3.4, 0., -1.], [3.4, 8., -1.], [3.4, 8., 3.], [3.4, 0., 3.]];
    let wall = Mixed(Triangles::new(&vertices, &QUAD).unwrap());
    let map = bake(&wall, Agent { cell_size: 0.2, ..BODY }, 17);
    assert!(!route(&map, [1., 4., 0.], [7., 4., 0.]));
}

#[test]
fn a_vertical_sheet_closes_a_seam_and_dirty_reopens_it_in_tile_budgets() {
    let mut stream = Stream::new(TileMap::new(WORLD, BODY, 8).unwrap());
    stream.focus(WORLD);
    assert_eq!(stream.advance(&Flat, usize::MAX), 16);
    let a = [1., 4., 0.];
    let b = [7., 4., 0.];
    assert!(route(stream.map(), a, b));
    for delta in [0., 0.08] {
        let vertices = [[4. - delta, 0., -1.], [4. + delta, 8., -1.], [4. + delta, 8., 3.], [4. - delta, 0., 3.]];
        let barrier = Mixed(Triangles::new(&vertices, &QUAD).unwrap());
        let footprint = Bounds { min_x: 4. - delta, max_x: 4. + delta, ..WORLD };
        stream.dirty(footprint);
        assert_eq!(stream.pending(), 8);
        assert!(!route(stream.map(), a, b));
        assert_eq!(stream.advance(&barrier, 1), 1);
        assert_eq!(stream.advance(&barrier, usize::MAX), 7);
        assert_eq!(stream.failed(), 0);
        assert!(!route(stream.map(), a, b));
        stream.dirty(footprint);
        stream.advance(&Flat, usize::MAX);
        assert!(route(stream.map(), a, b));
    }
}

#[test]
fn a_low_corner_blocks_the_body_but_a_sliver_does_not_supply_a_floor() {
    // At the cell centre this sloping roof is 1.95 m high. At one corner it only clears 1.75 m.
    let roof = [[4., 4., 1.75], [4.25, 4., 1.95], [4., 4.25, 1.95]];
    let ceiling = Mixed(Triangles::new(&roof, &[[0, 2, 1]]).unwrap());
    let map = bake(&ceiling, BODY, 8);
    assert_eq!(map.layers(16, 16), 0);
    assert!(map.cell([3.875, 4.125, 0.]).is_some());
    let small = [[4.01, 4.01, 0.9], [4.08, 4.01, 0.9], [4.01, 4.08, 0.9]];
    let sliver = Triangles::new(&small, &[[0, 1, 2]]).unwrap();
    assert_eq!(bake(&Mixed(sliver), BODY, 8).layers(16, 16), 0);
    assert!(bake(&sliver, BODY, 32).tile(0).unwrap().is_empty());
}

#[test]
fn bad_indices_degenerate_faces_and_excessive_geometry_fail_closed() {
    let vertices = [[0., 0., 0.], [1., 0., 0.], [0., 1., 0.]];
    assert!(Triangles::new(&vertices, &[[0, 1, 3]]).is_none());
    assert!(Triangles::new(&vertices, &[[0, 0, 1]]).is_none());
    assert!(Triangles::new(&[[0.; 3], [1.; 3], [3.; 3]], &[[0, 1, 2]]).is_none());
    for bad in [f64::INFINITY, f64::NAN, f64::MAX] {
        assert!(Triangles::new(&[[bad, 0., 0.], vertices[1], vertices[2]], &[[0, 1, 2]]).is_none());
    }
    let excess = vec![[0, 1, 2]; 262_145];
    let mut map = bake(&Flat, BODY, 32);
    assert!(!map.rebuild(0, &Triangles::new(&vertices, &excess).unwrap(), &[]));
    assert!(map.tile(0).is_none());
    let high = vertices.map(|[x, y, _]| [x, y, 1e12]);
    assert!(!map.rebuild(0, &Triangles::new(&high, &[[0, 1, 2]]).unwrap(), &[]));
    assert!(map.tile(0).is_none());
}
