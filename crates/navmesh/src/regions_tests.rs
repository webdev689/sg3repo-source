//! The watershed's own cases, on an open field as a bake lays it.

use crate::collider::Collider;
use crate::common::{AGENT, Rules};
use crate::compact;
use crate::{Agent, Block, Bounds, Heights, NavMesh, Terrain, raster};

/// A way 3.2 m wide that winds back over itself, as a dungeon's does from one storey to the one over it: a corridor
/// at -8 m along y, turning east at its north end onto a ramp that climbs south to 0 m, and from the ramp's top a way
/// at 0 m west, over the corridor on a slab of rock from 4 m over the corridor's floor up to the way's.
struct OverItself;

impl Terrain for OverItself {
    fn height_at(&self, x: f64, y: f64) -> f64 {
        let corridor = x.abs() < 1.6 && (-16.0..12.0).contains(&y);
        let turn = (-1.6..9.6).contains(&x) && (-16.0..-12.8).contains(&y);
        let ramp = (6.4..9.6).contains(&x) && (-12.8..3.2).contains(&y);
        let way = (-6.4..9.6).contains(&x) && (3.2..6.4).contains(&y);
        if corridor || turn {
            -8.0
        } else if ramp {
            -8.0 + (y + 12.8) * 0.5
        } else if way {
            0.0
        } else {
            10.0
        }
    }
}

#[test]
fn no_region_lies_over_itself_where_a_way_winds_back_over_its_own_floor() {
    // Over this field one region once grew from the corridor up the ramp, along the way and back over the corridor
    // under it, so 24 columns held two of its floors and its outline crossed itself.
    let agent = Agent { cell_size: 0.4, walks_to_drops: true, ..AGENT };
    let bounds = Bounds { min_x: -12.0, min_y: -24.0, max_x: 16.0, max_y: 16.0 };
    let slab = Block { min_x: -1.6, min_y: 3.2, max_x: 1.6, max_y: 6.4, top: 0.0, bottom: -4.0 };
    let solid = raster::voxelise(&[Collider::from(slab)], &OverItself, bounds, &agent, true);
    let mut field = compact::open(solid, &agent);
    compact::erode(&mut field, &agent);
    // The way's floors, under the rock's tops at 10 m.
    let floors = |field: &compact::CompactField| {
        let under_rock = |floor: i64| field.grid.height(floor) < 5.0;
        field.columns.iter().flatten().filter(|span| span.walkable && under_rock(span.floor)).count()
    };
    let open = floors(&field);
    super::partition(&mut field, &[], &[[0.0, 10.0, -8.0]], false);
    assert_eq!(floors(&field), open, "every floor of the way kept: it is all one walk");
    let stacked = field.columns.iter().filter(|spans| {
        let regions: Vec<usize> = spans.iter().filter(|span| span.walkable).map(|span| span.region).collect();
        regions.iter().enumerate().any(|(at, region)| regions[at + 1..].contains(region))
    });
    assert_eq!(stacked.count(), 0, "columns holding two floors of one region");
    // Nor does a region meet itself beside a span it does not link to, as the corridor beside the slab's top would.
    let cells_x = field.grid.cells_x;
    let mut unjoined = 0;
    for (column, spans) in field.columns.iter().enumerate() {
        for span in spans.iter().filter(|span| span.walkable) {
            for direction in 0..4 {
                let Some((next_x, next_y)) = field.beside(column % cells_x, column / cells_x, direction) else {
                    continue;
                };
                let next = &field.columns[next_x + next_y * cells_x];
                let own = |(index, other): &(usize, &compact::OpenSpan)| {
                    other.walkable && other.region == span.region && span.link(direction) != Some(*index)
                };
                unjoined += next.iter().enumerate().filter(own).count();
            }
        }
    }
    assert_eq!(unjoined, 0, "spans beside a span of their own region they do not link to");
    assert_eq!(corner_to_corner(&field), 0, "spans corner to corner with a span of their own region, unjoined");
}

/// The walkable spans corner to corner with one of their own region that no walk joins them to through either column
/// between: each such pair, a region meeting itself at a cell's corner, is counted from both ends.
fn corner_to_corner(field: &compact::CompactField) -> usize {
    let cells_x = field.grid.cells_x;
    let mut unjoined = 0;
    for (column, spans) in field.columns.iter().enumerate() {
        let (ix, iy) = (column % cells_x, column / cells_x);
        for span in spans.iter().filter(|span| span.walkable) {
            for direction in 0..4 {
                let turn = (direction + 1) & 3;
                let Some((next_x, next_y)) = field.beside(ix, iy, direction) else { continue };
                let Some((corner_x, corner_y)) = field.beside(next_x, next_y, turn) else { continue };
                // The span of the corner's column a step one way then the other reaches, either way round.
                let through = |first: usize, second: usize| {
                    let (_, _, near) = field.linked(ix, iy, first, span.link(first)?);
                    near.link(second).filter(|_| near.walkable)
                };
                let joined = [through(direction, turn), through(turn, direction)];
                let corner = &field.columns[corner_x + corner_y * cells_x];
                let own = |(index, other): &(usize, &compact::OpenSpan)| {
                    other.walkable && other.region == span.region && !joined.contains(&Some(*index))
                };
                unjoined += corner.iter().enumerate().filter(own).count();
            }
        }
    }
    unjoined
}

#[test]
fn no_floor_is_laid_where_the_ground_holds_none_though_that_part_is_the_largest() {
    // A level field 80 m square, its west quarter walked and the rest walled off, as a forest block's banks are round
    // its floor: the walled part, the larger, lays no floor, nor the top of a rock a step high reaching onto it. The
    // west quarter is the 2 m cells whose middles lie west of 20 m; the rest hold no ground.
    let heights = (0..1600).map(|cell| (cell % 40 < 10).then_some(0.0)).collect();
    let walked = Heights::new(0.0, 0.0, 2.0, 40, 40, heights).expect("a grid");
    let bounds = Bounds { min_x: 0.0, min_y: 0.0, max_x: 80.0, max_y: 80.0 };
    let rock = Block { min_x: 14.0, min_y: 30.0, max_x: 40.0, max_y: 50.0, top: 0.3, bottom: -1.0 };
    let mesh = NavMesh::bake_colliders_on(&[Collider::from(rock)], &walked, bounds, &AGENT, &Rules);
    let near = mesh.nearest_point([10.0, 40.0, 0.0]).expect("floor on the quarter walked");
    assert!(near[0] < 20.0, "floor at {near:?}, on ground walled off");
    // Nor on the walled part, at the ground's height or atop the wall that stands for it.
    for z in [0.0, 0.3, 10.0] {
        let near = mesh.nearest_point([24.0, 40.0, z]);
        assert!(near.is_none_or(|near| near[0] < 20.0), "floor at {near:?}, on ground walled off");
    }
}
