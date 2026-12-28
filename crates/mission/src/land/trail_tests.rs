//! Trails from and to places the samples do not reach, on level ground with one wall.
use super::super::{Land, ground};
use crate::destruction::{Damage, Pit};
use crate::foes::navigation::RADIUS;
use crate::maths::hypot;

/// 60 m of level ground, a sample each metre, with a wall 20 m long and 2 m thick across the middle.
fn walled() -> Land {
    level(30, [-10., 10.], 2.1)
}

/// Level ground `out` metres each way, a sample each metre, with a wall so thick across the middle from one side of it
/// to another, in lengths of 20 m.
fn level(out: i32, [west, east]: [f64; 2], thick: f64) -> Land {
    let edge = f64::from(out);
    let count = libm::ceil((east - west) / 20.);
    let long = (east - west) / count;
    let lengths: Vec<_> =
        (0..count as i32).map(|n| (0, [west + (f64::from(n) + 0.5) * long, 12., 0.], [long, 4., thick], 0.)).collect();
    let bytes = ground::bytes(&ground::Ground {
        west: -out,
        north: -out,
        side: 2 * out + 1,
        height: &|_, _| 12.,
        flags: &|_, _| 0,
        sides: &[(0., edge), (90., edge), (180., edge), (270., edge)],
        solids: &lengths,
    });
    let mut land = Land::read(&bytes).expect("a ground");
    land.lead(0., edge * 2. / 3., 1.);
    land
}

fn long(way: &[[f64; 2]]) -> f64 {
    way.windows(2).map(|pair| hypot(&[pair[1][0] - pair[0][0], pair[1][1] - pair[0][1]])).sum()
}

#[test]
fn a_trail_leads_from_and_to_whoever_stands_too_near_a_wall_for_a_sample() {
    let land = walled();
    // Room enough to stand, and the nearest sample to each is inside the wall.
    let (north, south) = ([0.4, -1.31], [0.4, 1.31]);
    for (from, to) in [(north, [0., 20.]), ([0., 20.], north), (north, south), (south, north)] {
        assert!(land.free(from[0], from[1], 0.21) && land.free(to[0], to[1], 0.21));
        let trail = land.trail(from, to).expect("a way round");
        assert_eq!(trail.last(), Some(&to));
        assert!(trail.iter().any(|at| at[0].abs() > 10.), "{from:?} to {to:?} went through the wall: {trail:?}");
        let long = |pair: &[[f64; 2]]| hypot(&[pair[1][0] - pair[0][0], pair[1][1] - pair[0][1]]);
        assert!(trail.windows(2).all(|pair| long(pair) < 4.), "{trail:?}");
    }
}

#[test]
fn every_leg_of_a_trail_can_be_walked_straight() {
    // Two samples on round a corner of this wall is through it.
    let land = level(30, [-10.5, 10.5], 3.);
    for x in [-1., 0., 1., 2.] {
        let trail = land.trail([x, -10.], [0., 10.]).expect("a way round");
        assert!(trail.windows(2).all(|pair| land.straight(pair[0], pair[1], RADIUS)), "from {x}: {trail:?}");
    }
}

#[test]
fn whoever_goes_however_far_round_it_is_finds_a_way_where_the_search_gives_up() {
    // A wall right across 400 m of ground, but for 10 m at one end.
    let land = level(200, [-200., 180.], 2.1);
    let (from, to) = ([-150., -150.], [-150., 150.]);
    assert_eq!(land.trail(from, to), None);
    let trek = land.trek(from, to).expect("a way round");
    assert_eq!(trek.last(), Some(&to));
    assert!(trek.windows(2).all(|pair| land.straight(pair[0], pair[1], RADIUS)), "{trek:?}");
    let round = long(&[from, [181., -2.], [181., 2.], to]);
    assert!(long(&trek) < round * 1.15, "{} m, where {round} m is enough", long(&trek));
    // The same place, and one beside it.
    for to in [from, [-148., -150.]] {
        assert!(land.trek(from, to).is_some_and(|trek| long(&trek) < 4.));
    }
}

#[test]
fn a_crater_hides_whoever_is_down_in_it_from_all_but_those_who_look_over_its_edge() {
    let land = walled();
    let mut dug = Damage::bare();
    let (level, bomb) = (12., Pit { x: 0., z: 15., radius: 6.2, depth: 1.5, lip: 0.3, to: None });
    let man = |z: f64, up: f64, dug: &Damage| [0., level - dug.dug(0., z) + up, z];
    let far = [0., level + 1.42, 29.];
    assert!(land.sees(&dug, far, man(18., 0.55, &dug)), "nothing hides him on level ground");
    dug.dig_pit(bomb);
    // Down behind the edge nearest them, and up to fire over it.
    assert!(!land.sees(&dug, far, man(18.8, 0.55, &dug)));
    assert!(land.sees(&dug, far, man(18.8, 1.42, &dug)) && land.sees(&dug, man(18.8, 1.42, &dug), far));
    // Whoever stands on its edge looks down on him, even at the bottom.
    assert!(land.sees(&dug, man(20.8, 1.6, &dug), man(15., 0.9, &dug)));
    // Its far side is open to them, and it hides nobody beyond it who stands.
    assert!(land.sees(&dug, far, man(10.4, 1.2, &dug)));
    assert!(land.sees(&dug, far, man(5., 1.2, &dug)));
}

#[test]
fn a_ground_full_of_craters_takes_a_new_one_for_its_smallest() {
    let mut dug = Damage::bare();
    let pit = |n: u8, radius: f64| Pit { x: f64::from(n) * 20., z: 0., radius, depth: 1., lip: 0.2, to: None };
    (0..96).for_each(|n| dug.dig_pit(pit(n, if n == 7 { 1. } else { 4. })));
    dug.dig_pit(pit(200, 5.));
    assert_eq!(dug.craters().len(), 96);
    assert_eq!(dug.dug(7. * 20., 0.), 0.);
    assert_eq!(dug.dug(200. * 20., 0.), 1.);
}

#[test]
fn return_guidance_leads_around_a_wall_even_when_the_nearest_sample_is_inside_it() {
    let mut land = walled();
    land.sides = vec![[0., -1., -4.], [0., 1., 30.], [-1., 0., 30.], [1., 0., 30.]];
    for from in [[0.4, -1.31], [0., -7.], [9.5, -1.35]] {
        let mut at = from;
        for _ in 0..600 {
            let Some(target) = land.return_target(at) else { break };
            let [dx, dz] = [target[0] - at[0], target[1] - at[1]];
            let scale = 0.1 / hypot(&[dx, dz]);
            let next = [at[0] + dx * scale, at[1] + dz * scale];
            assert!(land.free(next[0], next[1], crate::traversal::RADIUS), "from {from:?} at {at:?} via {target:?}");
            at = next;
        }
        assert!(at[1] >= 4., "from {from:?} stuck at {at:?}");
    }
}
