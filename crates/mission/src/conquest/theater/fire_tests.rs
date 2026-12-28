//! What each weapon of a battle does to the Lattice and to the second line, whoever fires it.
use super::tests::starting;
use super::*;
use crate::conquest::tests::change;
use crate::rank::Rank;
use crate::tables::Kind;
use crate::vehicle::{Frame, Vehicle};

const AT: [f64; 2] = [0., 300.];

/// A battle with nobody of either army on foot, and one creature of the breach where the test wants it.
fn breached() -> Run {
    let mut run = starting(6);
    change(&mut run, |fight, run| {
        fight.friends.clear();
        run.host.clear();
        run.hatch(Kind::Husk, Rank::Minor, AT[0], AT[1], 0.);
        run.host[0].t = 1.;
        run.host[0].lift = run.soil(AT[0], AT[1]);
    });
    run
}

fn hull(run: &mut Run, frame: Frame, side: Side, [x, z]: [f64; 2]) -> Vehicle {
    run.n += 1;
    let mut hull = Vehicle::new(run.n, frame, None, [x, run.soil(x, z), z], 0.);
    (hull.hostile, hull.fielded) = (side == Side::Theirs, true);
    run.vehicles.push(hull);
    hull
}

#[test]
fn a_field_shell_hurts_the_lattice_whoever_fired_it_and_pays_only_a_commander() {
    for (side, seat) in [(Side::Ours, Some(0)), (Side::Ours, None), (Side::Theirs, None)] {
        let mut run = breached();
        let gun = hull(&mut run, Frame::Meerkat, side, [40., 300.]);
        let kills = run.kills;
        change(&mut run, |fight, run| {
            let y = run.soil(AT[0], AT[1]) + 1.;
            fight.lob(run, gun.id, [AT[0], y + 6., AT[1]], [AT[0], y, AT[1]], seat);
            run.t += 5.;
            fight.shells_land(run);
        });
        assert!(run.host[0].hp <= 0., "{side:?} {seat:?}");
        assert_eq!(run.kills - kills, u32::from(seat.is_some()));
    }
}

#[test]
fn a_field_vehicle_at_speed_runs_down_the_lattice_and_one_at_a_crawl_does_not() {
    for (side, speed) in [(Side::Ours, 9.), (Side::Theirs, 9.), (Side::Ours, 1.)] {
        let mut run = breached();
        let mut car = hull(&mut run, Frame::Panther, side, AT);
        car.motion.speed = speed;
        change(&mut run, |fight, run| fight.clear_way(run, &car, side));
        assert_eq!(run.host[0].hp <= 0., speed > 5., "{side:?} at {speed}");
    }
}
