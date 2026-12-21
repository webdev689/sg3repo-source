//! Exercise the entire standing footprint, including the first cell beyond a tile corner.
use mission::foes::mesh::{AGENT, Body};
use mission::navigation::{
    Agent, Block, Bounds, Collider, Flat, Flow, Ramp, Rise, Terrain, TileMap, Travel, TrianglePatch, Triangles,
};

const WORLD: Bounds = Bounds { min_x: 0., min_y: 0., max_x: 8., max_y: 8. };

fn bake(agent: Agent, side: usize, ground: &dyn Terrain, objects: &[Collider]) -> TileMap {
    let mut map = TileMap::new(WORLD, agent, side).expect("valid grid");
    for tile in 0..map.len() {
        assert!(map.rebuild(tile, ground, objects));
    }
    map
}

fn connected(map: &TileMap, from: [f64; 3], to: [f64; 3]) -> bool {
    let (start, goal) = (map.cell(from).expect("standing start"), map.cell(to).expect("standing goal"));
    Flow::to(map, goal, &Travel::default()).expect("goal field").cost(map, start).is_some()
}

#[test]
fn the_first_ring_includes_all_four_diagonal_contacts() {
    let post = Collider::Trunk(Block { min_x: 4., min_y: 4., max_x: 4.25, max_y: 4.25, bottom: 0., top: 3. });
    for side in [5, 16, 32] {
        let map = bake(AGENT, side, &Flat, &[post]);
        for x in [3.875, 4.375] {
            for y in [3.875, 4.375] {
                assert_eq!(map.cell([x, y, 0.]), None, "contact at ({x}, {y})");
            }
            assert!(map.cell([x, 3.625, 0.]).is_some());
        }
    }
    let point = bake(Agent { radius: 0., ..AGENT }, 16, &Flat, &[post]);
    assert!(point.cell([3.875, 3.875, 0.]).is_some());
}

struct Partition;
impl Terrain for Partition {
    fn height_at(&self, _: f64, _: f64) -> f64 {
        0.
    }

    fn walled(&self, (x, y): (f64, f64), (end, _): (f64, f64)) -> bool {
        x < 4. && end > 4. && y > 4.
    }
}

#[test]
fn an_interior_fence_disallows_contact_from_either_side_of_its_tip() {
    for (radius, nearest) in [(0.21, 3.875), (0.49, 3.625), (0.74, 3.375)] {
        let map = bake(Agent { radius, ..AGENT }, 4, &Partition, &[]);
        for x in [nearest, 8. - nearest] {
            assert_eq!(map.cell([x, nearest, 0.]), None);
            assert!(map.cell([x, nearest - AGENT.cell_size, 0.]).is_some());
        }
    }
}

struct Tunnel {
    slope: f64,
    gap: f64,
}

impl Terrain for Tunnel {
    fn height_at(&self, x: f64, _: f64) -> f64 {
        self.slope * x
    }

    fn triangles(&self, patch: &mut TrianglePatch) {
        let roof = [[0., 0.], [8., 0.], [8., 8.], [0., 8.]].map(|[x, y]| [x, y, self.gap + self.slope * x]);
        patch.add(Triangles::new(&roof, &[[0, 2, 1], [0, 3, 2]]).expect("sloped underside"));
    }
}

#[test]
fn the_downhill_shoulder_must_clear_a_sloping_ceiling_across_tiles() {
    for agent in [Body::Panther.agent(), Body::Bulwark.agent(), Agent { radius: 0.55, ..Body::Soldier.agent() }] {
        let slope = 0.8 * agent.max_slope;
        let low = Tunnel { slope, gap: agent.height + 0.4 * slope };
        // Leave space for the rounded footprint, the uphill step and the clipped edge of the roof.
        let high = Tunnel { slope, gap: agent.height + (agent.radius + 2.5 * agent.cell_size) * slope };
        let from = [3.125, 4.125, 3.125 * slope];
        let to = [4.875, 4.125, 4.875 * slope];
        for side in [8, 32] {
            assert_eq!(bake(agent, side, &low, &[]).cell(from), None);
            assert!(connected(&bake(agent, side, &high, &[]), from, to));
        }
        assert!(connected(&bake(Agent { radius: 0., ..agent }, 8, &low, &[]), from, to));
    }
}

const STRIP: Block = Block { min_x: 3.999, max_x: 4.251, min_y: 0., max_y: 8., bottom: 2.9, top: 3. };

#[test]
fn overlapping_a_cell_does_not_extend_a_narrow_bridge_or_ramp() {
    let bridge = bake(AGENT, 16, &Flat, &[STRIP.into()]);
    assert!(connected(&bridge, [4.125, 1., 0.], [4.125, 7., 0.]));
    assert_eq!(bridge.cell([4.125, 1., STRIP.top]), None);
    let ramp =
        Ramp { min_x: STRIP.min_x, max_x: STRIP.max_x, min_y: 0., max_y: 8., low: 2., high: 4., rises: Rise::South };
    let incline = bake(AGENT, 16, &Flat, &[Collider::Ramp(ramp)]);
    assert_eq!(incline.cell([4.125, 4., 3.]), None);
    let point = bake(Agent { radius: 0., ..AGENT }, 16, &Flat, &[Collider::Ramp(ramp)]);
    assert!(point.cell([4.125, 4., 3.]).is_some());
    assert_eq!(point.cell([3.875, 4., 3.]), None);
}

#[test]
fn adjacent_pieces_of_one_floor_can_meet_inside_a_cell_in_either_order() {
    let left = Block { min_x: 0., max_x: 4.02, ..STRIP };
    let right = Block { min_x: 4.02, max_x: 8., ..STRIP };
    let map = bake(AGENT, 16, &Flat, &[left.into(), right.into()]);
    assert_eq!(map, bake(AGENT, 16, &Flat, &[right.into(), left.into()]));
    for z in [0., 3.] {
        assert!(connected(&map, [1., 4., z], [7., 4., z]));
    }
}

struct Incline(f64);

impl Terrain for Incline {
    fn height_at(&self, x: f64, _: f64) -> f64 {
        ((x - 3.875) / 0.25).clamp(0., 1.) * self.0
    }
}

#[test]
fn a_one_cell_sampled_incline_has_the_same_grade_limit_as_a_ramp() {
    let agent = Body::Soldier.agent();
    for (high, expected) in [(agent.max_slope * agent.cell_size, true), (0.19, false)] {
        let ramp = Ramp { min_x: 3.875, max_x: 4.125, min_y: 0., max_y: 8., low: 0., high, rises: Rise::East };
        let deck = Block { min_x: ramp.max_x, max_x: 8., min_y: 0., max_y: 8., bottom: -1., top: high };
        let sampled = bake(agent, 16, &Incline(high), &[]);
        let explicit = bake(agent, 16, &Flat, &[Collider::Ramp(ramp), deck.into()]);
        for map in [&sampled, &explicit] {
            assert_eq!(connected(map, [1., 2., 0.], [7., 2., high]), expected);
        }
    }
}

#[test]
fn stepping_up_must_clear_the_roof_above_the_trailing_shoulder() {
    let body = Agent { radius: 0.21, ..Body::Soldier.agent() };
    let step = Block { min_x: 4., max_x: 8., min_y: 0., max_y: 8., bottom: 0., top: 0.125 };
    let from = [3.875, 4.125, 0.];
    let to = [4.125, 4.125, step.top];
    for (rise, expected) in [(0.05, false), (step.top, true)] {
        let roof = Block { min_x: 0., max_x: 3.75, bottom: body.height + rise, top: 3., ..step };
        let map = bake(body, 16, &Flat, &[step.into(), Collider::Trunk(roof)]);
        assert_eq!(connected(&map, from, to), expected);
        assert_eq!(connected(&map, to, from), expected);
    }
}

struct BrokenFloor;

impl Terrain for BrokenFloor {
    fn height_at(&self, x: f64, y: f64) -> f64 {
        (x + y) * 0.125
    }

    fn stands_at(&self, x: f64, y: f64) -> bool {
        !(2.5..3.).contains(&x) || !(3.25..4.5).contains(&y)
    }
}

#[test]
fn every_standing_position_matches_a_direct_scan_of_the_whole_footprint() {
    let centre = |index: usize| (index as f64 + 0.5) * AGENT.cell_size;
    let mut ceilings = [[f64::INFINITY; 32]; 32];
    let mut objects = Vec::new();
    for (y, row) in ceilings.iter_mut().enumerate() {
        for (x, ceiling) in row.iter_mut().enumerate() {
            let (east, south) = (centre(x), centre(y));
            if !BrokenFloor.stands_at(east, south) {
                *ceiling = f64::NEG_INFINITY;
            } else if (x * 13 + y * 11) % 37 == 0 {
                // Each obstacle clears the immediately surrounding steps. More distant shoulders
                // encounter a mix of low and high obstructions along both axes.
                *ceiling = BrokenFloor.height_at(east, south) + AGENT.height + (1 + x % 4) as f64 / 16.;
                objects.push(Collider::Trunk(Block {
                    min_x: east - 0.1,
                    min_y: south - 0.1,
                    max_x: east + 0.1,
                    max_y: south + 0.1,
                    bottom: *ceiling,
                    top: *ceiling + 1.,
                }));
            }
        }
    }
    for (radius, rings) in [(0., 0), (0.21, 1), (0.5, 2), (0.71, 3), (1.06, 5)] {
        let map = bake(Agent { radius, ..AGENT }, 7, &BrokenFloor, &objects);
        for y in 0..map.height() {
            for x in 0..map.width() {
                let head = BrokenFloor.height_at(centre(x), centre(y)) + AGENT.height;
                let inside = x >= rings && y >= rings && x + rings < map.width() && y + rings < map.height();
                let fits = inside
                    && ceilings[y - rings..=y + rings]
                        .iter()
                        .all(|row| row[x - rings..=x + rings].iter().all(|&limit| head <= limit));
                assert_eq!(map.layers(x, y), usize::from(fits), "radius {radius} at ({x}, {y})");
            }
        }
    }
}
