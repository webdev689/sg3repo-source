use super::*;
use crate::agreement::Pilot;
use crate::events::{Command, Event, Held};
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

#[test]
fn the_tank_is_on_the_road_only_once_it_lands() {
    let mut run = at(Step::Tank).run;
    while run.pursuit.as_ref().is_some_and(|chase| chase.fall.is_none()) {
        run.step_by(crate::tick::DT, &Held::default());
    }
    assert!(run.tank().is_none() && run.vehicles.len() == 1 && !run.road_clear());
    let called = run.t;
    while run.tank().is_none() {
        run.step_by(crate::tick::DT, &Held::default());
        assert!(run.t - called < 3., "it never came down");
    }
    assert!(run.t - called > 2.3 && !run.tank().unwrap().running);
}

/// The debrief and the vessel's own films come after the ride: nothing of the road may be left to draw or to sound.
#[test]
fn the_road_is_gone_once_the_ring_has_taken_the_player() {
    let mut run = at(Step::Axis).run;
    run.enter(Step::Transit);
    assert!(run.pursuit.is_some() && !run.vehicles.is_empty());
    run.enter(Step::Commission);
    assert!(run.pursuit.is_none() && run.vehicles.is_empty());
}

#[test]
fn the_ring_is_heard_once_whether_the_film_is_watched_or_skipped() {
    let heard =
        |run: &mut Run| run.drain().iter().filter(|event| matches!(event, Event::Fx { name: "transmat", .. })).count();
    let mut skipped = at(Step::Axis).run;
    let _ = skipped.drain();
    skipped.enter(Step::Transit);
    assert_eq!(heard(&mut skipped), 1);
    let mut watched = at(Step::Axis).run;
    watched.age = Step::Axis.reel().unwrap();
    let _ = watched.drain();
    watched.enter(Step::Transit);
    assert_eq!(heard(&mut watched), 0);
}

#[test]
fn a_beacon_in_the_air_lands_before_anyone_drives_off() {
    let mut run = at(Step::Repair).run;
    run.wave = 5;
    run.vehicles[0].running = true;
    (run.player.x, run.player.z) = (PANTHER[0], PANTHER[1] + 3.);
    run.support.flight = Some(crate::support::Flight { slot: 1, age: 0., x: 30., z: -100. });
    assert!(!run.use_in_yard());
    run.support.flight = None;
    assert!(run.use_in_yard());
    assert_eq!(run.step, Step::Chase);
}
