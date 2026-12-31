use super::*;
use crate::agreement::Pilot;
use crate::events::{Command, Held};
use crate::pursuit::raider::Duty;
use crate::vehicle::Vehicle;
use crate::{Options, Profile};
use alloc::vec::Vec;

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
    fly(&mut pilot, Step::Tank, 195);
    assert_eq!((pilot.run.step, pilot.run.dead), (Step::Tank, false));
    assert_eq!(pilot.run.kills - kills, PACKS.iter().sum::<u32>());
    let kills = pilot.run.kills;
    fly(&mut pilot, Step::Axis, 180);
    assert_eq!(pilot.run.step, Step::Axis);
    assert!(pilot.run.kills > kills && pilot.run.player.hp > 40., "hull at {}", pilot.run.player.hp);
    fly(&mut pilot, Step::Boarding, 70);
    assert_eq!(pilot.run.step, Step::Boarding);
}

/// Rides from `step` to the film, or to a death. The trigger stays down but for the gun's rests, the breech and the
/// warnings go unheeded, and only `luck` of the rounds hit.
fn poor_shot(step: Step, seed: u32, luck: f64, options: Options) -> Run {
    let mut run = Run::new(Profile::new_file(), None, options, seed);
    run.profile.starter = Some(Gun::Crimson);
    run.start(step);
    let mut dice = crate::maths::Random { state: seed ^ 0x5bd1 };
    let (mut wide, mut rests) = (0., false);
    for _ in 0..60 * 400 {
        if run.step == Step::Axis || run.dead {
            break;
        }
        let me = run.player;
        let ride = run.pursuit.as_ref().unwrap().ride;
        // The tank waits while anyone else is near.
        let far = |car: &Vehicle| run.near(car.x, car.z) + if car.frame == Frame::Meerkat { 30. } else { 0. };
        let live = run.vehicles.iter().filter(|car| car.id != ride && car.alive() && car.running);
        let mark = live.min_by(|a, b| far(a).total_cmp(&far(b))).copied();
        let gun = run.vehicle(ride).unwrap().turret;
        rests = if rests { gun.heat > 0.3 } else { gun.heat > 0.85 };
        if let Some(car) = mark {
            let far = run.near(car.x, car.z);
            run.player.yaw = crate::maths::angle(libm::atan2(car.x - me.x, me.z - car.z) + wide / far);
            run.player.pitch = libm::atan2(car.y + car.frame.size()[1] - me.y, far);
        }
        run.step_by(crate::tick::DT, &Held { fire: mark.is_some() && !rests, ..Held::default() });
        if run.vehicle(ride).is_some_and(|car| car.turret.fired == Some(run.t)) {
            wide = if dice.draw() < luck { 0. } else { 5. };
        }
        let _ = run.drain();
    }
    run
}

#[test]
fn a_player_who_misses_half_their_shots_gets_through_and_a_worse_one_does_in_the_story() {
    let story = Options { story: true, ..Options::default() };
    for (luck, options) in [(0.5, Options::default()), (0.25, story)] {
        let through = (0..6).filter(|&seed| poor_shot(Step::Chase, seed, luck, options).step == Step::Axis).count();
        assert!(through >= 5, "{through} of 6 at {luck}");
    }
}

#[test]
fn a_player_who_hardly_hits_anything_is_in_danger_from_the_tank() {
    assert!((0..8).any(|seed| poor_shot(Step::Tank, seed, 0.12, Options::default()).dead));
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
    assert!((run.vehicles[0].hp - Frame::Panther.hull()).abs() < 1e-9);
}

#[test]
fn a_gunner_who_never_fires_is_told_to_and_the_packs_keep_coming() {
    let mut run = at(Step::Chase).run;
    let mut told = false;
    while !run.dead {
        run.step_by(crate::tick::DT, &Held::default());
        told |= run.note.as_ref().is_some_and(|note| note.text.contains("Fire the gun"));
        assert!(run.t < 240., "hull still at {}", run.player.hp);
    }
    assert!(told && run.step == Step::Chase && run.wave > 1);
}

#[test]
fn the_ring_no_longer_takes_the_player_home() {
    let mut run = at(Step::Repair).run;
    (run.player.x, run.player.z) = (RING[0], RING[1]);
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

#[test]
fn the_tanks_breech_is_explained_and_then_called_out_once_as_it_first_opens() {
    let mut run = at(Step::Tank).run;
    let (mut calls, mut told) = (0, f64::MAX);
    while !run.dead && run.t < 40. {
        run.step_by(crate::tick::DT, &Held::default());
        let open = run.pursuit.as_ref().unwrap().raiders.iter().any(|raider| raider.duty == Duty::Open);
        let Some(note) = run.note.as_ref().filter(|note| (note.born - run.t).abs() < 1e-9) else { continue };
        if note.text.contains("Its breech opens to load") {
            told = run.t;
        } else if note.text.contains("Breech open") {
            calls += 1;
            assert!(open && run.t - told > 2.5, "called at {}, told at {told}, open {open}", run.t);
        }
    }
    assert_eq!(calls, 1);
}

/// The debrief and the vessel's own films come after the ride: nothing of the road may be left to draw or to sound.
#[test]
fn the_road_is_gone_once_the_film_of_the_axis_is_over() {
    let mut run = at(Step::Axis).run;
    run.age = Step::Axis.reel().unwrap() - 0.01;
    assert!(run.pursuit.is_some() && !run.vehicles.is_empty());
    run.step_by(crate::tick::DT, &Held::default());
    assert_eq!(run.step, Step::Boarding);
    assert!(run.pursuit.is_none() && run.vehicles.is_empty());
}

/// The film leaves the yard for the road itself, so the player takes the turret from the picture it ends on.
#[test]
fn the_drive_out_ends_on_the_road_the_chase_begins_on() {
    let ride = |run: &Run| [run.vehicles[0].x, run.vehicles[0].z, run.player.yaw];
    let mut run = at(Step::Repair).run;
    run.enter(Step::Depart);
    assert_eq!(run.profile.save, Step::Chase, "leaving now comes back on the road, not to the repairs");
    assert!(run.pursuit.is_none());
    let mut said = Vec::new();
    while run.step == Step::Depart {
        run.step_by(crate::tick::DT, &Held::default());
        said.extend(run.note.as_ref().map(|note| note.text.clone()));
        assert_eq!(run.pursuit.is_some(), run.age >= ON_THE_ROAD || run.step == Step::Chase, "at {}", run.age);
    }
    said.dedup();
    assert_eq!(said.len(), DRIVE.len() + 1, "{said:?}");
    let mut skipped = at(Step::Repair).run;
    skipped.enter(Step::Depart);
    skipped.command(Command::Skip);
    assert_eq!((skipped.step, run.step), (Step::Chase, Step::Chase));
    assert!(ride(&skipped).iter().zip(ride(&run)).all(|(a, b)| (a - b).abs() < 1e-3));
    assert!((run.vehicles[0].motion.speed - FAST).abs() < 0.1);
}

/// The recruits clear the fence without help, so nobody is ever left waiting for them.
#[test]
fn the_crew_board_once_the_fence_is_clear_and_clear_it_themselves_if_they_must() {
    for seed in 0..10 {
        let mut run = Run::new(Profile::new_file(), None, Options::default(), seed);
        run.start(Step::Repair);
        (run.player.x, run.player.z) = crate::finale::TOOL.into();
        let mut since = None;
        while !run.allies.iter().all(|ally| ally.aboard) || run.wave < 6 {
            if run.tool.is_some() && run.wave == 2 {
                (run.player.x, run.player.z) = (PANTHER[0] - 2.4, PANTHER[1]);
            }
            if run.tool_up() != (2..5).contains(&run.wave) {
                run.command(Command::Utility);
            }
            run.player.hp = 100.;
            run.step_by(crate::tick::DT, &Held { fire: run.tool_up(), ..Held::default() });
            if run.wave == 5 {
                since.get_or_insert(run.t);
                assert!(run.allies.iter().all(|ally| !ally.aboard) && !run.use_in_yard());
            }
            assert!(since.is_none_or(|since| run.t - since < 25.), "still waiting for the fence, seed {seed}");
            assert!(run.t < 120., "stuck at {} with the hull at {}", run.wave, run.vehicles[0].hp);
        }
    }
}

#[test]
fn a_beacon_in_the_air_lands_before_anyone_drives_off() {
    let mut run = at(Step::Repair).run;
    run.wave = 6;
    run.vehicles[0].running = true;
    (run.player.x, run.player.z) = (PANTHER[0], PANTHER[1] + 3.);
    run.support.flight = Some(crate::support::Flight { slot: 1, age: 0., x: 30., z: -100., yaw: 0. });
    assert!(!run.use_in_yard());
    run.support.flight = None;
    assert!(run.use_in_yard());
    assert_eq!(run.step, Step::Depart);
}

#[test]
fn the_road_is_quiet_for_a_moment_before_the_tank_however_long_the_last_pack_took() {
    let mut run = at(Step::Chase).run;
    let tick = |run: &mut Run| {
        run.step_by(crate::tick::DT, &Held::default());
        let _ = run.drain();
    };
    run.take_the_road(FAST, RIDGE);
    (run.wave, run.age) = (PACKS.len() as u32, 200.);
    run.join_chase(Frame::Panther, Some(Gun::Dorset), 40., 0.);
    run.pursuit.as_mut().unwrap().due = 0.;
    tick(&mut run);
    let mut chase = run.pursuit.take().unwrap();
    let last = run.vehicles.last().unwrap().id;
    run.wreck(&mut chase, last);
    run.pursuit = Some(chase);
    let wrecked = run.t;
    while run.step == Step::Chase {
        tick(&mut run);
    }
    assert!((run.t - wrecked - LULL).abs() < 0.05, "{}", run.t - wrecked);
}

#[test]
fn a_recruit_gets_their_own_health_back_and_the_whole_panther_with_it() {
    for (conditioning, most) in [("C1", 110.), ("C2", 95.)] {
        let told = crate::json::parse(&alloc::format!(
            r#"{{"handling":"","skill":"","habit":"","conditioning":"{conditioning}","drills":[],"effects":[],"bionics":[]}}"#
        ));
        let soldier = crate::soldier::Soldier::read(&told.expect("JSON")).expect("a soldier");
        for step in [Step::Repair, Step::Chase, Step::Tank] {
            let mut run = at(Step::Repair).run;
            (run.soldier, run.player.hp) = (soldier, 40.);
            run.enter(step);
            assert_eq!(run.player.hp, most, "{conditioning} at {step:?}");
            let Some(mut chase) = run.pursuit.take() else { continue };
            run.batter(&mut chase, [0., 0.], 0.);
            let car = run.vehicle(chase.ride).expect("the Panther");
            assert_eq!(car.hp, car.full, "{conditioning} at {step:?}");
        }
    }
}
