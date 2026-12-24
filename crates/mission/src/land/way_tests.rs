//! The ways across rolling ground with a walled yard in the middle: what opens them, and what stands in them.
use super::super::{BODY, Land, STEP, ground};
use crate::maths::Random;
use std::vec::Vec;

/// 80 m of ground, a sample each metre, with a yard of breakable walls round the place, rails across the way to it, a
/// pond by it and a handrail outside.
fn yard() -> Land {
    let wall = |x: f64, z: f64, turn: f64| (1, [x, 11., z], [6., 5., 0.4], turn);
    let mut solids = Vec::new();
    for n in -2..=2 {
        let along = f64::from(n) * 6.;
        solids.extend([wall(along, -15., 0.), wall(along, 15., 0.)]);
        solids
            .extend([wall(-15., along, core::f64::consts::FRAC_PI_2), wall(15., along, core::f64::consts::FRAC_PI_2)]);
    }
    // A handrail at the waist, which passes between the knees and the chest.
    solids.push((0, [22., 13.03, 0.], [0.16, 0.16, 20.], 0.1));
    solids.extend((0..4).map(|n| (2, [-3. + 2. * f64::from(n), 11., -8.], [2., 2., 0.6], 0.3)));
    let bytes = ground::bytes(&ground::Ground {
        west: -40,
        north: -40,
        side: 81,
        height: &|x, z| 12. + 0.4 * libm::sin(x * 0.2) + 0.3 * libm::cos(z * 0.17),
        flags: &|x, z| u8::from(crate::maths::hypot(&[x - 6., z - 5.]) < 3.),
        sides: &[(0., 40.), (90., 40.), (180., 40.), (270., 40.)],
        solids: &solids,
    });
    let mut land = Land::read(&bytes).expect("a ground");
    land.lead(0., 0., 1.5);
    land
}

#[test]
fn what_breaks_opens_the_same_ways_as_working_them_all_out_again() {
    let mut land = yard();
    assert!(land.reaches(3., 3.) && !land.reaches(0., 30.), "the yard is shut");
    let mut opened = 0;
    // A wall of the yard, the rails within it, a corner, and the open ground.
    for [x, z] in [[1., -15.], [0., -8.], [15., 13.], [30., 30.]] {
        let before = land.field.broken();
        for at in 0..6 {
            land.field.blast([x, land.height(x, z) + 1., z], 4., f64::from(at));
        }
        opened += land.field.broken() - before;
        land.reopen(before);
        let mut anew = land.clone();
        anew.lead(0., 0., 1.5);
        assert!(land.way.steps == anew.way.steps, "other steps after the blast at {x} {z}");
        assert!(land.way.cost == anew.way.cost, "other ways after the blast at {x} {z}");
    }
    assert!(opened >= 6, "only {opened} broke");
    assert!(land.reaches(0., 30.));
}

#[test]
fn a_straight_walk_is_one_a_body_can_take_every_step_of() {
    let land = yard();
    let mut random = Random { state: 11 };
    let mut place = |about: f64| about + (random.draw() - 0.5) * 24.;
    let (mut clear, mut shut) = (0, 0);
    for n in 0..4000 {
        let about = [[0., -15.], [15., 0.], [22., 6.], [26., 0.]][n % 4];
        let (from, to) = ([place(about[0]), place(about[1])], [place(about[0]), place(about[1])]);
        let walks = |pad: f64| {
            (0..=200).all(|n| {
                let at: [f64; 2] = core::array::from_fn(|i| from[i] + (to[i] - from[i]) * f64::from(n) / 200.);
                !land.field.blocked([at[0], land.height(at[0], at[1]) + STEP, at[1]], pad, BODY - STEP)
            })
        };
        let straight = land.straight(from, to, 0.3);
        let water = |[x, z]: [f64; 2]| crate::maths::hypot(&[x - 6., z - 5.]) < 16.;
        if walks(0.32) && !(water(from) || water(to)) {
            assert!(straight, "nothing stands between {from:?} and {to:?}");
            clear += 1;
        } else if !walks(0.28) {
            // Whoever starts up against something may leave it.
            assert!(!straight || land.field.blocked([from[0], 12., from[1]], 0.3, 1.8), "{from:?} to {to:?}");
            shut += 1;
        }
    }
    assert!(clear > 800 && shut > 800, "{clear} clear and {shut} shut");
}

#[test]
fn whoever_walks_where_it_leads_gets_there_round_every_corner() {
    // Blocks at a slant close by the way, which a look a few samples on would cut across.
    let turned = |x: f64, z: f64, turn: f64| (0, [x, 11., z], [5., 5., 2.4], turn);
    let solids = [turned(-9., 6., 0.35), turned(8., 9., -0.6), turned(6., -9., 0.9), turned(-7., -9., 1.2)];
    let bytes = ground::bytes(&ground::Ground {
        west: -40,
        north: -40,
        side: 81,
        height: &|_, _| 12.,
        flags: &|_, _| 0,
        sides: &[(0., 40.), (90., 40.), (180., 40.), (270., 40.)],
        solids: &solids,
    });
    let mut land = Land::read(&bytes).expect("a ground");
    land.lead(0., 0., 1.5);
    let mut random = Random { state: 5 };
    let mut walked = 0;
    for _ in 0..400 {
        let from = [(random.draw() - 0.5) * 60., (random.draw() - 0.5) * 60.];
        if !land.free(from[0], from[1], 0.3) || !land.reaches(from[0], from[1]) {
            continue;
        }
        let mut at = from;
        walked += 1;
        let there = (0..2000).any(|_| {
            let Some(to) = land.toward(at[0], at[1]) else { return true };
            let gap = crate::maths::hypot(&[to[0] - at[0], to[1] - at[1]]);
            let step = if gap > 0.06 { 0.06 / gap } else { 1. };
            let next = [at[0] + (to[0] - at[0]) * step, at[1] + (to[1] - at[1]) * step];
            // Nothing helps them along a wall.
            if land.free(next[0], next[1], crate::foes::navigation::RADIUS) {
                at = next;
            }
            crate::maths::hypot(&at) < 2.5
        });
        assert!(there, "from {from:.1?} they stand at {at:.2?}");
    }
    assert!(walked > 200, "only {walked} set out");
}
