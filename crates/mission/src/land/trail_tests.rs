//! Trails from and to places the samples do not reach, on level ground with one wall.
use super::super::{Land, ground};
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
