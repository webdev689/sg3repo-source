//! The ways across rolling ground with a walled yard in the middle: what opens them, and what stands in them.
use super::super::{BODY, Land, STEP, ground, near};
use super::{HERE, Heap, NONE, RADIUS, Road, STEPS, Way};
use crate::destruction::field::Kind as Solid;
use crate::maths::{Random, hypot};
use core::cmp::Reverse;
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
        flags: &|x, z| u8::from(hypot(&[x - 6., z - 5.]) < 3.),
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
fn what_is_put_up_shuts_the_same_ways_as_working_them_all_out_again() {
    let mut land = yard();
    let before = land.field.count();
    // One in the yard and one outside it, a nest's size.
    for (x, z) in [(4., -2.), (-25.3, 20.7)] {
        let y = land.height(x, z) + 0.75;
        assert!(land.field.register([x, y, z], [1.9, 1.5, 1.9], 0., Solid::Nest));
        assert!(land.way.steps[land.nearest(x, z)] != 0, "nothing is there yet");
    }
    let mut anew = land.clone();
    anew.lead(0., 0., 1.5);
    land.lead_round(before, [0., 0.], 1.5);
    assert!(land.way == anew.way, "other ways round what has been put up");
    assert_eq!(land.way.steps[land.nearest(4., -2.)], 0, "a way through it");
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
        let water = |[x, z]: [f64; 2]| hypot(&[x - 6., z - 5.]) < 16.;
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
            let gap = hypot(&[to[0] - at[0], to[1] - at[1]]);
            let step = if gap > 0.06 { 0.06 / gap } else { 1. };
            let next = [at[0] + (to[0] - at[0]) * step, at[1] + (to[1] - at[1]) * step];
            // Nothing helps them along a wall.
            if land.free(next[0], next[1], crate::foes::navigation::RADIUS) {
                at = next;
            }
            hypot(&at) < 2.5
        });
        assert!(there, "from {from:.1?} they stand at {at:.2?}");
    }
    assert!(walked > 200, "only {walked} set out");
}

#[test]
fn a_creature_can_walk_every_step_of_a_way() {
    let mut random = Random { state: 3 };
    let mut draw = |most: f64| (random.draw() - 0.5) * most;
    let posts: Vec<_> = (0..160).map(|_| (0, [draw(70.), 11., draw(70.)], [0.5, 5., 0.5], draw(3.))).collect();
    let mut bytes = ground::bytes(&ground::Ground {
        west: -40,
        north: -40,
        side: 41,
        height: &|_, _| 12.,
        flags: &|_, _| 0,
        sides: &[(0., 40.), (90., 40.), (180., 40.), (270., 40.)],
        solids: &posts,
    });
    // As a mission's, its samples are two metres apart, so the corner of a post can stand between two of them.
    bytes[12..16].copy_from_slice(&2000_i32.to_le_bytes());
    let mut among = Land::read(&bytes).expect("a ground");
    among.lead(0., 0., 4.);
    for land in [yard(), among] {
        let mut steps = 0;
        for (at, (step, &(dx, dz, _))) in
            (0..land.across * land.along).flat_map(|at| STEPS.iter().enumerate().map(move |step| (at, step)))
        {
            let to = land.step_from(at, dx, dz).filter(|_| land.way.leads(at, step));
            let Some([from, to]) = to.map(|to| [at, to].map(|at| land.place(at))) else { continue };
            assert!(land.straight(from, to, RADIUS), "from {from:?} to {to:?}");
            steps += 1;
        }
        assert!(steps > 9000, "only {steps}");
    }
}

#[test]
fn a_road_takes_the_very_steps_a_heap_finds_where_many_are_as_short() {
    let land = yard();
    for (to, near) in [([0., 0.], 1.5), ([30., 31.], 4.), ([-39., 12.], 13.), ([2., -15.], 3.), ([400., 0.], 1.)] {
        let Road(road) = land.road(to, near);
        let samples = road.steps.len();
        let mut plain = Way { next: vec![NONE; samples], cost: vec![u32::MAX; samples], steps: road.steps.clone() };
        let mut heap = Heap::new();
        for at in (0..samples).filter(|&at| road.steps[at] != 0) {
            let [x, z] = land.place(at);
            if hypot(&[x - to[0], z - to[1]]) <= near {
                (plain.next[at], plain.cost[at]) = (HERE, 0);
                heap.push(Reverse((0, at)));
            }
        }
        plain.mend(&land, heap);
        assert!(plain == *road, "to {to:?}");
    }
}

#[test]
fn a_walk_to_a_soldier_is_the_shortest_there_is_up_to_every_edge_of_the_ground() {
    let mut land = yard();
    let out = (near::REACH / land.step) as usize;
    for at in [[0., 0.], [-39., 3.], [39., 38.], [5., -38.], [-20., 39.], [17., 0.], [37., -39.]] {
        let (root, across) = (land.nearest(at[0], at[1]), land.across);
        let within = |sample: usize| {
            [(root % across, sample % across), (root / across, sample / across)]
                .iter()
                .all(|&(root, at)| (root.saturating_sub(out)..root.saturating_sub(out) + 2 * out + 1).contains(&at))
        };
        // Every sample asks those a step off it, until none has anything nearer to say.
        let mut cost = vec![u32::MAX; land.across * land.along];
        for door in land.doors(at) {
            cost[door] = 0;
        }
        let mut before = Vec::new();
        while before != cost {
            before.clone_from(&cost);
            for from in (0..cost.len()).filter(|&from| within(from)) {
                for (_, &(dx, dz, price)) in STEPS.iter().enumerate().filter(|&(step, _)| land.way.leads(from, step)) {
                    let to = land.step_from(from, dx, dz).filter(|&to| within(to));
                    cost[from] = cost[from].min(to.map_or(u32::MAX, |to| cost[to].saturating_add(price)));
                }
            }
        }
        land.nears = [const { None }; 4];
        assert!(land.chart(0, at));
        // From a shut sample it goes by the best beside it that can be walked to straight.
        let walk = |sample: usize| {
            if cost[sample] != u32::MAX || !within(sample) {
                return cost[sample];
            }
            let beside = STEPS.iter().filter_map(|&(dx, dz, _)| land.step_from(sample, dx, dz));
            let walks = |&to: &usize| land.straight(land.place(sample), land.place(to), RADIUS);
            beside.filter(walks).map(|to| cost[to].saturating_add(10)).min().unwrap_or(u32::MAX)
        };
        for (sample, tenths) in (0..cost.len()).map(|sample| (sample, walk(sample))) {
            let far = if tenths == u32::MAX { f64::INFINITY } else { f64::from(tenths) * 0.1 * land.step };
            assert!(land.walk_to(0, land.place(sample)) == far, "from {sample} to {at:?}");
        }
    }
}
