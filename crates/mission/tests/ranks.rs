//! Ranks, the three soldiers and the warning each gives, on the ordinary simulation clock.

mod common;
use common::{IDLE, PLAIN, Rig};
use mission::Step;
use mission::parts::Status;
use mission::rank::{Class, Rank};
use mission::tables::Kind;
use std::collections::{BTreeMap, BTreeSet};

fn yard() -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Pad);
    rig.run.host.clear();
    rig
}

/// One soldier of `class` in the open, `gap` metres north of the player and ready to fight.
fn duel(class: Class, rank: Rank, gap: f64) -> Rig {
    let mut rig = yard();
    (rig.run.player.x, rig.run.player.z) = (0., -106.);
    let index = rig.run.enlist(class, rank, 0., -106. - gap, 0.);
    rig.run.host[index].cool = 0.;
    rig
}

const SOLDIERS: [(Class, Rank); 6] = [
    (Class::Light, Rank::Lesser),
    (Class::Light, Rank::Minor),
    (Class::Heavy, Rank::Minor),
    (Class::Heavy, Rank::Major),
    (Class::Scout, Rank::Minor),
    (Class::Scout, Rank::Major),
];

#[test]
fn a_rank_scales_health_from_the_minor_and_leaves_the_bulwark_its_own() {
    let mut rig = yard();
    for (kind, minor) in [(Kind::Skitter, 2.), (Kind::Husk, 5.), (Kind::Soldier, 3.)] {
        for (rank, scale) in [
            (Rank::Lesser, 0.5),
            (Rank::Minor, 1.),
            (Rank::Major, 5. / 3.),
            (Rank::Elite, 11. / 3.),
            (Rank::Miniboss, 20. / 3.),
        ] {
            let index = rig.run.spawn(kind, 0., -120., 0.);
            assert_eq!(rig.run.host[index].rank, Rank::Minor);
            rig.run.promote(index, rank);
            let foe = &rig.run.host[index];
            assert!((foe.hp - minor * scale).abs() < 1e-12, "{kind:?} {rank:?}");
            assert_eq!(foe.hp, foe.full);
        }
    }
    let boss = rig.run.spawn(Kind::Bulwark, 0., -120., 0.);
    assert_eq!(rig.run.host[boss].rank, Rank::Boss);
    let heavy = rig.run.enlist(Class::Heavy, Rank::Minor, 0., -120., 0.);
    assert_eq!(rig.run.host[heavy].hp, 5.);
}

#[test]
fn every_soldier_shows_where_the_shot_will_go_before_it_leaves_the_barrel() {
    for (class, rank) in SOLDIERS {
        let mut rig = duel(class, rank, 20.);
        rig.until(1., IDLE, |run| run.host[0].wind);
        let warned = rig.run.t;
        let mut held = None;
        while rig.log.count("dorsetShot") == 0 {
            rig.tick(IDLE);
            let gun = rig.run.host[0].rifle.unwrap();
            if held.is_none_or(|(aim, _)| aim != gun.aim) {
                held = Some((gun.aim, rig.run.t));
            }
            assert!(rig.run.t - warned < 2., "{class:?} {rank:?} never fired");
        }
        assert!(rig.run.t - warned > 0.66, "{class:?} {rank:?} fired after {}", rig.run.t - warned);
        assert!(rig.run.t - held.unwrap().1 > 0.4, "{class:?} {rank:?} moved its line too late to dodge");
    }
}

#[test]
fn a_scout_follows_the_player_until_the_line_locks_and_a_sidestep_beats_the_shot() {
    for dodge in [false, true] {
        let mut rig = duel(Class::Scout, Rank::Minor, 28.);
        rig.until(1., IDLE, |run| run.host[0].wind);
        let first = rig.run.host[0].rifle.unwrap().aim;
        rig.ticks(40, mission::Held { x: 1., ..IDLE });
        assert_ne!(rig.run.host[0].rifle.unwrap().aim, first, "the line follows");
        rig.until(2., IDLE, |run| run.host[0].rifle.unwrap().locked(run.host[0].age));
        let held = if dodge { mission::Held { x: 1., ..IDLE } } else { IDLE };
        rig.until(1., held, |run| run.host[0].rifle.unwrap().fired.is_some());
        assert_eq!(rig.run.player.hp < 100., !dodge);
    }
}

#[test]
fn the_relay_field_is_a_horde_of_light_soldiers_with_few_guns_aimed_at_once() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Pad);
    assert_eq!(rig.run.host.len(), 16);
    rig.run.host.clear();
    rig.enter(Step::Siege);
    let (mut seen, mut peak) = (BTreeMap::new(), 0);
    while rig.run.step == Step::Siege {
        rig.run.player.hp = 100.;
        rig.tick(IDLE);
        for foe in &rig.run.host {
            seen.insert(foe.id, (foe.rifle.unwrap().class, foe.rank));
        }
        peak = peak.max(rig.run.host.iter().filter(|foe| foe.status == Status::Attack).count());
    }
    assert_eq!(seen.len(), 88);
    let count = |class, rank| seen.values().filter(|&&soldier| soldier == (class, rank)).count();
    let light = count(Class::Light, Rank::Lesser) + count(Class::Light, Rank::Minor);
    assert!(light * 5 >= seen.len() * 4, "{light} of {}", seen.len());
    assert!(count(Class::Light, Rank::Lesser) > count(Class::Light, Rank::Minor));
    for (class, rank) in SOLDIERS {
        assert!(count(class, rank) > 0, "no {class:?} {rank:?}");
    }
    // Three rifles, a Scout and two blades at the very most.
    assert!((3..=6).contains(&peak), "{peak} at once");
}

#[test]
fn a_soldier_who_is_reached_draws_his_blade_and_the_swing_can_be_stepped_out_of() {
    for (class, rank) in SOLDIERS {
        for escape in [false, true] {
            let mut rig = duel(class, rank, 2.4);
            rig.until(1., IDLE, |run| run.host[0].rifle.unwrap().blade);
            assert!(rig.run.host[0].wind);
            rig.ticks(30, IDLE);
            assert_eq!(rig.run.player.hp, 100., "{class:?} {rank:?} struck without a warning");
            if escape {
                rig.run.player.z = -98.;
            }
            rig.until(1.5, IDLE, |run| !run.host[0].rifle.unwrap().blade);
            assert_eq!(rig.run.player.hp < 100., !escape, "{class:?} {rank:?}");
            assert_eq!(rig.log.count("dorsetShot"), 0);
        }
    }
}

#[test]
fn no_soldier_falls_as_the_last_one_did() {
    let mut rig = yard();
    (rig.run.player.x, rig.run.player.z) = (0., -100.);
    let (mut last, mut seen) = (None, BTreeMap::new());
    for _ in 0..48 {
        rig.run.host.clear();
        let index = rig.run.enlist(Class::Light, Rank::Lesser, 0., -108., 0.);
        // The same shot every time: level, into the middle of the chest.
        (rig.run.player.yaw, rig.run.player.pitch) = (0., -0.045);
        for _ in 0..240 {
            if rig.run.host[index].hp <= 0. {
                break;
            }
            // He holds still for it, turned to face the player.
            (rig.run.host[index].x, rig.run.host[index].z) = (0., -108.);
            rig.run.host[index].cool = 1.;
            let gun = rig.run.host[index].rifle.as_mut().expect("a rifle");
            (gun.facing, gun.heading) = (core::f64::consts::PI, core::f64::consts::PI);
            rig.tick(common::FIRE);
        }
        assert!(rig.run.host[index].hp <= 0., "the shot never landed");
        let state = rig.run.state_json();
        let field = |key: &str| {
            let from = state.find(&format!("\"{key}\":")).unwrap_or_else(|| panic!("no {key}")) + key.len() + 3;
            state[from..].split([',', '}']).next().unwrap().to_owned()
        };
        let fall = [field("fall"), field("take"), field("mirror")];
        assert_ne!(Some(&fall[0]), last.as_ref(), "the same fall twice running");
        *seen.entry(fall.clone()).or_insert(0) += 1;
        last = Some(fall[0].clone());
    }
    assert!(seen.len() >= 8, "only {} different falls: {seen:?}", seen.len());
    let motions: BTreeSet<_> = seen.keys().map(|[name, ..]| name).collect();
    assert!(motions.len() >= 5, "a chest wound falls only {motions:?}");
    assert!(seen.values().max() <= Some(&8), "{seen:?}");
}

#[test]
fn a_miniboss_flicker_stands_taller_and_hurries_once_it_is_nearly_beaten() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Survivors);
    rig.at_archive();
    let count = |rig: &Rig, rank| rig.run.host.iter().filter(|foe| foe.flicker.is_some() && foe.rank == rank).count();
    assert_eq!(count(&rig, Rank::Major) + count(&rig, Rank::Miniboss), 0);
    for (x, rank) in [(24.7, Rank::Major), (-26., Rank::Miniboss)] {
        (rig.run.player.x, rig.run.player.z) = (x, 74.);
        rig.tick(IDLE);
        assert_eq!(count(&rig, rank), 1, "{rank:?}");
    }
    let boss = rig.run.host.iter().position(|foe| foe.rank == Rank::Miniboss).unwrap();
    assert_eq!(rig.run.host[boss].hp, 48.);
    assert_eq!(rig.run.host[boss].size(), 2.35 * 1.25);
}
