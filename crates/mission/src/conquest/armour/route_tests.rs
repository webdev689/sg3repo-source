//! How a crew with nobody about finds its way over ground laid out to mislead it.

use super::*;
use crate::conquest::armour::relief::MotorPool;
use crate::events::Event;
use crate::land::ground::{self, Ground, Solid};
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
    let bytes = ground::bytes(&Ground {
        west: -180,
        north: -180,
        side: 181,
        height: &|_, _| 0.,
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
    let mut run = field(solids);
    let mut pool = MotorPool::with_roads(run.land.as_deref().expect("a land"), core::iter::once(to));
    let id = pool.deploy(&mut run, frame, Gun::Jovian, from, to, false).expect("room to set out from");
    let mut trip = Trip { took: None, turns: 0, bumps: 0, trail: Vec::new() };
    let mut way = 1.;
    while run.t < 100. && trip.took.is_none() {
        run.t += DT;
        pool.tick(&mut run, DT, to, to, false);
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
