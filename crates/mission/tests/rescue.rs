//! The radio hands control to the player in the recovery bay. Tap Use to lift or
//! lower, then hold the same interaction continuously while next to Hale.
mod common;

use common::{IDLE, PLAIN, Rig};
use mission::agreement::Pilot;
use mission::parts::Ordnance;
use mission::rescue::{HALE, Phase, SHELTER};
use mission::traversal::Travel;
use mission::{Act, Command, Held, Input, Step};

fn phase(rig: &Rig) -> Phase {
    rig.run.rescue.expect("the Search scene").phase()
}

fn wake() -> Rig {
    let mut rig = Rig::kestrel(PLAIN);
    rig.enter(Step::Radio);
    assert!(rig.run.rescue.is_none());
    rig.command(Command::Skip);
    assert_eq!(phase(&rig), Phase::Find);
    rig
}

#[test]
fn skipping_the_radio_and_resuming_an_older_search_file_both_start_at_hale() {
    let mut rig = wake();
    let old = rig.log.last_save();
    assert_eq!(old.save, Step::Search);
    assert!(!old.json().contains("rescueDone"));
    rig.run.player.z = HALE.1;
    rig.command(Command::Use);
    rig.ticks(126, IDLE);
    assert_eq!(phase(&rig), Phase::Carry);
    rig.act(&Act::Title { save: true });
    assert_eq!(rig.log.last_save(), old);
    assert!(rig.run.rescue.is_none());
    rig.act(&Act::Begin);
    rig.until(3., IDLE, |run| run.step == Step::Search);
    assert_eq!(phase(&rig), Phase::Find);
    assert_eq!((rig.run.player.yaw, rig.run.player.pitch), (0.19, -0.32));
    for act in [Act::PracticeVault, Act::ThrowDrill] {
        rig.act(&Act::Title { save: false });
        rig.act(&act);
        assert!(rig.run.rescue.is_none());
        assert!(!rig.run.state_json().contains("\"rescue\""));
    }
}

#[test]
fn the_bay_stays_safe_until_the_player_lowers_hale_on_the_mark() {
    let mut rig = wake();
    let push = Held { sprint: true, fire: true, z: 1., ..IDLE };
    for command in Command::ALL {
        rig.command(command);
    }
    rig.ticks(240, push);
    assert_eq!(phase(&rig), Phase::Find);
    assert_eq!(rig.run.player.z, 426.55);
    assert_eq!(rig.run.player.motion.kind, Travel::Ground);
    assert!(!rig.run.player.motion.low && rig.run.host.is_empty());
    assert_eq!(rig.run.ordnance, Ordnance::Locked);
    assert!(rig.run.gun.is_none() && rig.run.frag.is_none());
    rig.run.player.z = HALE.1;
    rig.run.player.x = HALE.0 - 1.651;
    rig.command(Command::Use);
    assert_eq!(phase(&rig), Phase::Find);
    rig.run.player.x = HALE.0 - 1.65;
    rig.command(Command::Use);
    assert_eq!(phase(&rig), Phase::Lift);
    rig.paused_tick(Command::Use);
    let mut idle = rig.run.clone();
    for _ in 0..125 {
        rig.run.tick(&Input { held: push, look: Some((1.9, 0.8)), acts: vec![Act::Command(Command::Use)] });
        idle.tick(&Input::default());
    }
    assert_eq!(rig.run, idle, "look and movement cannot interrupt the lift");
    assert_eq!(phase(&rig), Phase::Lift);
    rig.tick(IDLE);
    assert_eq!(phase(&rig), Phase::Carry);
    assert_eq!((rig.run.player.x, rig.run.player.z), HALE);
    rig.command(Command::Use);
    let reverse = Held { z: -1., ..push };
    rig.ticks(60, reverse);
    assert_eq!(phase(&rig), Phase::Carry);
    assert_eq!(rig.run.player.yaw, 0.);
    assert!((rig.run.player.vz - 1.65).abs() < 0.00001 && !rig.run.sprint);
    rig.ticks(180, reverse);
    assert_eq!(rig.run.player.z, 431.75);
    rig.run.player.z = SHELTER.1;
    rig.run.player.x = SHELTER.0 + 1.101;
    rig.command(Command::Use);
    assert_eq!(phase(&rig), Phase::Carry);
    rig.run.player.x = SHELTER.0 + 1.1;
    rig.command(Command::Use);
    rig.ticks(18, push);
    assert_eq!(phase(&rig), Phase::Lower);
    assert_eq!((rig.run.player.x, rig.run.player.z), SHELTER);
    rig.ticks(96, push);
    assert_eq!(phase(&rig), Phase::Blast);
    assert_eq!((rig.run.player.x, rig.run.player.z), (-1.4, 431.2));
    rig.ticks(31, push);
    rig.paused_tick(Command::Skip);
    assert!(rig.run.rescue.expect("blast").age() < 0.52);
    rig.tick(push);
    assert!(rig.run.rescue.expect("blast").age() > 0.52);
    rig.ticks(184, push);
    assert_eq!(phase(&rig), Phase::Aid);
    assert_eq!((rig.run.player.yaw, rig.run.player.pitch), (-0.29, -0.79));
    assert!(rig.run.near(SHELTER.0, SHELTER.1) <= 1.65);
    assert_eq!(rig.run.player.hp, 100.);
}

#[test]
fn carrying_tracks_pointer_and_stick_look_and_turns_the_short_way_to_set_hale_down() {
    use mission::maths::angle;
    use std::f64::consts::FRAC_PI_2;

    let mut rig = wake();
    rig.run.player.z = HALE.1;
    rig.command(Command::Use);
    rig.ticks(126, IDLE);
    assert_eq!(phase(&rig), Phase::Carry);
    assert_eq!((rig.run.player.yaw, rig.run.player.pitch), (0., 0.));

    // Face west with the pointer. Forward now crosses the room without changing depth.
    let forward = Held { z: 1., sprint: true, ..IDLE };
    rig.run.tick(&Input { held: forward, look: Some((-FRAC_PI_2, -0.5)), ..Input::default() });
    rig.ticks(99, forward);
    assert!((rig.run.player.x - HALE.0) < -2.6);
    assert_eq!(rig.run.player.z, HALE.1);
    assert_eq!(rig.run.player.pitch, -0.5);
    assert!((rig.run.player.vx + 1.65).abs() < 0.00001 && !rig.run.sprint);

    // Continue turning to face south while easing off the movement stick.
    rig.ticks(42, Held { turn: -1., tilt: 0.5, ..IDLE });
    assert!((rig.run.player.yaw + FRAC_PI_2 + 1.54).abs() < 1e-8);
    assert!((rig.run.player.pitch - 0.067).abs() < 1e-8);
    rig.ticks(96, forward);
    assert!(rig.run.player.vz > 1.64);
    assert!(rig.run.near(SHELTER.0, SHELTER.1) <= 1.10);
    rig.command(Command::Use);
    assert_eq!(phase(&rig), Phase::Lower);

    // The shortest arc to the breach crosses the yaw seam. Ignore new look input while lowering.
    let start = rig.run.player.yaw;
    let mut rotation = 0.;
    for _ in 0..114 {
        let prev = rig.run.player.yaw;
        rig.run.tick(&Input { look: Some((1.8, 0.8)), ..Input::default() });
        let step = angle(rig.run.player.yaw - prev);
        assert!((-0.04..=0.).contains(&step));
        rotation += step;
    }
    assert!((rotation - angle(0.25 - start)).abs() < 1e-8);
    assert_eq!(phase(&rig), Phase::Blast);
    assert_eq!((rig.run.player.yaw, rig.run.player.pitch), (0.25, -0.22));
}

fn beside_hale() -> Rig {
    let mut rig = wake();
    rig.run.player.z = HALE.1;
    rig.command(Command::Use);
    rig.ticks(126, IDLE);
    (rig.run.player.x, rig.run.player.z) = SHELTER;
    rig.command(Command::Use);
    rig.ticks(330, IDLE);
    assert_eq!(phase(&rig), Phase::Aid);
    rig
}

const HOLD: Held = Held { interact: true, ..IDLE };

#[test]
fn tap_and_repeat_cannot_toggle_or_finish_a_revive() {
    let mut rig = beside_hale();
    let before = rig.run.profile.clone();
    rig.command(Command::Use);
    rig.ticks(180, IDLE);
    assert_eq!(phase(&rig), Phase::Aid);
    rig.tick(HOLD);
    assert_eq!(phase(&rig), Phase::Revive);
    assert_eq!(rig.run.rescue.unwrap().age(), 1. / 60.);
    rig.ticks(178, HOLD);
    rig.command(Command::Use);
    assert_eq!(phase(&rig), Phase::Revive);
    rig.paused_tick(Command::Use);
    rig.tick(IDLE);
    assert_eq!(phase(&rig), Phase::Aid);
    rig.ticks(179, HOLD);
    assert_eq!(phase(&rig), Phase::Revive);
    assert_eq!(rig.run.profile, before);
    assert_eq!(rig.log.saves.len(), 1);
    rig.tick(HOLD);
    assert_eq!(phase(&rig), Phase::Loss);
    assert!(rig.run.profile.rescue_done);
    assert_eq!(rig.log.last_save(), rig.run.profile);
}

#[test]
fn walking_away_interrupts_a_hold_and_reentering_starts_fresh() {
    let mut rig = beside_hale();
    rig.run.player.z = SHELTER.1;
    rig.run.player.x = SHELTER.0 + 1.651;
    rig.ticks(181, HOLD);
    assert_eq!(phase(&rig), Phase::Aid);
    rig.run.player.x = SHELTER.0 + 1.65;
    rig.ticks(179, HOLD);
    assert_eq!(phase(&rig), Phase::Revive);
    rig.tick(Held { x: 1., ..HOLD });
    assert_eq!(phase(&rig), Phase::Aid);
    rig.ticks(15, Held { x: -1., ..HOLD });
    assert_eq!(phase(&rig), Phase::Revive);
    assert!(rig.run.rescue.unwrap().age() <= 0.25);
    assert!(!rig.run.profile.rescue_done);
}

#[test]
fn hold_takes_three_seconds_costs_nothing_and_allows_immediate_departure() {
    let mut rig = beside_hale();
    let before = rig.run.profile.clone();
    let supplies = (rig.run.frags, rig.run.ordnance, rig.run.player.hp);
    rig.run.tick(&Input { held: HOLD, look: Some((0., -0.08)), ..Input::default() });
    rig.ticks(178, HOLD);
    rig.paused_tick(Command::Use);
    assert_eq!(phase(&rig), Phase::Revive);
    rig.tick(HOLD);
    assert_eq!(phase(&rig), Phase::Loss);
    assert_eq!(rig.run.profile, mission::Profile { rescue_done: true, ..before });
    assert_eq!((rig.run.frags, rig.run.ordnance, rig.run.player.hp), supplies);
    assert_eq!((rig.run.player.yaw, rig.run.player.pitch), (0., -0.08));
    assert_eq!(rig.log.last_save(), rig.run.profile);
    rig.ticks(120, Held { z: 1., ..HOLD });
    assert!(rig.run.player.z < 425.9);
    rig.ticks(251, HOLD);
    assert_eq!(phase(&rig), Phase::Loss);
    rig.tick(HOLD);
    assert_eq!(phase(&rig), Phase::Done);
    assert!(rig.run.player.z < 425.9);
    assert_eq!((rig.run.player.yaw, rig.run.player.pitch), (0., -0.08));
    assert_eq!(rig.log.saves.len(), 2);
    rig.act(&Act::Title { save: false });
    rig.act(&Act::Begin);
    rig.until(3., IDLE, |run| run.step == Step::Search);
    assert_eq!(phase(&rig), Phase::Done);
    rig.ticks(120, Held { z: 1., ..IDLE });
    assert!(rig.run.player.z < 425.9);
    // Re-entering any active checkpoint writes its profile once more.
    assert_eq!(rig.log.saves.len(), 3);
    assert_eq!(rig.log.saves[1], rig.log.saves[2]);
}

#[test]
fn the_campaign_walks_all_nine_phases_before_the_first_scout() {
    let mut pilot = Pilot::new();
    let mut phases = Vec::new();
    while pilot.run.scout_at.is_none() {
        assert!(pilot.fly() && pilot.practice.is_none() && pilot.turns < 12_000);
        if let Some(rescue) = pilot.run.rescue
            && phases.last() != Some(&rescue.phase())
        {
            phases.push(rescue.phase());
            assert!(
                pilot.run.state_json().contains(&format!(r#""rescue":{{"phase":"{}","age":"#, rescue.phase().name()))
            );
        }
    }
    assert_eq!(
        phases,
        [
            Phase::Find,
            Phase::Lift,
            Phase::Carry,
            Phase::Lower,
            Phase::Blast,
            Phase::Aid,
            Phase::Revive,
            Phase::Loss,
            Phase::Done
        ]
    );
    assert!(pilot.run.profile.rescue_done);
}
