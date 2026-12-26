//! A gorge with a strip of dry bank at its bottom, and a road's bridge over it.
use super::super::{Land, STEP, ground};
use super::DECK;
use std::vec::Vec;

/// The deck's top, and the bank's, metres.
const TOP: f64 = 12.;
const BANK: f64 = 2.;

/// 80 m of ground, a sample each metre. The gorge is between 10 m west and east, its bank between 3 m, and the bridge
/// along `z` = 0 in stretches of 4 m, if it is there.
fn gorge(bridge: bool) -> Land {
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
