use super::{Bounds, Flow, TileMap, Travel};
use crate::foes::mesh::AGENT;
use crate::navigation::Flat;

#[test]
fn a_path_stops_at_the_nearest_valid_goal_including_secondary_goals() {
    let bounds = Bounds { min_x: 0., min_y: 0., max_x: 5., max_y: 5. };
    let mut map = TileMap::new(bounds, AGENT, 4).expect("map");
    for tile in 0..map.len() {
        assert!(map.rebuild(tile, &Flat, &[]));
    }
    let cell = |x| map.cell([x, 2., 0.]).expect("floor");
    let (left, right, start) = (cell(1.), cell(4.), cell(3.));
    let mut travel = Travel::default();
    assert!(Flow::begin_many(&map, &[], &travel).is_none());
    for goals in [[left, right, right], [right, right, left]] {
        let mut field = Flow::begin_many(&map, &goals, &travel).expect("field");
        assert_eq!(field.path(&map, right), None);
        field.advance(&map, usize::MAX);
        assert_eq!(field.path(&map, start).expect("route").last(), Some(&right));
        for goal in goals {
            assert_eq!(field.cost(&map, goal), Some(0));
            assert_eq!(field.next(&map, goal), None);
            assert_eq!(field.path(&map, goal).expect("goal"), [goal]);
        }
    }
    travel.zone(Bounds { min_x: 4., ..bounds }, -1., 1., 0);
    assert!(Flow::begin_many(&map, &[left, right], &travel).is_none());
}
