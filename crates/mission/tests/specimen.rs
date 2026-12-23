//! Arrival, retreat, counterplay and bypass on the actual archive route.
mod common;

use common::{IDLE, PLAIN, Rig};
use mission::parts::Note;
use mission::{Command, Held, Step};

fn stand(rig: &mut Rig, x: f64, z: f64) {
    let pilot = &mut rig.run.player;
    (pilot.x, pilot.z, pilot.y, pilot.motion.height) = (x, z, 4.03, 2.42);
    rig.tick(IDLE);
}

#[test]
fn the_bend_hides_staging_and_the_warning_is_once_per_checkpoint_attempt() {
    let mut rig = Rig::kestrel(PLAIN);
    for attempt in 1..=2 {
        rig.start(Step::Survivors);
        assert!(rig.run.host.is_empty());
        stand(&mut rig, -7., 168.);
        rig.ticks(240, IDLE);
        assert_eq!(rig.run.host.len(), 1);
        assert!(rig.run.host[0].flicker.is_some());
        assert_eq!(rig.run.host[0].lift, 2.42);
        assert_eq!(rig.log.count("flickerIdle"), attempt - 1);
        assert_eq!(rig.log.count("flickerCharge"), attempt - 1);
        stand(&mut rig, 5., 156.);
        rig.until(1., Held { z: 1., ..IDLE }, |run| run.player.z <= 155.);
        let note = rig.run.note.as_ref().expect("Venn's warning");
        assert_eq!(note.who, "Venn");
        assert!(note.text.contains("Flicker"));
        rig.paused_tick(Command::Use);
        stand(&mut rig, 5., 156.);
        stand(&mut rig, 8.5, 150.);
        rig.ticks(150, IDLE);
        assert_eq!(rig.log.count("flickerIdle"), attempt);
        assert_eq!(rig.log.count("flickerCharge"), attempt);
        assert_eq!(rig.log.count("flickerFire"), attempt);
        assert_eq!(rig.log.count("flickerShift"), attempt);
        assert_eq!(rig.run.player.hp, 100.);
        assert_eq!(rig.run.host.len(), 1);
        assert_eq!(rig.run.step, Step::Survivors);
    }
}

#[test]
fn a_recording_already_playing_has_priority_and_the_drill_stays_quiet() {
    for drill in [false, true] {
        let mut rig = Rig::kestrel(PLAIN);
        rig.start(Step::Survivors);
        rig.run.profile.drill = drill;
        let tag = Note { who: "Iles".into(), text: "Search Four".into(), born: 0., end: 6., tag: Some(1) };
        rig.run.note = Some(tag.clone());
        stand(&mut rig, 8., 150.);
        rig.ticks(120, IDLE);
        assert_eq!(rig.run.note, Some(tag));
        assert_eq!(rig.log.count("flickerFire"), usize::from(!drill));
        assert_eq!(rig.run.host.is_empty(), drill);
    }
}

#[test]
fn the_archive_cannot_require_a_kill_two_corners_behind_you() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Survivors);
    stand(&mut rig, 8., 150.);
    rig.ticks(120, IDLE);
    assert_eq!(rig.log.count("flickerFire"), 1);
    rig.at_archive();
    assert_eq!(rig.run.host.len(), 16);
    assert!(rig.run.host.iter().all(|enemy| enemy.flicker.is_none()));
    assert_eq!(rig.run.kills, 0);
    assert_eq!(rig.log.count("flickerDeath"), 0);
    rig.run.host.clear();
    rig.run.route.linked = [true; 2];
    (rig.run.player.x, rig.run.player.z) = (0., -49.);
    rig.tick(IDLE);
    assert_eq!(rig.run.step, Step::Throw);
}

#[test]
fn three_real_rounds_break_one_windup_and_the_same_target_dies_only_once() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.start(Step::Survivors);
    stand(&mut rig, 11., 150.);
    rig.ticks(41, IDLE);
    assert_eq!(rig.log.count("flickerCharge"), 1);
    for _ in 0..100 {
        let me = &mut rig.run.player;
        me.yaw = 0.;
        me.pitch = libm::atan2(3.46 - me.y, me.z - 143.);
        rig.tick(Held { fire: true, ..IDLE });
    }
    assert_eq!(rig.log.count("flickerFire"), 0);
    assert_eq!(rig.log.count("flickerStun"), 1);
    assert_eq!(rig.log.count("flickerDeath"), 1);
    assert_eq!(rig.run.kills, 1);
    assert_eq!(rig.run.host[0].hp, 0.);
}
