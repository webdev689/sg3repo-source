//! How a crew with nobody about finds its way over ground laid out to mislead it.

use super::*;
use crate::conquest::armour::relief::MotorPool;
use crate::events::Event;
use crate::land::ground::{self, Ground, Solid};
use crate::maths::clamp;
use crate::tables::Gun;
use crate::tick::DT;
use crate::{Options, Profile};

const HULLS: [Frame; 2] = [Frame::Panther, Frame::Meerkat];

/// A wall from one point to another along one axis, three metres high.
fn wall([x, z]: [f64; 2], [tx, tz]: [f64; 2]) -> Solid {
    let [wide, deep] = [(tx - x).abs() + 1., (tz - z).abs() + 1.];
    (0, [(x + tx) * 0.5, -1., (z + tz) * 0.5], [wide, 4., deep], 0.)
}

/// A level field 360 m across, with a sample every two metres as a mission has.
fn field(solids: &[Solid]) -> Run {
    field_over(&|_, _| 0., solids)
}

/// The same over ground this high.
fn field_over(height: &dyn Fn(f64, f64) -> f64, solids: &[Solid]) -> Run {
    let bytes = ground::bytes(&Ground {
        west: -180,
        north: -180,
        side: 181,
        height: &|x, z| height(x * 2. + 180., z * 2. + 180.),
        flags: &|_, _| 2,
        sides: &[(0., 175.), (90., 175.), (180., 175.), (270., 175.)],
        solids,
    });
    let mut land = Land::read(&bytes).expect("a field");
    land.step = 2.;
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 1847);
    land.lead(150., 150., 2.);
    run.stand_on(land);
    run.stage.play = true;
    (run.player.x, run.player.z) = (-5000., -5000.);
    run
}

struct Trip {
    /// When it got there, how often it changed between forward and reverse, what it ran into, and all it went by.
    took: Option<f64>,
    turns: u32,
    bumps: u32,
    trail: Vec<[f64; 2]>,
}

fn drive(frame: Frame, solids: &[Solid], from: [f64; 2], to: [f64; 2]) -> Trip {
    trip_from(frame, solids, from, to, None)
}

fn trip_from(frame: Frame, solids: &[Solid], from: [f64; 2], to: [f64; 2], heading: Option<f64>) -> Trip {
    trip_over(field(solids), frame, from, to, heading)
}

fn trip_over(mut run: Run, frame: Frame, from: [f64; 2], to: [f64; 2], heading: Option<f64>) -> Trip {
    let mut pool = MotorPool::with_roads(run.land.as_deref().expect("a land"), core::iter::once(to));
    let id = pool.deploy(&mut run, frame, Gun::Jovian, [from, to], |_| true, false).expect("room to set out from");
    if let Some(yaw) = heading {
        let car = run.car(id).unwrap();
        (car.x, car.z, car.yaw, car.turret.yaw) = (from[0], from[1], yaw, yaw);
    }
    pool.test_order(id, to);
    let mut trip = Trip { took: None, turns: 0, bumps: 0, trail: Vec::new() };
    let mut way = 1.;
    while run.t < 100. && trip.took.is_none() {
        run.t += DT;
        pool.tick(&mut run, DT, false);
        trip.bumps +=
            run.drain().iter().filter(|event| matches!(event, Event::Ordnance { what: "bump", .. })).count() as u32;
        let car = run.vehicle(id).expect("the crew's");
        if car.motion.speed * way < -0.4 {
            (trip.turns, way) = (trip.turns + 1, -way);
        }
        trip.trail.push([car.x, car.z]);
        trip.took = (apart([car.x, car.z], to) < standoff(frame) + 1.).then_some(run.t);
    }
    trip
}

/// A gate for feet in the middle of a long wall, and one a hull fits far down it.
#[test]
fn a_crew_goes_round_to_where_its_hull_fits_not_where_feet_do() {
    let solids = [wall([-150., 0.], [-1.5, 0.]), wall([1.5, 0.], [70., 0.]), wall([86., 0.], [150., 0.])];
    for frame in HULLS {
        let trip = drive(frame, &solids, [0., 60.], [0., -60.]);
        assert!(trip.took.is_some(), "{} got no further than {:?}", frame.name(), trip.trail.last());
    }
}

/// A court forty metres deep, open only toward the crew, between it and the goal.
#[test]
fn a_crew_keeps_out_of_a_dead_end_on_the_straight_line() {
    let solids = [wall([-14., 0.], [14., 0.]), wall([-14., 0.], [-14., 40.]), wall([14., 0.], [14., 40.])];
    for (frame, x) in HULLS.into_iter().flat_map(|frame| [-6., -3., 0., 3., 6.].map(|x| (frame, x))) {
        let trip = drive(frame, &solids, [x, 70.], [0., -60.]);
        let within = trip.trail.iter().filter(|[x, z]| x.abs() < 14. && *z > 0.);
        let deepest = within.map(|at| at[1]).fold(70., min);
        assert!(trip.took.is_some_and(|took| took < 40.), "{} from {x} took {:?}", frame.name(), trip.took);
        assert!(deepest > 34., "{} from {x} went in as far as {deepest}", frame.name());
    }
}

/// A lane only a little wider than the hull, come at from the side: aimed at its mouth too close to turn, or too fast
/// to have turned by then, a crew jams.
#[test]
fn a_crew_turns_into_a_narrow_lane_from_beside_it() {
    for frame in HULLS {
        let half = frame.size()[0] + TRACKS + 0.75;
        for off in [0., 0.5, 1., 1.5, 2., 2.5, 3.25, 3.625] {
            let solids = [
                wall([-150., 0.], [-half - 0.5, 0.]),
                wall([half + 0.5, 0.], [150., 0.]),
                wall([-half - 0.5, -30.], [-half - 0.5, 0.]),
                wall([half + 0.5, -30.], [half + 0.5, 0.]),
            ];
            let trip = drive(frame, &solids, [24. + off, 40. + off], [0., -70.]);
            assert!(trip.took.is_some(), "{} from {off} got no further than {:?}", frame.name(), trip.trail.last());
            assert!(trip.turns == 0, "{} from {off} went to and fro {} times", frame.name(), trip.turns);
        }
    }
}

/// A street with two corners in it: the Panther has no room to turn round in it.
#[test]
fn a_crew_takes_a_corner_without_going_to_and_fro() {
    let solids = [
        wall([-10., 50.], [-10., -10.]),
        wall([-10., -10.], [40., -10.]),
        wall([0., 50.], [0., 0.]),
        wall([0., 0.], [50., 0.]),
        wall([50., 0.], [50., -60.]),
        wall([40., -10.], [40., -60.]),
    ];
    for frame in HULLS {
        let trip = drive(frame, &solids, [-5., 60.], [45., -90.]);
        assert!(trip.took.is_some_and(|took| took < 60.), "{} took {:?}", frame.name(), trip.took);
        assert!(trip.turns <= 4 && trip.bumps <= 3, "{}: {} turns, {} bumps", frame.name(), trip.turns, trip.bumps);
    }
}

#[test]
fn the_panther_drives_both_bends_from_offset_starts() {
    for width in [8., 9., 10.] {
        let solids = [
            wall([-width, 170.], [-width, -width]),
            wall([-width, -width], [40., -width]),
            wall([0., 170.], [0., 0.]),
            wall([0., 0.], [40. + width, 0.]),
            wall([40. + width, 0.], [40. + width, -60.]),
            wall([40., -width], [40., -60.]),
        ];
        for off in [-0.5, 0., 0.5] {
            let trip = trip_from(Frame::Panther, &solids, [-width / 2. + off, 62.], [40. + width / 2., -90.], Some(0.));
            assert!(trip.took.is_some_and(|t| t < 55.), "width {width} offset {off}: {:?}", trip.trail.last());
            assert!(trip.trail.iter().any(|[x, z]| (15.0..25.).contains(x) && (-width..0.).contains(z)));
            assert!(trip.turns <= 2 && trip.bumps == 0, "{width} {off}: {} shifts, {} bumps", trip.turns, trip.bumps);
        }
    }
}

#[test]
fn a_panther_backs_out_of_a_blind_alley_without_shunting() {
    let solids = [wall([-3., 0.], [-3., 35.]), wall([3., 0.], [3., 35.]), wall([-3., 0.], [3., 0.])];
    let goal = [0., 90.];
    let mut run = field(&solids);
    let mut pool = MotorPool::with_roads(run.land.as_deref().unwrap(), core::iter::once(goal));
    let id = pool.deploy(&mut run, Frame::Panther, Gun::Jovian, [[0., 9.], goal], |_| true, false).unwrap();
    // A driver hands the crew a hull facing the dead end.
    let car = run.car(id).unwrap();
    (car.x, car.z, car.yaw) = (0., 9., 0.);
    pool.test_order(id, goal);
    let mut reversed = false;
    for _ in 0..60 * 27 {
        run.t += DT;
        pool.tick(&mut run, DT, false);
        let car = run.vehicle(id).unwrap();
        if car.z < 35. {
            assert!(car.motion.speed < 0.4 && car.z >= 8.9);
            reversed |= car.motion.speed < -1.;
        }
        if car.z >= 75. {
            break;
        }
    }
    assert!(reversed && run.vehicle(id).unwrap().z >= 75.);
}

#[test]
fn a_new_wreck_closes_the_lane_then_the_driver_resumes() {
    let solids = [wall([-3., 40.], [-3., -60.]), wall([3., 40.], [3., -60.])];
    let goal = [0., -90.];
    let mut run = field(&solids);
    let mut pool = MotorPool::with_roads(run.land.as_deref().unwrap(), core::iter::once(goal));
    let id = pool.deploy(&mut run, Frame::Panther, Gun::Jovian, [[0., 32.], goal], |_| true, false).unwrap();
    pool.test_order(id, goal);
    let mut stopped = false;
    for tick in 0..60 * 30 {
        run.t += DT;
        if tick == 180 {
            let mut wreck = Vehicle::new(900, Frame::Meerkat, None, [0., 0., -2.], 0.);
            wreck.hp = 0.;
            wreck.wrecked = Some(run.t);
            run.vehicles.push(wreck);
        }
        if tick == 420 {
            run.vehicles.retain(|car| car.id != 900);
        }
        pool.tick(&mut run, DT, false);
        let car = run.vehicle(id).unwrap();
        if (180..420).contains(&tick) {
            assert!(car.z > 3.67, "hit wreck at {}", car.z);
            stopped |= car.motion.speed.abs() < 0.1;
        }
        if car.z < -75. {
            break;
        }
    }
    assert!(stopped && run.vehicle(id).unwrap().z < -75.);
}

#[test]
fn turning_sweeps_the_front_corner_and_reverse_retraces_the_arc() {
    use crate::vehicle::drive::turn_radius;
    use crate::vehicle::leaves::{Lane, Pose};

    let radius = turn_radius(5.);
    assert!(radius > turn_radius(0.) && radius < turn_radius(11.8));
    let start = Pose::default();
    let bent = start.along(3., 1. / radius);
    let back = bent.along(-3., 1. / radius);
    assert!(apart(start.at, back.at) < 1e-9 && back.yaw.abs() < 1e-9);
    let run = field(&[wall([3.4, -4.5], [3.4, -4.5])]);
    let land = run.land.as_deref().unwrap();
    let lane = Lane { run: &run, land, frame: Frame::Panther, ignore: None, bypass: false, closure: None };
    assert!(lane.clear(start.along(3., 0.), 0.2));
    assert!(land.fits(bent.at, Frame::Panther.size()[0], |x, z| run.soil(x, z)).is_some());
    assert!(!lane.clear(bent, 0.2));
}

#[test]
fn a_relief_drop_prefers_the_connected_side_of_a_wall() {
    // Both pads must pass the infantry access check. A two-metre gate admits
    // soldiers but keeps the Panther on its own side of the wall.
    let mut run = field(&[wall([-180., 0.], [-1.5, 0.]), wall([1.5, 0.], [180., 0.])]);
    let goal = [0., -90.];
    let origin = [0., 9.];
    let land = run.land.as_deref().unwrap();
    assert!(land.reaches(0., 9.) && land.reaches(0., -9.));
    let mut pool = MotorPool::with_roads(land, core::iter::once(goal));
    let id = pool.deploy(&mut run, Frame::Panther, Gun::Jovian, [origin, goal], |_| true, false).unwrap();
    assert!(run.vehicle(id).unwrap().z < 0.);
}

/// A hull stopped against a wall has less room than its crew plans for. It has to leave all the same.
#[test]
fn a_crew_sets_off_from_hard_beside_a_wall() {
    for frame in [Frame::Panther, Frame::Meerkat, Frame::Mastiff] {
        for gap in [0.05, 0.2] {
            let side = frame.size()[0] + 0.5 + gap;
            let trip = trip_from(frame, &[wall([side, -20.], [side, 60.])], [0., 20.], [0., -90.], Some(0.));
            assert!(trip.took.is_some_and(|took| took < 40.), "{} {gap} m off: {:?}", frame.name(), trip.trail.last());
        }
    }
}

/// Set down with the road behind it, a Panther turns round. It does not back all the way there.
#[test]
fn a_panther_turns_round_for_a_long_way() {
    let trip = trip_from(Frame::Panther, &[], [0., 60.], [0., -110.], Some(core::f64::consts::PI));
    assert!(trip.took.is_some_and(|took| took < 26.), "took {:?} and {} shifts", trip.took, trip.turns);
}

/// A bay with hardly more room than the hull is long: every way out begins with a shunt shorter than a leg of a plan.
#[test]
fn a_panther_shunts_out_of_a_short_bay() {
    let solids = [wall([-2.4, -3.5], [0., -3.5]), wall([-2.4, 5.1], [0., 5.1]), wall([-2.4, -3.5], [-2.4, 5.1])];
    let trip = trip_from(Frame::Panther, &solids, [0., 0.], [90., 0.], Some(0.));
    assert!(trip.took.is_some_and(|took| took < 60.), "{} shifts, at {:?}", trip.turns, trip.trail.last());
}

/// Slid off the edge of a bank that no hull fits on, a crew goes back up to where one does.
#[test]
fn a_crew_gets_off_a_bank_that_no_hull_fits_on() {
    let bank = |x: f64, _: f64| -clamp(x - 20., 0., 14.) * 0.95;
    for frame in HULLS {
        let run = field_over(&bank, &[]);
        assert!(run.land.as_deref().unwrap().fits([23., 0.], frame.size()[0], |x, z| run.soil(x, z)).is_none());
        let trip = trip_over(run, frame, [23., 0.], [-90., 0.], Some(0.));
        assert!(trip.took.is_some_and(|took| took < 50.), "{} is at {:?}", frame.name(), trip.trail.last());
    }
}
