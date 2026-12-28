//! Exercise ordered, simulated ticks. No page-side foe generation or bypasses.
use super::*;
use crate::foes::spoor::{Maneuver, Strain};
use crate::parts::Status;

#[test]
fn a_cleared_post_only_fires_after_the_party_leaves_and_returns() {
    for level in 0..5 {
        let (mut job, mut run) = court(1, &[]);
        job.level = level;
        job.site = 2;
        job.rooms.push(Room::new(CENTRE, 2, level, &mut job.random));
        job.encounters(&mut run);
        let first = resolve(&mut job, &mut run);
        assert_eq!(first.beat, Beat::Probe);
        run.host.clear();
        job.incident.copied = true;
        job.t += 32.;
        job.encounters(&mut run);
        assert!(job.warning.is_none(), "lingering must be safe");
        run.player.x = 26.;
        job.t += 2.;
        job.encounters(&mut run);
        run.player.x = 1.;
        job.t += 22.;
        job.encounters(&mut run);
        if level == 0 {
            assert!(job.warning.is_none());
            continue;
        }
        let second = job.warning.expect("return approach");
        assert_eq!(second.beat, Beat::Intercept);
        assert!(second.count < first.count && second.due == job.t + WARNING);
        (run.player.x, run.player.z) = (second.at[0], second.at[1]);
        resolve(&mut job, &mut run);
        assert!(run.host.is_empty(), "the same block applies on return");
        for x in [26., 1.] {
            job.t += 24.;
            run.player.x = x;
            job.encounters(&mut run);
            assert!(job.warning.is_none());
        }
    }
}

#[test]
fn an_additional_alarm_cannot_stack_guardians() {
    let (mut job, mut run) = court(4, &[]);
    job.warn(&mut run, CENTRE, Beat::Recorder);
    job.warn(&mut run, CENTRE, Beat::Recorder);
    resolve(&mut job, &mut run);
    assert!(job.warning.is_none());
    assert_eq!(run.host.iter().filter(|foe| foe.kind == Kind::Bulwark).count(), 1);
}

#[test]
fn a_ravager_follows_old_footfalls_until_the_box_opens() {
    for low in [true, false] {
        let (mut job, mut run) = court(1, &[]);
        job.guardian = 1;
        job.finds.case_locked = true;
        run.player.vx = 4.;
        run.player.motion.low = low;
        for i in 0..15 {
            job.t += 0.4;
            run.player.x = f64::from(i) * 1.5;
            job.encounters(&mut run);
        }
        assert_eq!(job.director.trace.is_none(), low);
        assert!(run.host.is_empty());
        if let Some(([x, _], [ahead, _], _)) = job.director.trace {
            assert!(x < ahead && ahead < run.player.x - 5.);
        }
        job.finds.case_locked = false;
        job.warn(&mut run, CENTRE, Beat::Recorder);
        resolve(&mut job, &mut run);
        assert!(job.director.trace.is_none());
    }
}

#[test]
fn a_wound_sends_a_scout_to_the_larger_party_only_once() {
    let (_, mut run) = court(1, &[]);
    for (x, z) in [(0., 6.), (-5., 8.), (5., 9.), (5., 10.)] {
        let i = run.hatch(Kind::Husk, Rank::Minor, x, z, 0.);
        let mut trail = Spoor::new(1, [0., DECK, 0.], Entry::Hunt);
        trail.level = 4;
        run.host[i].spoor = Some(trail);
        run.host[i].t = 2.;
    }
    run.host[0].hurt = 0.16;
    run.host[0].hp = run.host[0].full * 0.2;
    hunt(&mut run, 1);
    let track = run.host[0].spoor.unwrap();
    assert!(matches!(track.maneuver,Maneuver::Withdraw([x,_,_],_) if x>0.));
    assert!(run.state_json().contains("\"pursuit\":\"retreat\""));
    let mut replay = run.clone();
    hunt(&mut run, 18);
    hunt(&mut replay, 18);
    assert_eq!(run.fingerprint(), replay.fingerprint());
    assert!(run.host[0].x > 0.);
    run.host[0].t += 5.;
    run.host[0].hurt = 0.16;
    hunt(&mut run, 2);
    assert_eq!(run.host[0].spoor.unwrap().maneuver, Maneuver::Spent);
}

#[test]
fn a_trained_scout_prefers_a_visible_straggler_but_never_one_behind_a_wall() {
    let panel = [(0, [0., DECK, -4.], [15., 4., 0.6], 0.)];
    for (level, parts, expected) in [(0, &[][..], false), (4, &[][..], true), (4, &panel[..], false)] {
        let (_, mut run) = court(3, parts);
        run.player.z = 9.;
        for (i, x, z) in [(1, 1., 9.), (2, 0., -11.)] {
            run.stand_in(i);
            (run.player.x, run.player.z) = (x, z);
            run.stand_back();
        }
        let i = run.hatch(Kind::Skitter, Rank::Minor, 0., 0., 0.);
        let mut trail = Spoor::new(run.host[i].id, [0., DECK, 0.], Entry::Hunt);
        trail.level = level;
        run.host[i].spoor = Some(trail);
        run.hear_shift();
        assert_eq!(run.host[i].spoor.unwrap().follows(2), expected);
    }
}

#[test]
fn the_colony_only_eats_an_intact_reachable_body_after_its_tell() {
    let wall = [(0, [0., DECK, 5.], [20., 4., 1.], 0.)];
    for scenario in 0..4 {
        let (_, mut run) = court(1, if scenario == 1 { &wall } else { &[] });
        run.hatch_guardian(2, 0., 10., 0.);
        run.host[0].spoor = Some(Spoor::new(1, [0., DECK, 0.], Entry::Hunt));
        run.host[0].t = 3.;
        let id = run.hatch(Kind::Husk, Rank::Minor, 2., 3., 0.);
        run.host[id].hp = 0.;
        run.host[id].status = Status::Death;
        run.host[id].age = 1.;
        if scenario == 2 {
            run.host[id].ordeal.char = 1.;
        }
        hunt(&mut run, 4);
        assert_eq!(run.state_json().contains("\"tether\":{"), matches!(scenario, 0 | 3));
        assert!(run.host[id].ordeal.gone.is_none());
        if scenario == 3 {
            run.host[0].hurt = 0.16;
        }
        let mut replay = run.clone();
        hunt(&mut run, 100);
        hunt(&mut replay, 100);
        assert_eq!(run.fingerprint(), replay.fingerprint());
        assert_eq!(run.host[id].ordeal.gone.is_some(), scenario == 0);
        if scenario == 0 {
            assert_eq!(run.root_drag([2., DECK, 3.]), 0.72);
        }
    }
}

#[test]
fn territory_promotes_an_intruder_until_a_plate_breaks_and_replants_the_standard() {
    let (_, mut run) = court(2, &[]);
    run.stand_in(1);
    run.player.z = -9.;
    run.stand_back();
    run.hatch_guardian(3, 0., 10., 0.);
    let mut trail = Spoor::new(1, [0., DECK, 0.], Entry::Hunt);
    trail.claim(CENTRE, 0);
    run.host[0].spoor = Some(trail);
    assert_eq!(run.guard_mark(&run.host[0]), Some(CENTRE));
    run.host[0].mask = 1;
    hunt(&mut run, 1);
    let (point, radius) = run.host[0].spoor.unwrap().territory().unwrap();
    assert_eq!((point, radius), ([0., 10.], 9.5));
}

#[test]
fn mutations_are_seeded_and_commit_their_lanes_before_the_lock() {
    let mut last = 0;
    for level in 0..5 {
        let count = (1..=2048).filter(|&seed| Director::new(seed, 0, level).strain.is_some()).count();
        assert!(count > last && count < 500);
        last = count;
    }
    for form in 0..4 {
        let (_, mut original) = court(1, &[]);
        original.hatch_guardian(form, 0., 12., 0.);
        original.host[0].spoor = Some(Spoor::new(1, [0., DECK, 0.], Entry::Hunt));
        original.host[0].t = 2.;
        original.host[0].cool = crate::tables::LOCK;
        for strain in [Strain::Cinder, Strain::Crystal, Strain::Hollow] {
            let mut run = original.clone();
            run.host[0].spoor.as_mut().unwrap().strain = Some(strain);
            hunt(&mut run, 1);
            let locked = run.host[0].volley.clone().expect("committed");
            assert!(locked.tracks.len() >= 2);
            run.player.x = 9.;
            hunt(&mut run, 10);
            assert_eq!(run.host[0].volley.as_ref().unwrap(), &locked);
        }
    }
}
