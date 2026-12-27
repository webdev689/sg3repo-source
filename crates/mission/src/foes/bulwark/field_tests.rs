//! The same boss at an elevated nest, far beyond the corners of the opening vault.

use super::*;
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
