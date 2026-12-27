//! beacon.cjs at 60 Hz: from every look, the beacon leaves the hand where the throw's last cel draws it, lands where
//! it was aimed whatever the player does after, sounds its four cues on their clock, and pausing moves none of it.

mod common;

use common::{IDLE, PLAIN, Rig, file};
use mission::Command;
use mission::parts::{Player, Thrown};
use mission::tables::{Gun, RELEASE, Step};

const DT: f64 = 1.0 / 60.0;
const CUES: [&str; 4] = ["beaconDraw", "throw", "beaconLock", "beaconDrop"];
const AT: [f64; 4] = [0.0, 0.66, 1.39, 2.39];

/// Reprojects the release into the 768 by 432 view, independently of the run, and finds it on the throw's hand.
fn released_from_the_hand(me: &Player, thrown: &Thrown) {
    let [x, y, z] = [thrown.origin[0] - me.x, thrown.origin[1] - me.y, thrown.origin[2] - me.z];
    let (sin, cos) = (libm::sin(me.yaw), libm::cos(me.yaw));
    let (lateral, forward) = (x * cos + z * sin, x * sin - z * cos);
    let (tilt_sin, tilt_cos) = (libm::sin(me.pitch), libm::cos(me.pitch));
    let (depth, up) = (forward * tilt_cos + y * tilt_sin, y * tilt_cos - forward * tilt_sin);
    assert!(depth > 0.04, "the beacon starts behind the near plane");
    let scale = 216.0 / libm::tan(1.04 / 2.0) / depth;
    let (dx, dy) = (384.0 + scale * lateral - RELEASE.x, 216.0 - scale * up - RELEASE.y);
    assert!(libm::hypot(dx, dy) < 0.01, "the release drifts {dx}, {dy} logical pixels");
    assert_eq!((thrown.from_x, thrown.from_z), (me.x, me.z));
    assert!(thrown.x.abs() <= 2.15 && (-52.7..=-47.5).contains(&thrown.z));
}

#[test]
fn the_beacon_is_released_from_the_hand_and_lands_on_its_clock_from_every_look() {
    let mut casts = 0;
    for yaw in [0.0, 0.83, core::f64::consts::FRAC_PI_2, -1.81, core::f64::consts::PI] {
        for pitch in [-1.28, -0.17, 0.0, 0.6, 1.26] {
            let mut rig = Rig::new(file("", Some(Gun::Crimson)), PLAIN);
            rig.start(Step::Survivors);
            rig.run.host.clear();
            rig.enter(Step::Throw);
            let me = &mut rig.run.player;
            (me.x, me.z, me.yaw, me.pitch) = (0.39, -48.6, yaw, pitch);
            assert!(rig.run.rounds(Gun::Gatling).is_none());
            rig.command(Command::SelectGatling);
            rig.tick(IDLE);
            let cast_at = rig.run.t;
            rig.command(Command::Ordnance);
            assert_eq!(rig.run.step, Step::Inbound);
            let mut snapshot: Option<Thrown> = None;
            for frame in 0..180 {
                if frame % 60 == 19 {
                    rig.paused_tick(Command::Ordnance);
                }
                // A repeated call can neither restart the throw nor call twice.
                rig.command(Command::Ordnance);
                rig.tick(IDLE);
                let t = rig.run.t - cast_at;
                if t < 0.66 - 1e-9 {
                    assert!(rig.run.thrown.is_none());
                }
                if let (None, Some(thrown)) = (snapshot, rig.run.thrown) {
                    released_from_the_hand(&rig.run.player, &thrown);
                    snapshot = Some(thrown);
                }
                assert!(t < 0.66 + 1e-9 || snapshot.is_some(), "no release");
                assert!(t >= 2.39 - 1e-9 || rig.run.step == Step::Inbound);
            }
            assert_eq!(rig.run.step, Step::Heavy);
            assert_eq!(rig.run.thrown, snapshot, "the landing drifted with the player");
            let cues: Vec<_> = rig.log.fx.iter().filter(|(name, ..)| CUES.contains(name)).collect();
            assert_eq!(cues.iter().map(|(name, ..)| *name).collect::<Vec<_>>(), CUES);
            for ((name, _, t), at) in cues.iter().zip(AT) {
                let elapsed = *t - cast_at;
                assert!(elapsed >= at - 1e-9 && elapsed <= at + DT + 1e-9, "{name} at {elapsed} s");
            }
            casts += 1;
        }
    }
    assert_eq!(casts, 25);
}

#[test]
fn orbital_delivery_must_be_collected_in_the_airlock_before_the_vault_opens() {
    let mut rig = Rig::new(file("Tala", Some(Gun::Jovian)), PLAIN);
    rig.run.profile.rescue_done = true;
    rig.start(Step::Search);
    rig.run.player.z = 294.1;
    rig.command(Command::Use);
    assert_eq!(rig.run.step, Step::Breach);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.step, Step::Breach);
    assert_eq!(rig.run.rounds(Gun::Gatling), None);
    rig.start(Step::Survivors);
    rig.at_archive();
    rig.run.host.clear();
    rig.run.route.linked = [true, true];
    rig.run.player.z = -48.5;
    rig.tick(IDLE);
    assert_eq!(rig.run.step, Step::Throw);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.step, Step::Throw, "calling alone cannot select a payload");
    rig.command(Command::SelectGatling);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.step, Step::Throw, "selection and cast need distinct input ticks");
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    rig.ticks(152, IDLE);
    assert_eq!(rig.run.step, Step::Heavy);
    let drop = rig.run.thrown.expect("orbital supply");
    assert!((-52.7..=-47.5).contains(&drop.z));
    rig.run.player.z = drop.z;
    rig.run.player.x = drop.x;
    rig.command(Command::Use);
    assert_eq!(rig.run.step, Step::Vault);
    assert_eq!(rig.run.rounds(Gun::Gatling), Some(72));
    assert!(rig.run.thrown.is_none());
}

#[test]
fn the_drop_zone_limits_the_call_and_never_the_pilots_walk_back() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Survivors);
    rig.at_archive();
    rig.run.host.clear();
    rig.run.route.linked = [true; 2];
    rig.run.player.z = -48.5;
    rig.tick(IDLE);
    assert_eq!(rig.run.step, Step::Throw);
    rig.command(Command::SelectGatling);
    assert_eq!(rig.run.support.selected, 1);
    let away = mission::Held { z: -1., ..IDLE };
    let toward = mission::Held { z: 1., ..IDLE };
    rig.until(2., away, |run| run.player.z > -43.);
    assert_eq!(rig.run.support.selected, 0);
    assert!(!rig.run.available_support()[0]);
    rig.command(Command::SelectGatling);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.step, Step::Throw);

    rig.ticks(210, toward);
    assert_eq!(rig.run.player.z, -52.9, "the vault still requires a delivery");
    rig.until(2., away, |run| run.player.z > -50.);
    rig.command(Command::SelectGatling);
    rig.tick(IDLE);
    rig.command(Command::Ordnance);
    rig.until(2., away, |run| run.player.z > -46.);
    assert_eq!(rig.run.step, Step::Inbound);
    rig.until(3., IDLE, |run| run.step == Step::Heavy);
    let drop = rig.run.thrown.unwrap();
    assert!((-52.7..=-47.5).contains(&drop.z));
    rig.ticks(120, toward);
    rig.command(Command::Use);
    assert_eq!(rig.run.step, Step::Vault);
}
