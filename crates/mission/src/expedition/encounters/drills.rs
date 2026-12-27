//! Exercise the live director on an elevated deck. Keep its random stream and the mission's
//! ordinary spawn path, so these checks include delayed creatures and not just a budget formula.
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
        charge: None,
        powered: true,
        shortcut: false,
        hands: [Hands::empty(); SEATS],
        site: 0,
        guardian: 0,
        flank: None,
        rooms: Vec::new(),
        random: Random { state: 81 },
        warning: None,
        waiting: Default::default(),
        quiet: 0.,
        next: 0.,
    };
    let mut run = Run::at_title(None, Options::default(), 1);
    run.deploy(land, Operation::Expedition(job.clone()));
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
