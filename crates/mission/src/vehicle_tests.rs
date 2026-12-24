use super::drive::Controls;
use super::road::Road;
use super::*;
use crate::events::Held;
use crate::tables::Step;
use crate::tick::DT;
use crate::{Options, Profile};

const FLAT: &dyn Fn(f64, f64) -> f64 = &|_, _| 0.;

fn car(frame: Frame) -> Vehicle {
    Vehicle::new(1, frame, None, [0.; 3], 0.)
}

fn flat_out(frame: Frame, seconds: u32) -> f64 {
    let mut car = car(frame);
    for _ in 0..seconds * 60 {
        car.drive(Controls { throttle: 1., steer: 0., brake: false }, FLAT, DT);
    }
    assert!(car.x.abs() < 0.01 && car.z < -20., "straight ahead: {}, {}", car.x, car.z);
    car.motion.speed * 3.6
}

#[test]
fn each_frame_reaches_its_own_top_speed_and_the_tank_stays_the_slower() {
    let (scout, tank) = (flat_out(Frame::Panther, 20), flat_out(Frame::Meerkat, 20));
    assert!((80. ..=90.).contains(&scout), "Panther {scout} km/h");
    assert!((36. ..=42.).contains(&tank), "Meerkat {tank} km/h");
}

#[test]
fn a_brake_stops_it_and_steering_turns_it_the_way_it_is_told() {
    let mut car = car(Frame::Panther);
    for _ in 0..300 {
        car.drive(Controls { throttle: 0.7, steer: 0.6, brake: false }, FLAT, DT);
    }
    assert!(car.x > 1., "steering right goes right: {}", car.x);
    for _ in 0..600 {
        car.drive(Controls { throttle: 0., steer: 0., brake: true }, FLAT, DT);
    }
    assert!(car.motion.speed.abs() < 0.2, "still rolling at {}", car.motion.speed);
}

#[test]
fn a_driver_keeps_to_a_winding_road() {
    let road = Road {
        bends: [[46., 190., 0.4], [17., 74., 2.1], [5.5, 37., 4.6]],
        hills: [[9., 210., 1.2], [3.2, 88., 0.3], [0.7, 31., 2.2]],
        base: 0.,
        half: 7.,
    };
    for (frame, pace) in [(Frame::Panther, 19.), (Frame::Meerkat, 10.)] {
        let mut car = Vehicle::new(1, frame, None, [road.x(0.), road.y(0.), 0.], road.yaw(0.));
        for tick in 0..120 * 60 {
            let controls = road.follow(&car, 0., pace, 24.);
            car.drive(controls, &|_, z| road.y(z), DT);
            let off = car.x - road.x(car.z);
            assert!(off.abs() < 3.5, "{} is {off} m off its lane at tick {tick}", frame.name());
        }
        assert!(car.z < -900., "{} only made {}", frame.name(), -car.z);
    }
}

#[test]
fn a_round_meets_the_hull_the_turret_and_nothing_beside_them() {
    let car = car(Frame::Panther);
    let from = [0., 1.2, -20.];
    let nose = car.intercept(from, [0., 0., 1.], 40.).unwrap();
    assert!((nose.at - (20. - 2.52)).abs() < 1e-6 && nose.along > 0.99 && (nose.high - 1.2).abs() < 1e-6);
    let turret = car.intercept([0., 2.6, -20.], [0., 0., 1.], 40.).unwrap();
    assert!(turret.high > car.frame.size()[1]);
    assert!(car.intercept([2., 1.2, -20.], [0., 0., 1.], 40.).is_none());
    assert!(car.intercept(from, [0., 0., 1.], 10.).is_none(), "out of its reach");
    assert!(car.intercept(from, [0., 0., -1.], 40.).is_none(), "behind the ray");
}

#[test]
fn the_tank_is_larger_than_the_panther_all_round_and_its_gun_stands_clear_of_its_hull() {
    let (scout, tank) = (car(Frame::Panther), car(Frame::Meerkat));
    let top = |car: &Vehicle| car.frame.mount().joint[1] + car.frame.mount().house[1];
    for (ours, theirs) in tank.frame.size().into_iter().zip(scout.frame.size()) {
        assert!(ours > theirs, "{ours} against {theirs}");
    }
    assert!(top(&tank) > top(&scout));
    assert!(tank.intercept([0., top(&tank) - 0.1, -20.], [0., 0., 1.], 40.).is_some(), "its turret takes a round");
    assert!(tank.muzzle()[2] < -tank.frame.size()[2], "its muzzle is ahead of its nose");
}

#[test]
fn a_hot_gun_locks_and_works_again_once_it_cools() {
    let mut car = car(Frame::Panther);
    let mut rounds = 0;
    while !car.turret.locked {
        car.cycle(DT);
        rounds += u32::from(car.fire(0.));
        assert!(rounds < 60);
    }
    assert!((18..=24).contains(&rounds), "{rounds} rounds before it locked");
    assert!(!car.fire(0.));
    let mut ticks = 0;
    while car.turret.locked {
        car.cycle(DT);
        ticks += 1;
    }
    assert!((40..=120).contains(&ticks), "{ticks} ticks to cool");
    assert!(car.fire(0.));
}

#[test]
fn the_turret_turns_to_a_point_the_short_way_round() {
    let mut car = car(Frame::Panther);
    car.turret.yaw = 3.;
    let at = [-10., 1., 30.];
    for _ in 0..90 {
        car.aim(at, DT);
    }
    let (joint, way) = car.gun();
    let far = hypot(&[at[0] - joint[0], at[1] - joint[1], at[2] - joint[2]]);
    for i in 0..3 {
        assert!((joint[i] + way[i] * far - at[i]).abs() < 0.2, "axis {i}");
    }
}

#[test]
fn nobody_walks_through_a_vehicle_or_shoots_through_one() {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 7);
    run.profile.starter = Some(Gun::Crimson);
    run.start(Step::Repair);
    let car = run.vehicles[0];
    (run.player.x, run.player.z, run.player.yaw) = (car.x - 6., car.z, core::f64::consts::FRAC_PI_2);
    for _ in 0..240 {
        run.step_by(DT, &Held { z: 1., ..Held::default() });
        assert!(!car.covers(run.player.x, run.player.z, 0.), "inside at {}, {}", run.player.x, run.player.z);
    }
    assert!(car.gap(run.player.x, run.player.z) < 0.7, "stopped {} short", car.gap(run.player.x, run.player.z));
    let from = [car.x - 6., 1.2, car.z];
    let met = run.wall_hit(from, [1., 0., 0.], 12.).expect("the hull stops a round");
    assert!((4. ..6.).contains(&met), "met at {met}");
}
