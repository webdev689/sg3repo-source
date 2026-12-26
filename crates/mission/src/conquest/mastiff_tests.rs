//! A field walker changes hands without changing vehicles or resetting its belt.
use super::*;
use crate::Command;
use crate::vehicle::arms::Arms;

#[test]
fn a_stalled_walker_changes_approach_before_giving_up_on_the_post() {
    let (mut run, id) = range(Frame::Mastiff, false);
    let mut driver = crew(&run, id);
    driver.driver = Driver::default();
    let hull = car(&run, id);
    change(&mut run, |fight, run| {
        let initial = fight.driving_orders(run, &mut driver, &hull, 0.5);
        let post = driver.driver.post;
        assert!(post.is_some() && initial.throttle > 0.9);
        for _ in 0..8 {
            run.t += 0.5;
            fight.t += 0.5;
            fight.driving_orders(run, &mut driver, &hull, 0.5);
        }
        let away = fight.driving_orders(run, &mut driver, &hull, 0.5);
        assert_eq!(driver.driver.post, post);
        assert!(away.steer.abs() > 0.2 || away.throttle < 0.);
    });
}

#[test]
fn a_walker_warns_for_a_burst_and_can_jump_clear_of_a_ground_blast() {
    let (mut run, id) = range(Frame::Mastiff, false);
    let mut gunner = crew(&run, id);
    gunner.duty = Duty::Warn;
    gunner.age = 0.92;
    assert!(gunner.charge(Frame::Mastiff) > 0.95);
    let hull = run.car(id).unwrap();
    hull.hostile = true;
    hull.y = 4.;
    let (burst, hp) = ([hull.x, 0., hull.z], hull.hp);
    run.blast_hulls(burst, 3., 80.);
    assert_eq!(car(&run, id).hp, hp);
    run.car(id).unwrap().y = 0.;
    run.blast_hulls(burst, 3., 80.);
    assert_eq!(car(&run, id).hp, hp - 80.);
}

#[test]
fn field_mastiff_takes_the_real_seat_and_does_not_advance_twice() {
    let (mut run, id) = range(Frame::Mastiff, false);
    assert!(car(&run, id).fielded && crew(&run, id).gear.is_none());
    assert_eq!(car(&run, id).arms(), Some(Arms::Machine));
    assert_eq!(car(&run, id).rounds(), [240, 240]);
    manned(&mut run, id);
    assert!(run.riding());
    let start = car(&run, id);
    let age = start.roam.expect("running gear").age();
    quiet(&mut run, 1., Held { x: 1., sprint: true, ..Held::default() });
    let at = car(&run, id);
    let [across, ahead] = start.local(at.x, at.z);
    assert!((4.0..10.0).contains(&across) && ahead.abs() < 1., "lateral sprint {across}, {ahead}");
    assert!((at.roam.expect("running gear").age() - age - 1.).abs() < 1e-6);
    run.vehicle_command(Command::Jump);
    quiet(&mut run, 0.8, USE);
    assert!(run.riding() && car(&run, id).y > 3., "the door stays shut in the air");
    quiet(&mut run, 1.8, Held { brake: true, ..Held::default() });
    assert!(run.state_json().contains("\"braced\":true"));
    quiet(&mut run, 1., Held { brake: true, ..FIRE });
    assert_eq!(car(&run, id).rounds(), [228, 240]);
    assert!(car(&run, id).turret.heat > 0.2);
    quiet(&mut run, 0.6, USE);
    assert!(!run.riding());
    quiet(&mut run, 0.1, Held::default());
    manned(&mut run, id);
    assert_eq!(car(&run, id).rounds(), [228, 240]);
    run.car(id).expect("deployed Mastiff").hp = 0.;
    let strength = conquest(&run).armies[0].strength;
    quiet(&mut run, 0.1, Held::default());
    assert!(!run.riding() && run.gunner.is_none() && !car(&run, id).alive());
    assert!(strength - conquest(&run).armies[0].strength >= costs(Frame::Mastiff));
    quiet(&mut run, BURNS + 1., Held::default());
    assert!(run.vehicle(id).is_none());
}

#[test]
fn a_hostile_walker_is_not_an_empty_called_vehicle() {
    let (mut run, id) = range(Frame::Mastiff, false);
    run.car(id).expect("deployed Mastiff").hostile = true;
    change(&mut run, |fight, _| fight.armour.crews[0].side = Side::Theirs);
    let at = car(&run, id);
    stand(&mut run, [at.x + 2.2, at.z]);
    assert!(!run.work_door(true, 1.));
    assert!(!run.riding());
    stand(&mut run, [at.x, at.z - 40.]);
    let mut warned = false;
    let mut hurt = false;
    let mut projectile = false;
    for _ in 0..360 {
        quiet(&mut run, 1. / 60., Held::default());
        warned |= crew(&run, id).duty == Duty::Warn;
        projectile |= !run.works.rounds.is_empty();
        hurt |= run.player.hp < 100.;
    }
    let end = car(&run, id);
    assert!(warned && projectile && hurt, "warning {warned}, round {projectile}, hit {hurt}");
    assert!(end.rounds()[0] < 240 && end.motion.travel[0] > 1.);
    assert_eq!((run.hit, run.kills), (0., 0));
}

#[test]
fn both_armies_can_send_all_frames_without_a_surveyed_lane() {
    let (mut run, first) = range(Frame::Panther, false);
    change(&mut run, |fight, run| {
        fight.level = 4;
        for time in [5.1, 21.1, 49.1, 85.] {
            fight.t = time;
            run.t = time;
            fight.send_vehicles(run, 0.);
            run.t += LANDS + 0.01;
            fight.land_vehicles(run);
        }
        assert_eq!(fight.armour.crews.len(), 6);
        assert!(fight.armour.crews.iter().any(|crew| crew.id == first));
        for side in Side::BOTH {
            let theirs = side == Side::Theirs;
            for frame in [Frame::Panther, Frame::Mastiff, Frame::Meerkat] {
                let count = run.vehicles.iter().filter(|car| car.hostile == theirs && car.frame == frame).count();
                assert_eq!(count, 1, "one {frame:?} for {side:?}");
            }
        }
    });
}

#[test]
fn the_nearest_hull_stops_a_round_even_if_dropped_last_or_wrecked() {
    let (mut run, id) = range(Frame::Panther, false);
    let mut far = car(&run, id);
    (far.x, far.y, far.z, far.hostile) = (0., 0., -40., true);
    run.vehicles[0] = far;
    let near = Vehicle::new(id + 1, Frame::Mastiff, None, [0., 0., -10.], 0.);
    run.vehicles.push(near);
    for wrecked in [None, Some(run.t)] {
        run.vehicles[1].wrecked = wrecked;
        assert_eq!(run.hull_on([0., 1., 0.], [0., 0., -1.], 60.), Some(near.id));
    }
}

#[test]
fn a_field_mastiff_wrecked_mid_jump_falls_before_it_burns_out() {
    let (mut run, id) = range(Frame::Mastiff, false);
    manned(&mut run, id);
    run.vehicle_command(crate::Command::Jump);
    quiet(&mut run, 0.8, Held::default());
    assert!(car(&run, id).y > 3., "the walker is airborne");
    run.car(id).expect("field Mastiff").hp = 0.;
    quiet(&mut run, 0.1, Held::default());
    let wreck = car(&run, id);
    assert!(!wreck.alive() && !run.riding() && wreck.y > 1.);
    quiet(&mut run, 3., Held::default());
    let down = car(&run, id);
    assert_eq!(down.wrecked, wreck.wrecked);
    assert!((down.y - run.floor(down.x, down.z)).abs() < 0.5, "wreck at {}", down.y);
}
