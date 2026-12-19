//! Run the traversal controls on the same 60 Hz rules as a room. No visual fixtures.
mod common;

use common::{FIRE, IDLE, PLAIN, Rig};
use mission::tables::Gun;
use mission::traversal::{PACK, Travel};
use mission::{Act, Command, Held, Input, Step};

const RUN: Held = Held { z: 1.0, sprint: true, ..IDLE };

fn pilot() -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Breach);
    rig.run.host.clear();
    rig.run.player.z = 200.;
    rig
}

#[test]
fn jump_is_a_single_arc_with_an_airborne_shot_and_no_free_double_jump() {
    let mut rig = pilot();
    let ammo = rig.run.rounds(Gun::Crimson).unwrap();
    rig.run.tick(&Input { acts: vec![Act::Command(Command::Jump)], ..Input::default() });
    rig.ticks(17, IDLE);
    let peak = rig.run.player;
    assert_eq!(peak.motion.kind, Travel::Jump);
    assert!((peak.motion.height - 1.05).abs() < 1e-8);
    assert!((peak.y - 2.66).abs() < 1e-8);
    rig.command(Command::Jump);
    rig.tick(FIRE);
    assert!(rig.run.player.motion.height < peak.motion.height);
    assert_eq!(rig.run.rounds(Gun::Crimson), Some(ammo - 1));
    rig.ticks(17, IDLE);
    assert_eq!(rig.run.player.motion.kind, Travel::Ground);
    assert_eq!(rig.run.player.motion.height, 0.0);
    assert_eq!(rig.run.player.y, 1.61);
}

#[test]
fn a_slide_carries_forward_settles_low_and_can_be_broken_with_a_jump() {
    let mut rig = pilot();
    rig.run.player.x = -6.2; // The flat west lane runs alongside the well.
    rig.ticks(16, RUN);
    let start = rig.run.player.z;
    rig.command(Command::Crouch);
    rig.ticks(19, RUN);
    let slide = rig.run.player;
    assert_eq!(slide.motion.kind, Travel::Slide);
    assert!(slide.y < 0.9 && slide.z < start - 1.8);
    assert!(!rig.run.sprint);
    let mut leap = rig.run.clone();
    leap.command(Command::Jump);
    leap.tick(&Input::default());
    assert_eq!(leap.player.motion.kind, Travel::Jump);
    assert!(leap.player.vz < -6.0 && !leap.player.motion.low);
    rig.ticks(57, IDLE);
    let low = rig.run.player;
    assert_eq!(low.motion.kind, Travel::Ground);
    assert!(low.motion.low);
    assert!((low.y - 1.16).abs() < 0.01);
    assert!((start - low.z - 4.758).abs() < 0.06);
    rig.command(Command::Crouch);
    rig.ticks(40, IDLE);
    assert!(!rig.run.player.motion.low);
    assert!((rig.run.player.y - 1.61).abs() < 1e-4);
}

#[test]
fn barricades_block_at_ground_level_carry_the_climber_and_release_a_falling_pilot() {
    for (z, top, kind) in [(196.45, 1.2, Travel::Mantle), (197.44, 1.8, Travel::Climb)] {
        let mut rig = pilot();
        rig.run.player.x = -9.15;
        rig.run.player.z = z;
        rig.run.player.yaw = -core::f64::consts::FRAC_PI_2;
        rig.ticks(12, RUN);
        assert!(rig.run.player.x > -9.5);
        let ammo = rig.run.rounds(Gun::Crimson);
        rig.command(Command::Jump);
        let plant = if kind == Travel::Mantle { 30 } else { 50 };
        rig.ticks(plant - 1, FIRE);
        assert_eq!(rig.run.player.motion.kind, kind);
        assert!(rig.run.player.motion.height > 0.3);
        assert_eq!(rig.run.rounds(Gun::Crimson), ammo);
        rig.command(Command::Jump);
        rig.command(Command::Crouch);
        rig.tick(IDLE);
        assert_eq!(rig.run.player.motion.kind, Travel::Ground);
        assert_eq!(rig.run.player.motion.height, top);
        assert!(!rig.run.player.motion.low);
        assert!(rig.run.player.x < -9.66);
        rig.until(0.8, RUN, |run| run.player.motion.kind == Travel::Fall);
        rig.until(0.8, RUN, |run| run.player.motion.kind == Travel::Ground);
        let me = rig.run.player;
        assert!(me.x < -10.6);
        assert_eq!(me.motion.height, mission::maze::deck(me.x, me.z));
    }
}

#[test]
fn optional_pack_survives_a_save_and_cannot_refire_until_recharged() {
    let mut rig = pilot();
    assert!(!rig.run.profile.boost_pack);
    rig.run.player.x = PACK[0];
    rig.run.player.z = PACK[1];
    rig.tick(IDLE);
    assert!(rig.run.profile.boost_pack);
    let save = rig.log.last_save();
    assert!(save.boost_pack);
    let mut resumed = Rig::new(save, PLAIN);
    resumed.start(Step::Pad);
    resumed.command(Command::Jump);
    resumed.ticks(18, IDLE);
    let launch = resumed.run.player.z;
    resumed.command(Command::Jump);
    resumed.tick(IDLE);
    assert_eq!(resumed.run.player.motion.kind, Travel::Boost);
    let stamina = resumed.run.player.stam;
    assert!(resumed.run.player.vz < -8.0);
    for _ in 0..24 {
        resumed.command(Command::Jump);
        resumed.tick(IDLE);
    }
    assert_eq!(resumed.run.player.motion.kind, Travel::Boost);
    assert!(resumed.run.player.motion.height > 2.4);
    assert_eq!(resumed.run.player.stam, stamina);
    resumed.ticks(45, IDLE);
    let reach = launch - resumed.run.player.z;
    assert!((11.0..14.0).contains(&reach), "coast from ignition measured {reach} m");
    assert_eq!(resumed.run.player.motion.kind, Travel::Ground);
    resumed.command(Command::Jump);
    resumed.ticks(10, IDLE);
    resumed.command(Command::Jump);
    resumed.tick(IDLE);
    assert_eq!(resumed.run.player.motion.kind, Travel::Jump);
    resumed.ticks(110, IDLE);
    resumed.command(Command::Jump);
    resumed.ticks(10, IDLE);
    resumed.command(Command::Jump);
    resumed.tick(IDLE);
    assert_eq!(resumed.run.player.motion.kind, Travel::Boost);
}

#[test]
fn raised_sights_keep_firing_with_all_five_weapons() {
    for gun in [Gun::Crimson, Gun::Jovian, Gun::Saturnian, Gun::Dorset, Gun::Gatling] {
        let mut rig = Rig::kestrel(PLAIN);
        rig.run.profile.starter = Some(if gun == Gun::Gatling { Gun::Dorset } else { gun });
        rig.start(Step::Vault);
        rig.run.gun = Some(gun);
        let aim = Held { aim: true, ..IDLE };
        rig.ticks(20, aim);
        let mag = rig.run.rounds(gun).unwrap();
        assert!(rig.run.aim > 0.98);
        rig.tick(Held { fire: true, ..aim });
        assert_eq!(rig.run.rounds(gun), Some(mag - 1));
        assert!(rig.run.aim > 0.98);
        rig.until(1.6, Held { fire: true, ..aim }, |run| run.rounds(gun) == Some(mag - 3));
        assert!(rig.run.aim > 0.98);
        rig.ticks(35, aim);
        assert_eq!(rig.run.rounds(gun), Some(mag - 3));
        assert!(rig.run.aim > 0.98);
    }
}

#[test]
fn forward_jump_catches_a_lip_and_stops_at_a_bulkhead() {
    let mut rig = pilot();
    rig.run.player.x = 18.4;
    rig.run.player.z = 196.;
    rig.run.player.yaw = core::f64::consts::FRAC_PI_2;
    rig.command(Command::Jump);
    rig.tick(RUN);
    assert_eq!(rig.run.player.motion.kind, Travel::Jump);
    rig.until(0.6, RUN, |run| run.player.motion.kind == Travel::Mantle);
    rig.until(0.6, RUN, |run| run.player.motion.kind == Travel::Ground);
    assert!((rig.run.player.motion.height - 1.27).abs() < 1e-8);
    let mut rig = pilot();
    rig.run.player.yaw = core::f64::consts::FRAC_PI_2;
    rig.run.player.z = 192.5;
    rig.run.player.x = 19.8;
    rig.run.profile.boost_pack = true;
    rig.command(Command::Jump);
    rig.ticks(13, RUN);
    rig.command(Command::Jump);
    rig.ticks(68, RUN);
    assert!(rig.run.player.x < 20.6);
    assert_eq!(rig.run.player.motion.kind, Travel::Ground);
}

#[test]
fn an_uncommitted_reload_gives_way_to_a_climb_without_free_ammo() {
    let mut rig = pilot();
    rig.run.player.x = 19.;
    rig.run.player.z = 196.;
    rig.run.player.yaw = core::f64::consts::FRAC_PI_2;
    rig.tick(FIRE);
    let rounds = rig.run.rounds(Gun::Crimson);
    rig.ticks(20, IDLE);
    rig.command(Command::Reload);
    rig.ticks(5, IDLE);
    rig.command(Command::Jump);
    rig.tick(IDLE);
    assert_eq!(rig.run.player.motion.kind, Travel::Mantle);
    rig.ticks(29, IDLE);
    assert!((rig.run.player.motion.height - 1.27).abs() < 1e-8);
    assert_eq!(rig.run.rounds(Gun::Crimson), rounds);
}
