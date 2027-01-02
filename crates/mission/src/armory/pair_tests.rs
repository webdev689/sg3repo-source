use super::*;
use crate::armory::SUPPLY;
use crate::json::{Value, parse};
use crate::land::field;
use crate::operation::Operation;
use crate::squad::{Commander, Kits, Manifest};
use crate::tick::DT;
use crate::worlds::Worlds;
use crate::{Act, Held, Input, Options, Profile};

const ISSUED: &str = r#"{"me":{"foundry":"Dorset","variant":0,"sight":1,"tuning":{}},
    "mates":[],"soldiers":[{"handling":"H7","skill":"","habit":"","conditioning":"",
    "bionics":[],"effects":[],"drills":[],"secondary":{"foundry":"Dorset","variant":8,
    "sight":0,"tuning":{"capacity":25},"skin":"dusk","perks":["Scavenger"]}}]}"#;

fn deploy(raw: &str) -> Run {
    let mut run = Run::at_title(None, Options::default(), 1);
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).unwrap();
    run.deploy(land, sortie);
    run.muster(&Kits::read(raw.as_bytes()).unwrap());
    run.pose(Action::Idle);
    run.t = 1.;
    run
}

fn ready(run: &mut Run) {
    // Let the slower Marshal finish its 0.6 s firing interval as well as the draw.
    for _ in 0..45 {
        run.step_by(DT, &Held::default());
    }
    assert_eq!(run.action, Action::Idle);
}

#[test]
fn only_a_valid_issued_pair_spends_reserve_space() {
    for value in [
        ISSUED.replace("H7", "H3"),
        ISSUED.replace(r#""Dorset","variant":8"#, r#""Gatling","variant":8"#),
        ISSUED.replace(":25", ":66"),
    ] {
        assert!(Kits::read(value.as_bytes()).is_none());
    }
    let single = ISSUED.replace("secondary", "unused");
    for raw in [&single, &single.replace("H7", "H3")] {
        let mut run = deploy(raw);
        assert_eq!(run.supply_left(Gun::Dorset), Some((600, 600)));
        run.command(Command::Secondary);
        assert_eq!(run.action, Action::Idle);
        assert!(!run.state_json().contains("otherArmory"));
    }
    assert!(include_str!("../../../../shared/crew/fieldSources.ts").contains("25% less reserve ammo"));
    let run = deploy(ISSUED);
    assert_eq!(run.supply_left(Gun::Dorset), Some((459, 459)));
    let state = parse(&run.state_json()).unwrap();
    let one = state.get("armory").unwrap();
    let two = state.get("otherArmory").unwrap();
    assert_eq!(one.get("rounds").unwrap().number(), Some(36.));
    assert_eq!(one.get("reserve").unwrap().number(), Some(423.));
    assert_eq!(two.get("rounds").unwrap().number(), Some(6.));
    assert_eq!(two.get("reserve").unwrap().number(), Some(70.));
    assert_eq!(two.get("skin").unwrap().text(), Some("dusk"));
}

#[test]
fn a_primary_from_the_file_pairs_in_solo_and_in_each_company_seat() {
    let mut kits = Kits::read(ISSUED.as_bytes()).unwrap();
    kits.me = None;
    let profile = Profile {
        alias: "Kestrel".into(),
        starter: Some(Gun::Jovian),
        armory: Loadout::new(Gun::Jovian, 1, 0),
        ..Profile::new_file()
    };
    let commander = Commander { profile: profile.clone(), kit: None, options: Options::default() };
    let manifest = Manifest {
        commanders: vec![commander.clone(), commander],
        mates: vec![],
        soldiers: vec![kits.soldiers[0]; 2],
        worlds: Worlds::default(),
        cargo: None,
        minds: Default::default(),
    };
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).unwrap();
    let mut solo = Run::at_title(Some(profile), Options::default(), 1);
    solo.deploy(land.clone(), sortie.clone());
    solo.muster(&kits);
    let mut company = Run::company(land, sortie, &manifest, 7).unwrap();
    let check = |run: &mut Run| {
        assert_eq!(run.supply_left(Gun::Jovian), Some((231, 231)));
        run.command(Command::Secondary);
        assert_eq!(run.supply_left(Gun::Dorset), Some((76, 76)));
        run.command(Command::Primary);
        assert_eq!(run.rounds(Gun::Jovian), Some(24));
    };
    check(&mut solo);
    company.as_commander(0, check);
    company.as_commander(1, check);
}

#[test]
fn a_switch_waits_for_the_throwing_hand_but_leaves_the_flying_grenade_alone() {
    let mut run = deploy(ISSUED);
    run.command(Command::Frag);
    run.command(Command::Secondary);
    assert_eq!(run.action, Action::Frag);
    assert!(!run.other.unwrap().secondary_active);
    for _ in 0..75 {
        run.step_by(DT, &Held::default());
    }
    assert_eq!(run.action, Action::Idle);
    assert!(run.live_frag());
    let flying = run.frag.clone();
    run.command(Command::Secondary);
    assert!(run.other.unwrap().secondary_active);
    assert_eq!(run.frag, flying);
}

#[test]
fn two_copies_from_one_foundry_keep_separate_shots_magazines_and_clocks() {
    for raw in [ISSUED.to_owned(), ISSUED.replace(r#""variant":8"#, r#""variant":0"#)] {
        let mut run = deploy(&raw);
        run.shoot();
        let first = run.firearm;
        assert_eq!(run.rounds(Gun::Dorset), Some(35));
        run.command(Command::Secondary);
        assert_eq!(run.action, Action::Equip);
        assert_eq!(run.firearm, Firearm::default());
        ready(&mut run);
        let kit = run.profile.armory.unwrap();
        let mag = kit.arms().mag;
        assert_eq!(run.rounds(Gun::Dorset), Some(mag));
        run.shoot();
        let second = run.firearm;
        assert_eq!(run.rounds(Gun::Dorset), Some(mag - 1));
        assert_eq!(run.scavenged(100), 125);
        let state = parse(&run.state_json()).unwrap();
        assert_eq!(state.get("armory").unwrap().get("secondaryActive"), Some(&Value::Bool(true)));
        assert_eq!(state.get("otherArmory").unwrap().get("rounds").unwrap().number(), Some(35.));
        run.command(Command::Switch);
        assert_eq!(run.firearm, first);
        assert_eq!(run.rounds(Gun::Dorset), Some(35));
        assert_eq!(run.scavenged(100), 100);
        run.command(Command::Switch);
        assert_eq!(run.firearm, second);
        let result = parse(&run.result_json()).unwrap();
        let Value::Array(team) = result.get("team").unwrap() else { panic!("no team") };
        for key in ["shots", "secondaryShots"] {
            assert_eq!(team[0].get(key).unwrap().number(), Some(1.));
        }
        let mut changed = run.clone();
        changed.other.as_mut().unwrap().firearm.supply -= 1;
        assert_ne!(run.fingerprint(), changed.fingerprint());
    }
}

#[test]
fn support_remains_available_and_can_never_replace_or_refill_a_personal_weapon() {
    let mut run = deploy(ISSUED);
    run.load(Gun::Gatling, 23);
    for turn in [Command::Switch, Command::Secondary] {
        run.command(turn);
        assert!(run.other.unwrap().secondary_active);
        assert_eq!(run.gun, Some(Gun::Dorset));
        run.command(turn);
        assert_eq!(run.gun, Some(Gun::Gatling));
        run.command(Command::Secondary);
        assert_eq!(run.gun, Some(Gun::Dorset));
        assert!(run.other.unwrap().secondary_active);
        run.command(Command::Switch);
        run.command(Command::Switch);
        assert_eq!(run.gun, Some(Gun::Dorset));
        assert!(!run.other.unwrap().secondary_active);
        assert_eq!(run.rounds(Gun::Gatling), Some(23));
    }
}

#[test]
fn charging_and_reloading_stay_with_their_own_guns_and_block_a_switch() {
    let mut run = deploy(&ISSUED.replace(r#""foundry":"Dorset","variant":8"#, r#""foundry":"Crimson","variant":8"#));
    run.shoot();
    ready(&mut run);
    run.command(Command::Reload);
    run.command(Command::Secondary);
    assert_eq!(run.action, Action::Reload);
    assert_eq!(run.gun, Some(Gun::Dorset));
    for _ in 0..155 {
        run.step_by(DT, &Held::default());
    }
    assert_eq!(run.rounds(Gun::Dorset), Some(36));
    assert_eq!(run.supply_left(Gun::Dorset), Some((458, 459)));
    run.command(Command::Secondary);
    ready(&mut run);
    assert_eq!(run.supply_left(Gun::Crimson), Some((75, 75)));
    assert_eq!(run.rounds(Gun::Dorset), None);
    run.shoot();
    run.command(Command::Primary);
    run.stock_up();
    assert_eq!(run.supply_left(Gun::Dorset), Some((459, 459)));
    run.command(Command::Secondary);
    assert_eq!(run.supply_left(Gun::Crimson), Some((75, 75)));
    assert_eq!(run.rounds(Gun::Crimson), Some(5), "a field delivery cannot cool the vent");
    let mut burst = deploy(&ISSUED.replace(r#""variant":0"#, r#""variant":1"#));
    burst.shoot();
    burst.command(Command::Secondary);
    assert_eq!(burst.firearm.queue, 2);
    assert!(!burst.other.unwrap().secondary_active);
}

#[test]
fn a_holstered_gun_takes_drops_and_crates_without_bypassing_the_penalty() {
    let mut run = deploy(ISSUED);
    run.command(Command::Secondary);
    ready(&mut run);
    run.shoot();
    run.command(Command::Primary);
    assert!(run.short_of_rounds());
    assert_eq!(run.scavenged(100), 125);
    assert_eq!(run.resupply_primary(SUPPLY / 5), 1);
    assert!(!run.short_of_rounds());
    run.command(Command::Secondary);
    ready(&mut run);
    assert_eq!(run.rounds(Gun::Dorset), Some(5));
    run.shoot();
    run.command(Command::Primary);
    let mut stock = 2;
    assert!(run.use_ammo_crate(&mut stock));
    assert!(!run.use_ammo_crate(&mut stock));
    assert_eq!(stock, 1);
    run.command(Command::Secondary);
    assert_eq!(run.rounds(Gun::Dorset), Some(6));
    assert_eq!(run.supply_left(Gun::Dorset), Some((76, 76)));
}

fn company(paired: usize) -> Run {
    let kits = Kits::read(ISSUED.as_bytes()).unwrap();
    let mut land = field::land(&[]);
    let sortie = Operation::read(&field::orders(1), &mut land).unwrap();
    let mut profile = Profile::new_file();
    profile.starter = Some(Gun::Dorset);
    let commander = Commander { profile, kit: kits.me, options: Options::default() };
    let mut soldiers = vec![crate::soldier::Soldier::default(); 2];
    soldiers[paired] = kits.soldiers[0];
    let manifest = Manifest {
        commanders: vec![commander.clone(), commander],
        mates: vec![],
        soldiers,
        worlds: Worlds::default(),
        cargo: None,
        minds: Default::default(),
    };
    Run::company(land, sortie, &manifest, 7).unwrap()
}

#[test]
fn company_agreement_includes_a_guests_active_and_stowed_recovery_without_showing_it_to_the_host() {
    let mut run = company(1);
    run.as_commander(1, |guest| {
        guest.pose(Action::Idle);
        guest.shoot();
        assert!(guest.firearm.kick.is_some());
    });
    for stowed in [false, true] {
        if stowed {
            run.as_commander(1, |guest| guest.command(Command::Secondary));
        }
        let mut missing = run.clone();
        missing.as_commander(1, |guest| {
            let gun = if stowed { &mut guest.other.as_mut().unwrap().firearm } else { &mut guest.firearm };
            assert!(gun.kick.take().is_some());
        });
        assert_eq!(run.state_json(), missing.state_json());
        assert_ne!(run.fingerprint(), missing.fingerprint());
        missing.t += 1.;
        let mut settled = run.clone();
        settled.t = missing.t;
        assert_eq!(settled.fingerprint(), missing.fingerprint());
    }
}

#[test]
fn a_company_keeps_the_pair_with_its_commander_and_fingerprints_both_reserves() {
    let mut run = company(1);
    assert!(run.other.is_none());
    run.as_commander(1, |run| {
        run.command(Command::Secondary);
        assert!(run.other.unwrap().secondary_active);
        run.pose(Action::Idle);
        run.shoot();
    });
    assert!(run.other.is_none());
    assert_eq!(run.supply_left(Gun::Dorset), Some((600, 600)));
    let before = run.fingerprint();
    run.as_commander(1, |run| {
        assert_eq!(run.supply_left(Gun::Dorset), Some((75, 76)));
        run.other.as_mut().unwrap().firearm.supply -= 1;
    });
    assert_ne!(before, run.fingerprint());
    let remote_shot = |run: &Run| {
        let state = parse(&run.state_json()).unwrap();
        let Value::Array(mates) = state.get("squad").unwrap().get("mates").unwrap() else { panic!("no mates") };
        mates[0].get("armory").unwrap().get("shot").unwrap().number()
    };
    assert_eq!(remote_shot(&run), Some(0.));
    run.as_commander(1, |run| run.command(Command::Primary));
    assert_eq!(remote_shot(&run), Some(-1.), "the primary never fired");
    run.as_commander(1, |run| run.command(Command::Secondary));
    assert_eq!(remote_shot(&run), Some(0.));
}

#[test]
fn either_commander_can_leave_with_a_secondary_drawn_and_replay_the_same_rounds_on_return() {
    let idle = Input::default();
    let switch = Input { acts: vec![Act::Command(Command::Secondary)], ..Input::default() };
    let fire = Input { held: Held { fire: true, ..Held::default() }, ..Input::default() };
    for seat in 0..2 {
        let play = || {
            let mut run = company(seat);
            for tick in 0..20 {
                let mut inputs = [Some(&idle), Some(&idle), None, None];
                inputs[seat] = match tick {
                    0 | 19 => Some(&switch),
                    15 => Some(&fire),
                    16 => None,
                    _ => Some(&idle),
                };
                run.tick_company(inputs);
            }
            run.as_commander(seat, |run| {
                assert!(run.other.unwrap().secondary_active);
                assert_eq!(run.rounds(Gun::Dorset), Some(5));
                assert_eq!(run.supply_left(Gun::Dorset), Some((75, 76)));
                assert_eq!(run.other.unwrap().firearm, Firearm::default());
            });
            let result = parse(&run.result_json()).unwrap();
            let Value::Array(team) = result.get("team").unwrap() else { panic!("no team") };
            assert_eq!(team[seat].get("secondaryShots").unwrap().number(), Some(1.));
            assert_eq!(team[seat].get("shots").unwrap().number(), Some(0.));
            assert!(team[1 - seat].get("secondaryShots").is_none());
            run.fingerprint()
        };
        assert_eq!(play(), play());
    }
}
