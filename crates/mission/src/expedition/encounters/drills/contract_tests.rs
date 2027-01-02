//! Run the input path on a flat court with no door solids. Restore in the
//! middle of every hold and compare the two copies after finishing the work.
use super::*;
use crate::expedition::{Incident, Use};

#[test]
fn squad_guards_the_live_circuit_and_moving_freight() {
    let (mut job, mut run) = court(1, &[]);
    let panel = Some([0., -24.]);
    job.powered = false;
    job.incident = Incident::plan(10, panel);
    assert_eq!(job.squad_objective(), panel);
    job.incident.isolated = true;
    job.shortcut = true;
    assert_eq!(job.squad_objective(), Some(job.roll));
    job.incident.copied = true;
    assert_eq!(job.squad_objective(), Some(job.relay));
    job.incident = Incident::plan(19, panel);
    assert_eq!(job.squad_objective(), panel);
    job.charge = Some(6.);
    assert_eq!(job.squad_objective(), Some(job.relay));
    job.charge = None;
    job.incident = Incident::plan(109, panel);
    job.incident.contract.phase = 2;
    [run.player.x, run.player.z] = job.roll;
    run.player.motion.height = DECK;
    assert_eq!(job.squad_objective(), Some([-4., 25.]));
    job.contract_tick(&mut run, 5.);
    assert_eq!(job.squad_objective(), Some(job.roll));
    job.contract_tick(&mut run, 5.);
    assert_eq!(job.squad_objective(), Some(job.release));
}

#[test]
fn simultaneous_armory_holds_pay_only_the_operator_and_share_one_crate() {
    use crate::profile::Profile;
    use crate::squad::{Commander, Manifest};
    use crate::worlds::Worlds;
    let (mut job, mut field) = court(1, &[]);
    job.incident = Incident::plan(111, Some([0., -24.]));
    let commanders = ["Kestrel", "Marlow", "Pike", "Wren"].map(|alias| {
        let mut profile = Profile::new_file();
        profile.alias = alias.into();
        profile.starter = Some(Gun::Jovian);
        Commander { profile, options: Options::default(), kit: Loadout::new(Gun::Jovian, 0, 0) }
    });
    let manifest = Manifest {
        cargo: None,
        commanders: commanders.into(),
        mates: Vec::new(),
        soldiers: Vec::new(),
        worlds: Worlds::default(),
        minds: Default::default(),
    };
    let land = *field.land.take().expect("court");
    let mut run =
        Run::company(land, Operation::Expedition(Box::new(job.clone())), &manifest, 7).expect("four commanders");
    let packs = [r#"{"width":2,"height":2,"items":[]}"#; SEATS].join(",");
    let money = r#"{"id":"c","kind":"credits","count":1,"width":1,"height":1,"tier":0,"yield":[1,0,0]}"#;
    let cargo = format!(r#"{{"packs":[{packs}],"weapons":[],"supplies":[{money}]}}"#);
    job.finds.load(&crate::json::parse(&cargo).expect("stock"), &[0, 1, 2, 3]).expect("packs");
    for seat in 0..SEATS {
        run.as_commander(seat, |run| {
            [run.player.x, run.player.z] = job.relay;
            run.player.motion.height = DECK;
            assert_eq!(job.offers(run), Some(Use::Site(12)));
        });
    }
    // Seat two reaches the controls half a second ahead of the others.
    for tick in 0..180 {
        for seat in 0..SEATS {
            run.as_commander(seat, |run| job.work(run, seat == 2 || tick >= 30, 1. / 60.));
        }
    }
    assert_eq!(job.incident.contract.phase, 1);
    for seat in 0..SEATS {
        let expected = if seat == 2 { 35 } else { 0 };
        assert_eq!(job.finds.spares(seat, "credits"), [expected, 0, 0]);
        run.as_commander(seat, |run| {
            assert!(run.collect_supplies());
            assert!(!run.collect_supplies());
            assert_eq!(job.offers(run), None);
        });
    }
}

#[test]
fn a_late_soldier_can_open_freight_after_the_call_without_restarting_the_job() {
    for closing in [false, true] {
        let (mut job, mut run) = court(4, &[(0, [-22., DECK, 0.], [0.5, 3.5, 5.], 0.)]);
        job.incident = Incident::plan(119, Some([0., -24.]));
        job.incident.contract.phase = 2;
        job.incident.copied = true;
        job.exit.unlock();
        job.exit.call();
        if closing {
            assert!(!job.exit.tick(60.));
        }
        let before = job.exit;
        [run.player.x, run.player.z] = job.roll;
        assert_eq!(job.offers(&run), None);
        [run.player.x, run.player.z] = job.release;
        assert_eq!(job.offers(&run), Some(Use::Site(33)));
        for _ in 0..180 {
            job.work(&mut run, true, 1. / 60.);
        }
        assert!(job.shortcut);
        assert_eq!(job.exit, before);
        assert_eq!(job.incident.contract.phase, 2);
        assert_eq!(job.offers(&run), None);
    }
}

#[test]
fn the_growth_clock_skips_sealed_openings_and_stops_before_the_relay() {
    use crate::json::{Text, Writer, parse};
    let clock = |job: &Expedition, run: &Run| {
        let mut text = Text::default();
        let mut out = Writer::new(&mut text);
        out.open("", "{");
        job.write_contract(&mut out, None, run);
        out.close("}");
        let state = parse(&text.0).expect("contract snapshot");
        state
            .get("contract")
            .and_then(|contract| contract.get("clock"))
            .and_then(|clock| clock.number())
            .expect("clock")
    };
    for (level, gap) in [52., 46., 40., 35., 30.].into_iter().enumerate() {
        let (mut job, mut run) = court(1, &[]);
        job.level = level;
        job.incident = Incident::plan(120, Some([0., -24.]));
        job.incident.copied = true;
        assert_eq!(clock(&job, &run), gap);
        job.contract_act(&mut run, 23);
        assert_eq!(clock(&job, &run), gap * 2.);
        job.contract_tick(&mut run, gap);
        assert_eq!(clock(&job, &run), gap);
        assert!(job.warning.is_none());
        job.contract_act(&mut run, 25);
        assert_eq!(clock(&job, &run), gap);
        job.contract_act(&mut run, 24);
        assert_eq!(clock(&job, &run), 0.);
        assert_eq!(job.exit.phase, Exit::Locked);
        [run.player.x, run.player.z] = job.relay;
        assert_eq!(job.offers(&run), Some(Use::Site(26)));
    }
}

#[test]
fn restored_work_stays_in_step_for_every_party_and_threat() {
    for (kind, seed, route) in [
        (1, 109, &[1, 2, 4][..]),
        (2, 112, &[6, 7, 8]),
        (3, 110, &[9, 10, 11]),
        (4, 111, &[13, 14, 15]),
        (5, 115, &[18, 16, 17, 19]),
        (6, 117, &[20, 21, 22]),
        (7, 120, &[24, 25, 23, 26]),
        (8, 119, &[27, 28, 29, 30]),
    ] {
        for level in 0..5 {
            for crew in 1..=4 {
                let (mut job, mut run) = court(crew, &[]);
                job.level = level;
                let panel = [0., -24.];
                job.incident = Incident::plan(seed, Some(panel));
                assert_eq!(job.incident.contract.kind, kind);
                let first = match kind {
                    3 => panel,
                    7 => job.roll,
                    _ => job.relay,
                };
                assert_eq!(job.squad_objective(), Some(first));
                job.incident.copied = true;
                job.incident.intake = true;
                job.shortcut = true;
                job.recorder = [-15., -15.];
                for &id in route {
                    let target = match id {
                        1 | 5 | 12 | 16 | 20 | 26 | 27 => job.relay,
                        2 | 7 | 10 | 15 | 18 | 23 | 29 => job.roll,
                        4 | 14 | 21 | 24 | 28 => job.release,
                        6 | 9 | 13 | 17 | 25 => panel,
                        _ => job.recorder,
                    };
                    run.player.x = target[0];
                    run.player.z = target[1];
                    job.work(&mut run, false, 1. / 60.);
                    job.contract_tick(&mut run, 1. / 60.);
                    assert_eq!(job.offers(&run), Some(Use::Site(id)), "{seed} {level} {crew} {id}");
                    for _ in 0..18 {
                        job.work(&mut run, true, 1. / 60.);
                    }
                    let (mut restored, mut remote) = (job.clone(), run.clone());
                    for _ in 0..270 {
                        job.work(&mut run, true, 1. / 60.);
                        restored.work(&mut remote, true, 1. / 60.);
                    }
                    assert_eq!(job, restored);
                    // Idle squad steering uses NaN sentinels. Compare the transmitted state
                    // as well as the authoritative work, which includes timers and rewards.
                    assert_eq!(run.state_json(), remote.state_json(), "{seed} {level} {crew} {id}");
                    if id == 2 {
                        for _ in 0..620 {
                            job.contract_tick(&mut run, 1. / 60.);
                        }
                    }
                    if id == 28 {
                        assert_eq!(job.exit.phase, Exit::Ready);
                    }
                }
                assert_eq!(job.exit.phase, Exit::Ready);
            }
        }
    }
}

#[test]
fn broken_panes_pull_toward_the_breach_on_both_axes_until_the_valves_close() {
    use crate::destruction::field::Kind;
    for [dx, dz] in [[0., -6.], [0., 6.], [-6., 0.], [6., 0.], [3.6, 4.8]] {
        let (mut job, mut run) = court(1, &[]);
        job.incident = Incident::plan(111, Some([0., -24.]));
        job.site = 2;
        let field = &mut run.land.as_mut().expect("court").field;
        let pane = field.count();
        assert!(field.register([dx, DECK + 3.345, dz], [4., 4.59, 0.12], 0., Kind::Bay));
        field.raze(pane);
        job.contract_tick(&mut run, 1. / 60.);
        run.operation = Some(Box::new(Operation::Expedition(Box::new(job.clone()))));
        let idle = crate::Input::default();
        for _ in 0..20 {
            run.tick(&idle);
        }
        let (x, z) = (run.player.x, run.player.z);
        assert!(x * dx + z * dz > 1., "pane [{dx}, {dz}] moved soldier to [{x}, {z}]");
        assert!((x * dz - z * dx).abs() < 1e-6);
        assert!(hypot(&[x, z]) < 0.3);
        let mut expired = job.clone();
        expired.contract_tick(&mut run, 20.);
        assert_eq!(expired.footing(CENTRE, 4.), (4., [0.; 2]));
        [run.player.x, run.player.z] = job.relay;
        assert_eq!(job.offers(&run), Some(Use::Site(12)));
        job.contract_act(&mut run, 12);
        // The relay drops supplies. The same key takes the crate before it can close the valves.
        assert_eq!(job.offers(&run), None);
        assert!(run.collect_supplies());
        assert_eq!(job.offers(&run), Some(Use::Site(31)));
        job.contract_act(&mut run, 31);
        assert_eq!(job.footing(CENTRE, 4.), (4., [0.; 2]));
    }
}

#[test]
fn securing_dead_freight_alerts_the_switch_and_keeps_room_for_extraction() {
    for crew in 1..=SEATS {
        let (mut job, mut run) = court(crew, &[(0, [-22., DECK, 0.], [0.5, 3.5, 5.], 0.)]);
        job.incident = Incident::plan(109, Some([0., -24.]));
        job.incident.contract.phase = 3;
        [run.player.x, run.player.z] = job.release;
        job.contract_act(&mut run, 4);
        assert_eq!(job.warning.expect("freight alarm").from, job.release);
        job.warning = None;
        [run.player.x, run.player.z] = CENTRE;
        for (level, tier) in LEVELS.iter().enumerate() {
            job.level = level;
            job.exit = Transmitter::new(0., 0., 30.);
            let ceiling = job.space(&run);
            for n in 0..job.allowance(&run, Beat::Roll) {
                run.hatch(Kind::Husk, Rank::Minor, f64::from(n) - 16., -30., 0.);
            }
            assert_eq!(job.space(&run), tier.clutch);
            job.exit.call();
            job.next = job.t;
            job.encounters(&mut run);
            let wave = resolve(&mut job, &mut run);
            assert_eq!(wave.beat, Beat::Extraction);
            assert_eq!(run.host.len() as u32, ceiling);
            run.host.clear();
        }
    }
}
