//! Use real order bytes, the mission flood, creature placement and the room's clock.
//! Fast-forward between surveys to check both sides of a long march in one test.
use super::super::travel::tests::{at, with};
use super::population::Control;
use super::*;
use crate::armory::Loadout;
use crate::json::{Value, parse};
use crate::land::field;
use crate::operation::Operation;
use crate::squad::{Commander, Manifest};
use crate::tables::Gun;
use crate::{Input, Options, Profile};

const BASE: Point = [0., 54.];
const WALL: crate::land::ground::Solid = (0, [0., 12., 102.], [105., 9., 2.], 0.);

fn march(seats: usize, cover: bool, level: i32) -> Run {
    let mut land = field::land(if cover { &[WALL] } else { &[] });
    let order = [
        crate::sortie::FORM,
        18,
        45,
        level,
        0,
        150000,
        0,
        0,
        120000,
        1,
        3,
        0,
        54000,
        3,
        -6000,
        48000,
        0,
        48000,
        6000,
        48000,
        1,
        2,
        -30000,
        169000,
        30000,
        169000,
        1,
        120000,
        38000,
        0,
    ];
    let data: Vec<_> = order.iter().flat_map(|n| n.to_le_bytes()).collect();
    let operation = Operation::read(&data, &mut land).expect("march orders");
    if seats == 1 {
        let mut run = Run::at_title(None, Options::default(), 7);
        run.deploy(land, operation);
        return run;
    }
    let commanders = (0..seats)
        .map(|_| {
            let mut profile = Profile::new_file();
            profile.starter = Some(Gun::Jovian);
            Commander { profile, options: Options::default(), kit: Loadout::new(Gun::Jovian, 0, 0) }
        })
        .collect();
    let manifest = Manifest {
        commanders,
        mates: Vec::new(),
        soldiers: Vec::new(),
        worlds: crate::worlds::Worlds::default(),
        cargo: None,
        minds: Default::default(),
    };
    Run::company(land, operation, &manifest, 7).expect("company")
}

#[test]
fn a_seeded_deployment_has_moving_patrols_before_any_commander_is_near_them() {
    for (level, expected) in [10, 14, 20, 24, 30].into_iter().enumerate() {
        let mut run = march(1, true, level as i32);
        assert!(run.host.is_empty());
        let before = run.fingerprint();
        let Some(map) = parse(&run.director_json()) else { panic!("snapshot") };
        let Some(Value::Array(groups)) = map.get("groups") else { panic!("groups") };
        assert_eq!(groups.len(), 2);
        assert_eq!(groups[0].get("order").and_then(Value::text), Some("migration"));
        assert_eq!(groups[1].get("order").and_then(Value::text), Some("ruins"));
        assert_eq!(run.fingerprint(), before);
        assert!(!run.state_json().contains("roadsHigh"));
        with(&mut run, |sortie, run| {
            let world = &sortie.director.world;
            assert_eq!(world.remaining[0], expected);
            assert_eq!(world.roads[1].kind, Kind::Husk);
            let road = &world.roads[0];
            let then = road.start + 1.;
            let (start, goal) = road.position(then);
            let (end, _) = road.position(then + 4.);
            assert!(apart(start, end) > 4.);
            assert!(apart(goal, BASE) > 60.);
            assert_eq!(world.regions[0].control, Control::Infested);
            assert_eq!(world.regions[0].reserve + world.remaining.iter().sum::<u32>(), 44 + level as u32 * 4);
            assert!(run.host.is_empty());
            sortie.director.world.remaining[0] -= 1;
        });
        assert_ne!(run.fingerprint(), before);
    }
}

#[test]
fn an_unseen_migration_admits_one_file_per_survey_and_never_counts_them_twice() {
    for seats in [1, 2, 3, 4] {
        let mut run = march(seats, true, 4);
        with(&mut run, |sortie, run| {
            let before = sortie.available(BASE);
            sortie.t = sortie.director.world.roads[0].start + 2.;
            sortie.field_tick(run);
            assert_eq!(sortie.director.routes.len(), 1);
            assert_eq!(sortie.director.routes[0].order, "migration");
            assert_eq!(sortie.director.world.remaining[0] + run.host.len() as u32, 30);
            assert!(run.host.len() <= 6 + seats.min(3) * 3);
            assert_eq!(sortie.available(BASE), before, "already assigned at deployment");
            assert!(
                run.host.iter().all(|foe| foe.kind == Kind::Skitter && hidden_from_team(run, [foe.x, foe.z], foe.kind))
            );
            assert!(sortie.room(run) >= sortie.rules().pack);
            let first = run.host.len();
            sortie.field_tick(run);
            assert_eq!(run.host.len(), first);
            for _ in 0..6 {
                sortie.t += 1.05;
                sortie.field_tick(run);
                assert!(sortie.director.routes.len() <= MAX_LIVE);
                assert!(sortie.room(run) >= sortie.rules().pack);
            }
            assert_eq!(sortie.director.world.remaining[0] + run.host.len() as u32, 30);
            assert!(run.host.len() > first);
            let left = sortie.director.world.remaining[0];
            run.host.clear();
            sortie.tend_bands(run);
            sortie.t += 1.1;
            sortie.field_tick(run);
            assert_eq!(sortie.director.world.remaining[0], left);
            assert!(run.host.is_empty());
        });
    }
}

#[test]
fn the_nearest_seat_cannot_be_overridden_and_refusals_never_spend_the_column() {
    for cover in [false, true] {
        let mut run = march(2, cover, 4);
        if cover {
            at(&mut run, 1, [0., 78.]);
        }
        with(&mut run, |sortie, run| {
            let population = sortie.director.world.remaining.clone();
            let start = sortie.director.world.roads[0].start;
            sortie.t = start + 2.;
            let party = [Some([0., 150.]), Some([0., if cover { 78. } else { 150. }]), None, None];
            let _ = sortie.meet_column(run, &party, 24);
            assert!(run.host.is_empty());
            assert_eq!(sortie.director.world.remaining, population);
            assert!(sortie.director.routes.is_empty());
        });
    }
}

#[test]
fn actual_nest_deaths_reduce_uncommitted_numbers_and_cancel_a_march_before_departure() {
    let mut run = march(1, true, 4);
    at(&mut run, 0, [0., 66.]);
    run.tick(&Input::default());
    assert_eq!(run.host.iter().filter(|foe| foe.kind == Kind::Nest).count(), 3);
    let mut prior = 0;
    with(&mut run, |sortie, _| prior = sortie.available(BASE));
    run.host.iter_mut().find(|foe| foe.kind == Kind::Nest).expect("first").hp = 0.;
    run.tick(&Input::default());
    with(&mut run, |sortie, _| {
        assert_eq!(sortie.available(BASE), prior * 2 / 3);
        assert_eq!(sortie.director.world.remaining[0], 20);
    });
    for foe in run.host.iter_mut().filter(|foe| foe.kind == Kind::Nest) {
        foe.hp = 0.;
    }
    run.tick(&Input::default());
    with(&mut run, |sortie, run| {
        let world = &sortie.director.world;
        assert_eq!(world.regions[0].control, Control::Cleared);
        assert_eq!(world.remaining[0], 0);
        assert!(world.remaining[1] > 0, "the departed patrol still exists");
        assert_eq!(sortie.available(BASE), 0);
        assert!(sortie.dispatch(run, [0., 150.], 10).is_none());
        assert!(sortie.tempo(BASE) < 1.);
    });
}

#[test]
fn intelligence_changes_local_readiness_temporarily_without_summoning_actors() {
    let mut run = march(1, true, 1);
    with(&mut run, |sortie, run| {
        let before = sortie.tempo(BASE);
        let reserve = sortie.available(BASE);
        let seen = [BASE[0], 12., BASE[1]];
        sortie.t = 8.;
        let id = sortie.form(Band { count: 1, ..Band::new(BASE) });
        sortie.bands[id].hear(sortie.t, seen);
        sortie.survey_land(run);
        assert_eq!(sortie.director.world.regions[0].control, Control::Alerted);
        assert!(sortie.tempo(BASE) > before);
        assert!(run.host.is_empty());
        assert_eq!(sortie.available(BASE), reserve);
        sortie.t += 60.;
        sortie.survey_land(run);
        assert_ne!(sortie.director.world.regions[0].control, Control::Alerted);
        assert!(run.host.is_empty());
    });
}
