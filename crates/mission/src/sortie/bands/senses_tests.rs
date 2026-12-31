//! Exercise real selection and pursuit on either side of a wall, before the body swap.
use super::{Band, Kind, Run, Solid, at, field_run, with};
use crate::Input;
use crate::foes::siege::Quarry;
use crate::tick::DT;

const WALL: [Solid; 1] = [(0, [2., 12., 50.], [0.8, 7., 18.], 0.)];

fn patrol(people: usize) -> Run {
    let mut run = field_run(&WALL, people);
    with(&mut run, |sortie, run| {
        let id = sortie.form(Band::new([0., 50.]));
        sortie.recruit(run, id, [0., 50.], 0, 0.);
    });
    assert_eq!(run.host[0].kind, Kind::Skitter);
    assert_eq!(run.host[0].after, Quarry::Band);
    run
}

#[test]
fn an_unseen_leader_does_not_mask_or_inherit_a_visible_commanders_pursuit() {
    let mut run = patrol(2);
    at(&mut run, 0, [4., 50.]);
    at(&mut run, 1, [-15., 50.]);
    let input = Input::default();
    for _ in 0..24 {
        run.tick_company([Some(&input), Some(&input), None, None]);
        assert_eq!(run.host[0].prey, 1);
        assert_eq!(run.host[0].after, Quarry::Player);
    }
    assert!(run.host[0].x < 0.);
    with(&mut run, |sortie, run| {
        assert!(!sortie.remembers(&run.host[0], 0));
        assert!(sortie.remembers(&run.host[0], 1));
    });
}

#[test]
fn a_passing_squadmate_on_the_other_side_of_a_wall_leaves_only_a_footstep() {
    let mut run = patrol(2);
    at(&mut run, 0, [90., 50.]);
    at(&mut run, 1, [4., 50.]);
    run.as_commander(1, |run| run.player.vx = 1.);
    run.pursue(DT);
    with(&mut run, |sortie, run| {
        let band = &sortie.bands[run.host[0].roam.expect("patrol").band];
        assert!(band.wary(sortie.t));
        assert!(!band.hunts(sortie.t));
        assert_eq!(band.seen, [4., 50.]);
    });
    at(&mut run, 1, [60., 50.]);
    for _ in 0..20 {
        run.pursue(DT);
    }
    with(&mut run, |sortie, run| {
        let band = &sortie.bands[run.host[0].roam.expect("patrol").band];
        assert_eq!(band.seen, [4., 50.]);
        assert!(!band.hunts(sortie.t));
    });
}

#[test]
fn a_quiet_solo_soldier_can_pass_behind_cover_and_reveal_themselves_in_the_open() {
    let mut run = patrol(1);
    at(&mut run, 0, [4., 50.]);
    run.tick(&Input::default());
    assert_eq!(run.host[0].after, Quarry::Band);
    at(&mut run, 0, [-18., 50.]);
    for _ in 0..15 {
        run.tick(&Input::default());
    }
    assert_eq!(run.host[0].after, Quarry::Player);
    assert_eq!(run.host[0].prey, 0);
}

#[test]
fn a_fallen_target_does_not_pass_the_hunt_to_a_silent_companion() {
    let mut run = patrol(2);
    at(&mut run, 0, [-15., 50.]);
    at(&mut run, 1, [4., 50.]);
    run.pursue(DT);
    assert_eq!(run.host[0].after, Quarry::Player);
    run.drop_player();
    assert!(run.fallen());
    run.pursue(DT);
    assert_eq!(run.host[0].after, Quarry::Band);
    with(&mut run, |sortie, run| {
        assert!(!sortie.remembers(&run.host[0], 1));
    });
}

#[test]
fn crouching_changes_the_range_of_the_body_that_actually_crouches() {
    let mut run = patrol(2);
    at(&mut run, 0, [-17., 50.]);
    at(&mut run, 1, [-23., 50.]);
    run.player.motion.low = true;
    run.pursue(DT);
    assert_eq!(run.host[0].prey, 1);
    assert_eq!(run.host[0].after, Quarry::Player);
}
