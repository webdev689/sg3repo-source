//! vault.cjs at 60 Hz: the Bulwark's reveal holds the player and everything else still, whether its film plays out or
//! is cut, and is seen once; then each shoulder in both orders and the chest, through the real ray, with the meter's
//! echo of each hit.

mod common;

use common::{FIRE, IDLE, PLAIN, Rig, file};
use mission::fire::vital_echo;
use mission::foes::bulwark_sites;
use mission::tables::{BULWARK_ASPECT, BULWARK_FOOT, Gun, Step};
use mission::{Command, Held, Options, Profile};

const DT: f64 = 1.0 / 60.0;

/// Rook's practice file, with the Crimson.
fn rook() -> Profile {
    let mut profile = file("Rook", Some(Gun::Crimson));
    profile.practice = true;
    profile
}

fn reveal(skip: bool, steady: bool) {
    let mut rig = Rig::new(rook(), Options { steady, ..PLAIN });
    rig.start(Step::Vault);
    let me = &mut rig.run.player;
    (me.yaw, me.pitch, me.z, me.x) = (2.92, -0.85, -53.195, 2.0);
    rig.tick(Held { z: -1.0, ..IDLE });
    if rig.run.step == Step::Vault {
        rig.run.player.z = -53.21;
        rig.tick(IDLE);
    }
    assert_eq!(rig.run.step, Step::Awaken);
    let start = rig.run.t;
    assert_eq!(rig.run.host[0].hp, 120.0);
    let me = rig.run.player;
    let position = [me.x, me.z, me.yaw, me.pitch];
    let frames = if skip { 78 } else { 252 };
    for _ in 0..frames {
        if rig.run.step != Step::Awaken {
            break;
        }
        let time = rig.run.t;
        for command in [Command::Jump, Command::Switch, Command::Reload] {
            rig.command(command);
        }
        rig.paused_tick(Command::Skip);
        assert_eq!((time, rig.run.step), (rig.run.t, Step::Awaken));
        rig.tick(Held { x: 1.0, z: 1.0, turn: 1.0, fire: true, ..IDLE });
        let me = rig.run.player;
        assert_eq!([me.x, me.z, me.yaw, me.pitch], position);
        assert_eq!(rig.run.rounds(Gun::Gatling), Some(72));
        let boss = &rig.run.host[0];
        assert_eq!((boss.hp, boss.round, me.hp), (120.0, 0, 100.0));
    }
    if skip {
        rig.command(Command::Skip);
    }
    assert_eq!(rig.run.step, Step::Boss);
    assert_eq!(rig.run.host.len(), 1);
    assert!(rig.run.profile.seen_vault);
    let me = rig.run.player;
    assert_eq!(me.yaw, libm::atan2(-me.x, me.z + 70.0));
    assert_eq!(rig.log.count("awakening"), 1);
    assert_eq!(rig.log.count("awakeCut"), usize::from(skip));
    let roars: Vec<_> = rig.log.fx.iter().filter(|(name, ..)| *name == "roar").collect();
    assert_eq!(roars.len(), 1);
    assert!((roars[0].2 - start - 1.12).abs() < DT + 1e-8);
    if !skip {
        assert!((rig.run.t - start - 4.1).abs() <= DT + 1e-8);
    }
    let now = rig.run.t;
    while !rig.run.host[0].wind && rig.run.t - now < 1.3 {
        rig.tick(IDLE);
    }
    assert!(rig.run.host[0].wind && rig.run.t - now >= 0.76 - 1e-7);
    assert!(rig.run.alarm == 0.0 || rig.run.alarm > rig.run.t);
    // Seen once, the reveal is not played again.
    rig.start(Step::Vault);
    rig.run.player.z = -53.21;
    rig.tick(IDLE);
    assert_eq!(rig.run.step, Step::Boss);
    assert_eq!(rig.run.host.len(), 1);
    assert_eq!(rig.run.host[0].hp, 120.0);
    let scenes = [Step::Vault, Step::Awaken, Step::Boss, Step::Vault, Step::Boss];
    assert_eq!(rig.log.scenes, scenes);
}

#[test]
fn the_reveal_holds_still_whether_played_or_cut() {
    for skip in [false, true] {
        for steady in [false, true] {
            reveal(skip, steady);
        }
    }
}

/// Aims at the Bulwark's point `j` where its sprite shows it now, through the sprite's own geometry, and fires once.
fn fire(rig: &mut Rig, j: usize) {
    let boss = &rig.run.host[0];
    let [across, high, _] = bulwark_sites(boss, rig.run.t)[j];
    let me = &mut rig.run.player;
    let dist = libm::hypot(boss.x - me.x, boss.z - me.z);
    let offset = (across - 0.5) * 4.6 * BULWARK_ASPECT;
    me.yaw = libm::atan2(boss.x - me.x, me.z - boss.z) + libm::asin(offset / dist);
    me.pitch = libm::atan2((high - BULWARK_FOOT) * 4.6 - me.y, roots::sqrt(dist * dist - offset * offset));
    rig.tick(FIRE);
}

#[test]
fn each_shoulder_in_either_order_then_the_chest_meters_every_hit() {
    for first in [0, 1] {
        let mut rig = Rig::new(rook(), PLAIN);
        rig.start(Step::Vault);
        rig.run.player.z = -61.0;
        rig.enter(Step::Boss);
        fire(&mut rig, 2);
        assert!(rig.run.host[0].echo.is_none(), "the closed chest echoed");
        assert_eq!(rig.run.host[0].hp, 120.0);
        assert_eq!(rig.run.host[0].parts, [33.0, 33.0, 54.0]);
        // Keep the encounter active but clear floor nests between shots. This test measures
        // eighty individual bullet contacts, including the fading tails on the meter.
        rig.run.host[0].cool = 30.0;
        for j in [first, 1 - first, 2] {
            // Fire on the exposed organ. After both shoulders, reload for the core.
            if j == 2 {
                rig.command(Command::Reload);
                rig.ticks(165, IDLE);
            } else if j != first {
                rig.ticks(73, IDLE);
            }
            for _ in 0..if j == 2 { 36 } else { 22 } {
                for pod in &mut rig.run.brood {
                    pod.cancelled = Some(rig.run.t);
                }
                rig.ticks(13, IDLE);
                let before = rig.run.host[0].parts[j];
                fire(&mut rig, j);
                let (boss, t) = (&rig.run.host[0], rig.run.t);
                assert_eq!(boss.parts[j], before - 1.5);
                assert_eq!(boss.hp, boss.parts[0] + boss.parts[1] + boss.parts[2]);
                assert!(vital_echo(boss, j, t) >= before);
                assert!(vital_echo(boss, j, t + 0.2) > boss.parts[j]);
                assert_eq!(vital_echo(boss, j, t + 0.46), boss.parts[j]);
            }
        }
        assert_eq!(rig.run.step, Step::Exit);
    }
}
