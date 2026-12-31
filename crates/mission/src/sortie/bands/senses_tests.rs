//! Exercise real selection and pursuit on either side of a wall, before the body swap.
use super::{Band, Kind, Run, Solid, at, field_run, with};
use crate::Input;
use crate::foes::siege::Quarry;
use crate::tick::DT;

const WALL: [Solid; 1] = [(0, [2., 12., 50.], [0.8, 7., 18.], 0.)];

fn patrol(people: usize) -> Run {
    patrol_behind(&WALL, people)
}

fn patrol_behind(cover: &[Solid], people: usize) -> Run {
    let mut run = field_run(cover, people);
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

#[test]
fn a_gunshot_marks_the_shooter_once_and_cannot_pass_to_a_hidden_teammate() {
    let mut run = patrol(2);
    at(&mut run, 0, [4., 50.]);
    // Beyond ordinary sight. This pursuit needs the direct hit by the second commander.
    at(&mut run, 1, [-34., 50.]);
    run.as_commander(1, |run| {
        run.bullet_hit(0, crate::tables::Gun::Jovian, 0.1, None, [0., 12.4, 50.]);
    });
    run.pursue(DT);
    assert_eq!(run.host[0].prey, 1);
    assert_eq!(run.host[0].after, Quarry::Player);
    run.as_commander(1, Run::drop_player);
    for _ in 0..4 {
        run.pursue(DT);
        assert!(run.host[0].hurt > 0.);
        assert_eq!(run.host[0].after, Quarry::Band);
    }
    with(&mut run, |sortie, run| {
        let id = run.host[0].roam.expect("patrol").band;
        assert_eq!(sortie.bands[id].seen, [-34., 50.]);
        assert!(!sortie.remembers(&run.host[0], 0));
    });
}

#[test]
fn a_blast_alerts_the_band_to_the_impact_without_identifying_a_silent_bystander() {
    for seats in [1, 4] {
        let mut run = patrol(seats);
        at(&mut run, 0, [4., 50.]);
        for seat in 1..seats {
            at(&mut run, seat, [95., 50.]);
        }
        run.pound(0, 0.1);
        let blast = [-1., 12., 50.];
        run.loud(blast);
        run.pursue(DT);
        with(&mut run, |sortie, run| {
            sortie.tend_bands(run);
            let id = run.host[0].roam.expect("patrol").band;
            let band = &sortie.bands[id];
            assert!(band.wary(sortie.t) && !band.hunts(sortie.t));
            assert_eq!(band.seen, [-1., 50.]);
            assert_eq!(run.host[0].after, Quarry::Band);
        });
    }
}

#[test]
fn a_roof_round_can_be_heard_without_showing_the_soldier_behind_the_gun() {
    use crate::vehicle::{Frame, Vehicle};

    let mut run = patrol_behind(&[(0, [2., 12., 50.], [0.8, 1.4, 18.], 0.)], 2);
    at(&mut run, 0, [95., 50.]);
    at(&mut run, 1, [4., 50.]);
    run.promote(0, crate::rank::Rank::Minor);
    // The muzzle clears this low wall while the gunner's body remains hidden.
    let mut roof = Vehicle::new(999, Frame::Panther, None, [0.; 3], 0.);
    let [x, y, z] = roof.muzzle();
    (roof.x, roof.y, roof.z) = (3. - x, 14.65 - y, 50. - z);
    run.as_commander(1, |run| {
        run.works.noises.push((roof.muzzle(), crate::sortie::bands::SHOT));
        assert!(run.roof_round(&roof, [-0.8, -0.6, 0.], 6.).organic);
    });
    assert!(run.host[0].hp > 0. && run.host[0].hp < run.host[0].full);
    run.pursue(DT);
    with(&mut run, |sortie, run| {
        sortie.tend_bands(run);
        let band = &sortie.bands[run.host[0].roam.expect("patrol").band];
        assert!(band.wary(sortie.t) && !band.hunts(sortie.t));
        assert_eq!(band.seen, [3., 50.]);
        assert_eq!(run.host[0].after, Quarry::Band);
    });
}
