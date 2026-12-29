//! detail.cjs at 60 Hz: the debrief's quiet, the Bulwark's strikes against a player who steps clear or stands, each
//! gun's stance and reload clocks, and the stamina gate.

mod common;

use common::{FIRE, IDLE, PLAIN, Rig, file, ticks};
use mission::parts::{Action, Stain};
use mission::tables::{Gun, Step};
use mission::{Command, Held};

/// Every sound pans within -1 to 1, as detail.cjs's hook checks of each.
fn pans_in_reach(rig: &Rig) {
    assert!(rig.log.fx.iter().all(|(_, pan, _)| pan.abs() <= 1.0), "{:?}", rig.log.fx);
}

#[test]
fn the_debrief_saves_and_says_nothing_of_its_own() {
    let reel = Step::Meeting.reel().expect("the debrief's film");
    let mut rig = Rig::new(file("Kestrel", Some(Gun::Crimson)), PLAIN);
    rig.enter(Step::Meeting);
    while rig.run.age < reel - 0.1 {
        rig.tick(IDLE);
        assert!(rig.run.note.is_none(), "{:?}", rig.run.note);
    }
    assert_eq!(rig.log.last_save().save, Step::Orbit);
    pans_in_reach(&rig);
}

#[test]
fn a_strike_spares_who_steps_clear_and_hurts_who_stands() {
    let mut impacts = 0;
    for mask in 0..4_u32 {
        for clear in [true, false] {
            let mut rig = Rig::kestrel(PLAIN);
            rig.start(Step::Vault);
            rig.run.player.z = -61.0;
            rig.enter(Step::Boss);
            rig.run.host[0].mask = mask;
            let phase = [0, 1, 1, 2][mask as usize];
            rig.until(12.0, IDLE, |run| run.host[0].wind);
            let locked = rig.run.host[0].volley.clone().expect("the volley");
            assert_eq!(locked.phase, phase);
            assert_eq!(locked.tracks.len(), if phase == 2 { 3 } else { 1 });
            let step = Held { x: if phase == 2 { 0.33 } else { 0.61 }, ..IDLE };
            rig.until(12.0, if clear { step } else { IDLE }, |run| run.shock.is_some());
            assert_eq!(rig.run.host[0].volley.as_ref(), Some(&locked), "the volley moved after it locked");
            let harm = if clear { 0.0 } else { [21.0, 27.0, 31.0][phase as usize] };
            assert_eq!(rig.run.player.hp, 100.0 - harm);
            let fractures = rig.run.marks.iter().filter(|mark| mark.kind == Stain::Fracture).count();
            assert_eq!(fractures, locked.tracks.len());
            assert_eq!(rig.run.alarm, 0.0);
            rig.enter(Step::Exit);
            assert!(rig.run.shock.is_none());
            assert_eq!(rig.run.player.hp, 100.0);
            pans_in_reach(&rig);
            impacts += 1;
        }
    }
    assert_eq!(impacts, 8);
}

#[test]
fn each_gun_raises_on_time_through_a_shot_and_reloads_on_its_commit() {
    let aim = Held { aim: true, ..IDLE };
    for gun in [Gun::Crimson, Gun::Jovian, Gun::Saturnian, Gun::Dorset, Gun::Gatling] {
        let mut rig = Rig::kestrel(PLAIN);
        rig.run.profile.starter = Some(if gun == Gun::Gatling { Gun::Crimson } else { gun });
        rig.start(Step::Vault);
        rig.run.gun = Some(gun);
        let arms = gun.arms();
        rig.run.player.pitch = -0.72;
        let mut resting = Rig { run: rig.run.clone(), log: common::Log::default() };
        resting.tick(IDLE);
        rig.tick(FIRE);
        let trace = rig.run.trace.expect("the shot's trace");
        assert_eq!(trace.kind, gun);
        assert!(trace.impact && trace.y < 0.04);
        assert_eq!(rig.run.marks.last().map(|mark| mark.kind), Some(Stain::Scorch));
        // Aim begins on the very next tick. Only the shot, never the sight, waits for the interval.
        assert_eq!(rig.run.aim, resting.run.aim);
        while rig.run.act + 1.0 / 60.0 < arms.interval {
            let previous = rig.run.aim;
            resting.tick(aim);
            rig.tick(aim);
            assert!(rig.run.aim > previous, "{gun:?} stalled during recoil");
            assert_eq!(rig.run.aim, resting.run.aim, "{gun:?} changed sight travel during recoil");
        }
        resting.tick(aim);
        rig.tick(aim);
        assert_eq!(rig.run.aim, resting.run.aim, "{gun:?} jumped at the end of recoil");
        assert!(rig.run.aim > 0.);
        let voices: &[Option<&str>] = match gun {
            Gun::Dorset | Gun::Jovian => &[Some("magout"), Some(arms.reload_fx)],
            _ => &[Some(arms.reload_fx)],
        };
        let before = rig.log.voices.len();
        rig.command(Command::Reload);
        assert_eq!(&rig.log.voices[before..], &voices[..1]);
        rig.command(Command::Reload);
        rig.ticks(ticks(arms.commit) - 1, IDLE);
        assert_eq!(&rig.log.voices[before..], &voices[..1]);
        assert_eq!(rig.run.rounds(gun), Some(arms.mag - 1));
        rig.tick(IDLE);
        assert_eq!(rig.run.rounds(gun), Some(arms.mag));
        assert_eq!(&rig.log.voices[before..], voices);
        rig.until(3.0, IDLE, |run| run.action == Action::Idle);
        rig.command(Command::Reload);
        assert_eq!(&rig.log.voices[before..], voices);
    }
}

#[test]
fn switching_before_commit_cancels_the_reload_and_its_second_sound() {
    let mut rig = Rig::new(file("Kestrel", Some(Gun::Dorset)), PLAIN);
    rig.start(Step::Vault);
    rig.command(Command::Primary);
    rig.until(1., IDLE, |run| run.action == Action::Idle);
    assert_eq!(rig.run.gun, Some(Gun::Dorset));
    rig.tick(FIRE);
    rig.command(Command::Reload);
    rig.ticks(ticks(Gun::Dorset.arms().commit) - 1, IDLE);
    rig.command(Command::Secondary);
    rig.ticks(ticks(Gun::Dorset.arms().reload), IDLE);
    assert_eq!(rig.run.gun, Some(Gun::Gatling));
    assert_eq!(rig.run.rounds(Gun::Dorset), Some(Gun::Dorset.arms().mag - 1));
    assert_eq!(rig.log.count("magout"), 1);
    assert_eq!(rig.log.count("reloadDorset"), 0);
}

#[test]
fn a_reload_continues_through_the_vault_reveal() {
    let mut rig = Rig::new(file("Kestrel", Some(Gun::Jovian)), PLAIN);
    rig.start(Step::Vault);
    rig.command(Command::Primary);
    rig.until(1., IDLE, |run| run.action == Action::Idle);
    assert_eq!(rig.run.gun, Some(Gun::Jovian));
    rig.tick(FIRE);
    rig.command(Command::Reload);
    rig.enter(Step::Awaken);
    rig.ticks(ticks(Gun::Jovian.arms().commit) - 1, IDLE);
    assert_eq!(rig.log.count("magout"), 1);
    assert_eq!(rig.log.count("reloadJovian"), 0);
    rig.tick(IDLE);
    assert_eq!(rig.run.step, Step::Awaken);
    assert_eq!(rig.run.rounds(Gun::Jovian), Some(Gun::Jovian.arms().mag));
    assert_eq!(rig.log.count("reloadJovian"), 1);
    rig.until(3.0, IDLE, |run| run.action == Action::Idle);
    assert_eq!(rig.log.count("reloadJovian"), 1);
}

#[test]
fn a_spent_pilot_cannot_sprint_until_rested() {
    let mut rig = Rig::kestrel(PLAIN);
    rig.run.profile.rescue_done = true;
    rig.start(Step::Search);
    let sprint = Held { z: 1.0, sprint: true, ..IDLE };
    rig.run.player.stam = 1.02;
    rig.tick(sprint);
    assert!(rig.run.player.tired);
    rig.tick(sprint);
    assert!(!rig.run.sprint);
    rig.until(12.0, IDLE, |run| run.player.stam > 22.0);
    rig.tick(sprint);
    assert!(rig.run.sprint);
}
