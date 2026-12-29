//! The same free-driving step the room uses for a player's vehicle and for field armour.
use super::{AHEAD, BRAKE, Controls, DT, Frame, NONE, car, drive, flat, state};

#[test]
fn a_pedal_bites_on_the_first_step_then_loads_the_springs() {
    let mut run = flat(&[]);
    for frame in [Frame::Panther, Frame::Meerkat] {
        let mut hull = car(&run, frame, [0., 90.]);
        drive(&mut run, &mut hull, DT / 2., AHEAD, false);
        assert!(hull.motion.speed > 0. && hull.z < 90.);
        drive(&mut run, &mut hull, 0.45, AHEAD, false);
        let gear = state(&hull).springs;
        assert!(hull.motion.pitch > 0.022 && gear.loads[0] < gear.loads[2], "{frame:?}: {hull:?}");
        assert!(gear.contact > 0.9);

        hull.motion.speed = 10.;
        let mut coast = hull;
        drive(&mut run, &mut coast, 0.5, NONE, false);
        assert!(coast.motion.speed > 8.9 && coast.motion.speed < 10.);
        drive(&mut run, &mut hull, DT / 2., BRAKE, false);
        let bite = 10. - hull.motion.speed;
        assert!(bite > 0.08);
        drive(&mut run, &mut hull, 0.12, BRAKE, false);
        let then = hull.motion.speed;
        drive(&mut run, &mut hull, DT / 2., BRAKE, false);
        assert!(then - hull.motion.speed > bite * 1.15, "{frame:?}: {bite}");
        drive(&mut run, &mut hull, 0.2, BRAKE, false);
        let gear = state(&hull).springs;
        assert!(hull.motion.pitch < -0.03 && gear.loads[0] > gear.loads[2], "{frame:?}: {hull:?}");
        assert_eq!(gear.contact, 1., "braking lifted the back of {frame:?}");
        drive(&mut run, &mut hull, 2., BRAKE, false);
        assert!(hull.motion.speed == 0. && hull.motion.pitch.abs() < 0.001);
    }
}

#[test]
fn steering_answers_immediately_and_the_outside_tyres_carry_the_load() {
    let mut run = flat(&[]);
    for side in [-1., 1.] {
        let mut car = car(&run, Frame::Panther, [0., 0.]);
        car.motion.speed = 11.;
        let turn = Controls { steer: side, ..NONE };
        drive(&mut run, &mut car, DT, turn, false);
        assert!(car.motion.yaw_rate * side > 0.);
        drive(&mut run, &mut car, 0.6, turn, false);
        let [left, right] = car.motion.travel;
        assert!((left - right - 2.24 * car.yaw).abs() < 1e-8);
        assert!(car.motion.roll * side > 0.045, "roll {}", car.motion.roll);
        let loads = state(&car).springs.loads;
        assert!((loads[0] - loads[1]) * side > 0.2);
        drive(&mut run, &mut car, 0.35, Controls { steer: -side, ..NONE }, false);
        assert!(car.motion.yaw_rate * side < 0.);
    }
}

#[test]
fn rear_contact_alone_cannot_steer_a_panther() {
    let mut run = flat(&[]);
    for hand in [false, true] {
        for side in [-1., 1.] {
            let mut hull = car(&run, Frame::Panther, [0., 0.]);
            hull.motion.speed = 11.;
            let axle = &mut hull.roam.as_mut().expect("a driven car").springs;
            axle.loads[..2].fill(0.);
            axle.contact = 0.5;
            let turn = Controls { steer: side, ..NONE };
            let mut spinning = hull;
            spinning.motion.yaw_rate = -side * 0.6;
            drive(&mut run, &mut spinning, DT / 2., turn, hand);
            assert!(spinning.motion.yaw_rate * side < -0.59);
            drive(&mut run, &mut hull, DT / 2., turn, hand);
            assert!(hull.motion.steer * side > 0.);
            assert_eq!(hull.motion.yaw_rate, 0.);
            // The first step touched down on the flat course. Respond on the very next one.
            drive(&mut run, &mut hull, DT / 2., turn, hand);
            assert!(hull.motion.yaw_rate * side > 0.);
        }
    }
}

#[test]
fn both_tread_probes_follow_the_panthers_turning_circle_at_full_lock() {
    let run = flat(&[]);
    let mut hull = car(&run, Frame::Panther, [0., 0.]);
    for speed in [-8., 0., 8., 24.] {
        hull.motion.speed = speed;
        for side in [-1., 1.] {
            hull.motion.steer = side;
            let centre = 3.4 / libm::tan(side * 0.48 / (1. + 0.00272 * speed * speed));
            for across in [-1.12, 1.12] {
                let radius = across + 3.4 / libm::tan(hull.front_lock(across));
                assert!((centre - radius).abs() < 1e-8, "{radius} instead of {centre}");
            }
        }
    }
}

#[test]
fn a_pivot_moves_both_belts_then_checks_the_swing_on_release() {
    let mut run = flat(&[]);
    let mut tank = car(&run, Frame::Meerkat, [0., 0.]);
    let turn = Controls { steer: 1., ..NONE };
    drive(&mut run, &mut tank, DT, turn, false);
    let [left, right] = tank.motion.travel;
    assert!(tank.motion.yaw_rate > 0. && left > 0. && right < 0.);
    drive(&mut run, &mut tank, 0.6, turn, false);
    let rate = tank.motion.yaw_rate;
    drive(&mut run, &mut tank, DT, NONE, false);
    assert!(tank.motion.yaw_rate > 0. && tank.motion.steer < 1.);
    drive(&mut run, &mut tank, 0.45, NONE, false);
    assert!(rate > 0.8 && tank.motion.yaw_rate.abs() < 0.03, "{rate} to {}", tank.motion.yaw_rate);
}

#[test]
fn a_full_stop_keeps_both_axles_down_and_the_old_stopping_distance_within_three_percent() {
    let mut run = flat(&[]);
    for (frame, speed, metres) in [(Frame::Panther, 18., 6.894), (Frame::Meerkat, 9., 2.025)] {
        let mut hull = car(&run, frame, [0., 0.]);
        hull.motion.speed = speed;
        for _ in 0..60 {
            let before = hull.motion.speed;
            drive(&mut run, &mut hull, DT, BRAKE, false);
            assert!(hull.motion.speed < before);
            assert_eq!(state(&hull).springs.contact, 1., "{frame:?} lost contact at {before} m/s");
            if hull.motion.speed == 0. {
                break;
            }
        }
        assert_eq!(hull.motion.speed, 0.);
        assert!((-hull.z / metres - 1.).abs() < 0.03, "{frame:?} stopped in {} m", -hull.z);
    }
}
