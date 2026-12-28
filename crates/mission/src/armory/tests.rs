use super::*;
use crate::json::parse;
use crate::parts::Status;
use crate::tables::{FACTION_KEYS, Kind};
use crate::tick::DT;
use crate::{Act, Command, Event, Held, Input, Options, Profile, Step};

fn fresh() -> Run {
    Run::new(Profile::new_file(), None, Options::default(), 4827)
}

fn fit(run: &mut Run, foundry: Gun, variant: u32, sight: u32) {
    run.act(&Act::Pause);
    run.act(&Act::Armory { foundry, variant, sight });
    run.act(&Act::Pause);
    assert_eq!(run.profile.armory, Loadout::new(foundry, variant, sight));
}

fn range(foundry: Gun, variant: u32) -> Run {
    let mut run = fresh();
    run.act(&Act::ThrowDrill);
    fit(&mut run, foundry, variant, 0);
    run.t = 1.;
    run.pose(Action::Idle);
    run.player.pitch = 0.;
    run.player.y = 1.;
    run.host.clear();
    run
}

fn dummy(run: &mut Run, x: f64, distance: f64) {
    let index = run.spawn(Kind::Husk, x, run.player.z - distance, 0.);
    // The drill has a flat deck, while a normal enemy spawns at the corridor's elevation.
    run.host[index].lift = 0.;
}

fn input(kit: &str) -> Option<Input> {
    let raw = parse(&format!(r#"{{"acts":[{{"armory":{kit}}}]}}"#))?;
    Input::from_json(&raw)
}

#[test]
fn roster_has_twenty_weapons_with_two_variants_each_and_only_valid_sights() {
    let mut names = std::collections::BTreeSet::new();
    let mut combos = 0;
    for gun in FACTION_KEYS {
        for variant in 0..10 {
            let run = range(gun, variant);
            let kit = run.profile.armory.unwrap();
            let state = parse(&run.state_json()).unwrap();
            let readout = state.get("armory").unwrap();
            let name = readout.get("weapon").unwrap().text().unwrap();
            names.insert(name.to_owned());
            assert_eq!(readout.get("variant").unwrap().number(), Some(f64::from(variant)));
            assert_eq!(run.rounds(gun), Some(kit.stats().mag));
            // The two light rifles with a sound for each cadence keep the fast one's apart.
            let own = variant == 0 && matches!(gun, Gun::Jovian | Gun::Saturnian);
            let key = if own { "High".into() } else { (variant % 2).to_string() };
            assert_eq!(run.arms(gun).fx, format!("fire{name}{key}"));
            assert_eq!(run.arms(gun).reload_fx, format!("reload{name}{}", variant % 2));
            assert_eq!(SUPPLY % kit.stats().capacity, 0);
            assert_eq!(MAGAZINE % kit.stats().mag, 0);
            for sight in 0..5 {
                let raw = format!(r#"{{"foundry":"{}","variant":{variant},"sight":{sight}}}"#, gun.name());
                let legal = if variant >= 8 {
                    sight == 0
                } else {
                    sight <= 2
                        || (sight == 3 && !matches!(gun, Gun::Crimson | Gun::Dorset) && (4..=5).contains(&variant))
                };
                assert_eq!(input(&raw).is_some(), legal, "{raw}");
                combos += u32::from(legal);
            }
        }
    }
    assert_eq!(names.len(), 20);
    assert_eq!(combos, 108);
    for value in [
        r#"{"foundry":"Gatling","variant":1,"sight":0}"#,
        r#"{"foundry":"Jovian","variant":10,"sight":0}"#,
        r#"{"foundry":"Dorset","variant":1.5,"sight":0}"#,
        r#"{"foundry":"Crimson","variant":9,"sight":0,"rounds":9}"#,
        r#"{"foundry":"Saturnian","variant":5}"#,
    ] {
        assert!(input(value).is_none(), "{value}");
    }
}

#[test]
fn pickup_precedes_selection_and_loadout_survives_save_and_checkpoint() {
    let mut run = fresh();
    run.profile.alias = "Marlow".into();
    run.profile.starter = Some(Gun::Crimson);
    run.profile.save = Step::Search;
    run.profile.rescue_done = true;
    run.start(Step::Search);
    let choice = Act::Armory { foundry: Gun::Dorset, variant: 8, sight: 0 };
    run.act(&Act::Pause);
    run.act(&choice);
    run.act(&Act::Pause);
    assert!(run.gun.is_none());
    assert!(!run.state_json().contains("armory"));
    run.player.z = 294.;
    run.command(Command::Use);
    assert_eq!(run.gun, Some(Gun::Crimson));
    run.act(&choice);
    assert!(run.profile.armory.is_none());
    fit(&mut run, Gun::Dorset, 8, 0);
    assert_eq!(run.rounds(Gun::Dorset), Some(6));
    assert_eq!(run.rounds(Gun::Crimson), None);
    let saved = run.saved.unwrap();
    assert_eq!(saved.armory, run.profile.armory);
    let mut resumed = Run::new(saved, None, Options::default(), 4827);
    resumed.start(Step::Breach);
    assert_eq!(resumed.gun, Some(Gun::Dorset));
    assert_eq!(resumed.rounds(Gun::Dorset), Some(6));
    assert_eq!(resumed.arms(Gun::Dorset).fx, "fireMarshal0");
    let malformed = resumed.profile.json().replace(r#""sight":0"#, r#""sight":3"#);
    assert_eq!(crate::profile::normalize(&parse(&malformed).unwrap()).unwrap().armory, resumed.profile.armory);
    let mismatch = malformed.replace(r#""starter":"Dorset""#, r#""starter":"Jovian""#);
    assert!(crate::profile::normalize(&parse(&mismatch).unwrap()).unwrap().armory.is_none());
}

#[test]
fn a_longwatch_saved_with_its_fourth_sight_keeps_its_scope() {
    let run = range(Gun::Dorset, 4);
    let saved = run.profile.json().replace(r#""sight":0"#, r#""sight":3"#);
    let kept = crate::profile::normalize(&parse(&saved).unwrap()).unwrap().armory;
    assert_eq!(kept, run.profile.armory);
    assert!(kept.is_some() && Loadout::new(Gun::Dorset, 4, 3).is_none() && Loadout::new(Gun::Jovian, 4, 3).is_some());
}

#[test]
fn neither_swapping_nor_changing_a_sight_refills_magazine_or_reserve() {
    let mut run = range(Gun::Dorset, 3);
    run.shoot();
    let before = run.firearm;
    assert_eq!(run.rounds(Gun::Dorset), Some(47));
    fit(&mut run, Gun::Dorset, 3, 1);
    assert_eq!(before, run.firearm);
    for variant in 0..10 {
        fit(&mut run, Gun::Crimson, variant, 0);
        fit(&mut run, Gun::Jovian, variant, 0);
    }
    fit(&mut run, Gun::Dorset, 3, 0);
    assert_eq!(run.rounds(Gun::Dorset), Some(47));
    assert_eq!(run.firearm.supply, before.supply);
    assert_eq!(run.firearm.next, before.next);
    assert_eq!(run.ammo.len(), 1);
    assert!(run.saved.is_none());
}

#[test]
fn burst_completes_on_release_and_reloads_only_after_the_trigger_deadline() {
    let mut run = range(Gun::Jovian, 1);
    run.step_by(DT, &Held { fire: true, ..Held::default() });
    run.command(Command::Reload);
    assert_eq!(run.rounds(Gun::Jovian), Some(23));
    for _ in 0..12 {
        run.step_by(DT, &Held::default());
    }
    assert_eq!(run.rounds(Gun::Jovian), Some(21));
    assert_eq!(run.firearm.queue, 0);
    assert_ne!(run.action, Action::Reload);
    for _ in 0..21 {
        run.step_by(DT, &Held::default());
    }
    assert_eq!(run.action, Action::Reload);
    assert!(run.events.iter().any(|event| matches!(event, Event::Fx { name: "reloadHorizon1", .. })));
    run.act(&Act::Pause);
    run.act(&Act::Armory { foundry: Gun::Dorset, variant: 8, sight: 0 });
    run.act(&Act::Pause);
    assert_eq!(run.gun, Some(Gun::Jovian));
    for _ in 0..92 {
        run.step_by(DT, &Held::default());
    }
    assert_eq!(run.rounds(Gun::Jovian), Some(24));
    assert_eq!(run.firearm.total(run.profile.armory.unwrap()), 297);
}

#[test]
fn full_auto_uses_fractional_deadlines_and_blade_cancels_queued_rounds() {
    let mut run = range(Gun::Saturnian, 0);
    for _ in 0..60 {
        run.step_by(DT, &Held { fire: true, ..Held::default() });
    }
    assert_eq!(run.rounds(Gun::Saturnian), Some(36 - 13));
    let mut run = range(Gun::Saturnian, 1);
    run.shoot();
    assert_eq!(run.firearm.queue, 2);
    run.command(Command::Blade);
    assert_eq!(run.firearm.queue, 0);
    for _ in 0..60 {
        run.step_by(DT, &Held::default());
    }
    assert_eq!(run.rounds(Gun::Saturnian), Some(23));
}

#[test]
fn crimson_vents_heat_automatically_and_never_restores_spent_charge() {
    let mut run = range(Gun::Crimson, 4);
    for _ in 0..4 {
        run.shoot();
        run.t += 1.;
    }
    let kit = run.profile.armory.unwrap();
    assert_eq!(run.firearm.rounds(kit), 0);
    assert_eq!(run.firearm.total(kit), 46);
    run.step_by(DT, &Held::default());
    assert_eq!(run.action, Action::Reload);
    assert!(run.events.iter().any(|event| matches!(event, Event::Fx { name: "reloadRouge0", .. })));
    for _ in 0..91 {
        run.step_by(DT, &Held::default());
    }
    assert_eq!(run.rounds(Gun::Crimson), Some(4));
    assert_eq!(run.firearm.total(kit), 46);
}

#[test]
fn ranged_damage_is_a_single_transient_contact_in_armory_points() {
    let mut run = range(Gun::Dorset, 0);
    dummy(&mut run, 0., 27.);
    run.shoot();
    let fingerprint = run.fingerprint();
    let mut events = run.drain().into_iter().filter(|event| matches!(event, Event::Damage { .. }));
    let impact = events.next().expect("one contact");
    assert!(events.next().is_none());
    assert!(run.drain().is_empty());
    assert_eq!(run.fingerprint(), fingerprint);

    let mut text = crate::json::Text::default();
    impact.write(&mut crate::json::Writer::new(&mut text));
    let value = parse(&text.0).unwrap();
    let trace = run.trace.unwrap();
    assert_eq!(value.get("kind").unwrap().text(), Some("damage"));
    assert_eq!(value.get("result").unwrap().text(), Some("hit"));
    for (key, expected) in [
        ("id", f64::from(run.host[0].id)),
        ("born", run.t),
        ("x", trace.x),
        ("y", trace.y),
        ("z", trace.z),
        ("amount", 6.75), // 10 points at 1.5 times its rated range.
    ] {
        assert!((value.get(key).unwrap().number().unwrap() - expected).abs() < 1e-8, "{key}");
    }
}

#[test]
fn dorset_pierces_exactly_one_body_in_line_and_respects_aim() {
    let mut run = range(Gun::Dorset, 8);
    for offset in [4., 6., 8.] {
        dummy(&mut run, 0., offset);
    }
    run.shoot();
    assert_eq!(run.host[0].hp, 1.25);
    assert!((run.host[1].hp - (5. - 3.75 * 0.45)).abs() < 1e-8);
    assert_eq!(run.host[2].hp, 5.);
    let hits: Vec<_> = run
        .drain()
        .into_iter()
        .filter_map(|event| match event {
            Event::Damage { id, amount, result, .. } => Some((id, amount, result)),
            _ => None,
        })
        .collect();
    assert_eq!(hits, [(run.host[0].id, 75., "hit"), (run.host[1].id, 33.75, "hit")]);
    let mut run = range(Gun::Dorset, 8);
    dummy(&mut run, 0., 4.);
    dummy(&mut run, 2., 6.);
    run.shoot();
    assert_eq!(run.host[1].hp, 5.);
}

#[test]
fn saturnian_buildup_breaks_on_miss_and_jovian_pressure_recovers() {
    let mut run = range(Gun::Saturnian, 0);
    dummy(&mut run, 0., 4.);
    for _ in 0..3 {
        run.shoot();
        run.t += 0.21;
    }
    assert_eq!(run.firearm.resonance, 3);
    run.player.yaw = 1.;
    run.shoot();
    assert_eq!(run.firearm.resonance, 0);
    let mut run = range(Gun::Jovian, 0);
    let kit = run.profile.armory.unwrap();
    run.shoot();
    assert_eq!(run.firearm.pressure(kit, run.t), 0.);
    assert_eq!(run.firearm.pressure(kit, run.t + 1.), 1.);
    assert!((run.firearm.recoil - 0.36 * 0.65).abs() < 1e-8);
}

#[test]
fn concussion_interrupts_a_close_attack_and_cannot_stunlock() {
    let mut run = range(Gun::Jovian, 7);
    dummy(&mut run, 0., 4.);
    run.host[0].status = Status::Attack;
    run.shoot();
    assert_eq!(run.host[0].hp, 2.);
    assert_eq!(run.host[0].status, Status::Idle);
    assert_eq!(run.host[0].stagger, Some(1.));
    run.t += 0.5;
    run.shoot();
    assert_eq!(run.host[0].stagger, Some(1.));
}

#[test]
fn concussion_takes_a_soldiers_raised_blade_out_of_his_hand() {
    let mut run = range(Gun::Jovian, 7);
    dummy(&mut run, 0., 4.);
    let foe = &mut run.host[0];
    let mut rifle = crate::faction::Rifle::new(foe.id, crate::rank::Class::Light);
    rifle.blade = true;
    (foe.rifle, foe.status, foe.wind, foe.age) = (Some(rifle), Status::Attack, true, 0.4);
    run.shoot();
    assert_eq!(run.host[0].stagger, Some(1.));
    assert!(!run.host[0].rifle.unwrap().blade, "the swing goes on, with nothing left to warn of it");
}

#[test]
fn a_batched_fit_and_resume_round_trips_the_room_save_with_the_gatling_intact() {
    let raw = r#"{"version":3,"alias":"Marin","save":"vault","starter":"Jovian","vaultFrags":1}"#;
    let saved = crate::profile::normalize(&parse(raw).unwrap());
    let mut run = Run::at_title(saved, Options::default(), 4827);
    run.cross();
    assert_eq!(run.gun, Some(Gun::Gatling));
    assert_eq!(run.rounds(Gun::Jovian), Some(24));
    let request =
        parse(r#"{"acts":["pause",{"armory":{"foundry":"Saturnian","variant":5,"sight":3}},"pause"]}"#).unwrap();
    run.tick(&Input::from_json(&request).unwrap());
    assert!(!run.paused);
    assert_eq!(run.gun, Some(Gun::Saturnian));
    assert_eq!(run.rounds(Gun::Jovian), None);
    assert_eq!(run.rounds(Gun::Saturnian), Some(10));
    assert_eq!(run.rounds(Gun::Gatling), Some(72));
    let event = run
        .drain()
        .into_iter()
        .rev()
        .find_map(|event| if let Event::Save { profile } = event { Some(profile) } else { None })
        .unwrap();
    assert!(event.len() <= 8192);
    let restored = crate::profile::normalize(&parse(&event).unwrap()).unwrap();
    assert_eq!(restored.armory, Loadout::new(Gun::Saturnian, 5, 3));
    assert_eq!(restored.save, Step::Vault);
    assert_eq!(restored.vault_frags, Some(1));
    let mut resumed = Run::at_title(Some(restored), Options::default(), 4827);
    resumed.cross();
    assert_eq!(resumed.gun, Some(Gun::Gatling));
    assert_eq!(resumed.arms(Gun::Gatling), Gun::Gatling.arms());
    resumed.command(Command::Primary);
    assert_eq!(resumed.gun, Some(Gun::Saturnian));
    assert_eq!(resumed.arms(Gun::Saturnian).fx, "fireSolstice1");
}

#[test]
fn a_partial_burst_cannot_overdraw_or_refill_before_a_real_reload() {
    let mut run = range(Gun::Jovian, 1);
    let kit = run.profile.armory.unwrap();
    run.firearm.supply = 2 * (SUPPLY / kit.stats().capacity);
    run.load(Gun::Jovian, 2);
    run.shoot();
    assert_eq!(run.firearm.queue, 1);
    for _ in 0..40 {
        run.step_by(DT, &Held { fire: true, ..Held::default() });
    }
    assert_eq!(run.rounds(Gun::Jovian), Some(0));
    assert_eq!(run.firearm.supply, 0);
    assert_eq!(run.action, Action::Idle);
    assert_eq!(run.events.iter().filter(|event| matches!(event, Event::Fx { name: "fireHorizon1", .. })).count(), 2);
    run.resupply_primary(crate::armory::SUPPLY);
    assert_eq!(run.firearm.total(kit), kit.stats().capacity);
    assert_eq!(run.firearm.rounds(kit), 0);
    run.step_by(DT, &Held::default());
    assert_eq!(run.action, Action::Reload);
    assert_eq!(run.rounds(Gun::Jovian), Some(0));
    for _ in 0..92 {
        run.step_by(DT, &Held::default());
    }
    assert_eq!(run.rounds(Gun::Jovian), Some(24));
}

#[test]
fn a_reload_carried_across_the_ring_fills_whichever_kit_is_fitted() {
    for gun in FACTION_KEYS {
        for variant in 0..10 {
            let kit = Loadout::new(gun, variant, 0).unwrap();
            let saved = Profile {
                alias: "Kes".into(),
                save: Step::Vault,
                starter: Some(gun),
                armory: Some(kit),
                ..Profile::new_file()
            };
            let mut run = Run::at_title(Some(saved), Options::default(), 7);
            run.cross();
            run.command(Command::Primary);
            run.pose(Action::Idle);
            for _ in 0..90 {
                run.step_by(DT, &Held { fire: true, ..Held::default() });
            }
            for _ in 0..90 {
                run.step_by(DT, &Held::default());
            }
            run.player.z = -52.;
            run.command(Command::Reload);
            assert_eq!(run.action, Action::Reload, "{}", kit.model().name);
            let mut filmed = false;
            for _ in 0..60 * 8 {
                filmed |= run.step == Step::Awaken;
                let ahead = f64::from(u8::from(run.step == Step::Vault));
                run.step_by(DT, &Held { z: ahead, ..Held::default() });
            }
            assert!(filmed, "the film never played");
            assert_eq!(run.rounds(gun), Some(kit.arms().mag), "{} {variant}", kit.model().name);
        }
    }
}

#[test]
fn every_burst_completes_after_one_press_and_respects_its_group_cooldown() {
    for variant in [1, 2, 5, 9] {
        let raw = format!(r#"{{"foundry":"Jovian","variant":{variant},"archetype":"burst","tuning":{{"rpm":12}}}}"#);
        let kit = Loadout::parse(&parse(&raw).unwrap()).unwrap();
        let mut run = range(Gun::Jovian, variant);
        run.profile.armory = Some(kit);
        run.issue_primary(Gun::Jovian);
        let initial = kit.arms().mag;
        run.step_by(DT, &Held { fire: true, ..Held::default() });
        assert_eq!(run.firearm.queue, 2);
        let first = run.firearm.shot.unwrap();
        assert!((run.firearm.next - first - 180. / kit.stats().rpm).abs() < 1e-6);
        while run.t < first + kit.arms().interval * 2. + DT {
            run.step_by(DT, &Held::default());
        }
        assert_eq!(run.firearm.queue, 0);
        assert_eq!(run.firearm.rounds(kit), initial - 3);
        run.shoot();
        assert_eq!(run.firearm.rounds(kit), initial - 3);
        while run.t + DT < run.firearm.next {
            run.step_by(DT, &Held::default());
        }
        run.step_by(DT, &Held { fire: true, ..Held::default() });
        assert_eq!(run.firearm.rounds(kit), initial - 4);
    }
}

#[test]
fn issued_tuning_reaches_the_shot_the_state_and_the_refit_guard() {
    let raw = parse(
        r#"{"foundry":"Dorset","variant":7,"sight":2,"skin":"glacier","archetype":"high",
        "perks":["Entrenched"],"tuning":{"rpm":10,"damage":25,"range":30,"mag":24,"capacity":25,
        "reload":20,"spread":15,"recoil":20}}"#,
    )
    .unwrap();
    let kit = Loadout::parse(&raw).unwrap();
    let mut run = range(Gun::Dorset, 7);
    run.profile.armory = Some(kit);
    run.issue_primary(Gun::Dorset);
    let arm = kit.arms();
    assert_eq!((arm.mag, kit.stats().capacity), (15, 188));
    assert_eq!(arm.reload, 2. / 1.2);
    assert_eq!(arm.interval, 60. / 250.8);
    assert_eq!((kit.power(), kit.reach()), (47.5, 13.));
    assert_eq!(run.poise(kit), [0.85, 0.8]);
    run.player.motion.low = true;
    assert_eq!(run.poise(kit), [0.85, 0.8 * 0.65]);
    let shot = run.armory_round(kit).unwrap();
    assert_eq!(shot.weight(13.), 47.5);
    assert_eq!(run.firearm.rounds(kit), 14);
    let shown = parse(&run.state_json()).unwrap();
    let armory = shown.get("armory").unwrap();
    assert_eq!(Loadout::parse(armory), Some(kit));
    assert_eq!(armory.get("damage").unwrap().number(), Some(47.5));
    assert_eq!(armory.get("reserve").unwrap().number(), Some(173.));
    run.act(&Act::Pause);
    run.act(&Act::Armory { foundry: Gun::Dorset, variant: 0, sight: 0 });
    run.act(&Act::Armory { foundry: Gun::Dorset, variant: 7, sight: 1 });
    assert_eq!(run.profile.armory, Some(kit));
}

#[test]
fn sight_travel_matches_idle_on_press_release_and_reversal_during_live_fire() {
    for gun in FACTION_KEYS {
        for variant in 0..10 {
            let mut armed = range(gun, variant);
            let mut idle = range(gun, variant);
            let initial = armed.rounds(gun).unwrap();
            for tick in 0..24 {
                let aim = tick < 8 || (10..17).contains(&tick);
                armed.step_by(DT, &Held { aim, fire: true, ..Held::default() });
                idle.step_by(DT, &Held { aim, ..Held::default() });
                assert_eq!(armed.aim, idle.aim, "{gun:?} {variant} tick {tick}");
                if tick == 2 || tick == 16 {
                    assert!(armed.aim > 0.5);
                }
            }
            assert!(armed.aim < 0.5);
            let reports = armed
                .events
                .iter()
                .filter(|event| matches!(event, Event::Fx { name, at: None, .. } if *name == armed.arms(gun).fx))
                .count();
            let spent = initial - armed.rounds(gun).unwrap();
            assert!(spent > 0);
            assert_eq!(reports, spent as usize, "{gun:?} {variant}");
        }
    }
}
