//! A gorge with a strip of dry bank at its bottom, and a road's bridge over it.
use super::super::{BENEATH, Land, STEP, ground};
use super::DECK;
use crate::destruction::Pit;
use crate::stage::Stage;
use crate::tables::Kind;
use crate::tick::DT;
use crate::{Options, Profile, Run};
use std::vec::Vec;

/// The deck's top, and the bank's, metres.
const TOP: f64 = 12.;
const BANK: f64 = 2.;

/// 80 m of ground, a sample each metre. The gorge is between 10 m west and east, its bank between 3 m, and the bridge
/// along `z` = 0 in stretches of 4 m, if it is there.
pub(crate) fn gorge(bridge: bool) -> Land {
    let deck = |x: f64| (8, [x, TOP - 0.4, 0.], [5.2, 0.4, 10.], 0.);
    let solids: Vec<_> = (-3..=3).filter(|_| bridge).map(|n| deck(4. * f64::from(n))).collect();
    let bytes = ground::bytes(&ground::Ground {
        west: -40,
        north: -40,
        side: 81,
        height: &|x, _| if x.abs() < 10. { BANK } else { TOP },
        flags: &|x, _| u8::from((3. ..=10.).contains(&x.abs())),
        sides: &[(0., 40.), (90., 40.), (180., 40.), (270., 40.)],
        solids: &solids,
    });
    let mut land = Land::read(&bytes).expect("a ground");
    land.lead(-30., 0., 0.5);
    land
}

#[test]
fn the_way_over_a_gorge_is_its_bridge() {
    let (land, bare) = (gorge(true), gorge(false));
    assert!(land.reaches(30., 0.) && land.reaches(0., 0.), "over the bridge to the far side");
    assert!(!bare.reaches(30., 0.), "there is no other way over");
    assert!(land.straight([-30., 0.], [30., 0.], 0.3) && !bare.straight([-30., 0.], [30., 0.], 0.3));
    assert!(!land.reaches(0., 20.), "nothing climbs down to the bank");
}

#[test]
fn a_deck_is_the_floor_of_whoever_is_not_under_it() {
    let land = gorge(true);
    assert!((land.height(0., 0.) - TOP).abs() < 0.01 && (land.bed(0., 0.) - BANK).abs() < 0.01);
    for (feet, floor) in [(TOP, TOP), (TOP - STEP + 0.02, TOP), (TOP + 9., TOP), (BANK, BANK), (TOP - 2., BANK)] {
        assert!((land.floor_by(0., 0., feet) - floor).abs() < 0.01, "a body at {feet}");
    }
    // Over the closed side of the gorge, only the deck can be stood on.
    assert!(land.opens(6., 0., TOP) && !land.opens(6., 0., BANK) && !land.open(6., 7.));
    assert!(land.drivable(6., 0., TOP));
    assert!(!land.drivable(6., 0., BANK) && !land.drivable(6., 7., TOP));
    assert!(land.flags.iter().any(|flags| flags & DECK != 0));
    assert!(gorge(false).flags.iter().all(|flags| flags & DECK == 0));
}

#[test]
fn nobody_goes_over_the_side_of_a_deck() {
    let land = gorge(true);
    // Off its end onto the road, and along it, but not off its side, though the bank there is open.
    assert!(land.joins([-13., 0.], [-15., 0.]) && land.joins([0., 0.], [1., 1.]));
    assert!(land.open(0., 6.) && !land.joins([0., 4.5], [0., 6.]) && !land.joins([0., 6.], [0., 4.5]));
    for feet in [TOP, TOP + 1.2] {
        let (x, z) = land.walk([0., 4.9], 0.2, 5.1, feet);
        assert!((x - 0.2).abs() < 1e-9 && (z - 4.9).abs() < 1e-9, "slid to {x} {z}");
    }
    // Whoever is on the bank already goes where they like, under the deck and out.
    assert!(land.walk([0., 5.1], 0., 4.9, BANK) == (0., 4.9) && land.walk([0., 4.9], 0., 5.1, BANK) == (0., 5.1));
}

#[test]
fn a_crater_in_the_bank_lowers_nobody_on_the_deck_over_it() {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
    run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
    run.stand_on(gorge(true));
    run.damage.dig_pit(Pit { x: 0., z: 0., radius: 4., depth: 1., lip: 0., to: None });
    for (feet, dug) in [(TOP, 0.), (BANK, 1.)] {
        assert!((run.ground_dig(0., 0., feet) - dug).abs() < 0.01, "under feet at {feet}");
        (run.player.x, run.player.z, run.player.motion.height) = (0., 0., feet);
        assert!((run.feet() - (feet - dug)).abs() < 0.01, "a soldier at {feet} stands at {}", run.feet());
    }
    assert!((run.soil(0., 0.) - TOP).abs() < 0.01, "what lies on the bridge lies on its deck");
}

#[test]
fn whoever_goes_over_the_side_lands_only_where_there_is_a_way_out() {
    let mut land = gorge(true);
    let off = |land: &Land| land.walk([0., 4.9], 0., 5.6, TOP);
    assert_eq!(off(&land), (0., 4.9), "nothing leads out of the gorge");
    land.flags = land.flags.iter().map(|flags| flags | BENEATH).collect();
    assert_eq!(off(&land), (0., 5.6), "a cutting is left beneath its bridge");
}

/// Level ground with a lane 60 m long over it, 6 m up: an overpass, or a deck like a bridge's.
fn lane(kind: i32) -> Land {
    let stretch = |n: i32| (kind, [4. * f64::from(n), LANE - 0.4, 0.], [4.4, 0.4, 5.], 0.);
    let bytes = ground::bytes(&ground::Ground {
        west: -40,
        north: -40,
        side: 81,
        height: &|_, _| 0.,
        flags: &|_, _| 0,
        sides: &[(0., 40.), (90., 40.), (180., 40.), (270., 40.)],
        solids: &(-7..=7).map(stretch).collect::<Vec<_>>(),
    });
    let mut land = Land::read(&bytes).expect("a ground");
    land.lead(0., 20., 0.5);
    land
}
const LANE: f64 = 6.;

#[test]
fn every_way_on_the_ground_goes_beneath_an_overpass() {
    let (land, bridge) = (lane(10), lane(8));
    assert!(land.straight([0., -15.], [0., 15.], 0.3) && !bridge.straight([0., -15.], [0., 15.], 0.3));
    assert!(land.reaches(0., 0.) && !bridge.reaches(0., 0.), "the place under it is one like any other");
    assert!(land.height(0., 0.).abs() < 0.01 && land.floor_by(0., 0., 0.).abs() < 0.01);
    for feet in [LANE - STEP + 0.02, LANE, LANE + 9.] {
        assert!((land.floor_by(0., 0., feet) - LANE).abs() < 0.01, "a body at {feet} is on the lane");
    }
}

#[test]
fn creatures_get_to_a_soldier_beneath_an_overpass_and_up_on_it() {
    for (kind, feet) in [(Kind::Skitter, 0.), (Kind::Husk, 0.), (Kind::Skitter, LANE), (Kind::Husk, LANE)] {
        let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
        run.stage = Stage { play: true, combat: true, outside: true, mission: 1, ..Stage::default() };
        run.stand_on(lane(10));
        (run.player.x, run.player.z, run.player.motion.height, run.player.y) = (0., 0., feet, feet + 1.61);
        let foe = run.spawn(kind, 3., 18., 0.);
        let there = (0..60 * 40).any(|_| {
            run.t += DT;
            run.chart();
            run.pursue(DT);
            let foe = &run.host[foe];
            run.nearest(foe.x, foe.z) < 1.5 && (foe.lift - feet).abs() < 0.5
        });
        let foe = &run.host[foe];
        assert!(there, "{kind:?} after a soldier {feet} m up is at {:?}", [foe.x, foe.lift, foe.z]);
    }
}

#[test]
fn terrain_contact_uses_the_triangle_under_the_body_and_leaves_hard_closures_alone() {
    use super::super::{CLOSED, GRADE, WATER};
    // The north-west half of one square is flat. Its south-east corner rises by 3 m.
    // On the west bank only the last quarter of a metre is too deep.
    let land = Land::read(&ground::bytes(&ground::Ground {
        west: -5,
        north: -5,
        side: 11,
        height: &|x, z| {
            if x <= -1. {
                -0.66
            } else if x >= 1. && z >= 1. {
                3.
            } else {
                0.
            }
        },
        flags: &|x, z| {
            if z < -2. {
                CLOSED
            } else if x <= -1. {
                CLOSED | WATER
            } else {
                CLOSED | GRADE
            }
        },
        sides: &[(0., 5.), (90., 5.), (180., 5.), (270., 5.)],
        solids: &[],
    }))
    .expect("a bank");
    for (x, z) in [(0.48, 0.48), (-0.7, 0.)] {
        assert!(!land.open(x, z), "keep the route sample conservative");
        assert!(land.drivable(x, z, 1.));
        assert_eq!(land.walk([0., 0.], x, z, 0.), (x, z));
    }
    for (x, z) in [(0.53, 0.53), (-0.81, 0.), (0., -3.), (5.1, 0.)] {
        assert!(!land.drivable(x, z, 1.), "blocked at {x} {z}");
        assert_ne!(land.walk([0.48, 0.48], x, z, 0.), (x, z));
    }
}

#[test]
fn the_water_can_start_inside_a_dry_sample() {
    let land = Land::read(&ground::bytes(&ground::Ground {
        west: -5,
        north: -5,
        side: 11,
        height: &|x, _| if x > 0. { -2. } else { 0. },
        flags: &|x, _| if x > 0. { 1 | 32 } else { 0 },
        sides: &[(0., 5.), (90., 5.), (180., 5.), (270., 5.)],
        solids: &[],
    }))
    .expect("a shore");
    assert!(land.open(0.4, 0.));
    assert!(land.drivable(0.25, 0., 1.));
    assert!(!land.drivable(0.4, 0., 1.));
}

#[test]
fn a_low_dry_bank_does_not_inherit_water_from_the_other_triangle() {
    let land = Land::read(&ground::bytes(&ground::Ground {
        west: -5,
        north: -5,
        side: 11,
        height: &|_, _| -3.,
        flags: &|x, z| if x > 0. && z > 0. { 1 | 32 } else { 2 },
        sides: &[(0., 5.), (90., 5.), (180., 5.), (270., 5.)],
        solids: &[],
    }))
    .expect("a low bank");
    assert!(land.drivable(0.49, 0.49, -2.));
    assert!(!land.drivable(0.51, 0.51, -2.));
}
