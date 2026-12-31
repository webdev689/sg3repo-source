//! Use the live sortie, actors, trails, sight, hearing and solo / company ticks on flat test ground.
use super::super::travel::tests::{at, field_run, with};
use super::*;
use crate::foes::siege::Quarry;
use crate::{Held, Input};

fn patrol(run: &mut Run, [x, z]: Point, bound: Point, count: u32) -> usize {
    let mut id = 0;
    with(run, |sortie, run| {
        id = sortie.form(Band { count, ..Band::new(bound) });
        for n in 0..count {
            sortie.recruit(run, id, [x, z + 2. * f64::from(n)], n, 0.);
        }
    });
    id
}

fn order(run: &mut Run, band: usize) -> &'static str {
    let mut result = "";
    with(run, |sortie, _| result = sortie.intelligence.order_of(band, &sortie.bands[band], sortie.t));
    result
}

#[test]
fn a_missing_patrol_draws_one_investigator_to_the_loss_not_the_killer() {
    let mut run = field_run(&[], 1);
    at(&mut run, 0, [0., 135.]);
    let lost = patrol(&mut run, [0., 30.], [-50., 30.], 2);
    let near = patrol(&mut run, [17., 30.], [80., 30.], 2);
    let far = patrol(&mut run, [-35., 30.], [-80., 30.], 2);
    run.tick(&Input::default());
    let fallen = [run.host[0].x, run.host[0].z];
    run.fell(0);
    run.fell(1);
    for _ in 0..270 {
        run.tick(&Input::default());
    }
    assert_eq!(order(&mut run, near), "");
    with(&mut run, |sortie, _| {
        assert_eq!(sortie.intelligence.missing.len(), 1);
        assert_eq!(sortie.bands[lost].count, 0);
    });
    let before = run.host[2].x;
    for _ in 0..180 {
        run.tick(&Input::default());
    }
    assert_eq!(order(&mut run, near), "investigate");
    assert_eq!(order(&mut run, far), "");
    assert!(run.host[2].x < before, "the existing scout must turn back on its trail");
    assert_eq!(run.host.len(), 6);
    with(&mut run, |sortie, run| {
        let band = &sortie.bands[near];
        assert_eq!(band.seen, fallen);
        assert!(!band.hunts(sortie.t));
        assert!(band.trail.last().is_some_and(|&goal| apart(goal, fallen) < 2.));
        assert!(sortie.intelligence.missing.is_empty());
        sortie.t += SEARCHES + SAMPLE;
        sortie.intelligence_tick(run);
        sortie.tend_bands(run);
        assert!(!sortie.bands[near].wary(sortie.t));
        assert_eq!(sortie.intelligence.order_of(near, &sortie.bands[near], sortie.t), "");
        assert_eq!(sortie.bands[near].bound, [80., 30.]);
    });
}

fn last_survivor() -> (Run, usize, usize) {
    let mut run = field_run(&[], 1);
    at(&mut run, 0, [-21., 30.]);
    let source = patrol(&mut run, [0., 30.], [-65., 30.], 2);
    let listener = patrol(&mut run, [12., 30.], [12., 95.], 2);
    run.tick(&Input::default());
    run.fell(1);
    for _ in 0..36 {
        run.tick(&Input::default());
    }
    assert_eq!(order(&mut run, source), "retreat");
    assert_eq!(order(&mut run, listener), "");
    assert_eq!(run.host[0].after, Quarry::Band);
    at(&mut run, 0, [-105., 30.]);
    (run, source, listener)
}

#[test]
fn a_survivor_must_walk_the_warning_to_a_live_patrol() {
    let (mut run, source, listener) = last_survivor();
    let before = run.host[0].x;
    for _ in 0..600 {
        run.tick(&Input::default());
        if order(&mut run, listener) == "warned" {
            break;
        }
    }
    assert_eq!(order(&mut run, listener), "warned");
    assert_eq!(order(&mut run, source), "");
    assert!(run.host[0].x > before + 1.);
    assert!(apart([run.host[0].x, run.host[0].z], [run.host[2].x, run.host[2].z]) <= SHOUT);
    with(&mut run, |sortie, _| {
        let band = &sortie.bands[listener];
        assert_eq!(band.seen, [-21., 30.]);
        assert!(band.wary(sortie.t) && !band.hunts(sortie.t));
    });
}

#[test]
fn killing_the_messenger_or_replacing_its_destination_cancels_the_warning() {
    let (mut run, source, listener) = last_survivor();
    let mut reused = run.clone();
    run.fell(0);
    for _ in 0..180 {
        run.tick(&Input::default());
    }
    assert_eq!(order(&mut run, listener), "");
    assert_eq!(order(&mut run, source), "");
    with(&mut reused, |sortie, run| {
        run.host.truncate(2);
        sortie.intelligence_tick(run);
        sortie.tend_bands(run);
        assert_eq!(sortie.form(Band::new([75., 10.])), listener);
        assert!(sortie.intelligence.runner.is_none());
    });
}

#[test]
fn a_split_company_can_be_cut_off_only_along_a_witnessed_heading() {
    let mut run = field_run(&[], 4);
    for seat in 0..4 {
        at(&mut run, seat, if seat == 2 { [16., 30.] } else { [-108., 130. + seat as f64 * 2.] });
    }
    let witness = patrol(&mut run, [0., 30.], [-35., 30.], 2);
    let flank = patrol(&mut run, [54., 70.], [54., 120.], 2);
    let mut replay = run.clone();
    let idle = Input::default();
    let moving = Input { held: Held { x: 1., ..Held::default() }, look: Some((0., 0.)), ..Input::default() };
    for _ in 0..84 {
        let input = [Some(&idle), Some(&idle), Some(&moving), Some(&idle)];
        run.tick_company(input);
        replay.tick_company(input);
        // An alerted flank has a longer sight radius. Inspect the prediction at
        // dispatch, before the next look can establish a direct pursuit.
        if order(&mut run, flank) == "intercept" {
            break;
        }
    }
    assert_eq!(run.fingerprint(), replay.fingerprint());
    assert_eq!(order(&mut run, flank), "intercept");
    let mut predicted = [0.; 2];
    with(&mut run, |sortie, run| {
        let band = &sortie.bands[flank];
        predicted = band.seen;
        assert!(predicted[0] > sortie.bands[witness].seen[0] + 8.);
        assert!((predicted[1] - 30.).abs() < 0.1);
        assert!(band.wary(sortie.t) && !band.hunts(sortie.t));
        assert!(sortie.remembers(&run.host[0], 2) && !sortie.remembers(&run.host[0], 0));
        assert_eq!(run.host[0].after, Quarry::Player);
        assert_eq!(run.host[2].after, Quarry::Band);
    });
    for _ in 0..120 {
        replay.tick_company([Some(&idle), Some(&idle), Some(&moving), Some(&idle)]);
    }
    assert_eq!(order(&mut replay, flank), "");
    with(&mut replay, |sortie, run| assert!(sortie.remembers(&run.host[2], 2)));
    let before = run.host[2].z;
    at(&mut run, 2, [-105., 135.]);
    for _ in 0..96 {
        run.tick_company([Some(&idle); 4]);
    }
    assert!(run.host[2].z < before);
    with(&mut run, |sortie, _| {
        assert_eq!(sortie.bands[flank].seen, predicted, "an unseen turn cannot retarget the flank");
    });
    let fingerprint = run.fingerprint();
    with(&mut run, |sortie, _| sortie.intelligence.records[witness].flank_again += 1.);
    assert_ne!(run.fingerprint(), fingerprint);
    assert!(!run.state_json().contains("intelSample"));
}

#[test]
fn hearing_seat_changes_and_ambiguous_sightings_never_supply_a_heading() {
    let mut run = field_run(&[], 2);
    let source = patrol(&mut run, [0., 30.], [0., 80.], 2);
    let listener = patrol(&mut run, [40., 62.], [40., 90.], 2);
    with(&mut run, |sortie, run| {
        for i in 0..10 {
            sortie.t += SAMPLE;
            let band = &mut sortie.bands[source];
            run.player.x = 12. + 2. * f64::from(i);
            run.player.z = 30.;
            if i < 4 {
                band.hear(sortie.t, [run.player.x, 0., run.player.z]);
            } else {
                band.sight(sortie.t, i % 2, &run.player);
                if i >= 8 {
                    band.sight(sortie.t, 1 - i % 2, &run.player);
                }
            }
            sortie.intelligence_tick(run);
            sortie.tend_bands(run);
            assert_eq!(sortie.intelligence.order_of(listener, &sortie.bands[listener], sortie.t), "");
            assert!(!sortie.bands[listener].wary(sortie.t));
        }
    });
}

#[test]
fn retirement_and_old_corpses_cannot_trigger_a_missing_report_for_a_reused_slot() {
    let mut run = field_run(&[], 1);
    let first = patrol(&mut run, [0., 30.], [0., 80.], 2);
    with(&mut run, |sortie, run| {
        sortie.intelligence_tick(run);
        sortie.tend_bands(run);
        run.fell(1);
        run.host.remove(0);
        sortie.t += SAMPLE;
        sortie.intelligence_tick(run);
        sortie.tend_bands(run);
        assert!(sortie.intelligence.missing.is_empty());
    });
    let second = patrol(&mut run, [10., 30.], [10., 80.], 1);
    assert_eq!(first, second);
    with(&mut run, |sortie, run| {
        sortie.intelligence_tick(run);
        sortie.tend_bands(run);
        assert_eq!(sortie.intelligence.records[second].peak, 1);
        run.host.truncate(1);
        sortie.t += SAMPLE;
        sortie.intelligence_tick(run);
        sortie.tend_bands(run);
        assert!(sortie.intelligence.missing.is_empty());
    });
}

#[test]
fn a_gunshot_behind_a_wall_sends_nearby_scouts_to_the_sound_in_solo_and_in_a_company() {
    let wall = [(0, [18., 12., 30.], [1., 6., 18.], 0.)];
    let fire = Input { held: Held { fire: true, ..Held::default() }, ..Input::default() };
    let idle = Input::default();
    for people in [1, 2] {
        let mut run = field_run(&wall, people);
        if people == 1 {
            run.profile.starter = Some(crate::tables::Gun::Jovian);
            run.equip();
        } else {
            at(&mut run, 0, [-90., 60.]);
        }
        at(&mut run, people - 1, [0., 30.]);
        let near = patrol(&mut run, [36., 30.], [85., 30.], 2);
        let far = patrol(&mut run, [61., 30.], [85., 35.], 2);
        if people == 1 {
            run.tick(&fire);
        } else {
            run.tick_company([Some(&idle), Some(&fire), None, None]);
        }
        at(&mut run, people - 1, [-90., 30.]);
        for _ in 0..120 {
            if people == 1 {
                run.tick(&idle);
            } else {
                run.tick_company([Some(&idle), Some(&idle), None, None]);
            }
        }
        with(&mut run, |sortie, run| {
            let band = &sortie.bands[near];
            assert!(band.wary(sortie.t) && !band.hunts(sortie.t));
            assert_eq!(band.seen, [0., 30.]);
            assert!(!sortie.bands[far].wary(sortie.t));
            assert_eq!(run.host[0].after, Quarry::Band);
            assert!(run.host[0].x < 35.);
        });
    }
}

#[test]
fn investigation_queue_is_bounded_and_never_borrows_an_objective_raid() {
    let mut run = field_run(&[], 2);
    for index in 0..MAX_MISSING + 1 {
        let x = if index == 1 { 0. } else { -115. };
        patrol(&mut run, [x, 30.], [x, 80.], 1);
    }
    let listener = patrol(&mut run, [21., 30.], [21., 80.], 2);
    with(&mut run, |sortie, run| {
        let count = sortie.rules().most as u32 - sortie.rules().pack;
        let sent = sortie.form(Band { count, ..Band::called([10., 30.], 0.) });
        for n in 0..count {
            sortie.recruit(run, sent, [10., 30.], n, 0.);
        }
        sortie.intelligence_tick(run);
        for index in 0..=MAX_MISSING {
            run.fell(index);
        }
        sortie.t += SAMPLE;
        sortie.intelligence_tick(run);
        assert_eq!(sortie.intelligence.missing.len(), MAX_MISSING);
        sortie.t += CHECK_IN;
        sortie.intelligence_tick(run);
        assert_eq!(sortie.room(run), sortie.rules().pack);
        assert!(!sortie.bands[listener].wary(sortie.t));
        run.host.truncate(run.host.len() - 2);
        sortie.t += SAMPLE;
        sortie.intelligence_tick(run);
        assert_eq!(sortie.room(run), sortie.rules().pack);
        assert_eq!(sortie.bands[listener].seen, [0., 30.]);
        assert!(sortie.bands[listener].wary(sortie.t));
        assert_eq!(sortie.intelligence.missing.len(), MAX_MISSING - 1);
        assert_eq!(sortie.bands[sent].seen, [10., 30.]);
        sortie.t += SEARCHES + SAMPLE;
        sortie.intelligence_tick(run);
        assert!(sortie.intelligence.missing.is_empty());
    });
}

#[test]
fn a_confirmed_loss_survives_band_reuse_between_scheduled_surveys() {
    let mut run = field_run(&[], 1);
    at(&mut run, 0, [0., 135.]);
    let old = patrol(&mut run, [0., 30.], [-50., 30.], 2);
    run.tick(&Input::default());
    let fallen = [run.host[0].x, run.host[0].lift, run.host[0].z];
    run.fell(0);
    run.fell(1);
    run.tick(&Input::default());
    assert_eq!(patrol(&mut run, [75., 30.], [80., 30.], 2), old);
    for _ in 0..40 {
        run.tick(&Input::default());
    }
    with(&mut run, |sortie, _| {
        assert_eq!(sortie.intelligence.missing.len(), 1);
        assert_eq!(sortie.intelligence.missing[0].at, fallen);
        assert_eq!(sortie.intelligence.records[old].peak, 2);
    });
}

#[test]
fn an_isolated_survivor_cannot_block_a_warning_in_a_different_sector() {
    let mut run = field_run(&[], 2);
    let isolated = patrol(&mut run, [-110., 30.], [-130., 30.], 1);
    let near = patrol(&mut run, [0., 30.], [-40., 30.], 1);
    let listener = patrol(&mut run, [18., 30.], [18., 80.], 2);
    for foe in &mut run.host[..2] {
        foe.hp = foe.full * 0.3;
    }
    at(&mut run, 0, [-125., 30.]);
    at(&mut run, 1, [-21., 30.]);
    let input = Input::default();
    for _ in 0..45 {
        run.tick_company([Some(&input), Some(&input), None, None]);
    }
    assert_eq!(order(&mut run, isolated), "");
    assert_eq!(order(&mut run, near), "retreat");
    with(&mut run, |sortie, _| assert_eq!(sortie.intelligence.runner.expect("relay").to, listener));
}

#[test]
fn a_fleeing_commander_without_a_nearby_flank_does_not_consume_another_sectors_intercept() {
    let mut run = field_run(&[], 2);
    patrol(&mut run, [-120., 30.], [-135., 30.], 2);
    patrol(&mut run, [0., 30.], [-35., 30.], 2);
    let flank = patrol(&mut run, [54., 70.], [54., 120.], 2);
    at(&mut run, 0, [-104., 30.]);
    at(&mut run, 1, [16., 30.]);
    let moving = Input { held: Held { x: 1., ..Held::default() }, look: Some((0., 0.)), ..Input::default() };
    for _ in 0..95 {
        run.tick_company([Some(&moving), Some(&moving), None, None]);
        if order(&mut run, flank) == "intercept" {
            break;
        }
    }
    assert_eq!(order(&mut run, flank), "intercept");
}
