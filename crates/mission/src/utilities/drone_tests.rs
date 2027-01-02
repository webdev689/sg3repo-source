use super::*;
use crate::json::parse;
use crate::land::field;
use crate::parts::Action;
use crate::soldier::Soldier;
use crate::squad::{Commander, Kits, Manifest};
use crate::tick::DT;
use crate::{Act, Command, Held, Input, Options, Profile};

fn record(kind: &str, grade: u32) -> Option<Soldier> {
    let json = format!(
        r#"{{"handling":"","habit":"","conditioning":"","skill":"",
        "drills":[],"effects":[],"bionics":[],"utility":"{kind}","utilityTier":{grade}}}"#
    );
    Soldier::read(&parse(&json).unwrap())
}

fn issue(kind: &str, grade: u32, wall: bool) -> Run {
    let walls = [(0, [0., 12., 144.], [22., 5., 0.5], 0.)];
    let mut land = field::land(if wall { &walls } else { &[] });
    let sortie = Operation::read(&field::orders(1), &mut land).unwrap();
    let mut saved = Profile::new_file();
    saved.alias = "Kestrel".into();
    saved.starter = Some(Gun::Dorset);
    let mut run = Run::new(Profile::new_file(), Some(saved), Options::default(), 2026);
    run.deploy(land, sortie);
    run.muster(&Kits { me: Some(field::kits(1)[0]), soldiers: vec![record(kind, grade).unwrap()], ..Kits::default() });
    run.pose(Action::Idle);
    run.host.clear();
    run
}

fn deploy(run: &mut Run) {
    run.command(Command::Utility);
    assert!(run.patch.is_some());
    for _ in 0..70 {
        run.step_by(DT, &Held::default());
    }
    assert!(run.patch.is_none());
    assert!(!run.soldier.medkit());
    assert_eq!(run.profile.haul.field.medkit, [0; 5]);
}

fn advance(run: &mut Run, ticks: usize) {
    for _ in 0..ticks {
        run.t += DT;
        run.advance_drone(DT);
    }
}

#[test]
fn crates_are_rechecked_at_contact_and_only_the_confirmed_use_spends_one() {
    assert!(record("ammoCrate", 3).is_none());
    for grade in 0..=2 {
        let mut run = issue("ammoCrate", grade, false);
        run.command(Command::Utility);
        assert!(run.patch.is_none());
        run.shoot();
        run.command(Command::Utility);
        assert!(run.patch.is_some());
        run.resupply_primary(crate::armory::SUPPLY);
        run.t += 1.2;
        run.advance_patch();
        assert_eq!(run.soldier.issue().unwrap().stock, grade + 1);
        assert!(!run.state_json().contains("utilityConfirmation"));
        for left in (0..=grade).rev() {
            run.pose(Action::Idle);
            run.shoot();
            deploy(&mut run);
            assert!(!run.can_use_ammo_crate(1));
            assert_eq!(run.soldier.issue().unwrap().stock, left);
            assert!(run.state_json().contains(r#""utilityConfirmation":{"kind":"ammoCrate""#));
        }
        run.issue_patches();
        run.shoot();
        run.command(Command::Utility);
        assert!(run.patch.is_none());
        assert!(run.state_json().contains(r#""stock":0,"item":{"kind":"ammoCrate""#));
    }
}

#[test]
fn a_med_drone_follows_and_debits_only_hp_restored_including_a_partial_last_pulse() {
    for grade in 0..=2 {
        let mut run = issue("medDrone", grade, false);
        deploy(&mut run);
        let told = (run.repair, run.amount);
        let reserve = 50. * f64::from(grade + 1);
        let initial = run.drone.unwrap();
        assert_eq!(initial.remaining, reserve);
        run.player.x += 2.;
        advance(&mut run, 30);
        let waiting = run.drone.unwrap();
        assert!(waiting.at[0] - initial.at[0] > 1.5 && !waiting.linked);
        assert_eq!(waiting.remaining, reserve);
        run.player.hp = 99.5;
        advance(&mut run, 15);
        assert_eq!(run.player.hp, 100.);
        assert_eq!(run.drone.unwrap().remaining, reserve - 0.5);
        assert!(run.state_json().contains(r#""healing":true"#));
        advance(&mut run, 15);
        assert!(!run.drone.unwrap().linked);
        let mut recovered = 0.5;
        while run.drone.is_some_and(|drone| drone.spent.is_none()) {
            run.player.hp = 30.;
            advance(&mut run, 15);
            recovered += run.player.hp - 30.;
        }
        assert_eq!(recovered, reserve);
        assert_eq!((run.repair, run.amount), told, "its pulses keep a trauma kit's notice up");
        assert!(run.drone.unwrap().spent.is_some());
        advance(&mut run, 32);
        assert!(run.drone.is_none());
        run.command(Command::Utility);
        assert!(run.patch.is_none());
    }
}

#[test]
fn a_drone_flies_at_the_right_shoulder_clear_of_the_health_panel_and_holds_still_by_a_wall() {
    use core::f64::consts::FRAC_PI_2;
    for kind in ["medDrone", "supportDrone"] {
        let mut run = issue(kind, 0, false);
        deploy(&mut run);
        for yaw in [0., FRAC_PI_2, 2.5] {
            run.player.yaw = yaw;
            advance(&mut run, 120);
            let (me, [x, y, z]) = (run.player, run.drone.unwrap().at);
            let (sin, cos) = (libm::sin(yaw), libm::cos(yaw));
            let across = (x - me.x) * cos + (z - me.z) * sin;
            let ahead = (x - me.x) * sin - (z - me.z) * cos;
            for (is, should) in [(across, 1.08), (ahead, 1.4), (y - me.y, 0.55)] {
                assert!((is - should).abs() < 1e-3, "{kind} at {yaw}: {is} for {should}");
            }
        }
        // The wall runs from z 143.5 to 144.5. Stand by it and look along it, with the wall on the right: the drone
        // draws near and holds still, in view until there is no room for it.
        for (gap, share) in [(1.2, 1.), (0.9, 0.75), (0.7, 0.5), (0.5, 0.)] {
            let mut run = issue(kind, 0, true);
            deploy(&mut run);
            (run.player.x, run.player.z, run.player.yaw) = (0., 144.5 + gap, -FRAC_PI_2);
            advance(&mut run, 120);
            for _ in 0..12 {
                advance(&mut run, 1);
                let (me, [x, y, z]) = (run.player, run.drone.unwrap().at);
                let across = if share > 0. { 1.08 * share } else { 0.42 };
                assert!((me.z - z - across).abs() < 1e-3, "{kind} {gap} from a wall: {}", me.z - z);
                assert!((me.x - x - 1.4 * share).abs() < 1e-3 && y > me.y, "{kind} {gap} from a wall");
            }
        }
    }
}

#[test]
fn drones_use_the_shared_cancel_clock_and_never_heal_a_casualty() {
    let mut run = issue("medDrone", 1, false);
    run.command(Command::Utility);
    run.command(Command::Frag);
    run.advance_patch();
    assert!(run.drone.is_none() && run.patch.is_none());
    assert_eq!(run.soldier.issue().unwrap().stock, 1);
    run.pose(Action::Idle);
    deploy(&mut run);
    let before = run.drone;
    run.paused = true;
    run.step_by(DT, &Held::default());
    assert_eq!(run.drone, before);
    run.paused = false;
    run.player.hp = 0.;
    advance(&mut run, 1);
    assert!(run.drone.unwrap().spent.is_some());
    assert_eq!(run.player.hp, 0.);
}

#[test]
fn the_gun_checks_range_sight_and_life_then_resolves_even_its_final_round() {
    for grade in 0..=2 {
        let mut run = issue("supportDrone", grade, true);
        deploy(&mut run);
        let ammunition = 30 * (grade + 1);
        let covered = run.spawn(Kind::Husk, 0., 140., 0.);
        let too_far = run.spawn(Kind::Husk, 45., 150., 0.);
        let hidden = run.spawn(Kind::Husk, 3., 149., 4.);
        let dead = run.spawn(Kind::Husk, 2., 150., 0.);
        run.host[dead].hp = 0.;
        let gone = run.spawn(Kind::Husk, -6., 149., 0.);
        run.host[gone].ordeal.gone = Some((run.t, false));
        let before = run.host.clone();
        advance(&mut run, 60);
        assert_eq!(run.drone.unwrap().remaining, f64::from(ammunition));
        for index in [covered, too_far, hidden, dead, gone] {
            assert_eq!(before[index].hp, run.host[index].hp);
        }
        let target = run.spawn(Kind::Husk, -10., 149., 0.);
        run.host[target].hp = 1000.;
        let rounds = run.rounds(Gun::Dorset);
        for n in 1..=ammunition {
            let previous = run.host[target].hp;
            advance(&mut run, 15);
            assert!(run.host[target].hp < previous);
            assert_eq!(run.drone.unwrap().remaining, f64::from(ammunition - n));
        }
        assert_eq!(run.rounds(Gun::Dorset), rounds);
        assert!(run.drone.unwrap().spent.is_some() && run.drone.unwrap().trace.is_some());
        let after = run.host[target].hp;
        advance(&mut run, 31);
        assert!(run.drone.is_none());
        assert_eq!(run.host[target].hp, after);
    }
}

#[test]
fn both_kinds_expire_even_with_an_untouched_reserve() {
    for kind in ["medDrone", "supportDrone"] {
        let mut run = issue(kind, 2, false);
        deploy(&mut run);
        advance(&mut run, 2680);
        assert!(run.drone.unwrap().spent.is_none());
        advance(&mut run, 20);
        assert!(run.drone.unwrap().spent.is_some());
        advance(&mut run, 31);
        assert!(run.drone.is_none());
    }
}

fn company() -> Run {
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).unwrap();
    let mut profile = Profile::new_file();
    profile.alias = "Kestrel".into();
    profile.starter = Some(Gun::Dorset);
    let commander = Commander { kit: Some(field::kits(1)[0]), options: Options::default(), profile };
    let manifest = Manifest {
        cargo: None,
        commanders: vec![commander; 2],
        mates: vec![],
        worlds: Default::default(),
        soldiers: vec![record("supportDrone", 1).unwrap(), record("medDrone", 2).unwrap()],
        minds: Default::default(),
    };
    Run::company(land, sortie, &manifest, 17).unwrap()
}

#[test]
fn a_company_keeps_each_flight_with_its_owner_across_a_disconnect_and_replay() {
    let mut run = company();
    run.player.hp = 55.;
    run.as_commander(1, |actor| actor.player.hp = 60.);
    let idle = Input { held: Held::default(), look: None, acts: vec![] };
    let press = Input { acts: vec![Act::Command(Command::Utility)], ..idle.clone() };
    let mut replay = run.clone();
    for tick in 0..155 {
        let action = if tick == 1 || tick == 130 { &press } else { &idle };
        let inputs = [Some(action), (!(90..118).contains(&tick)).then_some(action), None, None];
        run.tick_company(inputs);
        replay.tick_company(inputs);
    }
    assert_eq!(run.fingerprint(), replay.fingerprint());
    assert_eq!(run.drone.unwrap().remaining, 60.);
    assert_eq!(run.player.hp, 55.);
    run.seen_by(1, |actor| {
        assert!(actor.player.hp > 60.);
        assert_eq!(actor.drone.unwrap().remaining, 150. - (actor.player.hp - 60.));
        assert_eq!(actor.soldier.issue().unwrap().stock, 0);
        let view = actor.state_json();
        assert!(view.contains(r#""drone":{"kind":"medDrone""#));
        assert!(view.contains(r#""drone":{"kind":"supportDrone""#));
    });
}

#[test]
fn vehicles_suspend_both_payloads_without_freezing_or_resetting_the_flight() {
    use crate::vehicle::{Frame, Vehicle};
    for kind in ["medDrone", "supportDrone"] {
        let mut run = issue(kind, 1, false);
        deploy(&mut run);
        let target = run.spawn(Kind::Husk, -10., 149., 0.);
        run.host[target].hp = 300.;
        run.player.hp = 55.;
        advance(&mut run, 15);
        let before = run.drone.unwrap();
        let health = (run.player.hp, run.host[target].hp);
        assert_eq!(before.linked, kind == "medDrone");
        let me = run.player;
        run.vehicles.push(Vehicle::new(401, Frame::Panther, None, [me.x, me.motion.height, me.z], 0.));
        run.take_gun(401);
        assert!(run.gunner.is_some());
        advance(&mut run, 1);
        assert!(!run.drone.unwrap().linked);
        advance(&mut run, 119);
        let riding = run.drone.unwrap();
        assert_eq!((riding.remaining, riding.until), (before.remaining, before.until));
        assert_eq!((run.player.hp, run.host[target].hp), health);
        run.leave_gun();
        run.player = me;
        run.vehicles.clear();
        advance(&mut run, 30);
        let back = run.drone.unwrap();
        assert!(back.remaining < before.remaining);
        assert_eq!(back.until, before.until);
    }
}

#[test]
fn support_holds_fire_for_friendly_patrols_in_both_defense_and_open_operations() {
    use crate::conquest::tests::deployed;
    use crate::front::tests::{map, orders};
    for hold in [false, true] {
        let mut run = deployed(&mut map(), &orders(hold, 1, Some(0)));
        run.muster(&Kits { soldiers: vec![record("supportDrone", 0).unwrap()], ..Kits::default() });
        deploy(&mut run);
        let friend = run.front.as_ref().unwrap().line().next().unwrap();
        let (x, z) = (friend.x, friend.z);
        run.host.clear();
        run.vehicles.clear();
        run.player.x = x + 4.92;
        run.player.z = z + 1.4;
        run.player.yaw = 0.;
        advance(&mut run, 60);
        let enemy = run.spawn(Kind::Husk, x - 3., z, 0.);
        let hp = run.host[enemy].hp;
        let rounds = run.drone.unwrap().remaining;
        advance(&mut run, 30);
        assert_eq!((run.host[enemy].hp, run.drone.unwrap().remaining), (hp, rounds));
        run.front = None;
        advance(&mut run, 15);
        assert!(run.host[enemy].hp < hp);
        assert_eq!(run.drone.unwrap().remaining, rounds - 1.);
    }
}

#[test]
fn a_round_while_away_keeps_the_kill_with_the_owner_and_gives_no_rifle_experience() {
    let mut run = company();
    let idle = Input::default();
    let press = Input { acts: vec![Act::Command(Command::Utility)], ..idle.clone() };
    run.tick_company([Some(&press), Some(&idle), None, None]);
    for _ in 0..70 {
        run.tick_company([Some(&idle), Some(&idle), None, None]);
    }
    run.host.clear();
    run.as_commander(1, |actor| actor.player.x = 12.);
    let target = run.spawn(Kind::Husk, -10., 149., 0.);
    run.host[target].hp = 0.1;
    for _ in 0..15 {
        run.tick_company([None, Some(&idle), None, None]);
    }
    assert_eq!(run.seen_by(0, |actor| actor.kills), 1);
    run.tick_company([Some(&idle), Some(&idle), None, None]);
    assert_eq!(run.seen_by(0, |actor| actor.kills), 1);
    assert_eq!(run.seen_by(1, |actor| actor.kills), 0);
    assert!(run.result_json().contains(r#""kills":1,"shots":0"#));
}
