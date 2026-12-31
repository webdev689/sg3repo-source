use super::super::travel::tests::{at, field_run, with};
use super::*;
use crate::Input;
use crate::events::Event;
use crate::land::ground::Solid;
use crate::vehicle::{Frame, Vehicle};

const SCREEN: Solid = (0, [0., 12., 95.], [80., 9., 2.], 0.);
const START: Point = [0., 45.];
const NEXT: Point = [20., 45.];

#[test]
fn a_whole_file_hides_from_every_commander_including_the_fourth_while_downed() {
    let mut run = field_run(&[SCREEN], 4);
    let group = |run: &Run| formation(run, START, NEXT, 6, Kind::Husk);
    let spots = group(&run);
    assert_eq!(spots.len(), 6);
    assert_eq!(spots, group(&run));
    for (n, &point) in spots.iter().enumerate() {
        assert!(hidden_from_team(&run, point, Kind::Husk));
        assert!(spots[..n].iter().all(|&other| apart(point, other) >= GAP));
    }
    at(&mut run, 3, [95., 45.]);
    assert!(group(&run).is_empty(), "the split commander can see the file");
    run.as_commander(3, |run| run.player.hp = 0.);
    assert!(group(&run).is_empty(), "the fallen can still see");
    at(&mut run, 3, [0., 150.]);
    assert_eq!(spots, group(&run));
    at(&mut run, 0, [-95., 45.]);
    assert!(group(&run).is_empty(), "the local commander's view counts too");
}

#[test]
fn every_spot_checks_the_local_route_collision_and_room_before_materialising() {
    let fence = (0, [9., 12., 45.], [2., 6., 27.], 0.);
    let run = field_run(&[SCREEN, fence], 1);
    let land = run.land.as_ref().expect("land");
    assert!(hidden(&run, land, START, Kind::Skitter) && land.reaches(NEXT[0], NEXT[1]));
    assert!(formation(&run, START, NEXT, 5, Kind::Skitter).is_empty(), "no short route through the fence");
    let mut run = field_run(&[SCREEN], 1);
    assert!(formation(&run, START, NEXT, 0, Kind::Husk).is_empty());
    assert!(formation(&run, START, START, 3, Kind::Husk).is_empty());
    assert!(formation(&run, START, [300., 45.], 3, Kind::Husk).is_empty());
    run.hatch(Kind::Skitter, crate::rank::Rank::Minor, 0., 45., 0.);
    let spots = formation(&run, START, NEXT, 4, Kind::Skitter);
    assert_eq!(spots.len(), 4);
    assert!(spots.into_iter().all(|at| apart(at, START) >= GAP));
    let mut car = Vehicle::new(3, Frame::Panther, None, [0., 12., 45.], 0.);
    car.wrecked = Some(0.);
    run.vehicles.push(car);
    for [x, z] in formation(&run, START, NEXT, 6, Kind::Husk) {
        assert!(run.vehicles[0].gap(x, z) >= 3.);
    }
}

#[test]
fn open_ground_refuses_roamers_but_warns_once_and_staggers_an_objective_raid() {
    let mut run = field_run(&[], 1);
    assert!(formation(&run, START, NEXT, 4, Kind::Skitter).is_empty());
    let _ = run.drain();
    with(&mut run, |sortie, run| {
        sortie.muster(run, START, 7, Band::called(START, sortie.t));
    });
    assert_eq!(run.host.len(), 7);
    let alarms = run.drain().into_iter().filter(|event| matches!(event, Event::Fx { name: "alarm", at: Some(_), .. }));
    assert_eq!(alarms.count(), 1);
    assert!(run.host.iter().all(|foe| foe.t < 0. && foe.appearance == 0.));
    assert!(run.host.windows(2).all(|pair| pair[0].t > pair[1].t));
    for _ in 0..180 {
        run.tick(&Input::default());
        if run.host[0].appearance > 0. {
            assert!(run.host[0].appearance < 1., "the first frame climbs out of the soil");
            assert!(run.host[6].t < 0.);
            return;
        }
    }
    panic!("the raid never surfaced");
}

#[test]
fn an_objective_cannot_force_emergence_on_top_of_a_split_squadmate() {
    let mut run = field_run(&[], 2);
    at(&mut run, 1, START);
    with(&mut run, |sortie, run| {
        sortie.muster(run, START, 7, Band::called(START, sortie.t));
        assert!(run.host.is_empty());
        assert_eq!(sortie.room(run), sortie.rules().most as u32);
    });
}

#[test]
fn a_roof_cannot_consume_the_wave_when_the_other_approach_is_open() {
    let roof = [(0, [51., 16., 80.], [100., 1., 100.], 0.), (0, [51., 16., 160.], [100., 1., 60.], 0.)];
    let base = field_run(&roof, 1);
    for seed in 0..12 {
        let mut run = base.clone();
        with(&mut run, |sortie, run| {
            sortie.random.state = seed;
            sortie.raids.push(0.);
            sortie.send(run);
            assert!(!run.host.is_empty(), "lost raid with seed {seed}");
            let land = run.land.as_deref().expect("ground");
            assert!(run.host.iter().all(|foe| outside(land, [foe.x, foe.z])));
        });
    }
}
