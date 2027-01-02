use super::*;
use crate::armory::Loadout;
use crate::land::field;
use crate::land::ground::Solid;
use crate::operation::Operation;
use crate::sortie::bands::placement::SAFE;
use crate::sortie::{Camp, Size, State};
use crate::squad::{Commander, Kits, Manifest};
use crate::tables::Gun;
use crate::tables::Kind;
use crate::worlds::Worlds;
use crate::{Held, Input, Options, Profile};

const COVER: [Solid; 2] = [(0, [12., 12., 95.], [8., 7., 106.], 0.), (0, [-12., 12., 95.], [8., 7., 106.], 0.)];
const NORTH: Leg = Leg { at: [0., 76.], ahead: [0., -1.] };

#[test]
fn the_outdoor_rear_pair_never_consumes_an_expedition_relay_reserve() {
    let levels = crate::sortie::level::LEVELS;
    assert_eq!(levels.map(|level| level.patrol()), [4, 6, 7, 8, 8]);
    assert_eq!(levels.map(|level| level.crossing()), [4, 8, 9, 10, 10]);
}

pub(in crate::sortie::bands) fn field_run(cover: &[Solid], people: usize) -> Run {
    let mut land = field::land(cover);
    let operation = Operation::read(&field::orders(1), &mut land).expect("field orders");
    if people == 1 {
        let mut run = Run::at_title(None, Options::default(), 7);
        run.deploy(land, operation);
        return run;
    }
    let commanders = ["Kestrel", "Marlow", "Hale", "Vaughn"]
        .into_iter()
        .take(people)
        .map(|alias| {
            let mut profile = Profile::new_file();
            profile.starter = Some(Gun::Jovian);
            profile.alias = alias.into();
            let kit = Loadout::new(Gun::Jovian, 0, 0);
            Commander { profile, options: Options::default(), kit }
        })
        .collect();
    let manifest = Manifest {
        commanders,
        mates: Vec::new(),
        soldiers: Vec::new(),
        worlds: Worlds::default(),
        cargo: None,
        minds: Default::default(),
    };
    Run::company(land, operation, &manifest, 7).expect("company")
}

pub(in crate::sortie::bands) fn with(run: &mut Run, act: impl FnOnce(&mut Sortie, &mut Run)) {
    run.with_operation(|operation, run| {
        let Operation::Sortie(sortie) = operation else { panic!("open mission") };
        act(sortie, run);
    });
}

pub(in crate::sortie::bands) fn at(run: &mut Run, seat: usize, [x, z]: Point) {
    run.as_commander(seat, |run| {
        [run.player.x, run.player.z] = [x, z];
    });
}

#[test]
fn an_open_plain_does_not_get_visible_spawns_and_team_sight_and_distance_are_checked_per_member() {
    let mut run = field_run(&[], 1);
    at(&mut run, 0, NORTH.at);
    with(&mut run, |sortie, run| assert!(!sortie.cross(run, 0, NORTH, 3.95)));
    assert!(run.host.is_empty());
    let mut run = field_run(&COVER, 2);
    at(&mut run, 0, NORTH.at);
    let spot = [27., 27.];
    let safe = |run: &Run| hidden(run, run.land.as_ref().expect("ground"), spot, Kind::Husk);
    at(&mut run, 1, [0., 78.]);
    assert!(safe(&run));
    at(&mut run, 1, [111., 27.]);
    assert!(!safe(&run), "a distant second commander sees the spawn");
    at(&mut run, 1, [0., 57.]);
    assert!(!safe(&run), "cover cannot override the exclusion zone");
}

#[test]
fn movement_generates_optional_groups_and_backtracking_and_splitting_cannot_recharge_a_used_leg() {
    let base = field_run(&COVER, 1);
    let mut seen = 0;
    for seed in 0..30 {
        let mut run = base.clone();
        with(&mut run, |sortie, run| {
            *sortie.travel = Travel::new(seed);
            for i in 0..=16 {
                run.player.z = 150. - f64::from(i) * 12.;
                sortie.t += 3.;
                sortie.travel_tick(run);
                if run.host.is_empty() {
                    continue;
                }
                assert!(run.host.iter().all(|foe| {
                    let ground = run.land.as_ref().expect("field");
                    run.near(foe.x, foe.z) > SAFE
                        && !ground.sees(
                            &run.damage,
                            [run.player.x, run.player.y, run.player.z],
                            [foe.x, ground.height(foe.x, foe.z) + foe.size(), foe.z],
                        )
                }));
                assert!((3..=8).contains(&run.host.len()));
                seen += 1;
                break;
            }
        });
    }
    assert!((19..30).contains(&seen), "crossed on {seen} out of 30 seeds");

    let mut travel = Travel::new(9);
    for i in 0..=20 {
        travel.step(0, [0., f64::from(i) * 12.], f64::from(i));
    }
    let before = travel.walkers[0].metres;
    let second = travel.walkers[1].metres;
    for i in 0..=20 {
        let reverse = [0., f64::from(20 - i) * 12.];
        travel.step(0, reverse, 21. + f64::from(i));
        travel.step(1, reverse, 21. + f64::from(i));
    }
    assert_eq!(travel.walkers[0].metres, before);
    assert_eq!(travel.walkers[1].metres, second);
    assert!(travel.step(1, [200., 0.], 43.).is_none(), "a teleport consumed travel");
    assert!(travel.step(1, [200., 0.], 300.).is_none(), "waiting consumed travel");
}

#[test]
fn a_crossing_goes_past_a_squad_that_waited_out_of_sight_and_does_not_retarget_it() {
    let mut run = field_run(&COVER, 1);
    at(&mut run, 0, NORTH.at);
    with(&mut run, |sortie, run| {
        assert!(sortie.cross(run, 0, NORTH, 3.95));
        let band = sortie.bands.last().expect("crossing");
        assert_eq!(band.bound, [0., 27.]);
        assert!(band.crossing.is_some() && !band.sent && band.next.len() == 1);
    });
    let old = run.host[0].x;
    let mut nearest = f64::INFINITY;
    for _ in 0..1800 {
        run.tick(&Input::default());
        nearest = crate::maths::min(nearest, apart([run.host[0].x, run.host[0].z], [0., 27.]));
    }
    assert!(nearest < 11., "the road was missed by {nearest}");
    assert!(old * run.host[0].x < 0., "scouts did not cross the road");
    with(&mut run, |sortie, run| {
        assert!(sortie.bands.iter().all(|band| !band.wary(sortie.t)));
        assert!(run.host.iter().all(|foe| !sortie.hunting(foe)));
    });
}

#[test]
fn real_footsteps_can_meet_a_crossing_before_the_end_of_a_short_leg() {
    let mut run = field_run(&COVER, 1);
    let march = Input { held: Held { z: 1., ..Held::default() }, ..Input::default() };
    for _ in 0..2600 {
        run.tick(&march);
        if run.host.iter().any(|foe| run.near(foe.x, foe.z) < 30.) {
            assert!(run.player.z > -50. && run.player.z < 76.);
            return;
        }
    }
    panic!("no contact after moving from 150 to {} m", run.player.z);
}

#[test]
fn objectives_pause_crossings_and_hard_fights_leave_twenty_seconds() {
    let mut run = field_run(&COVER, 1);
    with(&mut run, |sortie, run| {
        sortie.carrying[0] = Some(0);
        sortie.t = 1.;
        sortie.travel_tick(run);
        assert_eq!(sortie.travel.rest, 21.);
        sortie.carrying[0] = None;
        sortie.jobs[0].state = State::Running;
        assert!(sortie.break_needed(run));
        sortie.jobs[0].state = State::Open;
        sortie.muster(run, [0., 116.], 4, Band::called([0., 116.], 1.));
        sortie.t = 4.;
        sortie.travel_tick(run);
        run.host.clear();
        assert_eq!(sortie.travel.rest, 24.);
        sortie.t = 10.;
        assert!(!sortie.break_needed(run));
        sortie.exit.unlock();
        assert!(!sortie.break_needed(run));
        sortie.exit.call();
        assert!(sortie.break_needed(run));
    });
}

#[test]
fn an_existing_idle_band_is_redirected_and_a_cleared_nest_or_full_map_cannot_supply_another() {
    let mut run = field_run(&[], 1);
    at(&mut run, 0, NORTH.at);
    with(&mut run, |sortie, run| {
        let band = sortie.form(Band::new([30., 10.]));
        for n in 0..4 {
            sortie.recruit(run, band, [25. + f64::from(n), 27.], n, 0.);
        }
        sortie.tend_bands(run);
        assert!(sortie.cross(run, 0, NORTH, 3.95));
        assert_eq!(run.host.len(), 4);
        assert_eq!(sortie.bands[band].bound, [0., 27.]);
    });

    let mut run = field_run(&COVER, 1);
    at(&mut run, 0, NORTH.at);
    with(&mut run, |sortie, run| {
        let mut camp = Camp::new(Size::Light, 50., 18., 0);
        camp.nests.push(crate::sortie::camps::Nest::new([50., 18.], 0));
        camp.cleared = Some(3.);
        sortie.camps.push(camp);
        assert!(!sortie.cross(run, 0, NORTH, 3.95));
        sortie.camps.pop();
        let count = sortie.rules().most as u32 - sortie.rules().pack;
        sortie.muster(run, [0., -80.], count, Band::called([0., -80.], 0.));
        assert!(!sortie.cross(run, 0, NORTH, 3.95));
        assert_eq!(sortie.room(run), sortie.rules().pack);
    });
}

#[test]
fn a_normal_raid_splits_once_for_three_soldiers_and_keeps_the_original_total() {
    let mut run = field_run(&[], 1);
    run.muster(&Kits { mates: field::kits(2), ..Kits::default() });
    with(&mut run, |sortie, run| {
        sortie.raids.push(0.);
        sortie.send(run);
        assert_eq!(run.host.len(), 6);
        assert_eq!(sortie.flanks.len(), 1);
        assert_eq!(sortie.room(run), sortie.rules().most as u32 - 9);
        sortie.t = 3.99;
        sortie.send(run);
        assert_eq!(run.host.len(), 6);
        sortie.t = 4.;
        sortie.send(run);
        assert_eq!(run.host.len(), 9);
        assert!(sortie.flanks.is_empty());
        assert_eq!(run.host.iter().filter(|foe| foe.kind == Kind::Husk).count(), 2);
        sortie.t = 5.;
        sortie.send(run);
        assert_eq!(run.host.len(), 9);
    });
}

#[test]
fn travel_history_is_in_the_room_fingerprint_and_not_in_the_hud() {
    let mut run = field_run(&[], 1);
    let copy = run.clone();
    with(&mut run, |sortie, _| assert!(sortie.travel.mark([3., 2.])));
    assert_ne!(copy.fingerprint(), run.fingerprint());
    assert_eq!(copy.state_json(), run.state_json());
}

#[test]
fn an_unseen_raid_or_a_sighting_of_another_seat_changes_only_the_fingerprint() {
    let mut original = field_run(&COVER, 2);
    with(&mut original, |sortie, run| {
        sortie.muster(run, [16., 28.], 3, Band::new([0., 27.]));
    });
    let hidden = |change: fn(&mut Sortie, &mut Run)| {
        let mut copy = original.clone();
        with(&mut copy, change);
        assert_ne!(copy.fingerprint(), original.fingerprint());
        assert_eq!(copy.state_json(), original.state_json());
    };
    hidden(|sortie, _| sortie.raids.push(0.5));
    hidden(|sortie, _| sortie.wait += 0.25);
    hidden(|sortie, _| sortie.random.state ^= 1);
    hidden(|sortie, _| sortie.bands.last_mut().expect("team").sightings[1] = sortie.t);
    hidden(|_, run| run.host[0].roam.as_mut().expect("scout").looks += 0.1);
}

#[test]
fn separated_commanders_can_have_two_simultaneous_crossings_and_no_more() {
    let walls = [0., -101., 101.]
        .into_iter()
        .flat_map(|shift| COVER.map(|(kind, [x, y, z], size, yaw)| (kind, [x + shift, y, z], size, yaw)))
        .collect::<Vec<_>>();
    let mut run = field_run(&walls, 3);
    with(&mut run, |sortie, run| {
        for (seat, x) in [0., -101., 101.].into_iter().enumerate() {
            at(run, seat, [x, 76.]);
            sortie.travel.walkers[seat] = Walker { last: Some(([x, 92.], 0.)), metres: 8., retries: 1 };
        }
        sortie.t = 4.;
        sortie.travel_tick(run);
        let issued = sortie.bands.iter().filter_map(|band| band.crossing.map(|order| order.seat)).collect::<Vec<_>>();
        assert_eq!(issued, [0, 1]);
        assert_eq!(sortie.travel.walkers[2].metres, MARK);
    });
}

#[test]
fn a_fast_vehicle_leads_the_scouts_farther_up_the_same_road_without_changing_an_order() {
    let run = field_run(&COVER, 1);
    let ground = run.land.as_ref().expect("field");
    let travel = Travel::new(1);
    let slow = NORTH.crossing(ground, 3.95, &travel).expect("walking route");
    let fast = NORTH.crossing(ground, 22., &travel).expect("driving route");
    assert_eq!(slow.at, [0., 27.]);
    assert_eq!(fast.at, [0., -40.]);
}

#[test]
fn the_squad_cannot_bank_a_crossing_under_a_roof_on_a_carry_or_in_the_recovery_window() {
    let roof = [(0, [0., 16., 100.], [8., 1., 88.], 0.)];
    let mut run = field_run(&roof, 1);
    with(&mut run, |sortie, run| {
        let initial = sortie.travel.walkers[0].metres;
        for step in 0..=7 {
            sortie.t = f64::from(step) * 3.;
            run.player.z = 144. - f64::from(step) * MARK;
            sortie.travel_tick(run);
        }
        assert_eq!(sortie.travel.walkers[0].metres, initial);
        sortie.carrying[0] = Some(0);
        for _ in 0..=6 {
            sortie.t += 3.;
            run.player.z -= MARK;
            sortie.travel_tick(run);
        }
        sortie.carrying[0] = None;
        for _ in 0..6 {
            sortie.t += 3.;
            run.player.z -= MARK;
            sortie.travel_tick(run);
        }
        assert_eq!(sortie.travel.walkers[0].metres, initial);
        for _ in 0..2 {
            sortie.t += 3.;
            run.player.z -= MARK;
            sortie.travel_tick(run);
        }
        assert_eq!(sortie.travel.walkers[0].metres, initial - MARK);
    });
}

#[test]
fn driving_fast_then_walking_back_cannot_collect_the_gaps_between_samples() {
    let mut travel = Travel::new(7);
    for step in 0..=4 {
        travel.step(0, [0., f64::from(step) * 36.], f64::from(step) * 1.5);
    }
    let first = travel.walkers[1].metres;
    for step in 0..=12 {
        travel.step(1, [0., f64::from(12 - step) * MARK], 7. + f64::from(step) * 3.);
    }
    assert_eq!(travel.walkers[1].metres, first);
}

#[test]
fn crossing_places_exclude_wrecks_and_a_bollard_cannot_hide_a_creatures_shoulders() {
    use crate::vehicle::{Frame, Vehicle};
    let spot = [27., 27.];
    let mut run = field_run(&COVER, 1);
    at(&mut run, 0, NORTH.at);
    let safe = |run: &Run| hidden(run, run.land.as_ref().expect("ground"), spot, Kind::Husk);
    assert!(safe(&run));
    let mut car = Vehicle::new(3, Frame::Panther, None, [27., 12., 27.], 0.);
    car.wrecked = Some(0.);
    run.vehicles.push(car);
    assert!(!safe(&run));

    let post = [(0, [13.5, 12., 51.5], [0.1, 6., 0.1], 0.)];
    let mut run = field_run(&post, 1);
    at(&mut run, 0, NORTH.at);
    let ground = run.land.as_ref().expect("field");
    assert!(!ground.sees(&run.damage, [0., run.player.y, 76.], [27., 13., 27.]));
    assert!(!safe(&run));
}

#[test]
fn the_far_side_of_a_wall_is_not_an_exit_just_because_the_map_connects_farther_away() {
    let fence = [(0, [-12., 12., 27.], [4., 6., 62.], 0.)];
    let run = field_run(&fence, 1);
    let land = run.land.as_ref().expect("ground");
    let road = Leg { at: [0., 27.], ..NORTH };
    assert!(land.reaches(-42., 27.));
    assert!(onward(land, road, 1.).is_none());
    assert!(onward(land, road, -1.).is_some());
}

#[test]
fn a_stray_scout_cannot_commit_a_distant_leader_and_an_idle_group_cannot_consume_the_raid_reserve() {
    let mut run = field_run(&[], 1);
    at(&mut run, 0, NORTH.at);
    with(&mut run, |sortie, run| {
        let id = sortie.form(Band::new([120., 27.]));
        sortie.recruit(run, id, [100., 27.], 0, 0.);
        sortie.recruit(run, id, [25., 27.], 1, 0.);
        sortie.tend_bands(run);
        assert!(!sortie.cross(run, 0, NORTH, 3.95));
        run.host[0].x = 27.;
        let count = sortie.rules().most as u32 - sortie.rules().pack - 1;
        sortie.muster(run, [0., -80.], count, Band::called([0., -80.], 0.));
        assert!(!sortie.cross(run, 0, NORTH, 3.95));
        assert!(sortie.bands[id].crossing.is_none());
    });
}

#[test]
fn scouts_keep_their_order_and_pressure_budget_through_the_far_side() {
    let mut run = field_run(&COVER, 1);
    at(&mut run, 0, NORTH.at);
    with(&mut run, |sortie, run| {
        assert!(sortie.cross(run, 0, NORTH, 3.95));
        let id = run.host[0].roam.expect("scouts").band;
        let count = run.host.len() as u32;
        let past = sortie.bands[id].next[0];
        for foe in &mut run.host {
            [foe.x, foe.z] = sortie.bands[id].bound;
        }
        sortie.tend_bands(run);
        assert_eq!(sortie.bands[id].bound, past);
        assert!(sortie.bands[id].crossing.is_some());
        assert_eq!(sortie.room(run), sortie.rules().most as u32 - count);
        for foe in &mut run.host {
            [foe.x, foe.z] = past;
        }
        sortie.tend_bands(run);
        assert!(sortie.bands[id].crossing.is_none());
        assert_eq!(sortie.room(run), sortie.rules().most as u32);
    });
}

#[test]
fn rejoining_the_mounted_party_does_not_order_another_crossing_for_its_leader() {
    let mut run = field_run(&COVER, 2);
    at(&mut run, 0, NORTH.at);
    at(&mut run, 1, [0., 77.]);
    with(&mut run, |sortie, run| {
        let pending = Crossing { seat: 1, until: 24. };
        sortie.form(Band { count: 4, crossing: Some(pending), ..Band::new([0., -40.]) });
        sortie.travel.walkers[0] = Walker { last: Some(([0., 92.], 0.)), metres: 8., retries: 1 };
        sortie.t = 4.;
        sortie.travel_tick(run);
        assert!(run.host.is_empty());
        assert_eq!(sortie.travel.walkers[0].metres, MARK);
    });
}

/// Optional terrain probe. Feed the mission planner's binary ground and orders to the real reader,
/// route finder and travel director. This isolates the availability of concealed approaches from AI combat.
#[test]
#[ignore = "needs the planner's numbered .land and .orders files in SG3_ROADS"]
#[expect(clippy::print_stdout, reason = "the optional survey reports dispatch counts")]
fn survey_crossings() {
    let dir = std::path::PathBuf::from(std::env::var_os("SG3_ROADS").expect("SG3_ROADS"));
    let mut total = 0;
    let mut crossed = 0;
    let mut enemies = 0;
    let count = std::env::var("SG3_MAPS").map_or(30, |value| value.parse::<u32>().expect("SG3_MAPS"));
    assert!((1..=30).contains(&count));
    for sample in 0..count {
        let packet = std::fs::read(dir.join(format!("{sample}.land"))).expect("ground");
        let mut land = Land::read(&packet).expect("surveyed ground");
        let jobs = std::fs::read(dir.join(format!("{sample}.orders"))).expect("orders");
        let operation = Operation::read(&jobs, &mut land).expect("scheduled mission");
        let mut run = Run::at_title(None, Options::default(), 7);
        run.deploy(land, operation);
        with(&mut run, |sortie, run| {
            let start = [run.player.x, run.player.z];
            let mut path = vec![start];
            path.extend(sortie.jobs.iter().map(|job| [job.x, job.z]));
            path.push([sortie.exit.x, sortie.exit.z]);
            for pair in path.windows(2) {
                let Some(route) = run.land.as_ref().and_then(|land| land.trek(pair[0], pair[1])) else { continue };
                let length = route.windows(2).map(|a| apart(a[0], a[1])).sum::<f64>();
                if length < 200. {
                    continue;
                }
                let mut probe = sortie.clone();
                let mut copy = run.clone();
                let before = copy.host.len();
                total += 1;
                let mut travelled = 0.;
                let mut previous = pair[0];
                for at in route {
                    let far = apart(at, previous);
                    previous = at;
                    travelled += far;
                    probe.t += far / 3.95;
                    [copy.player.x, copy.player.z] = at;
                    copy.player.motion.height = copy.grade(at[0], at[1]);
                    copy.player.y = copy.player.motion.height + 1.6;
                    probe.travel_tick(&mut copy);
                    if travelled >= 200. {
                        break;
                    }
                }
                let count = copy.host.len() - before;
                crossed += usize::from(count > 0);
                enemies += count;
            }
        });
        println!("through map {sample} dispatched {crossed}/{total} groups of {enemies} total");
    }
    assert!(total > 0);
}

#[path = "senses_tests.rs"]
mod senses;

#[test]
fn shrike_uses_one_existing_slot_obeys_air_clearance_and_stays_out_of_garrisons() {
    fn populate(cover: &[Solid], level: usize, people: usize) -> Run {
        let mut run = field_run(cover, people);
        with(&mut run, |sortie, run| {
            sortie.level = level;
            for i in 0..8 {
                let id = sortie.form(Band::new([40., 80.]));
                sortie.recruit(run, id, [22. + f64::from(i), 70.], 2, 0.);
            }
        });
        run
    }
    let count = |run: &Run| run.host.iter().filter(|foe| foe.shrike.is_some()).count();
    let easy = populate(&[], 0, 1);
    let grim = populate(&[], 4, 1);
    assert_eq!(easy.host.len(), 8);
    assert_eq!(grim.host.len(), 8);
    assert_eq!(count(&easy), 0);
    assert_eq!(count(&grim), 5);
    let cover = [(0, [25., 19., 70.], [30., 1., 10.], 0.)];
    assert_eq!(count(&populate(&cover, 4, 1)), 0);
    let mut guards = field_run(&[], 1);
    with(&mut guards, |sortie, run| {
        sortie.level = 4;
        assert!(!sortie.camps.is_empty());
        sortie.recruit(run, 0, [18., 70.], 2, 0.);
    });
    assert_eq!(count(&guards), 0);
}

#[test]
fn a_shrike_selects_the_nearer_commander_and_the_second_seat_takes_the_bolt() {
    let mut run = field_run(&[], 2);
    at(&mut run, 0, [8., 160.]);
    at(&mut run, 1, [0., 110.]);
    with(&mut run, |sortie, run| {
        sortie.level = 4;
        let id = sortie.form(Band::new([0., 110.]));
        sortie.recruit(run, id, [0., 98.], 2, 0.);
    });
    assert!(run.host[0].shrike.is_some());
    let mut repeat = run.clone();
    for field in [&mut run, &mut repeat] {
        let mut intervened = false;
        for _ in 0..280 {
            field.t += 1. / 60.;
            field.pursue(1. / 60.);
            let foe = &field.host[0];
            if !intervened && foe.shrike.is_some_and(crate::shrike::Shrike::released) {
                field.bullet_hit(0, Gun::Jovian, 0.1, None, [foe.x, foe.lift + 0.43, foe.z]);
                assert_eq!(field.host[0].prey, 1);
                intervened = true;
            }
        }
        assert!(intervened);
    }
    assert_eq!(run.state_json(), repeat.state_json());
    assert_eq!(run.host[0].prey, 1);
    assert_eq!(run.player.hp, 100.);
    run.as_commander(1, |run| assert!(run.player.hp < 100.));
}

#[test]
fn a_shrike_finishes_its_stun_even_if_the_band_loses_the_shooter() {
    let mut run = field_run(&[], 1);
    run.player.x = 0.;
    run.player.z = 110.;
    run.player.motion.height = 12.;
    run.player.y = 13.61;
    with(&mut run, |sortie, run| {
        sortie.level = 4;
        let id = sortie.form(Band::new([0., 110.]));
        sortie.recruit(run, id, [0., 98.], 2, 0.);
    });
    let dt = 1. / 60.;
    run.host[0].lift = 15.;
    run.host[0].cool = 0.;
    run.pursue(dt);
    assert!(run.host[0].shrike.is_some());
    assert_eq!(run.host[0].status, crate::parts::Status::Attack);
    run.lattice_hit(0, 0.1, [0., 15.43, 98.]);
    run.player.z = -10.;
    for _ in 0..40 {
        run.t += dt;
        run.pursue(dt);
    }
    assert!(run.host[0].cool > 1., "search orders cannot cancel the recovery delay");
}
