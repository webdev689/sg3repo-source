//! Strike damage on level ground, away from the soldier who called it.
use super::{LOCK, ORBITAL_SHELL, RAILCANNON, SEE, SLUG, Salvo, WALKING, WALKING_SHELL};
use crate::Event;
use crate::conquest::Side;
use crate::destruction::field::Kind as Solid;
use crate::land::Land;
use crate::land::ground::{self, Ground};
use crate::ordnance::BARRAGE;
use crate::ordnance::blast::ARTILLERY;
use crate::ordnance::flight::{Attack, Fletcher};
use crate::ordnance::sky::HIT;
use crate::rank::Rank;
use crate::tables::Kind;
use crate::tick::DT;
use crate::{Options, Profile, Run};
use alloc::vec::Vec;

fn field() -> Run {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1847);
    // Without a land, indoor spawns climb the intro's 3.15 m ledge while the shell lands at zero.
    run.stage.outside = true;
    run
}

#[test]
fn a_bomb_fells_a_miniboss_husk_but_a_surviving_flicker_can_take_another_hit() {
    let mut run = field();
    let husk = run.hatch(Kind::Husk, Rank::Miniboss, 45., 0., 0.);
    let flicker = run.host.len();
    run.hatch_flicker(Rank::Miniboss, 40., 0., 0.);
    let beacon = [40., 0., 0.];
    let mut jet = Fletcher::plan(None, beacon, 0., Attack::Bomb);
    run.artillery(&mut jet, HIT, DT, beacon, None);
    assert_eq!(run.host[husk].hp, 0.);
    let survivor = &run.host[flicker];
    assert!(survivor.hp > 0. && survivor.ordeal.toss.is_some() && survivor.ordeal.gone.is_none());
    run.strike_charge(beacon, &ORBITAL_SHELL, None);
    assert!(run.host[flicker].hp == 0. && run.host[flicker].ordeal.gone.is_some());
}

#[test]
fn orbital_and_walking_shells_clear_different_targets() {
    for piece in [BARRAGE, WALKING] {
        let mut run = field();
        let mut salvo = Salvo::planned(piece, 1, [80., 0., 0.], 0., 1847, false);
        let round = salvo.rounds[0];
        let nest = run.spawn(Kind::Nest, round.x, round.z, 0.);
        let rim = run.spawn(Kind::Skitter, round.x + 12., round.z, 0.);
        let elite = run.host.len();
        run.hatch_flicker(Rank::Elite, round.x - 2., round.z, 0.);
        run.salvo(&mut salvo, piece, round.at, None);
        assert_eq!(run.host[nest].hp, 0.);
        assert_eq!(run.host[rim].hp == 0., piece == BARRAGE);
        assert_eq!(run.host[elite].hp == 0., piece == WALKING);
    }
}

#[test]
fn the_railcannon_fells_its_mark_but_a_husk_at_the_rim_can_live() {
    let mut run = field();
    let mut salvo = Salvo::planned(RAILCANNON, 1, [40., 0., 0.], 0., 1847, false);
    let husk = run.spawn(Kind::Husk, 41.05, 0., 0.);
    let flicker = run.host.len();
    run.hatch_flicker(Rank::Miniboss, 45., 0., 0.);
    run.salvo(&mut salvo, RAILCANNON, LOCK, None);
    assert_eq!(salvo.target, Some(run.host[flicker].id));
    let impact = salvo.rounds[0].at;
    run.salvo(&mut salvo, RAILCANNON, impact, None);
    assert_eq!(run.host[flicker].hp, 0.);
    let graze = &run.host[husk];
    assert_eq!(graze.lift, 0.);
    assert!((0.65..0.67).contains(&graze.hp), "grazing hit left {} HP", graze.hp);
}

#[test]
fn a_wall_stops_the_rounds_that_come_down_from_its_own_side_of_the_sky() {
    let yard = Ground {
        west: -30,
        north: -30,
        side: 61,
        height: &|_, _| 0.,
        flags: &|_, _| 0,
        sides: &[(0., 29.), (90., 29.), (180., 29.), (270., 29.)],
        solids: &[],
    };
    // It stands 4 m from the mark, across the way up to the squad's vessel.
    let (east, north) = (SEE[0], SEE[2]);
    let level = roots::sqrt(east * east + north * north);
    let wall = [east / level * 4., 5., north / level * 4.];
    let yaw = libm::atan2(east, -north);
    for (army, stopped) in [(None, true), (Some(Side::Ours), true), (Some(Side::Theirs), false)] {
        for piece in [BARRAGE, RAILCANNON] {
            let mut run = field();
            let mut land = Land::read(&ground::bytes(&yard)).expect("a yard");
            assert!(land.field.register(wall, [12., 10., 0.5], yaw, Solid::Bay));
            run.stand_on(land);
            let mut salvo = Salvo::planned(piece, 1, [0.; 3], 0., 1847, true);
            let lands = salvo.rounds[0].at;
            run.salvo(&mut salvo, piece, lands, army);
            let foot = salvo.rounds[0].foot.expect("it is fired");
            assert_eq!(foot[1] > 1., stopped, "{army:?}: {foot:?}");
            let ways = run.events.iter().filter_map(|event| match event {
                Event::Ordnance { at, way, .. } if *at == foot => Some(*way),
                _ => None,
            });
            let ways: Vec<_> = ways.collect();
            assert_eq!(ways.len(), 2, "it is fired, and it hits");
            for way in ways {
                assert_eq!(way[0] * east + way[2] * north > 0., stopped, "{army:?}: the page draws it from there");
            }
        }
    }
}

#[test]
fn every_charge_keeps_the_same_friendly_fire_falloff() {
    for charge in [ARTILLERY, ORBITAL_SHELL, WALKING_SHELL, SLUG] {
        assert_eq!(charge.hurt(charge.core), 100.);
        assert_eq!(charge.hurt((charge.core + charge.edge) * 0.5), 32.5);
        assert_eq!(charge.hurt(charge.edge), 10.);
        assert_eq!(charge.hurt(charge.edge + 0.01), 0.);
    }
}
