//! survival.cjs at 60 Hz: the evade's dash, cost and cooldown, the aid stores, a shot that ruptures a cell, and the
//! beacon's cast from every heading.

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
fn an_evade_dashes_once_where_the_pilot_heads_and_waits_for_its_stamina() {
    for (dx, dz) in [(0.0, 0.0), (1.0, 0.0), (-1.0, 0.0), (0.0, 1.0), (0.0, -1.0), (1.0, 1.0), (-1.0, 1.0)] {
        let mut rig = fresh(Step::Vault);
        rig.enter(Step::Boss);
        rig.run.player.z = -60.0;
        rig.command(Command::Evade);
        rig.tick(Held { x: dx, z: dz, ..IDLE });
        assert_eq!(rig.run.player.stam, 76.0);
        let length: f64 = libm::hypot(dx, dz);
        let toward = if length == 0.0 { (0.0, 1.0) } else { (dx / length, -dz / length) };
        let dash = rig.run.dash.expect("a dash");
        assert!((dash.x - toward.0).abs() < 1e-7 && (dash.z - toward.1).abs() < 1e-7, "{dash:?}");
        let then = rig.run.evade_at;
        rig.paused_tick(Command::Evade);
        assert_eq!(then, rig.run.t);
        for _ in 1..60 {
            rig.command(Command::Evade);
            rig.tick(IDLE);
        }
        assert_eq!(rig.run.evade_at, then);
        assert!(rig.run.dash.is_none());
        assert_eq!(rig.log.count("dash"), 1);
        if length == 0.0 {
            assert!((rig.run.player.z + 60.0 - 2.18).abs() < 1e-6);
        }
        rig.ticks(9, IDLE);
        rig.run.player.stam = 20.0;
        rig.command(Command::Evade);
        rig.tick(IDLE);
        assert_eq!(rig.run.evade_at, then, "an evade without the stamina for it");
        rig.run.player.stam = 25.0;
        rig.command(Command::Evade);
        rig.tick(IDLE);
        assert!(rig.run.evade_at > then);
    }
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
        let mut rig = fresh(Step::Search);
        (rig.run.player.z, rig.run.player.yaw) = (-5.68, yaw);
        rig.command(Command::Use);
        rig.command(Command::Ordnance);
        rig.ticks(180, IDLE);
        assert_eq!(rig.run.step, Step::Heavy);
        let thrown = rig.run.thrown.expect("the beacon");
        assert!(thrown.x.abs() <= 2.15 && (-17.0..=3.3).contains(&thrown.z));
        let ahead =
            (thrown.x - thrown.from_x) * libm::sin(thrown.yaw) - (thrown.z - thrown.from_z) * libm::cos(thrown.yaw);
        assert!(ahead > 0.0);
    }
}
