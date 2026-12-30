use super::*;
use crate::events::Held;
use crate::finale::SETS_OFF;
use crate::maths::{angle, hypot, min};
use crate::tables::{Gun, Step};
use crate::tick::DT;
use crate::vehicle::road::{FEEDERS, distance, feeder, shoulder};
use crate::{Options, Profile};

fn road() -> Run {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
    run.start(Step::Chase);
    run
}

fn roll(run: &mut Run) {
    run.t += DT;
    run.ride(&Held::default(), DT);
    let _ = run.drain();
}

#[test]
fn a_banked_hull_meets_the_shot_at_the_visible_front_wheel() {
    let mut run = road();
    run.join_chase(Frame::Panther, Some(Gun::Dorset), 19., 0.);
    let mut chase = run.pursuit.take().unwrap();
    let car = &mut run.vehicles[1];
    car.yaw = 0.;
    // Both rotations have sine 0.6 and cosine 0.8. Cast along the tilted right axis,
    // five metres out from (1.3, 0.3, -1.7) in the car's own coordinates.
    car.motion.roll = libm::asin(0.6);
    car.motion.pitch = car.motion.roll;
    let from = car.point([4.86, 4.236, 1.052]);
    let ray = [-0.8, -0.48, -0.36];
    assert!(car.intercept(from, ray, 10.).unwrap().high > 2.);
    assert!(run.pursuit_hull(chase.ride, from, ray, 4.9).is_none());
    let (id, hit) = run.pursuit_hull(chase.ride, from, ray, 10.).unwrap();
    assert!((hit.at - 5.).abs() < 1e-6 && (hit.high - 0.3).abs() < 1e-6);
    assert!((hit.along * Frame::Panther.size()[2] - 1.7).abs() < 1e-6);
    let mark = core::array::from_fn(|i| from[i] + ray[i] * hit.at);
    run.hit_chaser(&mut chase, id, hit, mark);
    let [side, ahead] = run.vehicle(id).unwrap().hit_from;
    assert!((side - 1.3).abs() < 1e-6 && (ahead - 1.7).abs() < 1e-6);
    assert!(chase.raiders[0].tyres[1] > 0.);
}

#[test]
fn low_hits_on_the_tail_belly_and_centre_of_the_bumper_leave_steering_intact() {
    let mut run = road();
    run.join_chase(Frame::Panther, Some(Gun::Dorset), 19., 0.);
    let mut chase = run.pursuit.take().unwrap();
    let car = run.vehicles[1];
    for [side, back] in [[-1.3, 1.7], [1.3, 0.], [0., -2.52], [-1.3, -0.8]] {
        let hit = Contact { at: 19., along: -back / car.frame.size()[2], high: 0.3 };
        run.hit_chaser(&mut chase, car.id, hit, car.point([side, hit.high, back]));
    }
    assert_eq!(chase.raiders[0].tyres, [0., 0.]);
    assert!(run.vehicle(car.id).unwrap().running);
}

#[test]
fn a_broken_wheel_spins_the_panther_out_once_on_the_side_shot() {
    for side in [-1., 1.] {
        let mut run = road();
        run.join_chase(Frame::Panther, Some(Gun::Dorset), 19., 0.);
        let mut chase = run.pursuit.take().unwrap();
        let id = chase.raiders[0].id;
        let car = *run.vehicle(id).unwrap();
        let hit = Contact { at: 19., along: 1., high: 0.3 };
        for _ in 0..4 {
            run.hit_chaser(&mut chase, id, hit, car.point([side, hit.high, -2.4]));
        }
        assert_eq!(chase.raiders[0].wheel, side);
        assert!(!run.vehicle(id).unwrap().running && run.vehicle(id).unwrap().alive());
        run.pursuit = Some(chase);
        for _ in 0..45 {
            roll(&mut run);
        }
        let spin = angle(run.vehicle(id).unwrap().yaw - car.yaw);
        assert!(spin * side > 0.7, "spin {spin}");
        assert_eq!(run.kills, 0);
        for _ in 0..120 {
            roll(&mut run);
        }
        assert_eq!(run.kills, 1);
        assert!(run.road_clear());
    }
}

#[test]
fn the_approach_covers_only_the_distance_driven() {
    let mut run = road();
    run.join_chase(Frame::Panther, Some(Gun::Dorset), 98., 3.4);
    for _ in 0..60 * 7 {
        let was = run.vehicles[1];
        roll(&mut run);
        let car = run.vehicles[1];
        let speed = hypot(&[car.x - was.x, car.z - was.z]) / DT;
        let rolling = hypot(&[car.motion.speed, car.motion.slip]);
        assert!((speed - rolling).abs() < 0.3, "car moved at {speed} on wheels turning at {rolling}");
    }
    let gap = run.vehicles[1].z - run.vehicles[0].z;
    assert!((50. ..70.).contains(&gap), "gap after seven seconds {gap}");
}

#[test]
fn the_feeders_screen_the_approach_and_late_waves_use_the_main_road() {
    for (center, side) in FEEDERS {
        let lane = side * 22.;
        let z = SETS_OFF - center;
        assert_eq!(feeder(z + 60., lane), Some(center));
        assert_eq!(feeder(z + 60., -lane), None);
        assert_eq!(shoulder(z + 16., center), 22.);
        assert_eq!(shoulder(z - 32., center), 13.5);
        assert_eq!(shoulder(z - 80., center), 5.);
        for (delay, gap) in [(0., 40.), (36., 64.), (45., 72.)] {
            let mut run = road();
            let road = run.pursuit.as_ref().unwrap().road;
            let bank = road.ground(road.x(z + 37.) + 14. * side, z + 37.);
            assert!(bank - road.y(z + 37.) > 4.);
            run.vehicles[0].z = z + 20. - delay;
            run.join_chase(Frame::Panther, Some(Gun::Dorset), 40., lane);
            let car = run.vehicles[1];
            assert_eq!(car.z - run.vehicles[0].z, gap);
            let offset = (car.x - road.x(car.z)) * side;
            let expected = if delay > 44. { 3.7 } else { 22. };
            assert!((offset - expected).abs() < 0.001);
            assert_eq!(car.y, road.ground(car.x, car.z));
        }
    }
}

#[test]
fn the_flanker_overtakes_on_the_shoulder_then_comes_back_into_the_rear_arc() {
    for (center, side) in [(1170., 1.), (1762., -1.)] {
        let mut run = road();
        let mut chase = run.pursuit.take().unwrap();
        while distance(run.vehicles[0].z) < center - 20. && run.t < 140. {
            run.t += DT;
            run.drive_on(&mut chase, DT);
        }
        run.pursuit = Some(chase);
        run.join_chase(Frame::Panther, Some(Gun::Dorset), 40., side * 22.);
        let mut best = 100.;
        let mut fell_back = false;
        for _ in 0..60 * 22 {
            roll(&mut run);
            let (ride, car) = (run.vehicles[0], run.vehicles[1]);
            let [across, ahead] = ride.local(car.x, car.z);
            if across * side > 0. && across.abs() < 9. {
                best = min(best, -ahead);
            }
            fell_back |= best < 0. && ahead < -10.;
        }
        assert!(best < 0. && fell_back, "junction {center}, closest gap {best}, returned {fell_back}");
    }
}

#[test]
fn the_tank_falls_on_the_high_cut_then_merges_onto_the_road() {
    let mut run = road();
    let mut chase = run.pursuit.take().unwrap();
    let road = chase.road;
    let ride = run.car(chase.ride).unwrap();
    ride.z = SETS_OFF - 2300.;
    ride.x = road.x(ride.z);
    ride.y = road.y(ride.z);
    run.call_down(&mut chase, Frame::Meerkat, Some(Gun::Dorset), -49.);
    run.t += 2.5;
    run.frame_down(&mut chase);
    let tank = run.vehicle(chase.raiders[0].id).unwrap();
    assert!((tank.x - road.x(tank.z) - road.ridge(tank.z)).abs() < 0.001);
    assert!(tank.y - road.y(tank.z) > 3.);
    run.t += 1.;
    run.frame_down(&mut chase);
    for _ in 0..60 * 52 {
        let tank = run.vehicles[1];
        if SETS_OFF - tank.z > 2740. {
            assert!((tank.x - road.x(tank.z)).abs() < 4.);
            return;
        }
        let mine = run.car(chase.ride).unwrap();
        mine.z = tank.z - 26.;
        mine.x = road.x(mine.z);
        mine.y = road.y(mine.z);
        mine.motion.speed = 10.;
        run.t += DT;
        run.press(&mut chase, DT);
    }
    panic!("the tank failed to come off the ridge");
}

#[test]
fn a_round_stops_at_the_crest_that_hides_a_panther() {
    let mut run = road();
    let mut chase = run.pursuit.take().unwrap();
    let road = &mut chase.road;
    road.hills = [[0., 1., 0.]; 3];
    let z = SETS_OFF - 890.;
    let start = [road.x(z), road.ground(road.x(z + 19.), z + 19.) + 1., z + 19.];
    let end = [start[0], start[1] - 0.5, z - 12.];
    let id = run.field(Frame::Panther, Some(Gun::Dorset), end, 0.);
    chase.raiders.push(Raider::new(id, Frame::Panther, 0.));
    let ray = [0., 0., -1.];
    assert!(run.vehicle(id).unwrap().intercept(start, ray, 50.).is_some());
    assert!(run.first_hit(&chase, start, ray).is_none());
    run.turret_round(&mut chase, start, ray);
    let trace = run.trace.unwrap();
    assert!(trace.z > z && !trace.impact, "passed crest {z} to {}", trace.z);
    assert_eq!(run.vehicle(id).unwrap().hp, Frame::Panther.hull());
}

#[test]
fn a_committed_shell_can_be_dodged_and_a_wreck_catches_it() {
    for (dodge, wreck) in [(true, false), (false, true), (false, false)] {
        let mut run = road();
        let mut chase = run.pursuit.take().unwrap();
        let ride = run.car(chase.ride).unwrap();
        let [x, y, z] = [ride.x, ride.y, ride.z];
        let hp = run.player.hp;
        let tank = run.field(Frame::Meerkat, None, [x, y - 1.4, z + 36.], 0.);
        let mut raider = Raider::new(tank, Frame::Meerkat, 0.);
        run.cannon(&mut chase, &mut raider);
        let to = chase.shells[0].to;
        if dodge {
            run.car(chase.ride).unwrap().x += 5.;
        }
        if wreck {
            let other = run.field(Frame::Panther, None, [x, y, z + 17.], 0.);
            run.wreck(&mut chase, other);
        }
        for _ in 0..80 {
            run.t += DT;
            run.shells_land(&mut chase);
            if let Some(shell) = chase.shells.first() {
                assert_eq!(shell.to, to);
            }
        }
        assert!(chase.shells.is_empty());
        assert_eq!(run.player.hp < hp, !dodge && !wreck);
    }
}

#[test]
fn a_late_tank_drop_never_lands_in_the_ride_path_ahead() {
    let mut run = road();
    let mut chase = run.pursuit.take().unwrap();
    let z = SETS_OFF - 2650.;
    run.car(chase.ride).unwrap().z = z;
    run.call_down(&mut chase, Frame::Meerkat, Some(Gun::Dorset), -49.);
    let fall = chase.fall.unwrap();
    assert!(fall.z > z && fall.x == chase.road.x(fall.z));
}

#[test]
fn an_intercepted_raider_round_can_set_off_the_first_fuel_pallet() {
    let mut run = road();
    let mut chase = run.pursuit.take().unwrap();
    let z = SETS_OFF - 164.;
    let x = chase.road.x(z) - 8.;
    let y = chase.road.ground(x, z) + 1.4;
    let from = [x, y, z - 2.];
    let ray = [0., 0., 1.];
    assert_eq!(chase.cover(from, ray, 2.), Some((0.5, true)));
    let mut raider = Raider::new(77, Frame::Panther, -8.);
    run.raider_round(&mut chase, &mut raider, from, [x, y, z + 15.]);
    assert!(chase.obstacle(from, ray, 2.).is_none());
    assert!(run.vehicle(chase.ride).unwrap().alive());
}
