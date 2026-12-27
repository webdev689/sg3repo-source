//! Trails from and to places the samples do not reach, on level ground with one wall.
use super::super::{Land, ground};
use crate::destruction::{Damage, Pit};
use crate::maths::hypot;

/// 60 m of level ground, a sample each metre, with a wall 20 m long and 2 m thick across the middle.
fn walled() -> Land {
    let bytes = ground::bytes(&ground::Ground {
        west: -30,
        north: -30,
        side: 61,
        height: &|_, _| 12.,
        flags: &|_, _| 0,
        sides: &[(0., 30.), (90., 30.), (180., 30.), (270., 30.)],
        solids: &[(0, [0., 12., 0.], [20., 4., 2.1], 0.)],
    });
    let mut land = Land::read(&bytes).expect("a ground");
    land.lead(0., 20., 1.);
    land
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
