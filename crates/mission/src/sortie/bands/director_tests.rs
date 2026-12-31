//! Production ground, squad seats, movement, admission and room fingerprint. Only the terrain
//! and the positions we ask the squad to hold are fixtures.
use super::super::travel::tests::{at, field_run, with};
use super::*;
use crate::Input;
use crate::land::ground::Solid;
use crate::sortie::camps::{Camp, Nest, Size};

const SCREENS: [Solid; 6] = [
    (0, [-108., 12., 102.], [108., 9., 2.], 0.),
    (0, [0., 12., 102.], [108., 9., 2.], 0.),
    (0, [108., 12., 102.], [108., 9., 2.], 0.),
    (0, [-108., 12., -43.], [108., 9., 2.], 0.),
    (0, [0., 12., -43.], [108., 9., 2.], 0.),
    (0, [108., 12., -43.], [108., 9., 2.], 0.),
];

fn mission(people: usize) -> Run {
    let mut run = field_run(&SCREENS, people);
    with(&mut run, |sortie, run| {
        let mut base = Camp::new(Size::Light, 0., -175., 5);
        base.nests.push(Nest::new([0., -175.], 0));
        sortie.camps[0] = base;
        sortie.populate(run.land.as_deref().expect("ground"));
        sortie.bands[0] = Band::new([0., -175.]);
    });
    run
}

fn quiet(run: &mut Run) {
    with(run, |sortie, run| {
        for _ in 0..20 {
            sortie.t += 1.;
            sortie.field_tick(run);
            if !run.host.is_empty() {
                return;
            }
        }
        panic!("no patrol behind cover");
    });
}

#[test]
fn a_real_solo_tick_admits_a_passing_band_not_a_hunt() {
    let mut run = mission(1);
    for _ in 0..355 {
        run.tick(&Input::default());
    }
    assert!(run.host.is_empty());
    for _ in 0..800 {
        run.tick(&Input::default());
        if run.field_patrols() != 0 {
            break;
        }
    }
    assert_eq!(run.field_patrols(), 1);
    let first = run.host[0].clone();
    assert!(run.host.iter().all(|foe| hidden_from_team(&run, [foe.x, foe.z], foe.kind)));
    with(&mut run, |sortie, run| {
        assert_eq!(sortie.room(run) as usize + run.host.len(), sortie.rules().most);
        assert!(run.host.iter().all(|foe| !sortie.hunting(foe)));
    });
    for _ in 0..180 {
        run.tick(&Input::default());
    }
    assert!(apart([first.x, first.z], [run.host[0].x, run.host[0].z]) > 0.4);
    assert_eq!(run.field_patrols(), 1);
    assert!(!run.state_json().contains("directorSeed"));
    let fingerprint = run.fingerprint();
    with(&mut run, |sortie, _| sortie.director.delay[3] += 1.);
    assert_ne!(run.fingerprint(), fingerprint);
}

#[test]
fn no_duplicate_while_waiting_and_no_refill_after_casualties() {
    let mut run = mission(4);
    quiet(&mut run);
    let before = run.host.len();
    assert!((2..=5).contains(&before));
    with(&mut run, |sortie, run| {
        for _ in 0..250 {
            sortie.t += 1.;
            sortie.field_tick(run);
        }
        assert_eq!(run.host.len(), before);
        run.host.clear();
        sortie.tend_bands(run);
        for _ in 0..200 {
            sortie.t += 1.;
            sortie.field_tick(run);
        }
        assert!(run.host.is_empty());
        assert_eq!(sortie.director.routes.len(), 1);
    });
}

#[test]
fn a_distant_band_sleeps_as_one_and_only_survivors_return() {
    let mut run = mission(2);
    quiet(&mut run);
    let last = run.host.len() - 1;
    run.host[last].hp = 0.;
    run.host[0].hp = 0.125;
    let kind = run.host[0].kind;
    at(&mut run, 0, [0., -174.]);
    with(&mut run, |sortie, run| {
        sortie.put_away(run);
        assert_eq!(run.host.len(), last + 1, "the other commander still observes this sector");
        at(run, 1, [1., -175.]);
        sortie.put_away(run);
        assert_eq!(run.host.len(), 1);
        assert_eq!(sortie.director.routes[0].survivors.len(), last);
        let before = sortie.director.routes[0].leg(sortie.t).0;
        sortie.t += 3.;
        assert_ne!(sortie.director.routes[0].leg(sortie.t).0, before);
        at(run, 0, [0., 150.]);
        at(run, 1, [1., 150.]);
        sortie.director.delay = [0.; SEATS];
        sortie.field_tick(run);
        assert_eq!(run.host.len(), last + 1);
        assert_eq!(run.host[1].kind, kind);
        assert_eq!(run.host[1].hp, 0.125);
        assert!(sortie.director.routes[0].survivors.is_empty());
    });
}

#[test]
fn quieter_split_seats_win_but_objective_raids_stay_with_the_work() {
    let mut run = mission(4);
    at(&mut run, 3, [155., 0.]);
    with(&mut run, |sortie, run| {
        run.hatch(Kind::Husk, Rank::Minor, 8., 150., 0.);
        let mut party = [Some([0., 150.]); SEATS];
        party[3] = Some([155., 0.]);
        assert_eq!(sortie.sector(run, &party, 5), Some((3, [155., 0.], 0)));
        sortie.carrying[1] = Some(0);
        assert_eq!(
            sortie.raid_eye(run)[0],
            run.standing().into_iter().find(|(seat, _)| *seat == 1).expect("carrier").1.x
        );
        sortie.carrying[1] = None;
        sortie.exit.unlock();
        sortie.exit.call();
        assert!(sortie.raid_eye(run)[2] > 100.);
        sortie.t = 12.;
        sortie.field_tick(run);
        assert!(sortie.director.routes.is_empty());
    });
}

#[test]
fn fought_over_ground_and_mission_work_keep_their_reserves() {
    let mut run = mission(1);
    with(&mut run, |sortie, run| {
        let capacity = sortie.rules().most + super::super::CALM;
        for _ in 0..capacity - sortie.rules().pack as usize {
            run.hatch(Kind::Skitter, Rank::Lesser, 150., 0., 0.);
        }
        assert_eq!(sortie.room(run), sortie.rules().pack);
        for _ in 0..12 {
            sortie.t += 1.;
            sortie.field_tick(run);
        }
        assert!(sortie.director.routes.is_empty());
        run.host.clear();
        sortie.carrying[0] = Some(0);
        sortie.t += 2.;
        sortie.travel_tick(run);
        sortie.field_tick(run);
        sortie.carrying[0] = None;
        sortie.t += 15.;
        sortie.field_tick(run);
        assert!(run.host.is_empty());
        sortie.camps[0].cleared = Some(sortie.t);
        for _ in 0..50 {
            sortie.t += 1.;
            sortie.field_tick(run);
        }
        assert!(run.host.is_empty());
    });
}

#[test]
fn an_extraction_signal_redirects_existing_patrol_without_giving_it_sight() {
    let mut run = mission(1);
    quiet(&mut run);
    with(&mut run, |sortie, run| {
        let before = run.host.len();
        sortie.exit.unlock();
        assert!(sortie.pace(run, [sortie.exit.x, sortie.exit.z]) > sortie.pace(run, [180., -100.]));
        sortie.exit.call();
        sortie.t += 1.;
        sortie.field_tick(run);
        let band = &sortie.bands[run.host[0].roam.expect("field patrol").band];
        assert_eq!(band.bound, [sortie.exit.x, sortie.exit.z]);
        assert!(!band.sent && !band.wary(sortie.t));
        assert_eq!(run.host.len(), before);
    });
}

#[test]
fn a_middle_commander_does_not_mask_a_split_or_distract_the_raid_from_the_carrier() {
    let mut run = mission(3);
    at(&mut run, 0, [0., 150.]);
    at(&mut run, 1, [-70., 150.]);
    at(&mut run, 2, [70., 150.]);
    with(&mut run, |sortie, run| {
        sortie.carrying[2] = Some(0);
        for _ in 0..16 {
            assert_eq!(sortie.raid_eye(run)[0], 70.);
        }
    });
}

#[test]
fn four_commanders_on_two_roads_share_the_live_limit_and_a_full_raid_reserve() {
    let mut run = mission(4);
    for seat in 0..4 {
        at(&mut run, seat, [if seat < 2 { -105. } else { 105. }, 150.]);
    }
    with(&mut run, |sortie, run| {
        sortie.level = 4;
        for _ in 0..65 {
            sortie.t += 1.;
            let before = sortie.director.routes.len();
            sortie.field_tick(run);
            assert!(sortie.director.routes.len() <= before + 1);
            assert!(sortie.room(run) >= sortie.rules().pack);
        }
        assert_eq!(sortie.director.routes.len(), MAX_LIVE);
        assert!(sortie.director.routes.iter().any(|route| route.sector[0] > 0.));
        assert!(sortie.director.routes.iter().any(|route| route.sector[0] < 0.));
        assert!(run.host.iter().all(|foe| hidden_from_team(run, [foe.x, foe.z], foe.kind)));
        at(run, 2, [0., 150.]);
        for _ in 0..160 {
            sortie.t += 1.;
            sortie.field_tick(run);
        }
        assert_eq!(sortie.director.routes.len(), MAX_LIVE);
    });
}

#[test]
fn solo_ai_recruits_share_the_commanders_schedule_and_change_only_local_strength() {
    use crate::land::field;
    use crate::squad::Kits;
    let mut solo = mission(1);
    let mut team = solo.clone();
    team.muster(&Kits { mates: field::kits(3), ..Kits::default() });
    quiet(&mut solo);
    quiet(&mut team);
    assert_eq!(solo.seats(), 1);
    assert_eq!(team.seats(), 1);
    assert_eq!(team.field_patrols(), 1);
    assert_eq!(team.host.len(), solo.host.len() + 1);
    assert!(team.host.iter().all(|foe| hidden_from_team(&team, [foe.x, foe.z], foe.kind)));
}

#[test]
fn a_returning_commander_cannot_cancel_a_nearby_partys_recovery() {
    let mut run = mission(2);
    with(&mut run, |sortie, run| {
        let wait = [Some([0., 150.]), Some([2., 150.]), None, None];
        for delayed in [0, 1] {
            sortie.director.delay = [0.; SEATS];
            sortie.director.delay[delayed] = 30.;
            assert_eq!(sortie.sector(run, &wait, 6), None, "seat {delayed} is still recovering");
            let mut split = wait;
            split[1] = Some([150., 0.]);
            let (seat, _, _) = sortie.sector(run, &split, 6).expect("the other road remains eligible");
            assert_eq!(seat, 1 - delayed);
        }
    });
}

#[test]
fn a_downed_or_absent_commander_cannot_charge_a_new_patrol() {
    let mut run = mission(2);
    with(&mut run, |sortie, run| {
        let away = [Some([0., 150.]), None, None, None];
        sortie.director.delay = [0., 30., 0., 0.];
        assert_eq!(sortie.sector(run, &away, 6), Some((0, [0., 150.], 0)));
        assert_eq!(sortie.director.delay[1], 30.);
    });
}
