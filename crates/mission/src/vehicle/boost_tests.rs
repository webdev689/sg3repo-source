//! What a Mastiff can clear and still come down on, on the same course as the other vehicles.
use super::{DT, Frame, Run, Solid, car, course, flat, state};
use crate::maths::max;
use crate::{Command, Held};

fn pilot(run: &mut Run, z: f64) {
    let walker = car(run, Frame::Mastiff, [0., z]);
    run.vehicles.push(walker);
    run.stage.play = true;
    (run.player.x, run.player.z, run.player.motion.height) = (-2., z, walker.y);
    for _ in 0..26 {
        run.t += DT;
        run.work_door(true, DT);
    }
    assert!(run.riding());
}

fn tick(run: &mut Run, controls: Held, count: usize) {
    for _ in 0..count {
        run.t += DT;
        run.rides(&controls, DT);
    }
}

/// At a full sprint when the feet leave the ground at the origin.
fn sprint(solids: &[Solid]) -> Run {
    let mut run = flat(solids);
    pilot(&mut run, 1.);
    run.vehicles[0].motion.speed = 10.;
    run.command(Command::Jump);
    tick(&mut run, Held { z: 1., sprint: true, ..Held::default() }, 7);
    let walker = &run.vehicles[0];
    assert!(state(walker).springs.vy > 11. && state(walker).springs.contact == 0.);
    run
}

#[test]
fn a_sprint_carries_it_over_cover_without_walking_or_braking_in_the_air() {
    let mut run = sprint(&[(0, [0., 0., -7.], [6., 3.3, 1.2], 0.)]);
    let off = run.vehicles[0];
    tick(&mut run, Held { brake: true, x: 1., ..Held::default() }, 70);
    let high = run.vehicles[0];
    assert!(high.z < -11. && high.x.abs() < 0.001 && high.y > 2.);
    assert_eq!(high.motion.travel, off.motion.travel);
    assert!(!high.braced() && (high.motion.speed - 10.).abs() < 0.01);
    tick(&mut run, Held { brake: true, ..Held::default() }, 100);
    let down = run.vehicles[0];
    assert!(down.z < -14. && down.y.abs() < 0.01 && down.braced(), "{down:?}");
    assert_eq!(state(&down).condition.sides, [0.; 4]);
}

#[test]
fn a_boost_clears_the_mission_line_but_respects_walls_roofs_and_the_terrain_limit() {
    let wall = (0, [0., 0., -7.], [14., 7., 1.2], 0.);
    let mut run = sprint(&[wall]);
    tick(&mut run, Held::default(), 180);
    let down = run.vehicles[0];
    assert!(down.z >= -5.26 && down.y.abs() < 0.01 && state(&down).condition.sides[0] > 0., "{down:?}");

    // Only the right shoulder sits under the ledge. A ray cast from the centre would miss it.
    let mut run = flat(&[(0, [1.6, 6.4, 0.], [1.2, 0.3, 6.], 0.)]);
    pilot(&mut run, 0.);
    run.command(Command::Jump);
    let mut high = 0_f64;
    for _ in 0..180 {
        tick(&mut run, Held::default(), 1);
        high = max(high, run.vehicles[0].y);
    }
    assert!((high - 1.4).abs() < 0.001 && run.vehicles[0].y.abs() < 0.01, "rose {high}");

    let mut run = flat(&[]);
    pilot(&mut run, -182.);
    run.vehicles[0].motion.speed = 10.;
    run.command(Command::Jump);
    tick(&mut run, Held { z: 1., sprint: true, ..Held::default() }, 140);
    let z = run.vehicles[0].z;
    assert!((-199.1..-197.).contains(&z), "stopped at {z}");
}

#[test]
fn a_boost_sets_down_on_a_raised_platform_and_a_long_drop_still_hurts() {
    let platform = (0, [0., 0., -14.], [10., 2., 14.], 0.);
    let mut run = sprint(&[platform]);
    tick(&mut run, Held { brake: true, ..Held::default() }, 180);
    let down = run.vehicles[0];
    assert!((down.y - 2.).abs() < 0.01 && down.braced(), "{down:?}");
    assert_eq!(state(&down).condition.sides, [0.; 4]);

    let mut run = course(&[], &|_, z| if z > -6. { 10. } else { 0. }, 2);
    pilot(&mut run, 1.);
    run.vehicles[0].motion.speed = 10.;
    run.command(Command::Jump);
    tick(&mut run, Held { z: 1., sprint: true, ..Held::default() }, 210);
    let down = run.vehicles[0];
    assert!(down.y.abs() < 0.02 && state(&down).condition.sides.iter().sum::<f64>() > 0.1, "{down:?}");
}

#[test]
fn a_fielded_mastiff_does_not_inherit_the_departing_pilots_jump() {
    let mut run = flat(&[]);
    pilot(&mut run, 0.);
    run.vehicles[0].fielded = true;
    run.command(Command::Jump);
    tick(&mut run, Held::default(), 3);
    assert!(state(&run.vehicles[0]).boost.pending());
    run.leave_gun();
    let id = run.vehicles[0].id;
    for _ in 0..12 {
        run.roams(id, super::BRAKE, false, DT);
    }
    let gear = state(&run.vehicles[0]);
    assert!(!gear.boost.pending() && gear.springs.vy <= 0.);
}

#[test]
fn a_charge_is_cancelled_if_the_feet_or_the_pilot_leave_during_the_crouch() {
    for dismount in [true, false] {
        let mut run = flat(&[]);
        pilot(&mut run, 0.);
        run.command(Command::Jump);
        tick(&mut run, Held::default(), 3);
        assert!(state(&run.vehicles[0]).boost.pending());
        if dismount {
            run.leave_gun();
            for _ in 0..12 {
                run.advance_motors(DT);
            }
        } else {
            run.vehicles[0].y = 3.;
            tick(&mut run, Held::default(), 12);
        }
        let roam = state(&run.vehicles[0]);
        assert!(!roam.boost.pending() && roam.springs.vy <= 0.);
    }
}

#[test]
fn a_soldier_under_a_high_hop_is_clear_of_the_hull_until_its_return() {
    let mut run = sprint(&[]);
    tick(&mut run, Held::default(), 42);
    let walker = run.vehicles[0];
    assert!(walker.y > 4.);
    run.leave_gun();
    (run.player.x, run.player.z, run.player.motion.height) = (walker.x, walker.z, 0.);
    assert_eq!(run.hull_at(walker.x, walker.z, 0.35, 0.), 0.);
    let push = |_, _| Some([3., walker.z]);
    run.push_squad(&walker, push);
    assert_eq!(run.player.x, walker.x);
    let landed = super::Vehicle { y: 0., ..walker };
    run.push_squad(&landed, push);
    assert_eq!(run.player.x, 3.);
}
