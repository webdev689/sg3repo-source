//! The surface a path rides where a dungeon's slab ends on a cell's edge, and the bake's lookup there.

use super::*;

/// The ground the bake samples under a slab's edge: between the storey under it and the floor past it.
struct Between;

impl Terrain for Between {
    fn height_at(&self, _x: f64, _y: f64) -> f64 {
        -4.0
    }
}

#[test]
fn a_point_a_rounding_past_a_slabs_edge_rides_its_top_not_the_ground_under_its_edge() {
    let slab = Block { min_x: 76.8, min_y: 16.0, max_x: 80.0, max_y: 19.2, top: 0.0, bottom: -4.8 };
    let colliders = [Collider::from(slab)];
    // Lion-grasslands' dungeon 4: a path's corner at the threshold of a door on the slab, back from the grid.
    let (x, y) = (78.80000000000001, 19.200000000000003);
    assert_eq!(surface_near(&colliders, &Between, (x, y, rounding(x, y)), Some(0.0)), 0.0);
    assert_eq!(
        surface_near(&colliders, &Between, (x, 19.21, rounding(x, 19.21)), Some(0.0)),
        -4.0,
        "a cell's hundredth past"
    );
    // The bake's own lookup takes the edge exactly: a lower floor's corner there is never read as the slab.
    assert_eq!(surface_near(&colliders, &Between, (x, y, 0.0), Some(0.0)), -4.0);
    assert!(
        rounding(2.8e6, 1.2e6) > 1e-9 && rounding(2.8e6, 1.2e6) < 1e-5,
        "a rounding's width far out, still no cell's"
    );
}

#[test]
fn a_lookup_through_the_footprints_answers_as_a_scan_of_every_collider_does_on_and_past_each_edge() {
    // Slabs and ramps on 3.2 m cells, overlapping and stacked as a dungeon's are, some far from the origin.
    let mut colliders = Vec::new();
    let mut seed = 7_u64;
    let mut next = |most: u64| {
        seed = seed.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1_442_695_040_888_963_407);
        (seed >> 33) % most
    };
    for number in 0..400_u64 {
        let far = if number % 5 == 0 { 2.8e3 } else { 0.0 };
        let (x, y) = (far + next(60) as f64 * 3.2, next(60) as f64 * 3.2);
        let (wide, deep) = ((1 + next(4)) as f64 * 3.2, (1 + next(4)) as f64 * 3.2);
        let top = next(12) as f64 * 0.8 - 4.0;
        let collider = if number % 3 == 0 {
            let rises = if number % 2 == 0 { Rise::East } else { Rise::South };
            let ramp = Ramp { min_x: x, min_y: y, max_x: x + wide, max_y: y + deep, rises, low: top, high: top + 1.6 };
            Collider::Ramp(ramp)
        } else {
            Collider::from(Block { min_x: x, min_y: y, max_x: x + wide, max_y: y + deep, top, bottom: top - 4.8 })
        };
        colliders.push(collider);
    }
    let footprints = Footprints::new(&colliders);
    let mut points = Vec::new();
    for collider in &colliders {
        let [min_x, min_y, max_x, max_y] = collider.footprint();
        for (x, y) in [(min_x, min_y), (max_x, max_y), (min_x, (min_y + max_y) / 2.0), ((min_x + max_x) / 2.0, max_y)] {
            let edge = rounding(x, y);
            points.extend([(x, y), (x - edge, y + edge), (x + edge, y - edge), (x - 0.01, y), (x, y + 0.01)]);
        }
    }
    points.extend((0..2000).map(|_| (next(200_000) as f64 / 1000.0 - 5.0, next(200_000) as f64 / 1000.0 - 5.0)));
    points.extend([(-1e4, 3.0), (3.0, 1e5), (2.9e3, -50.0)]);
    let mut covered = 0;
    for &(x, y) in &points {
        let edge = rounding(x, y);
        covered += usize::from(colliders.iter().any(|collider| collider.covers(x, y, edge)));
        for near in [None, Some(-4.0), Some(0.0), Some(2.4), Some(6.0)] {
            for edge in [0.0, edge] {
                let scanned = surface_near(&colliders, &Between, (x, y, edge), near);
                let looked = surface_near(footprints.near(&colliders, x, y), &Between, (x, y, edge), near);
                assert_eq!(scanned.to_bits(), looked.to_bits(), "({x}, {y}) edge {edge} near {near:?}");
            }
        }
    }
    assert!(covered * 2 > points.len(), "{covered} of {} points over a collider", points.len());
}

#[test]
fn no_colliders_file_nothing_and_every_lookup_reads_none() {
    let footprints = Footprints::new(&[]);
    assert_eq!(footprints.near(&[], 1.0, 2.0).count(), 0);
}
