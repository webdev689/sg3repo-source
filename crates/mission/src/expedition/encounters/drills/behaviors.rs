//! The same room clock, species, collision and warning code used in a live run.
use super::*;
use crate::parts::Status;

#[test]
fn a_broken_plate_calls_exactly_one_escorted_warning_and_death_cancels_it() {
    for killed in [false, true] {
        let (mut job, mut run) = court(1, &[]);
        run.hatch_guardian(3, 0., 10., 0.);
        run.host[0].spoor = Some(Spoor::new(1, [0., DECK, 0.], Entry::Hunt));
        job.encounters(&mut run);
        assert!(job.warning.is_none());
        run.host[0].mask = 1;
        job.encounters(&mut run);
        let cast = job.warning.expect("one full warning");
        assert_eq!(cast.beat, Beat::Rally);
        if killed {
            run.host[0].hp = 0.;
        }
        resolve(&mut job, &mut run);
        assert_eq!(run.host.len(), if killed { 1 } else { 1 + cast.count as usize });
        job.encounters(&mut run);
        assert!(job.warning.is_none());
        if !killed {
            run.host[0].mask = 3;
            job.encounters(&mut run);
            let second = job.warning.expect("second break");
            let [x, z] = second.at;
            (run.player.x, run.player.z) = (x, z);
            let total = run.host.len();
            resolve(&mut job, &mut run);
            assert_eq!(run.host.len(), total);
            assert!(job.warning.is_none());
        }
    }
}

#[test]
fn a_bed_grows_at_most_four_patches_only_snares_its_own_floor_and_dies_with_its_host() {
    let (_, mut run) = court(1, &[(0, [0.5, DECK, 0.], [0.15, 2., 3.], 0.)]);
    run.hatch_guardian(2, 0., 12., 0.);
    let mut trail = Spoor::new(1, [0., DECK, 0.], Entry::Hunt);
    for i in 0..5 {
        trail.implant([0., -12. + 3. * f64::from(i)], 3);
    }
    run.host[0].spoor = Some(trail);
    run.host[0].mask = 3;
    assert_eq!(run.state_json().matches("\"roots\":[").count(), 1);
    assert_eq!(run.root_drag([0., DECK, -12.]), 1.);
    assert_eq!(run.root_drag([1., DECK, 0.]), 1.);
    assert_eq!(run.root_drag([0., DECK + 3.8, 0.]), 1.);
    for z in [0., -3., -6., -9.] {
        assert_eq!(run.root_drag([0., DECK, z]), 0.72);
    }
    run.host[0].hp = 0.;
    assert_eq!(run.root_drag([0., DECK, 0.]), 1.);
}

#[test]
fn a_screen_draws_a_marked_bulwark_rush_or_a_stationary_tyrant_demolition() {
    for form in [0, 3] {
        let mut run = guardian_with_screen(form, 1);
        let z = run.host[0].z;
        let hp = run.player.hp;
        hunt(&mut run, 1);
        let cast = run.host[0].volley.clone().expect("warning");
        assert_eq!(cast.phase, if form == 0 { 4 } else { 0 });
        while run.t < cast.finish + 0.03 {
            hunt(&mut run, 1);
        }
        assert_eq!(run.player.hp, hp);
        assert!(!run.land.as_ref().unwrap().standing(0));
        assert_eq!(run.host[0].z < z, form == 0);
    }
}

#[test]
fn the_ravager_can_move_off_a_spent_lane_but_a_wound_interrupts_the_withdrawal() {
    let (_, mut run) = court(1, &[]);
    run.hatch_guardian(1, 0., 12., 0.);
    let foe = &mut run.host[0];
    foe.spoor = Some(Spoor::new(1, [0., DECK, 0.], Entry::Hunt));
    foe.status = Status::Attack;
    foe.dealt = true;
    foe.age = crate::tables::RECOVER;
    foe.round = 2;
    hunt(&mut run, 1);
    let foe = &run.host[0];
    assert!(matches!(foe.spoor.unwrap().tactic, Tactic::Retire(..)));
    let mut replay = run.clone();
    hunt(&mut run, 20);
    hunt(&mut replay, 20);
    assert_eq!(run.fingerprint(), replay.fingerprint());
    let foe = &run.host[0];
    assert!(!foe.wind && apart([foe.x, foe.z], [0., 12.]) > 1.);
    run.host[0].hurt = 0.16;
    hunt(&mut run, 1);
    assert_eq!(run.host[0].spoor.unwrap().tactic, Tactic::None);
}

#[test]
fn a_station_hatch_replaces_a_scout_with_an_elite_and_keeps_the_same_budget() {
    let (mut job, mut run) = court(1, &[]);
    job.site = 2;
    job.level = 4;
    let mut ordinary = false;
    for _ in 0..512 {
        job.warn(&mut run, CENTRE, Beat::Probe);
        if job.warning.unwrap().elite && ordinary {
            break;
        }
        ordinary |= !job.warning.take().unwrap().elite;
    }
    let breach = resolve(&mut job, &mut run);
    assert!(ordinary && breach.elite);
    assert_eq!(run.host.len(), breach.count as usize);
    assert_eq!(run.host.iter().filter(|foe| foe.rank >= Rank::Major).count(), 1);
    assert_eq!(run.host[0].rank, Rank::Elite);
    hunt(&mut run, 12);
    assert!(run.state_json().contains("\"hatch\":{"));
    hunt(&mut run, 75);
    assert!(!run.state_json().contains("\"hatch\":{"));
}

#[test]
fn a_station_scout_returns_to_its_post_after_the_report_goes_cold() {
    let (_, mut run) = court(1, &[]);
    let id = run.hatch(Kind::Husk, Rank::Minor, 2., 29., 0.);
    let mut trail = Spoor::new(1, [2., DECK, 29.], Entry::Hunt);
    trail.tactic = Tactic::Watch([8., DECK, 29.], [2., DECK, 29.]);
    run.host[id].spoor = Some(trail);
    run.host[id].t = 11.;
    hunt(&mut run, 60);
    assert!(run.host[id].x > 2.6);
    assert_eq!(run.host[id].spoor.unwrap().goal, [8., DECK, 29.]);
}

#[test]
fn one_blast_breaking_both_plates_makes_two_blockable_calls_and_death_clears_the_ring_immediately() {
    let (mut job, mut run) = court(1, &[]);
    run.hatch_guardian(3, 0., 10., 0.);
    run.host[0].spoor = Some(Spoor::new(1, [0., DECK, 0.], Entry::Hunt));
    run.host[0].mask = 3;
    job.encounters(&mut run);
    let first = job.warning.expect("a first response");
    assert_eq!(first.beat, Beat::Rally);
    (run.player.x, run.player.z) = (first.at[0], first.at[1]);
    resolve(&mut job, &mut run);
    assert_eq!(run.host.len(), 1);
    let second = job.warning.expect("a second response");
    assert_eq!(second.beat, Beat::Rally);
    assert_eq!(second.due, job.t + WARNING);
    assert!(matches!(run.host[0].spoor.unwrap().tactic, Tactic::Muster(2, _)));
    run.host[0].hp = 0.;
    job.encounters(&mut run);
    assert!(job.warning.is_none() && job.waiting.is_empty());
}

#[test]
fn a_promotion_never_adds_a_second_beam_to_a_solo_encounter() {
    let (mut job, mut run) = court(1, &[]);
    job.site = 2;
    job.level = 4;
    run.hatch_flicker(Rank::Minor, 6., 0., 0.);
    let mut pressure = Pressure::at(&run, CENTRE);
    assert_eq!(pressure.reserve_elite(&job), Some(false));
    assert_eq!(pressure.reserve_elite(&job), None);
    assert_eq!(Pressure::default().reserve_elite(&job), Some(true));
}

fn colleagues(parts: &[Solid]) -> Run {
    use crate::profile::Profile;
    use crate::squad::{Commander, Manifest};
    use crate::worlds::Worlds;
    let (job, mut field) = court(1, parts);
    let commander = |alias: &str| {
        let mut profile = Profile::new_file();
        profile.alias = alias.into();
        profile.starter = Some(Gun::Jovian);
        Commander { profile, options: Options::default(), kit: Loadout::new(Gun::Jovian, 0, 0) }
    };
    let manifest = Manifest {
        cargo: None,
        commanders: vec![commander("Marlow"), commander("Kestrel")],
        mates: Vec::new(),
        soldiers: Vec::new(),
        worlds: Worlds::default(),
        minds: Default::default(),
    };
    let mut run =
        Run::company(*field.land.take().unwrap(), Operation::Expedition(Box::new(job)), &manifest, 7).unwrap();
    run.player.x = 0.;
    run.player.z = 0.;
    run.player.motion = crate::traversal::Motion::standing(DECK);
    run.as_commander(1, |run| {
        run.player.x = 1.2;
        run.player.z = 0.;
        run.player.motion = crate::traversal::Motion::standing(DECK);
        run.player.motion.low = true;
    });
    run
}

#[test]
fn neither_bracing_nor_aid_can_cross_a_bulkhead() {
    let mut sealed = colleagues(&[(0, [0.6, DECK, 0.], [0.14, 2.4, 4.], 0.)]);
    let mut clear = colleagues(&[]);
    for (run, open) in [(&mut sealed, false), (&mut clear, true)] {
        assert_eq!(run.braced_at([0., DECK, 0.]), open);
        assert!(!run.braced_at([0., DECK + 3., 0.]));
        run.as_commander(1, Run::drop_player);
        assert!(!run.braced_at([0., DECK, 0.]));
        assert_eq!(run.attends(), open);
    }
}

#[test]
fn a_braced_grip_is_advertised_and_paid_at_five_stamina() {
    let mut run = colleagues(&[(0, [0., DECK, -1.9], [3.2, 1., 2.], 0.)]);
    run.player.yaw = 0.;
    run.player.tired = false;
    run.player.stam = 5.;
    run.action = crate::parts::Action::Idle;
    run.finish_traversal(None);
    assert!(run.player.motion.ledge > 0.);
    let mut alone = run.clone();
    alone.as_commander(1, |run| run.player.motion.low = false);
    alone.finish_traversal(None);
    assert_eq!(alone.player.motion.ledge, 0.);
    for field in [&mut run, &mut alone] {
        field.request_traversal(crate::Command::Jump);
        field.begin_traversal(false, None, 0.);
    }
    assert!(run.player.motion.climbing());
    assert_eq!(run.player.stam, 0.);
    assert!(!alone.player.motion.climbing());
    assert_eq!(alone.player.stam, 5.);
}
