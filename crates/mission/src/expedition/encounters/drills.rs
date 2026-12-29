//! Exercise the live director on an elevated deck. Keep its random stream and the mission's
//! ordinary spawn path, so these checks include delayed creatures and not just a budget formula.
mod behaviors;
mod contract_tests;
mod director;
mod return_line;
use super::*;
use crate::Options;
use crate::armory::Loadout;
use crate::expedition::{Door, Hands, SEATS, Transmitter};
use crate::land::Land;
use crate::land::ground::{self, Ground, Solid};
use crate::operation::Operation;
use crate::squad::Kits;
use crate::tables::Gun;

const CENTRE: Point = [0., 0.];
const DECK: f64 = 15.5;

fn court(crew: usize, parts: &[Solid]) -> (Expedition, Run) {
    let bytes = ground::bytes(&Ground {
        west: -40,
        north: -40,
        side: 81,
        height: &|_, _| DECK,
        flags: &|_, _| 2,
        sides: &[(0., 38.), (90., 38.), (180., 38.), (270., 38.)],
        solids: parts,
    });
    let mut land = Land::read(&bytes).expect("floor");
    land.lead(0., 0., 2.);
    let job = Expedition {
        landing: [0.; 3],
        level: 2,
        exit: Transmitter::new(0., 0., 60.),
        finds: Default::default(),
        outcome: None,
        t: 5.,
        relay: [25., 0.],
        roll: [0., 25.],
        recorder: CENTRE,
        release: [-25., 0.],
        doors: [Door { at: [-22., 0.], axis: 0, solid: 0 }; 3],
        incident: Default::default(),
        charge: None,
        powered: true,
        shortcut: false,
        hands: [Hands::empty(); SEATS],
        site: 0,
        guardian: 0,
        flank: None,
        rooms: Vec::new(),
        director: Default::default(),
        random: Random { state: 81 },
        warning: None,
        waiting: Default::default(),
        quiet: 0.,
        next: 0.,
    };
    let mut run = Run::at_title(None, Options::default(), 1);
    run.deploy(land, Operation::Expedition(Box::new(job.clone())));
    let gun = Loadout::new(Gun::Crimson, 0, 0).expect("issued gun");
    run.muster(&Kits { mates: vec![gun; crew - 1], ..Kits::default() });
    (job, run)
}

fn resolve(job: &mut Expedition, run: &mut Run) -> Breach {
    let breach = job.warning.expect("advertised breach");
    assert_eq!(breach.due, job.t + WARNING);
    job.t = breach.due;
    job.encounters(run);
    breach
}

#[test]
fn every_guardian_visits_every_district_and_keeps_its_clearance_at_every_level_and_size() {
    let mut districts = [0_u8; 9];
    for crew in 1..=SEATS {
        let (mut job, mut run) = court(crew, &[]);
        for seed in 1..=36 {
            job.site = ((seed - 1) % 3) as u16;
            job.guardian = guardian(seed);
            districts[(seed as usize - 1) % 9] |= 1 << job.guardian;
            for level in 0..5 {
                job.level = level;
                job.warn(&mut run, CENTRE, Beat::Recorder);
                let breach = resolve(&mut job, &mut run);
                let boss = &run.host[0];
                assert_eq!((boss.rank, boss.kind, boss.form), (Rank::Boss, Kind::Bulwark, job.guardian));
                assert_eq!([boss.x, boss.z], breach.at);
                assert_eq!(run.host.len(), 1 + crew + level);
                for (i, foe) in run.host.iter().enumerate() {
                    assert_eq!(foe.lift, DECK);
                    assert!(run.vacant(SAFE, |x, z| apart([foe.x, foe.z], [x, z])));
                    for other in &run.host[..i] {
                        let gap = apart([foe.x, foe.z], [other.x, other.z]);
                        assert!(gap >= SHOULDER + if other.kind == Kind::Bulwark { BOSS } else { SHOULDER });
                    }
                }
                run.host.clear();
            }
        }
    }
    assert_eq!(districts, [0b1111; 9]);
}

#[test]
fn a_guardian_with_nowhere_to_come_in_waits_for_somewhere() {
    let (mut job, mut run) = court(1, &[]);
    job.warn(&mut run, [200., 200.], Beat::Recorder);
    job.encounters(&mut run);
    assert!(job.warning.is_none() && job.waiting.len() == 1);
    job.waiting[0].0 = CENTRE;
    job.encounters(&mut run);
    assert_eq!(job.warning.expect("a clear way in").beat, Beat::Recorder);
    assert!(job.waiting.is_empty());
}

#[test]
fn a_first_block_diverts_the_guardian_without_escorts_and_a_second_stops_it() {
    for block in [false, true] {
        let (mut job, mut run) = court(1, &[]);
        job.warn(&mut run, CENTRE, Beat::Recorder);
        let at = job.warning.expect("first").at;
        [run.player.x, run.player.z] = at;
        resolve(&mut job, &mut run);
        assert!(run.host.is_empty());
        let second = job.warning.expect("second");
        assert_eq!(second.beat, Beat::Guardian);
        assert!(apart(at, second.at) >= 7.);
        if block {
            [run.player.x, run.player.z] = second.at;
        }
        resolve(&mut job, &mut run);
        assert!(job.warning.is_none() && job.waiting.is_empty());
        assert_eq!(run.host.len(), usize::from(!block));
        if !block {
            assert_eq!(run.host[0].kind, Kind::Bulwark);
        }
    }
}

#[test]
fn no_guardian_emerges_under_a_low_beam_or_in_another_body() {
    let beam = (0, [0., DECK + 3.7, 0.], [32., 1., 32.], 0.);
    let (mut job, mut run) = court(1, &[beam]);
    assert!(fits(&run, [8., 0.], false));
    job.warn(&mut run, CENTRE, Beat::Recorder);
    assert!(job.warning.is_none());
    let (mut job, mut run) = court(1, &[]);
    job.warn(&mut run, CENTRE, Beat::Recorder);
    let [x, z] = job.warning.expect("first").at;
    run.hatch(Kind::Skitter, Rank::Minor, x, z, 0.2);
    resolve(&mut job, &mut run);
    assert_eq!(run.host.len(), 1);
    let second = resolve(&mut job, &mut run);
    assert!(apart([x, z], second.at) >= BOSS + SHOULDER);
    assert_eq!(run.host[1].kind, Kind::Bulwark);
}

#[test]
fn active_crews_draw_larger_waves_at_faster_intervals_and_closing_the_pad_increases_pressure() {
    for crew in 1..=SEATS {
        let (mut job, mut run) = court(crew, &[]);
        let party = Pressure::at(&run, CENTRE);
        let mut previous = f64::INFINITY;
        for (level, relay) in [4, 7, 9, 11, 12].into_iter().enumerate() {
            job.level = level;
            let interval = party.interval(level, false);
            let closing = party.interval(level, true);
            assert!(interval < previous && closing < interval && closing > WARNING);
            previous = interval;
            assert!(
                party.count(level, Beat::Extraction, Exit::Closing)
                    > party.count(level, Beat::Extraction, Exit::Arriving)
            );
            job.warn(&mut run, CENTRE, Beat::Relay);
            resolve(&mut job, &mut run);
            assert_eq!(run.host.len(), relay + crew - 1);
            assert!(run.host.iter().any(|foe| foe.kind == Kind::Husk));
            assert!(run.host.iter().filter(|foe| foe.rank == Rank::Major).count() <= 1);
            assert!(
                run.host.iter().filter(|foe| foe.flicker.is_some()).count() <= 1 + usize::from(crew == 4 && level >= 3)
            );
            run.host.clear();
        }
    }
}

#[test]
fn a_split_party_does_not_pad_its_numbers_and_reinforcements_cannot_swell_a_warning() {
    let (mut job, mut run) = court(4, &[]);
    run.player.x = 25.;
    job.warn(&mut run, job.relay, Beat::Relay);
    let count = job.warning.expect("one soldier").count;
    assert_eq!(count, 9);
    run.player.x = 0.;
    resolve(&mut job, &mut run);
    assert_eq!(run.host.len(), 9);
    run.host.clear();
    job.warn(&mut run, CENTRE, Beat::Relay);
    assert_eq!(job.warning.expect("four soldiers").count, 12);
    run.player.x = 25.;
    resolve(&mut job, &mut run);
    assert_eq!(run.host.len(), 11);
}

#[test]
fn delayed_reserves_consume_the_ceiling_and_a_nearby_horde_slows_the_next_breach() {
    let (mut job, mut run) = court(1, &[]);
    let limit = job.space(&run);
    for n in 0..limit {
        run.hatch(Kind::Husk, Rank::Lesser, f64::from(n) - 8., 6., 0.2);
    }
    assert_eq!(job.space(&run), 0);
    job.warn(&mut run, CENTRE, Beat::Roll);
    assert!(job.warning.is_none());
    assert_eq!(job.waiting.len(), 1);
    run.host.truncate(10);
    job.encounters(&mut run);
    let next = resolve(&mut job, &mut run);
    assert_eq!(next.count, 2);
    assert_eq!(run.host.len(), 12);
}

#[test]
fn a_shorter_extraction_interval_cannot_cost_a_larger_squad_its_last_wave() {
    // Clear each wave immediately, exposing the cadence without pressure from survivors.
    for share in [1., 0.8] {
        for (level, arrival) in [30., 45., 60., 90., 120.].into_iter().enumerate() {
            let mut previous = 0;
            for crew in 1..=SEATS {
                let (mut job, mut run) = court(crew, &[]);
                job.level = level;
                job.exit = Transmitter::new(0., 0., arrival * share);
                job.exit.call();
                job.next = job.t + 1.;
                let mut total = 0;
                let mut closing = false;
                while !job.exit.tick(crate::tick::DT) {
                    job.t += crate::tick::DT;
                    job.encounters(&mut run);
                    if !run.host.is_empty() {
                        assert!(job.exit.left() > 1.95);
                        closing |= job.exit.phase == Exit::Closing;
                        total += run.host.len();
                        run.host.clear();
                    }
                }
                assert!(closing && total > previous, "level {level} crew {crew} arrival {share} total {total}");
                previous = total;
            }
        }
    }
}

fn hunt(run: &mut Run, steps: usize) {
    for _ in 0..steps {
        run.t += crate::tick::DT;
        run.pursue(crate::tick::DT);
        run.hear_shift();
    }
}

#[test]
fn a_quiet_ward_can_be_passed_or_woken_and_an_unseen_gun_only_gives_a_location() {
    use crate::parts::Action;
    let (mut job, mut run) = court(1, &[]);
    job.site = 0;
    job.warn(&mut run, CENTRE, Beat::Probe);
    resolve(&mut job, &mut run);
    let [x, z] = [run.host[0].x, run.host[0].z];
    hunt(&mut run, 100);
    assert!(run.state_json().contains("\"pursuit\":\"sleep\""));
    assert_eq!([run.host[0].x, run.host[0].z], [x, z]);
    let mut near = run.clone();
    (near.player.x, near.player.z) = (x - 2., z);
    hunt(&mut near, 20);
    assert!(!near.state_json().contains("\"pursuit\":\"sleep\""));
    let before = run.fingerprint();
    run.action = Action::Fire;
    run.act = 0.;
    run.hear_shift();
    assert!(run.state_json().contains("\"pursuit\":\"rise\""));
    assert_ne!(run.fingerprint(), before);
    run.action = Action::Idle;
    hunt(&mut run, 110);
    assert!(apart([x, z], [run.host[0].x, run.host[0].z]) > 0.5);

    let (_, mut dark) = court(1, &[(0, [0., DECK, 4.], [12., 5., 0.8], 0.)]);
    let id = dark.hatch(Kind::Husk, Rank::Minor, 0., 8., 0.);
    dark.host[id].spoor = Some(Spoor::new(0, [0., DECK, 8.], Entry::Dormant));
    dark.action = Action::Fire;
    dark.act = 0.;
    dark.hear_shift();
    dark.action = Action::Idle;
    dark.player.x = 1.;
    hunt(&mut dark, 45);
    let report = dark.host[id].spoor.unwrap();
    assert_eq!(report.goal, [0., DECK, 0.]);
    assert!(!report.follows(0));
    assert!(dark.host[id].z > 4.);
}

#[test]
fn mine_drops_use_real_gravity_only_when_the_space_is_clear_and_never_add_to_a_wave() {
    let (mut job, mut run) = court(1, &[]);
    job.site = 1;
    job.warn(&mut run, CENTRE, Beat::Probe);
    let breach = resolve(&mut job, &mut run);
    assert_eq!(run.host.len(), breach.count as usize);
    assert_eq!(run.host[0].kind, Kind::Skitter);
    let hp = run.player.hp;
    hunt(&mut run, 6);
    assert!(run.host[0].lift > DECK + 2.);
    let high = run.host[0].lift;
    hunt(&mut run, 10);
    assert!(run.host[0].lift < high);
    assert_eq!(run.player.hp, hp);
    hunt(&mut run, 52);
    assert_eq!(run.host[0].lift, DECK);
    let (_, low) = court(1, &[(0, [0., DECK + 2.7, 0.], [8., 0.3, 8.], 0.)]);
    assert!(drop_from(&low, CENTRE).is_none());
}

fn guardian_with_screen(form: u8, material: u8) -> Run {
    let (_, mut run) = court(1, &[(material.into(), [0., DECK, 6.], [4., 2.2, 1.], 0.)]);
    run.hatch_guardian(form, 0., 12., 0.);
    let foe = &mut run.host[0];
    foe.spoor = Some(Spoor::new(1, [0., DECK, 0.], Entry::Hunt));
    foe.cool = crate::tables::LOCK;
    run
}

#[test]
fn the_screen_shelters_its_soldier_through_the_hit_then_the_bulwark_can_advance() {
    for kind in [0, 1] {
        let mut run = guardian_with_screen(0, kind);
        let start = run.player.hp;
        hunt(&mut run, 1);
        if kind == 0 {
            assert!(run.host[0].volley.is_none());
            hunt(&mut run, 120);
            assert!(run.land.as_ref().unwrap().standing(0));
        } else {
            let locked = run.host[0].volley.as_ref().expect("announced screen").clone();
            assert!(locked.tracks[0][0].z > 6.);
            while run.t + crate::tick::DT < locked.finish {
                hunt(&mut run, 1);
                assert!(run.land.as_ref().unwrap().standing(0));
            }
            hunt(&mut run, 2);
            assert!(!run.land.as_ref().unwrap().standing(0));
            assert!(run.guard_mark(&run.host[0]).is_some());
        }
        assert_eq!(run.player.hp, start);
    }
}

#[test]
fn ravager_follows_its_last_report_without_crossing_the_screen() {
    let mut run = guardian_with_screen(1, 0);
    let mut replay = run.clone();
    hunt(&mut run, 100);
    hunt(&mut replay, 100);
    assert_eq!(run.fingerprint(), replay.fingerprint());
    let foe = &run.host[0];
    assert!(foe.gait.unwrap().stride > 0.1);
    assert!(run.land.as_ref().unwrap().free(foe.x, foe.z, BOSS));
    assert!(run.land.as_ref().unwrap().standing(0));
    hunt(&mut run, 250);
    let foe = &run.host[0];
    assert!(foe.round > 0 || run.guard_mark(foe).is_some(), "stalled at {:?}", [foe.x, foe.z]);
}

#[test]
fn the_tyrant_picks_a_real_distant_shooter_and_can_order_more_escorts_after_a_break() {
    for mask in [0_u32, 1, 3] {
        let (_, mut run) = court(2, &[]);
        run.stand_in(1);
        (run.player.x, run.player.z) = (0., -7.);
        run.stand_back();
        run.hatch_guardian(3, 0., 10., 0.);
        run.host[0].spoor = Some(Spoor::new(1, [0., DECK, 0.], Entry::Hunt));
        run.host[0].mask = mask;
        run.host[0].cool = crate::tables::LOCK;
        for x in [-3., -1., 1., 3.] {
            let i = run.hatch(Kind::Husk, Rank::Minor, x, 4., 0.);
            run.host[i].spoor = Some(Spoor::new(1, [0., DECK, 0.], Entry::Hunt));
        }
        hunt(&mut run, 2);
        let count = 2 + mask.count_ones() as usize;
        assert_eq!(run.state_json().matches("\"pursuit\":\"order\"").count(), count);
        assert!(run.host[1..=count].iter().all(|foe| foe.prey == 1));
    }
}

#[test]
fn an_old_graft_grows_into_the_next_lock_and_disappears_from_the_lanes_behind_a_wall() {
    for solid in [false, true] {
        let parts = [(0, [3., DECK, 0.], [1., 3., 3.], 0.)];
        let (_, mut run) = court(1, if solid { &parts } else { &[] });
        run.hatch_guardian(2, 0., 11., 0.);
        let foe = &mut run.host[0];
        foe.spoor = Some(Spoor::new(1, [0., DECK, 0.], Entry::Hunt));
        foe.cool = crate::tables::LOCK;
        hunt(&mut run, 1);
        let lock = run.host[0].volley.as_ref().unwrap().clone();
        while run.t < lock.finish + 0.1 {
            hunt(&mut run, 1);
        }
        assert_eq!(run.host[0].spoor.unwrap().graft, Some(CENTRE));
        run.player.x = 6.;
        while run.host[0].round < 2 && run.t < 9. {
            hunt(&mut run, 1);
        }
        let lock = run.host[0].volley.as_ref().expect("second rake");
        assert_eq!(lock.tracks.iter().any(|pair| pair[1].x.abs() < 0.001 && pair[1].z.abs() < 0.001), !solid);
    }
}

#[test]
fn a_walkway_over_a_breach_is_not_a_block() {
    let (_, mut run) = court(1, &[]);
    assert_eq!(guard(&run, CENTRE), Some("self"));
    run.player.motion.height += 3.8;
    run.player.y += 3.8;
    assert_eq!(guard(&run, CENTRE), None);
}

#[test]
fn companions_honor_a_sleeping_ward_until_the_squad_makes_noise() {
    let (_, mut run) = court(4, &[]);
    let id = run.hatch(Kind::Husk, Rank::Minor, 0., -14., 0.);
    run.host[id].spoor = Some(Spoor::new(0, [0., DECK, 0.], Entry::Dormant));
    let hp = run.host[id].hp;
    for _ in 0..140 {
        run.lead_squad(false, crate::tick::DT);
        hunt(&mut run, 1);
    }
    assert!(run.host[id].spoor.unwrap().sleeping());
    assert_eq!(run.host[id].hp, hp);
    run.action = crate::parts::Action::Fire;
    run.act = 0.;
    run.hear_shift();
    run.action = crate::parts::Action::Idle;
    assert!(!run.host[id].spoor.unwrap().sleeping());
    for _ in 0..140 {
        run.lead_squad(false, crate::tick::DT);
        hunt(&mut run, 1);
    }
    assert!(run.host.get(id).is_none_or(|foe| foe.hp < hp));
}

#[test]
fn bypassed_wards_always_leave_room_for_the_relay_and_the_recorder() {
    for crew in 1..=SEATS {
        let (mut job, mut run) = court(crew, &[]);
        for level in 0..5 {
            job.level = level;
            let limit = job.allowance(&run, Beat::Probe);
            assert!(limit > 0);
            for i in 0..limit {
                let id = run.hatch(Kind::Husk, Rank::Minor, f64::from(i) - 12., -30., 0.);
                run.host[id].spoor = Some(Spoor::new(0, [0., DECK, -30.], Entry::Dormant));
            }
            job.warn(&mut run, CENTRE, Beat::Probe);
            assert!(job.warning.is_none());
            for beat in [Beat::Relay, Beat::Recorder] {
                job.warn(&mut run, CENTRE, beat);
                let expected = Pressure::at(&run, CENTRE).count(level, beat, job.exit.phase);
                assert_eq!(job.warning.take().expect("objective warning").count, expected);
            }
            run.host.clear();
        }
    }
}

#[test]
fn quiet_steps_beside_a_partition_do_not_make_a_target() {
    let (_, mut run) = court(1, &[(0, [0., DECK, 2.], [8., 3.5, 0.5], 0.)]);
    let id = run.hatch(Kind::Husk, Rank::Minor, 0., 4., 0.);
    run.host[id].spoor = Some(Spoor::new(0, [0., DECK, 4.], Entry::Dormant));
    run.player.vx = 1.;
    run.player.motion.low = true;
    hunt(&mut run, 24);
    assert!(run.host[id].spoor.unwrap().sleeping());
    run.player.motion.low = false;
    hunt(&mut run, 24);
    let trace = run.host[id].spoor.unwrap();
    assert!(!trace.sleeping() && !trace.follows(0));
    assert_eq!(trace.goal, [0., DECK, 0.]);
}

#[test]
fn a_shutter_waits_for_a_body_and_leaves_both_doors_open_if_the_threshold_stays_occupied() {
    let (mut job, mut run) = court(1, &[]);
    job.incident = crate::expedition::incident::Incident::plan(1, Some([10., 10.]));
    job.shortcut = true;
    job.incident.copied = true;
    job.incident.intake = true;
    run.player.x = job.doors[0].at[0];
    run.player.z = job.doors[0].at[1];
    job.advance(&mut run);
    let count = run.land.as_ref().expect("test ground").field.count();
    job.t += 12.1;
    job.environment(&mut run, 1. / 60.);
    assert!(job.incident.intake);
    assert_eq!(run.land.as_ref().expect("test ground").field.count(), count);
    let mut clear = job.clone();
    job.t += 8.;
    job.environment(&mut run, 1. / 60.);
    run.player.x = 0.;
    job.environment(&mut run, 1. / 60.);
    assert!(job.incident.intake);
    let feet = [0., DECK, 0.];
    let around = |run: &mut Run| {
        let land = run.land.as_mut().expect("test ground");
        land.chart(0, feet);
        land.walk_to(0, [-23., 0.])
    };
    let straight = around(&mut run);
    clear.environment(&mut run, 1. / 60.);
    assert!(!clear.incident.intake);
    assert_eq!(run.land.as_ref().expect("test ground").field.count(), count + 1);
    // A soldier who has not moved is still made for round the leaf, not through it.
    assert!(around(&mut run) > straight + 1., "{straight}");
}

#[test]
fn floor_effects_are_local_and_air_stops_pulling_once_pressure_equalises() {
    let (mut job, mut run) = court(1, &[]);
    job.incident = crate::expedition::incident::Incident::plan(1, Some([10., 10.]));
    job.incident.copied = true;
    job.incident.intake = true;
    job.advance(&mut run);
    job.t += 13.;
    let wet = [job.roll[0] + 4., job.roll[1]];
    for site in 0..3 {
        job.site = site;
        assert_eq!(job.footing(job.relay, 4.), (4., [0.; 2]));
        let (pace, [drift, lateral]) = job.footing(wet, 4.);
        assert_eq!(lateral, 0.);
        if site == 2 {
            assert!(drift > 0. && drift < 1.35);
            job.t += 10.;
            assert_eq!(job.footing(wet, 4.), (4., [0.; 2]));
        } else {
            assert!(pace < 4. && pace > 2.7);
            assert_eq!(drift, 0.);
        }
    }
    job.incident.isolated = true;
    job.site = 0;
    assert_eq!(job.footing(wet, 4.), (4., [0.; 2]));
}
