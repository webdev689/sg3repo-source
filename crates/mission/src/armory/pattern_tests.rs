use super::*;
use crate::parts::Action;
use crate::{Act, Options, Profile};

fn lane(gun: Gun, variant: u32) -> Run {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 19);
    run.act(&Act::ThrowDrill);
    run.act(&Act::Pause);
    run.act(&Act::Armory { foundry: gun, variant, sight: 0 });
    run.act(&Act::Pause);
    run.t = 1.;
    run.pose(Action::Idle);
    run.host.clear();
    run.player.y = 1.;
    run.player.yaw = 0.;
    run.player.pitch = 0.;
    run
}

#[test]
fn the_next_round_follows_the_sight_and_can_be_countered_by_an_absolute_look() {
    let mut run = lane(Gun::Dorset, 0);
    run.shoot();
    let first = run.live_kick().unwrap();
    assert_eq!((first.shot_yaw, first.shot_pitch), (0., 0.));
    assert!(first.pitch > 0. && first.yaw < 0.);
    let rounds = run.rounds(Gun::Dorset);
    run.shoot();
    assert_eq!(run.live_kick(), Some(first));
    assert_eq!(run.rounds(Gun::Dorset), rounds);
    run.t += 0.084;
    run.look_to(Some((0., 0.)));
    run.shoot();
    let second = run.live_kick().unwrap();
    assert!(second.pitch > first.pitch);
    assert_eq!(second.shot_pitch, first.pitch);
    assert!((second.shot_yaw - first.yaw).abs() < 1e-10);
    let point = run.trace.unwrap();
    assert!(point.y > run.player.y && point.x < run.player.x);
    assert_eq!((run.player.yaw, run.player.pitch), (0., 0.));
    run.t += 0.084;
    run.look_to(Some((-second.yaw, -second.pitch)));
    run.shoot();
    let third = run.live_kick().unwrap();
    assert!(third.shot_yaw.abs() < 1e-10 && third.shot_pitch.abs() < 1e-10);
    run.t += 0.7;
    assert_eq!(run.kick_offset(), (0., 0.));
    run.shoot();
    assert_eq!(run.live_kick().unwrap().index, 0);
}

#[test]
fn repeated_bursts_have_the_same_pattern_and_hip_fire_climbs_faster() {
    let pattern = |gun, ads, low| {
        let mut run = lane(gun, 0);
        run.aim = ads;
        run.player.motion.low = low;
        core::array::from_fn::<_, 12, _>(|_| {
            run.shoot();
            let offset = run.kick_offset();
            run.t += 5. / 60.;
            offset
        })
    };
    let hip = pattern(Gun::Dorset, 0., false);
    assert_eq!(hip, pattern(Gun::Dorset, 0., false));
    assert_ne!(hip, pattern(Gun::Crimson, 0., false));
    let aim = pattern(Gun::Dorset, 1., false);
    let low = pattern(Gun::Dorset, 1., true);
    assert!(hip[3].0 < 0. && hip[8].0 > 0.);
    assert!(hip[11].1 > aim[11].1 && aim[11].1 > low[11].1);
    assert!(hip.iter().all(|(x, y)| x.abs() < 2.2 * DEG && *y <= 6.4 * DEG));
}

#[test]
fn elevation_limits_and_weapon_changes_cannot_store_a_hidden_kick() {
    let mut run = lane(Gun::Dorset, 4);
    run.player.pitch = 1.26;
    run.shoot();
    assert_eq!(run.kick_offset().1, 0.);
    let saved = run.firearm.kick;
    run.pose(Action::Equip);
    assert!(run.live_kick().is_none());
    assert_eq!(run.firearm.kick, saved);
    run.pose(Action::Idle);
    assert_eq!(run.live_kick(), saved);
    run.act(&Act::Pause);
    run.act(&Act::Armory { foundry: Gun::Dorset, variant: 0, sight: 0 });
    assert!(run.firearm.kick.is_none());
}

#[test]
fn grip_entrenched_and_momentum_scale_the_round_once() {
    let mut run = lane(Gun::Dorset, 0);
    let raw = crate::json::parse(
        r#"{"foundry":"Dorset","variant":0,"tuning":{"recoil":30},"under":"grip","perks":["Momentum","Entrenched"]}"#,
    )
    .unwrap();
    let kit = Loadout::parse(&raw).unwrap();
    run.profile.armory = Some(kit);
    run.player.motion.low = true;
    let _ = run.firearm.edge.kill(kit, run.t);
    run.shoot();
    let kick = run.live_kick().unwrap();
    let mut control = lane(Gun::Dorset, 0);
    control.player.motion.low = true;
    control.shoot();
    let expected = 0.70 * 0.65 * 0.75;
    assert!((kick.power - expected).abs() < 1e-9);
    assert!((kick.pitch / control.live_kick().unwrap().pitch - expected).abs() < 1e-9);
    run.t += 4.;
    run.player.motion.low = false;
    run.shoot();
    assert!((run.live_kick().unwrap().power - 0.70).abs() < 1e-9);
}

#[test]
fn each_queued_round_moves_the_bore_once_and_release_resets_it() {
    let mut run = lane(Gun::Crimson, 1);
    for index in 0..3 {
        run.shoot();
        assert_eq!(run.live_kick().unwrap().index, index);
        run.t += 5. / 60.;
    }
    run.shoot();
    assert_eq!(run.live_kick().unwrap().index, 2);
    run.t += 1.;
    run.shoot();
    assert_eq!(run.live_kick().unwrap().index, 0);
}

#[test]
fn recruit_handling_and_jovian_pressure_change_the_actual_lift_together() {
    let mut trained = lane(Gun::Jovian, 0);
    let raw = crate::json::parse(
        r#"{"handling":"H5","skill":"","habit":"","conditioning":"","effects":[],"bionics":[],"drills":[]}"#,
    )
    .unwrap();
    trained.soldier = crate::soldier::Soldier::read(&raw).unwrap();
    let mut stock = lane(Gun::Jovian, 0);
    trained.shoot();
    stock.shoot();
    let first = trained.live_kick().unwrap();
    assert!((first.power - 0.85 * 0.65).abs() < 1e-9);
    assert!((first.pitch / stock.live_kick().unwrap().pitch - 0.85).abs() < 1e-9);
    trained.t += 0.16;
    stock.t += 0.16;
    trained.shoot();
    stock.shoot();
    let follow = trained.live_kick().unwrap();
    assert!(follow.power > first.power && follow.power < 0.85);
    assert!((follow.pitch / stock.live_kick().unwrap().pitch - 0.85).abs() < 1e-9);
    trained.t += 1.;
    trained.shoot();
    assert_eq!(trained.live_kick().unwrap().power, first.power);
}
