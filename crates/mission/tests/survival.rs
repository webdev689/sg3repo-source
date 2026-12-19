//! Vault movement, the aid stores, a shot that ruptures a cell, and the beacon's cast from every heading.

mod common;

use common::{FIRE, IDLE, PLAIN, Rig, file};
use mission::tables::{Gun, Kind, STORES, Step};
use mission::{Command, Held, Options};

/// survival.cjs's `fresh(step)`: Kestrel with the Crimson, aim assistance on, at `step`.
fn fresh(step: Step) -> Rig {
    let mut rig = Rig::new(file("Kestrel", Some(Gun::Crimson)), Options { assist: true, ..PLAIN });
    rig.start(step);
    rig
}

#[test]
fn the_vault_uses_ordinary_strafing_even_under_a_lock() {
    for (dx, dz) in [(0.0, 0.0), (1.0, 0.0), (-1.0, 0.0), (0.0, 1.0), (0.0, -1.0), (1.0, 1.0), (-1.0, 1.0)] {
        let mut rig = fresh(Step::Vault);
        rig.enter(Step::Boss);
        rig.run.player.z = -60.0;
        rig.until(2.0, IDLE, |run| run.host[0].wind);
        rig.paused_tick(Command::Jump);
        let me = rig.run.player;
        assert_eq!(me.stam, 100.0);
        rig.ticks(24, Held { x: dx, z: dz, ..IDLE });
        let moved = rig.run.player;
        let distance = libm::hypot(moved.x - me.x, moved.z - me.z);
        if dx == 0.0 && dz == 0.0 {
            assert_eq!(distance, 0.0);
        } else {
            // Twenty-four ordinary walking ticks, including acceleration. No diagonal speed gain.
            assert!((1.34..1.36).contains(&distance), "{dx}, {dz} moved {distance}");
        }
        assert_eq!(moved.stam, me.stam);
        assert_eq!(rig.log.count("dash"), 0);
    }
}

#[test]
fn the_room_rejects_the_retired_movement_command() {
    use mission::Input;
    use mission::json::parse;
    let retired = parse(r#"{"acts":["evade"]}"#).unwrap();
    assert!(Input::from_json(&retired).is_none());
    let jump = parse(r#"{"acts":["jump"]}"#).unwrap();
    assert!(Input::from_json(&jump).is_some());
}

#[test]
fn an_aid_store_heals_once_and_a_cell_ruptures_on_a_shot() {
    for store in STORES {
        let mut rig = fresh(if store.out { Step::Pad } else { Step::Vault });
        let inside_vault = store.z < -53.0 && !store.out;
        if store.cell {
            let me = &mut rig.run.player;
            (me.x, me.z) = (store.x, store.z + 3.51);
            me.pitch = libm::atan2(0.66 - me.y, 3.51);
            if inside_vault {
                rig.enter(Step::Boss);
                rig.run.host.clear();
            }
            let target = rig.run.spawn(Kind::Husk, store.x + 1.1, store.z - 1.0, 0.0);
            let far = rig.run.spawn(Kind::Skitter, store.x + 5.38, store.z, 0.0);
            let dormant = rig.run.spawn(Kind::Skitter, store.x + 1.0, store.z, 2.0);
            let armor = rig.run.spawn(Kind::Bulwark, store.x + 2.0, store.z - 0.2, 0.0);
            rig.tick(FIRE);
            assert!(rig.run.is_used(store.id));
            let host = &rig.run.host;
            assert_eq!(host[target].hp, 0.0);
            assert!([far, armor, dormant].iter().all(|index| host[*index].hp == host[*index].full));
            let trace = rig.run.trace.expect("the shot's trace");
            assert!(trace.impact && (trace.z - store.z - 0.343).abs() < 0.001);
            assert_eq!((rig.run.player.hp, rig.run.kills), (100.0, 1));
            rig.ticks(24, FIRE);
            assert_eq!(rig.log.count("rupture"), 1);
        } else {
            (rig.run.player.x, rig.run.player.z) = (store.x, store.z);
            if inside_vault {
                rig.enter(Step::Boss);
            }
            rig.tick(IDLE);
            assert!(!rig.run.is_used(store.id), "a healthy pilot took aid");
            (rig.run.player.hp, rig.run.player.regen) = (39.0, 2.0);
            rig.tick(IDLE);
            assert_eq!(rig.run.player.hp, 79.0);
            assert!(rig.run.is_used(store.id));
            rig.ticks(18, IDLE);
            assert_eq!(rig.run.player.hp, 79.0);
            assert_eq!(rig.log.count("supply"), 1);
        }
    }
}

#[test]
fn the_beacon_lands_ahead_inside_the_hall_from_every_heading() {
    for yaw in [0.0, core::f64::consts::FRAC_PI_2, core::f64::consts::PI, -core::f64::consts::FRAC_PI_2] {
        let mut rig = fresh(Step::Survivors);
        rig.run.host.clear();
        rig.enter(Step::Throw);
        (rig.run.player.z, rig.run.player.yaw) = (-49.68, yaw);
        rig.command(Command::SelectGatling);
        rig.tick(IDLE);
        rig.command(Command::Ordnance);
        rig.ticks(180, IDLE);
        assert_eq!(rig.run.step, Step::Heavy);
        let thrown = rig.run.thrown.expect("the beacon");
        assert!(thrown.x.abs() <= 2.15 && (-52.7..=-47.5).contains(&thrown.z));
        let ahead =
            (thrown.x - thrown.from_x) * libm::sin(thrown.yaw) - (thrown.z - thrown.from_z) * libm::cos(thrown.yaw);
        assert!(ahead > 0.0);
    }
}
