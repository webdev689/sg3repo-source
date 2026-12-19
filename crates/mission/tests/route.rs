//! Both routes through the transverse bays, the archive checkpoint and the relay interlocks.

mod common;

use common::{IDLE, PLAIN, Rig};
use mission::{Command, tables::Step};

fn move_to(rig: &mut Rig, x: f64, z: f64) {
    rig.run.player.x = x;
    rig.run.player.z = z;
    rig.tick(IDLE);
}

#[test]
fn both_breaker_orders_open_only_after_the_last_patrol_and_return_to_the_door() {
    for side in [-1.0, 1.0] {
        let mut rig = Rig::kestrel(PLAIN);
        rig.start(Step::Breach);
        assert_eq!(rig.run.host.len(), 9);
        rig.run.host.clear();
        move_to(&mut rig, 0.0, 190.5);
        assert_eq!(rig.run.step, Step::Breach);
        for (index, x) in [26.0 * side, -26.0 * side].into_iter().enumerate() {
            move_to(&mut rig, x, 196.0);
            assert_eq!(rig.run.host.len(), 4 * (index + 1));
            rig.command(Command::Use);
            rig.command(Command::Use);
            assert_eq!(rig.run.route.linked.into_iter().filter(|linked| *linked).count(), index + 1);
            assert_eq!(rig.run.host.len(), 4 * (index + 1));
        }
        move_to(&mut rig, 0.0, 190.5);
        assert_eq!(rig.run.step, Step::Breach);
        rig.run.host.clear();
        move_to(&mut rig, side * 26.0, 190.5);
        assert_eq!(rig.run.step, Step::Breach);
        move_to(&mut rig, 0.0, 190.5);
        assert_eq!(rig.run.step, Step::Survivors);
        assert_eq!(rig.run.route.linked, [false; 2]);
        assert!(rig.run.host.is_empty(), "archive wave crossed both intervening bulkheads");
        assert_eq!(rig.log.last_save().save, Step::Survivors);
    }
}

#[test]
fn copying_takes_time_reentry_never_duplicates_the_patrol_and_finishing_unlocks_the_orbital_tutorial() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Survivors);
    assert!(rig.run.gun.is_some());
    assert!((rig.run.player.z - 190.0).abs() < 0.01);
    assert!(rig.run.host.is_empty());
    move_to(&mut rig, -6.25, 86.);
    rig.ticks(120, IDLE);
    assert!(rig.run.host.is_empty(), "the player is still outside the archive approach");
    rig.at_archive();
    assert_eq!(rig.run.host.len(), 10);
    move_to(&mut rig, -6.25, 86.);
    rig.at_archive();
    assert_eq!(rig.run.host.len(), 10, "the archive patrol was released twice");
    rig.run.host.clear();
    move_to(&mut rig, 26.0, 70.0);
    assert_eq!(rig.run.host.len(), 6);
    rig.run.host.clear();
    rig.command(Command::Use);
    rig.ticks(90, IDLE);
    assert_eq!(rig.run.route.linked, [false; 2]);
    let partial = rig.run.route.held[1];
    assert!(partial > 1.0);
    move_to(&mut rig, 16.0, 70.0);
    rig.ticks(60, IDLE);
    assert!((0.01..partial).contains(&rig.run.route.held[1]));
    move_to(&mut rig, 26.0, 70.0);
    rig.ticks(300, IDLE);
    assert!(rig.run.host.is_empty());
    assert_eq!(rig.run.route.linked, [false, true]);
    move_to(&mut rig, 0., 64.);
    rig.ticks(100, mission::Held { z: 1., sprint: true, ..IDLE });
    assert!(rig.run.player.z >= 62., "an incomplete archive let the player enter the final passage");
    move_to(&mut rig, -26.0, 70.0);
    assert_eq!(rig.run.host.len(), 6);
    rig.run.host.clear();
    rig.ticks(300, IDLE);
    assert!(rig.run.route.complete());
    move_to(&mut rig, 0., 64.);
    rig.ticks(40, mission::Held { z: 1., sprint: true, ..IDLE });
    assert!(rig.run.player.z < 62.);
    assert_eq!(rig.run.step, Step::Survivors, "orbital training began a whole passage early");
    move_to(&mut rig, 0.0, -48.3);
    assert_eq!(rig.run.step, Step::Throw);
    assert_eq!(rig.run.ordnance, mission::parts::Ordnance::Locked);
    assert!(rig.run.rounds(mission::tables::Gun::Gatling).is_none());
    rig.command(Command::SelectGatling);
    rig.tick(IDLE);
    assert_eq!(rig.run.ordnance, mission::parts::Ordnance::Ready);
    rig.command(Command::Ordnance);
    assert_eq!(rig.run.step, Step::Inbound);
    rig.until(4.0, IDLE, |run| run.step == Step::Heavy);
    let item = rig.run.thrown.expect("the orbital drop");
    assert!((-53.2..-48.).contains(&item.z), "Gatling outside launch lane");
    move_to(&mut rig, item.x, item.z);
    rig.command(Command::Use);
    assert_eq!(rig.run.step, Step::Vault);
    assert_eq!(rig.run.gun, Some(mission::tables::Gun::Gatling));
}

#[test]
fn two_distinct_relays_then_a_clear_site_are_required_to_charge_the_platform() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Pad);
    assert_eq!(rig.run.host.len(), 10);
    rig.run.host.clear();
    for (x, z) in [(34.0, -129.0), (-36.0, -114.0)] {
        move_to(&mut rig, 0.0, -101.0);
        rig.command(Command::Use);
        assert_eq!(rig.run.step, Step::Pad);
        move_to(&mut rig, x, z);
        rig.command(Command::Use);
        rig.command(Command::Use);
    }
    assert_eq!(rig.run.host.len(), 12);
    assert!(rig.run.route.complete());
    move_to(&mut rig, 0.0, -101.0);
    rig.command(Command::Use);
    assert_eq!(rig.run.step, Step::Pad);
    rig.run.host.clear();
    rig.command(Command::Use);
    assert_eq!(rig.run.step, Step::Siege);
}
