//! The same boss at an elevated nest, far beyond the corners of the opening vault.

use super::*;
use crate::foes::bulwark_point;
use crate::land::Land;
use crate::land::ground::{self, Ground, Solid};
use crate::tick::DT;
use crate::traversal::Motion;
use crate::vehicle::Frame;
use crate::{Options, Profile};

const HILL: f64 = 18.;

fn sentry(solids: &[Solid]) -> Run {
    let bytes = ground::bytes(&Ground {
        west: -100,
        north: -100,
        side: 201,
        height: &|_, _| HILL,
        flags: &|_, _| 2,
        sides: &[(0., 90.), (90., 90.), (180., 90.), (270., 90.)],
        solids,
    });
    let mut land = Land::read(&bytes).expect("ground");
    land.lead(40., 40., 2.);
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 83);
    run.stand_on(land);
    run.stage.outside = true;
    run.stage.combat = true;
    run.stage.play = true;
    run.host.clear();
    run.spawn(Kind::Bulwark, 40., 40., 0.);
    run.host[0].cool = LOCK;
    let me = &mut run.player;
    (me.x, me.y, me.z, me.motion) = (40., HILL + 1.6, 56., Motion::standing(HILL));
    run
}

fn tick(run: &mut Run) {
    run.t += DT;
    let mut foe = run.host[0].clone();
    run.move_enemy(0, &mut foe, DT, &mut None);
    run.host[0] = foe;
}

fn strike(run: &mut Run) -> Volley {
    tick(run);
    let locked = run.host[0].volley.clone().expect("target acquired");
    assert!(run.host[0].wind);
    assert!(locked.finish > run.t + 1.3);
    assert_eq!(run.alarm, locked.finish);
    locked
}

fn impact(run: &mut Run, locked: Volley) {
    let before = run.player.hp;
    while run.t + DT < locked.finish {
        tick(run);
        assert!(run.shock.is_none());
        assert_eq!(run.player.hp, before);
    }
    for _ in 0..4 {
        tick(run);
    }
    assert_eq!(run.shock.as_ref().expect("impact").volley, locked);
}

#[test]
fn a_grounded_lock_lands_once_and_does_not_follow_the_player() {
    let mut run = sentry(&[]);
    let start = run.player.hp;
    let locked = strike(&mut run);
    assert_eq!(locked.tracks[0][0], Spot { x: 40., z: 56. });
    run.player.x += 9.;
    impact(&mut run, locked);
    assert_eq!(start, run.player.hp);
    let mut run = sentry(&[]);
    let locked = strike(&mut run);
    impact(&mut run, locked);
    let hurt = run.player.hp;
    assert!(hurt < start);
    for _ in 0..45 {
        tick(&mut run);
    }
    assert_eq!(hurt, run.player.hp);
    assert!(run.host[0].x > 35. && run.host[0].z > 35.);
    assert_eq!(run.host[0].lift, HILL);
}

#[test]
fn gates_and_upper_floors_shelter_a_squad_and_pulse_can_be_jumped() {
    let mut run = sentry(&[(0, [40., HILL, 49.], [12., 6., 2.], 0.)]);
    for _ in 0..240 {
        tick(&mut run);
    }
    assert!(run.host[0].volley.is_none());
    let stop = run.end_lane([40., 40.], [40., 56.]);
    assert!(stop.z < 49.);
    for (round, rise) in [(0, 4.), (2, 0.5)] {
        let mut run = sentry(&[]);
        run.host[0].round = round;
        let before = run.player.hp;
        let locked = strike(&mut run);
        run.player.motion.height += rise;
        run.player.y += rise;
        impact(&mut run, locked);
        assert_eq!(before, run.player.hp);
    }
}

#[test]
fn armour_draws_a_rush_on_the_real_map_and_can_escape_its_lane() {
    for dodge in [false, true] {
        let mut run = sentry(&[]);
        run.host[0].round = 1;
        run.player.x = 5.;
        let tank = Vehicle::new(100, Frame::Meerkat, None, [40., HILL, 55.], 0.);
        run.vehicles.push(tank);
        let locked = strike(&mut run);
        assert_eq!(locked.phase, RUSH);
        assert_eq!(locked.tracks[0][1], Spot { x: tank.x, z: tank.z });
        if dodge {
            run.vehicles[0].x += 12.;
        }
        impact(&mut run, locked);
        let z = run.host[0].z;
        assert!((46.5..47.).contains(&z), "dash ended at {z}");
        assert_eq!(run.vehicles[0].hp < tank.hp, !dodge);
    }
}

#[test]
fn shutters_use_the_slope_height_and_killing_the_guard_does_not_run_the_vault_script() {
    let mut run = sentry(&[]);
    let start = run.step;
    let full = run.host[0].hp;
    let ray = [0., 0., -1.];
    let at = |run: &Run, part: usize| {
        let foe = &run.host[0];
        bulwark_point(foe, bulwark_sites(foe, run.t)[part], 0.)
    };
    let core = at(&run, 2);
    assert!(core[1] > HILL);
    run.guard_round(0, core, ray, 100.);
    assert_eq!(run.host[0].hp, full);
    for part in 0..3 {
        run.t += 2.;
        let point = at(&run, part);
        let me = &mut run.player;
        me.x = point[0];
        me.yaw = 0.;
        me.pitch = libm::atan((point[1] - me.y) / (me.z - point[2]));
        let found = run.target(&run.host[0]).expect("an exposed organ");
        assert_eq!(found.part, Some(part));
        assert!(!found.shield);
        run.guard_round(0, point, ray, 100.);
    }
    assert_eq!(run.host[0].status, Status::Death);
    assert_eq!(run.step, start);
    assert!(run.brood.is_empty());
    for _ in 0..150 {
        tick(&mut run);
    }
    assert!(run.discharge.is_some_and(|flare| flare.y > HILL));
    assert!(run.host[0].drops.iter().all(|drop| drop.flight.is_finite()));
}

fn guardian(form: u8) -> Run {
    let mut run = sentry(&[]);
    run.host.clear();
    run.hatch_guardian(form, 40., 40., 0.);
    run.host[0].cool = LOCK;
    run
}

#[test]
fn every_guardian_commits_its_shape_and_damage_once_and_lets_the_soldier_step_clear() {
    // Check the entire repertoire, every shutter configuration and the original sentry.
    for (form, phases) in [(0, &[0, 4, 3, 0, 5][..]), (1, &[4, 1, 4, 5, 1]), (2, &[0, 5, 3, 5]), (3, &[2, 5, 3])] {
        let base = guardian(form);
        for (round, &phase) in phases.iter().enumerate() {
            for mask in 0..=3 {
                let mut run = base.clone();
                run.host[0].round = round as u32;
                run.host[0].mask = mask;
                let locked = strike(&mut run);
                let want = if form == 0 && phase == 0 { mask.count_ones() } else { phase };
                assert_eq!(locked.phase, want, "form {form} round {round} mask {mask}");
                assert!((1..=4).contains(&locked.tracks.len()));
                assert!(on_lane(&locked, run.player.x, run.player.z, 0.));
                let before = run.player.hp;
                let mut away = run.clone();
                if phase == PULSE {
                    away.player.motion.height += 0.38;
                    away.player.y += 0.38;
                } else {
                    away.player.x += 10.;
                }
                impact(&mut away, locked.clone());
                assert_eq!(before, away.player.hp);
                impact(&mut run, locked.clone());
                assert_eq!(run.shock, away.shock);
                let strike_at = run.shock.as_ref().unwrap().born;
                assert!((locked.finish - 1e-9..=locked.finish + DT).contains(&strike_at));
                let after = before - locked.power;
                assert_eq!(run.player.hp, after, "only one hit, even where the cuts cross");
                for _ in 0..48 {
                    tick(&mut run);
                }
                assert_eq!(run.player.hp, after);
                assert!(run.host[0].volley.is_none());
                assert_eq!(run.alarm, 0.);
            }
        }
    }
}

#[test]
fn guardian_sockets_break_on_the_shared_clock_and_death_cancels_a_mark() {
    for form in 0..4 {
        let mut run = guardian(form);
        let shoot = |run: &mut Run, part: usize, power| {
            let foe = &run.host[0];
            let site = bulwark_sites(foe, run.t)[part];
            let at = run.organ(foe, part, site, 0.);
            run.guard_round(0, at, [0., 0., -1.], power);
        };
        assert_eq!((run.host[0].full, run.host[0].parts), (120., [33., 33., 54.]));
        shoot(&mut run, 2, 99.);
        for part in [None, Some(2), Some(3)] {
            run.bullet_hit(0, Gun::Crimson, 99., part, [40., HILL + 1., 40.]);
            assert_eq!(run.host[0].hp, 120.);
        }
        let locked = strike(&mut run);
        shoot(&mut run, 1, 33.);
        assert_eq!(run.host[0].mask, 2);
        // A second shot targeting the old socket must not trigger another break.
        run.bullet_hit(0, Gun::Crimson, 99., Some(1), [40., HILL + 1., 40.]);
        assert_eq!(run.host[0].wounds.len(), 1);
        shoot(&mut run, 0, 4.);
        assert_eq!(run.host[0].parts, [32., 0., 54.]);
        assert_eq!(run.host[0].volley, Some(locked.clone()));
        impact(&mut run, locked);
        shoot(&mut run, 0, 32.);
        assert_eq!(run.host[0].mask, 3);
        for _ in 0..225 {
            tick(&mut run);
            if run.host[0].wind {
                break;
            }
        }
        assert!(run.host[0].wind);
        shoot(&mut run, 2, 54.);
        assert_eq!(run.host[0].hp, 0.);
        assert_eq!(run.host[0].status, Status::Death);
        assert_eq!(run.host[0].first_break, Some(1));
        assert_eq!(run.alarm, 0.);
        assert!(run.host[0].volley.is_none());
        let hp = run.player.hp;
        for _ in 0..101 {
            tick(&mut run);
        }
        assert_eq!(run.player.hp, hp);
    }
}

#[test]
fn a_tight_corridor_leaves_a_step_in_place_of_an_inescapable_rake() {
    let mut run = sentry(&[
        (0, [38.7, HILL, 55.], [0.4, 6., 9.], 0.),
        (0, [41.3, HILL, 55.], [0.4, 6., 9.], 0.),
        (0, [40., HILL, 59.6], [3., 6., 0.4], 0.),
    ]);
    run.host[0].form = forms::RAVAGER;
    run.host[0].mask = 3;
    run.player.z = 58.5;
    let locked = strike(&mut run);
    assert_eq!(locked.phase, 0);
    assert_eq!(locked.tracks[0][0], locked.tracks[0][1]);
    run.player.z -= 1.6;
    let before = run.player.hp;
    impact(&mut run, locked);
    assert_eq!(run.player.hp, before);
}

#[test]
fn narrow_partitions_stop_the_cuts_and_stepping_one_deck_down_avoids_the_shock() {
    let base = sentry(&[(0, [42., HILL, 54.], [0.1, 6., 26.], 0.)]);
    for form in 0..4 {
        let mut run = base.clone();
        run.host[0].form = form;
        run.host[0].round = 1;
        let locked = strike(&mut run);
        assert!(locked.tracks.iter().flatten().all(|tip| tip.x < 42.));
        let hp = run.player.hp;
        run.player.motion.height -= 4.;
        run.player.y -= 4.;
        impact(&mut run, locked);
        assert_eq!(run.player.hp, hp);
    }
}

#[test]
fn the_ravager_dashes_to_the_old_mark_and_the_tyrant_backs_off() {
    let mut ravager = guardian(1);
    let locked = strike(&mut ravager);
    ravager.player.x = 32.;
    impact(&mut ravager, locked);
    assert_eq!(ravager.host[0].x, 40.);
    assert!((ravager.host[0].z - 49.35).abs() < 0.001);
    let mut tyrant = guardian(3);
    tyrant.player.z = 46.;
    tyrant.host[0].cool = 2.;
    for _ in 0..36 {
        tick(&mut tyrant);
    }
    assert!(tyrant.host[0].z < 39.2 && tyrant.host[0].x < 39.8);
}

#[test]
fn spread_soldiers_draw_separate_eruptions_and_the_tyrant_alternates_visible_lines() {
    use crate::armory::Loadout;
    use crate::conquest::tests as party;
    use crate::squad::Kits;
    let mut run = party::deployed(&mut party::land(7), &party::orders(7, 2, true));
    let kit = Loadout::new(Gun::Dorset, 0, 0).unwrap();
    run.muster(&Kits { mates: vec![kit; 3], ..Kits::default() });
    run.host.clear();
    let line = [[0., 326.], [5., 330.], [-5., 334.], [0., 339.]];
    for (pad, [x, z]) in line.into_iter().enumerate() {
        run.stand_in(pad as u32);
        let floor = run.floor(x, z);
        (run.player.x, run.player.z) = (x, z);
        run.player.y = floor + 1.61;
        run.player.motion = Motion::standing(floor);
        run.stand_back();
    }
    // Hatch after deployment so the first warning starts facing the line.
    run.hatch_guardian(2, 0., 320., 0.);
    run.host[0].cool = LOCK;
    run.host[0].mask = 3;
    let mut tyrant = run.clone();
    let locked = strike(&mut run);
    assert_eq!(locked.tracks.len(), 4);
    for [x, z] in line {
        let at = Spot { x, z };
        assert!(locked.tracks.contains(&[at, at]));
    }
    let hp = run.player.hp;
    let power = locked.power;
    impact(&mut run, locked);
    for pad in 0..4 {
        run.stand_in(pad);
        assert_eq!(run.player.hp, hp - power);
        run.stand_back();
    }
    tyrant.host[0].form = forms::TYRANT;
    assert_eq!(tyrant.guard_mark(&tyrant.host[0]), Some(line[3]));
    tyrant.host[0].round += 1;
    assert_eq!(tyrant.guard_mark(&tyrant.host[0]), Some(line[0]));
    tyrant.host[0].round += 1;
    tyrant.stand_in(3);
    tyrant.player.y += 4.;
    tyrant.stand_back();
    assert_eq!(tyrant.guard_mark(&tyrant.host[0]), Some(line[2]));
}

fn sight(run: &mut Run, at: [f64; 3], target: [f64; 3]) {
    let player = &mut run.player;
    [player.x, player.y, player.z] = at;
    let (dx, dz) = (target[0] - player.x, target[2] - player.z);
    player.yaw = libm::atan2(dx, -dz);
    player.pitch = libm::atan2(target[1] - player.y, hypot(&[dx, dz]));
}

#[test]
fn every_soldier_sees_the_same_shoulder_and_near_side_takes_the_shot() {
    for form in 0..4 {
        let mut run = guardian(form);
        for (part, site) in bulwark_sites(&run.host[0], run.t).into_iter().enumerate() {
            let point = run.organ(&run.host[0], part, site, 0.);
            assert_eq!(point, run.organ(&run.host[0], part, site, 1.9));
            let depth = if part == 2 { 35. } else { 29. };
            assert!((point[2] - (40. + depth * Kind::Bulwark.size() / 172.)).abs() < 1e-9);
            sight(&mut run, [40., HILL + 1.6, 57.], point);
            let hit = run.target(&run.host[0]).expect("front");
            assert_eq!((hit.part, hit.point, hit.shield), (Some(part), Some(point), part == 2));
            sight(&mut run, [40., HILL + 1.6, 23.], point);
            let hit = run.target(&run.host[0]).expect("armoured back");
            assert!(hit.shield && hit.part.is_none());
            if part < 2 {
                sight(&mut run, [if part == 0 { 57. } else { 23. }, point[1], point[2]], point);
                let hit = run.target(&run.host[0]).expect("in profile");
                assert_eq!(hit.part, Some(1 - part));
            }
        }
    }
}

#[test]
fn the_rear_plate_covers_the_open_core_after_a_quarter_turn() {
    let mut run = guardian(0);
    let foe = &mut run.host[0];
    foe.gait.as_mut().unwrap().bearing = core::f64::consts::FRAC_PI_2;
    foe.mask = 3;
    foe.parts = [0., 0., 54.];
    foe.hp = 54.;
    let core = run.organ(&run.host[0], 2, bulwark_sites(&run.host[0], run.t)[2], 0.);
    for assist in [false, true] {
        run.options.assist = assist;
        sight(&mut run, [23., core[1], core[2]], core);
        let hit = run.target(&run.host[0]).expect("back plate");
        assert!(hit.shield && hit.part.is_none());
        sight(&mut run, [57., core[1], core[2]], core);
        let hit = run.target(&run.host[0]).expect("open chest");
        assert!(!hit.shield && hit.part == Some(2));
    }
    run.guard_round(0, [38.9, core[1], core[2]], [1., 0., 0.], 8.);
    assert_eq!(run.host[0].hp, 54.);
    run.guard_round(0, [41.1, core[1], core[2]], [-1., 0., 0.], 8.);
    assert_eq!(run.host[0].hp, 46.);
}

#[test]
fn a_bulkhead_blocks_the_same_shot_that_would_break_a_shoulder() {
    let wall = (0, [40., HILL, 49.], [12., 6., 2.], 0.);
    for solid in [&[][..], &[wall][..]] {
        let mut run = sentry(solid);
        run.host.clear();
        run.hatch_guardian(1, 40., 40., 0.);
        let foe = &run.host[0];
        let point = run.organ(foe, 0, bulwark_sites(foe, run.t)[0], 0.);
        sight(&mut run, [40., HILL + 1.6, 56.], point);
        run.gun = Some(Gun::Crimson);
        run.load(Gun::Crimson, 5);
        run.shoot();
        assert_eq!(run.host[0].parts[0] < 33., solid.is_empty());
        assert_eq!(run.rounds(Gun::Crimson), Some(4));
    }
}

#[test]
fn only_walked_ground_advances_the_steps_and_turns_cross_the_seam() {
    let mut run = guardian(forms::TYRANT);
    assert!(!sentry(&[]).state_json().contains("\"bearing\":"));
    let state = run.state_json();
    for field in ["\"bearing\":", "\"stride\":", "\"travel\":"] {
        assert!(state.contains(field));
    }
    run.host[0].cool = 3.;
    run.host[0].gait.as_mut().unwrap().bearing = core::f64::consts::PI - 0.01;
    run.player.x = 39.9;
    run.player.z = 30.;
    tick(&mut run);
    let foe = &run.host[0];
    let gait = foe.gait.unwrap();
    assert!(gait.bearing > core::f64::consts::PI);
    assert!(gait.stride > 0. && (gait.stride * 0.36 - distance(foe, [40., 40.])).abs() < 1e-9);
    assert!((gait.travel.abs() - core::f64::consts::FRAC_PI_2).abs() < 1e-9);
    assert_eq!(crate::foes::bulwark_pose(foe, run.t + 50.), ("walk", gait.stride * 0.8));
}

#[test]
fn turn_before_the_warning_then_hold_through_the_rush_and_death() {
    let mut run = guardian(forms::RAVAGER);
    run.player.x = 56.;
    run.player.z = 40.;
    tick(&mut run);
    assert!(run.host[0].volley.is_none());
    assert!((run.host[0].gait.unwrap().bearing - 4.8 * DT).abs() < 1e-9);
    for _ in 0..100 {
        if run.host[0].wind {
            break;
        }
        tick(&mut run);
    }
    let gait = run.host[0].gait.unwrap();
    let locked = run.host[0].volley.clone().expect("turned and locked");
    assert_eq!(locked.phase, RUSH);
    let start = run.host[0].x;
    run.player.z += 9.;
    run.player.yaw = 0.5;
    impact(&mut run, locked);
    let foe = &run.host[0];
    assert!(foe.x > start + 4.);
    assert_eq!(foe.gait, Some(gait));
    let claws = crate::poses::hooks_at("attack", CONTACT, foe.mask).map(|[x, _]| gait.place(foe, x - 104., 42.));
    assert_eq!(run.shock.as_ref().unwrap().claw_hits, claws);
    run.fell(0);
    run.player.yaw = 2.;
    tick(&mut run);
    assert_eq!(run.host[0].gait, Some(gait));
    assert_eq!(run.host[0].down_yaw, Some(-gait.bearing));
}
