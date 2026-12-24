use super::*;
use crate::agreement::Pilot;
use crate::events::{Command, Held};
use crate::{Options, Profile};

fn at(step: Step) -> Pilot {
    let mut pilot = Pilot::new();
    pilot.run.profile.starter = Some(Gun::Crimson);
    pilot.run.start(step);
    pilot
}

/// Flies until the step changes to `end`, or for `seconds`.
fn fly(pilot: &mut Pilot, end: Step, seconds: u32) {
    for _ in 0..seconds * 60 {
        if pilot.run.step == end || pilot.run.dead {
            return;
        }
        assert!(pilot.fly());
        let _ = pilot.run.drain();
    }
}

#[test]
fn the_cut_ring_leads_to_the_axis_by_way_of_the_tool_the_panther_and_the_tank() {
    let mut pilot = at(Step::Repair);
    fly(&mut pilot, Step::Chase, 90);
    assert_eq!(pilot.run.step, Step::Chase);
    let kills = pilot.run.kills;
    fly(&mut pilot, Step::Tank, 120);
    assert_eq!((pilot.run.step, pilot.run.dead), (Step::Tank, false));
    assert_eq!(pilot.run.kills - kills, PACKS.iter().sum::<u32>());
    let kills = pilot.run.kills;
    fly(&mut pilot, Step::Axis, 180);
    assert_eq!(pilot.run.step, Step::Axis);
    assert!(pilot.run.kills > kills && pilot.run.player.hp > 40., "hull at {}", pilot.run.player.hp);
    fly(&mut pilot, Step::Transit, 70);
    assert_eq!(pilot.run.step, Step::Transit);
}

/// A player who misses, or looks elsewhere, as much of the time as they shoot.
#[test]
fn a_gunner_who_shoots_half_the_time_still_gets_through() {
    for step in [Step::Chase, Step::Tank] {
        let mut pilot = at(step);
        for tick in 0..60 * 240 {
            if pilot.run.step == Step::Axis || pilot.run.dead {
                break;
            }
            if tick % 60 < 30 {
                pilot.run.step_by(crate::tick::DT, &Held::default());
            } else {
                assert!(pilot.fly());
            }
        }
        assert_eq!((pilot.run.step, pilot.run.dead), (Step::Axis, false), "from {step:?}");
    }
}

#[test]
fn each_part_can_be_resumed_on_its_own() {
    for step in [Step::Repair, Step::Chase, Step::Tank, Step::Axis] {
        let run = at(step).run;
        assert_eq!(run.profile.save, step);
        assert_eq!(run.vehicles.len(), 1, "{step:?}");
        assert_eq!(run.pursuit.is_some(), step != Step::Repair, "{step:?}");
        assert!((run.player.hp - 100.).abs() < 1e-9);
    }
}

#[test]
fn a_gunner_has_no_other_orders_than_the_turrets() {
    let mut run = at(Step::Chase).run;
    let before = run.fingerprint();
    for command in Command::ALL {
        run.command(command);
    }
    assert_eq!(run.fingerprint(), before);
}

#[test]
fn a_death_on_the_road_starts_that_part_again() {
    let mut run = at(Step::Tank).run;
    while !run.dead {
        run.step_by(crate::tick::DT, &Held::default());
        assert!(run.t < 400., "nothing ever hurt it");
    }
    run.act(&crate::Act::Retry { flip_damage: false });
    assert_eq!((run.step, run.dead, run.vehicles.len()), (Step::Tank, false, 1));
    assert!((run.vehicles[0].hp - 100.).abs() < 1e-9);
}

#[test]
fn the_ring_no_longer_takes_the_player_home() {
    let mut run = at(Step::Repair).run;
    (run.player.x, run.player.z) = (RING[0], RING[1] + 2.4);
    for _ in 0..400 {
        run.step_by(crate::tick::DT, &Held::default());
    }
    assert_eq!((run.step, run.wave), (Step::Repair, 1));
    run.command(Command::Use);
    assert!(run.tool.is_some() && run.step == Step::Repair);
}

#[test]
fn a_file_saved_at_the_old_ending_resumes_at_the_cut_ring() {
    let raw = r#"{"version":3,"alias":"Kestrel","save":"extract","starter":"Crimson","rescueDone":true}"#;
    let file = crate::profile::normalize(&crate::json::parse(raw).unwrap()).expect("an old save");
    assert_eq!(file.save, Step::Repair);
    let _ = Run::new(Profile::new_file(), Some(file), Options::default(), 3);
}
