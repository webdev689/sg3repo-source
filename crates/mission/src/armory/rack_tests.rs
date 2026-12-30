use super::*;
use crate::json::{Value, parse};
use crate::profile::Intro;
use crate::{Act, Command, Event, Held, Input, Options, Profile, Step};
use core::f64::consts::PI;

fn search(seed: u32) -> Run {
    let mut file = Profile::new_file();
    file.alias = "SearchFour".into();
    file.intro = Some(Intro::new(seed));
    file.rescue_done = true;
    let mut run = Run::new(file, None, Options::default(), 17);
    run.start(Step::Search);
    // These tests start at the demolition locker, past both melee encounters.
    run.hollow = None;
    run.reset_player(304., 0.);
    run.tick(&Input::default());
    run
}

fn rack(run: &Run) -> Value {
    parse(&run.state_json()).unwrap().get("rack").unwrap().clone()
}

fn wait(run: &mut Run, ticks: usize) {
    for _ in 0..ticks {
        run.tick(&Input::default());
    }
}

fn breach(run: &mut Run) {
    run.player.yaw = 0.;
    run.player.pitch = -0.18;
    run.command(Command::Frag);
    wait(run, 130);
    assert!(run.rack_at.is_some());
    assert_eq!(run.breach_at, None);
}

fn face(run: &mut Run, slot: usize) {
    let (x, z) = mount(slot);
    run.player.x = x.signum() * 1.96;
    run.player.z = z;
    run.player.yaw = x.signum() * PI / 2.;
}

fn issued(slot: usize) -> Run {
    let mut run = search(71);
    breach(&mut run);
    wait(&mut run, 72);
    face(&mut run, slot);
    run.command(Command::Use);
    assert_eq!(run.profile.armory, Some(stock(71)[slot]));
    run
}

#[test]
fn every_seed_offers_a_valid_kit_of_every_type_and_every_maker_without_duplicates() {
    for seed in (0..128).map(|n: u32| n.wrapping_mul(0x9e37_79b9)) {
        let kits = stock(seed);
        assert_eq!(kits, stock(seed));
        assert_ne!(kits, stock(seed + 1));
        for foundry in FACTION_KEYS {
            assert!(kits.iter().any(|kit| kit.foundry == foundry));
        }
        for (index, kit) in kits.iter().enumerate() {
            assert_eq!(Loadout::new(kit.foundry, index as u32, kit.sight), Some(*kit));
            assert!(kits[..index].iter().all(|other| other.model().name != kit.model().name));
        }
    }
}

#[test]
fn the_weld_stops_a_sprint_jump_and_a_ray_without_showing_what_is_behind_it() {
    let mut run = search(4);
    let input = Input { held: Held { z: 1., sprint: true, ..Held::default() }, ..Input::default() };
    run.command(Command::Jump);
    for _ in 0..90 {
        run.tick(&input);
    }
    assert!((300.5..300.7).contains(&run.player.z));
    assert_eq!(run.scout_at, None);
    assert!(run.host.is_empty());
    assert_eq!(rack(&run).get("slots"), Some(&Value::Array(vec![])));
    assert!(run.wall_hit([0., 1.6, 304.], [0., 0., -1.], 10.).is_some());
    assert_eq!(run.wall_at(0., 300., 0.), 4.83);
    assert_eq!(run.wall_at(-3., 294., 0.), 3.3);
    assert_eq!(run.wall_at(3., 294., 0.), 3.3);
    assert_eq!(run.wall_at(0., 294., 0.), 0.);

    // Even pressed against the weld, a real throw rebounds and the blast reaches the seam.
    run.player.pitch = 0.;
    run.command(Command::Frag);
    wait(&mut run, 130);
    assert_eq!(run.player.hp, 100.);
    assert!(run.frag.as_ref().unwrap().hits.iter().any(|hit| hit.z < 300.3));
    assert_eq!(run.wall_at(0., 300., 0.), 0.);
    assert_eq!(run.wall_hit([0., 1.6, 304.], [0., 0., -1.], 10.), None);
    assert!(run.wall_hit([0., 1.6, 294.], [0., 0., -1.], 12.).is_some());
    assert_eq!(run.scout_at, None);
    for _ in 0..50 {
        run.tick(&input);
    }
    assert!(run.scout_at.is_some());
    assert_eq!(run.host.len(), 2);
    assert!(run.player.z < 298.);
}

#[test]
fn a_miss_refills_one_charge_after_the_fuse_but_a_success_ends_the_supply() {
    let mut run = search(52);
    assert!(run.gun.is_none() && run.can_frag());
    run.player.yaw = PI;
    run.command(Command::Frag);
    wait(&mut run, 75);
    assert_eq!(run.frags, 0);
    assert!(run.live_frag());
    assert!(!run.can_frag());
    wait(&mut run, 110);
    assert!(run.rack_closed());
    assert_eq!(run.frags, 1);
    assert_eq!(run.player.hp, 100.);
    breach(&mut run);
    wait(&mut run, 90);
    assert_eq!(run.frags, 0);
    assert!(!run.can_frag());
    assert_eq!(run.player.hp, 100.);
}

#[test]
fn streaming_the_blast_opens_routes_to_every_mount_but_keeps_the_pressure_shutter_closed() {
    use crate::foes::mesh::{Body, Wreck, at, colliders};
    use crate::navigation::{Bounds, Flow, Stream, TileMap, Travel};

    let mut run = search(17);
    let bounds = Bounds { min_x: -4., max_x: 4., min_y: 280., max_y: 308. };
    let mut stream = Stream::new(TileMap::new(bounds, Body::Soldier.agent(), 16).unwrap());
    stream.focus(bounds);
    for open in [false, true] {
        if open {
            breach(&mut run);
        }
        stream.sync(&colliders(&run));
        assert!(stream.pending() > 0);
        stream.advance(&Wreck, usize::MAX);
        assert_eq!(stream.failed(), 0);
        let map = stream.map();
        let start = map.cell(at(0., 304.)).unwrap();
        let flow = Flow::from(map, start, &Travel::default()).unwrap();
        for index in 0..SLOTS {
            let (x, z) = mount(index);
            let goal = map.cell(at(x.signum() * 1.96, z)).unwrap();
            assert_eq!(flow.path(map, goal).is_some(), open, "mount {index}");
        }
        let beyond = map.cell(at(0., 282.)).unwrap();
        assert!(flow.path(map, beyond).is_none());
    }
}

#[test]
fn neither_the_paused_menu_nor_the_old_aisle_pickup_can_skip_the_wall_or_select_a_frame() {
    let mut run = search(99);
    run.act(&Act::Pause);
    run.act(&Act::Armory { foundry: Gun::Crimson, variant: 0, sight: 0 });
    run.act(&Act::Pause);
    run.reset_player(294., 0.);
    run.command(Command::Use);
    assert_eq!(run.step, Step::Search);
    assert_eq!(run.gun, None);
    assert_eq!(run.profile.armory, None);
    run.reset_player(304., 0.);
    breach(&mut run);
    run.reset_player(294., 0.);
    run.command(Command::Use);
    assert_eq!(run.step, Step::Search);
    assert_eq!(run.gun, None);
    assert_eq!(rack(&run).get("near"), Some(&Value::Number(-1.)));
}

#[test]
fn every_mount_issues_exactly_its_displayed_weapon_and_survives_the_checkpoint() {
    for (index, kit) in stock(71).into_iter().enumerate() {
        let mut run = search(71);
        breach(&mut run);
        wait(&mut run, 72);
        let (x, z) = mount(index);
        run.reset_player(z, x.signum() * 1.96);
        run.tick(&Input::default());
        let before = run.random;
        let display = rack(&run);
        assert_eq!(run.random, before);
        assert_eq!(display.get("near"), Some(&Value::Number(index as f64)));
        assert_eq!(display.get("taken"), Some(&Value::Number(-1.)));
        let Some(Value::Array(slots)) = display.get("slots") else { panic!("no weapon display") };
        assert_eq!(slots.len(), SLOTS);
        assert_eq!(slots[index].get("weapon").unwrap().text(), Some(kit.model().name));
        assert_eq!(Loadout::read(&slots[index], Some(kit.foundry)), Some(kit));
        run.command(Command::Use);
        assert_eq!(run.step, Step::Breach);
        assert_eq!(run.frags, 2);
        assert_eq!(run.gun, Some(kit.foundry));
        assert_eq!(run.profile.armory, Some(kit));
        assert_eq!(run.rounds(kit.foundry), Some(kit.stats().mag));
        assert_eq!(run.breach_at, None);
        assert_eq!(run.wall_at(-21., 196., 0.), 4.83);
        let file = run.saved.clone().unwrap();
        assert_eq!(file.save, Step::Breach);
        assert_eq!(file.intro.as_ref().unwrap().rack, Some(index as u32));
        run.mount(file.normalized().unwrap(), Step::Breach);
        assert_eq!(run.gun, Some(kit.foundry));
        assert_eq!(run.profile.armory, Some(kit));
        assert_eq!(run.wall_at(0., 300., 0.), 0.);
        let restored = rack(&run);
        assert!(display.get("opening").is_some());
        assert_eq!(restored.get("opening"), display.get("opening"));
        assert_eq!(restored.get("slots"), display.get("slots"));
        assert_eq!(restored.get("taken"), Some(&Value::Number(index as f64)));
        face(&mut run, index ^ 1);
        assert_eq!(run.rack_at, None);
        assert_eq!(run.near_mount(), Some(index ^ 1));
        run.command(Command::Use);
        assert_eq!(run.profile.armory, Some(stock(71)[index ^ 1]));
        assert_eq!(run.near_mount(), None);
        face(&mut run, index);
        wait(&mut run, 14);
        run.command(Command::Use);
        assert_eq!(run.profile.armory, Some(kit));
        assert_eq!(rack(&run).get("near"), Some(&Value::Number(-1.)));
        assert_eq!(run.saved.as_ref().unwrap().intro.as_ref().unwrap().rack, Some(index as u32));
        assert!(!run.profile.json().contains("rackFits"));
    }
}

#[test]
fn a_paused_refit_moves_the_vacancy_to_the_carried_variant_even_on_older_saves() {
    let mut run = search(83544);
    breach(&mut run);
    wait(&mut run, 72);
    run.reset_player(298.2, -1.96);
    run.command(Command::Use);
    let issued = rack(&run);
    assert_eq!(issued.get("taken"), Some(&Value::Number(0.)));
    run.act(&Act::Pause);
    run.act(&Act::Armory { foundry: Gun::Dorset, variant: 8, sight: 0 });
    let file = run.saved.clone().unwrap();
    assert_eq!(file.armory, Loadout::new(Gun::Dorset, 8, 0));
    let mut old = file.clone();
    old.intro.as_mut().unwrap().rack = Some(0);
    assert_eq!(old.normalized().as_ref(), Some(&file));
    run.mount(file, Step::Breach);
    let restored = rack(&run);
    assert_eq!(restored.get("taken"), Some(&Value::Number(8.)));
    assert_eq!(restored.get("slots"), issued.get("slots"));
    assert_eq!(run.gun, Some(Gun::Dorset));
}

#[test]
fn a_returned_custom_kit_keeps_its_foundry_and_optic_until_taken_back() {
    let mut run = issued(0);
    let custom = Loadout::new(Gun::Jovian, 4, 3).unwrap();
    assert_ne!(custom, stock(71)[4]);
    run.act(&Act::Pause);
    run.act(&Act::Armory { foundry: custom.foundry, variant: custom.variant, sight: custom.sight });
    run.act(&Act::Pause);
    assert!(!run.profile.json().contains("rackFits"));
    face(&mut run, 0);
    wait(&mut run, 14);
    run.command(Command::Use);
    let file = run.saved.clone().unwrap();
    assert_eq!(file.intro.as_ref().unwrap().rack_fits, [custom]);
    assert_eq!(file.normalized().as_ref(), Some(&file));
    run.mount(file, Step::Breach);
    let display = rack(&run);
    let Some(Value::Array(slots)) = display.get("slots") else { panic!("missing rack") };
    assert_eq!(Loadout::read(&slots[4], Some(custom.foundry)), Some(custom));
    assert_eq!(slots[4].get("weapon").unwrap().text(), Some(custom.model().name));
    face(&mut run, 4);
    run.command(Command::Use);
    assert_eq!(run.profile.armory, Some(custom));
    assert!(!run.saved.as_ref().unwrap().json().contains("rackFits"));
}

#[test]
fn a_longwatch_left_on_the_wall_with_its_old_fourth_sight_keeps_the_file_and_its_scope() {
    let mut file = issued(0).saved.unwrap();
    for variant in [4, 5] {
        let old = Loadout { sight: 3, ..Loadout::new(Gun::Dorset, variant, 0).unwrap() };
        file.intro.as_mut().unwrap().rack_fits = vec![old];
        assert!(file.json().contains(&format!(r#""variant":{variant},"sight":3"#)));
        let read = file.normalized().expect("the commander is still read");
        let scope = Loadout::new(Gun::Dorset, variant, 0).unwrap();
        let hung = [scope].into_iter().filter(|kit| *kit != stock(71)[variant as usize]).collect::<Vec<_>>();
        assert_eq!(read.intro.unwrap().rack_fits, hung);
    }
}

#[test]
fn a_corrupt_wall_cannot_duplicate_a_carried_kit_a_mount_or_an_illegal_sight() {
    let mut file = issued(0).saved.unwrap();
    let returned = Loadout::new(Gun::Jovian, 4, 3).unwrap();
    for fits in [
        vec![stock(71)[0]],
        vec![returned, returned],
        vec![Loadout { foundry: Gun::Crimson, ..returned }],
        vec![Loadout { variant: 10, ..returned }],
        vec![Loadout { foundry: Gun::Gatling, ..returned }],
    ] {
        file.intro.as_mut().unwrap().rack_fits = fits;
        assert!(file.normalized().is_none());
    }
    file.intro.as_mut().unwrap().rack_fits = vec![stock(71)[1]];
    assert!(!file.normalized().unwrap().json().contains("rackFits"));
}

#[test]
fn swaps_preserve_exact_ammunition_deadline_and_the_live_encounter() {
    let mut run = issued(0);
    run.pose(Action::Idle);
    run.shoot();
    wait(&mut run, 6);
    let before = run.firearm;
    let first = stock(71)[0];
    assert_eq!(run.rounds(first.foundry), Some(first.stats().mag - 1));
    let drawn = run.random;
    let host = run.host.len();
    run.unconfirmed_kills = 2;
    run.frags = 0;
    run.drain();
    for index in (1..SLOTS).chain([0]) {
        face(&mut run, index);
        run.command(Command::Use);
        let selected = stock(71)[index];
        assert_eq!(run.profile.armory, Some(selected));
        assert_eq!(run.ammo, [(selected.foundry, before.rounds(selected))]);
        assert_eq!(run.firearm.supply, before.supply);
        assert_eq!(run.firearm.magazine, before.magazine);
        assert_eq!(run.firearm.next, before.next);
        assert_eq!(run.firearm.shot, before.shot);
        assert_eq!(run.firearm.recoil, before.recoil);
        assert_eq!(run.random, drawn);
        assert_eq!(run.host.len(), host);
        assert_eq!(run.frags, 0);
        assert_eq!(run.unconfirmed_kills, 2);
        assert_eq!(run.step, Step::Breach);
        assert_eq!(run.saved.as_ref().unwrap().armory, Some(selected));
        let events = run.drain();
        assert_eq!(events.iter().filter(|event| matches!(event, Event::Save { .. })).count(), 1);
        assert_eq!(events.iter().filter(|event| matches!(event, Event::Fx { name: "equip", .. })).count(), 1);
        wait(&mut run, 14);
    }
    assert_eq!(run.rounds(first.foundry), Some(first.stats().mag - 1));
}

#[test]
fn neither_a_second_swap_nor_the_trigger_can_interrupt_the_equip() {
    let mut run = issued(0);
    face(&mut run, 2);
    let before = run.firearm;
    for _ in 0..10 {
        assert_eq!(run.action, Action::Equip);
        assert_eq!(run.near_mount(), None);
        run.command(Command::Use);
        run.tick(&Input { held: Held { fire: true, ..Held::default() }, ..Input::default() });
        assert_eq!(run.profile.armory, Some(stock(71)[0]));
        assert_eq!(run.firearm, before);
    }
    wait(&mut run, 4);
    assert_eq!(run.near_mount(), Some(2));
}

#[test]
fn an_exchange_cannot_cool_a_crimson_or_pressurise_a_jovian_instantly() {
    for foundry in [Gun::Crimson, Gun::Jovian] {
        let mut run = issued(0);
        run.act(&Act::Pause);
        run.act(&Act::Armory { foundry, variant: 0, sight: 0 });
        run.act(&Act::Pause);
        wait(&mut run, 14);
        let kit = run.profile.armory.unwrap();
        run.shoot();
        let before = run.firearm;
        wait(&mut run, 6);
        face(&mut run, 2);
        run.command(Command::Use);
        assert_eq!(run.profile.armory, Some(stock(71)[2]));
        let state = parse(&run.state_json()).unwrap();
        assert_eq!(state.get("armory").unwrap().get("shot"), Some(&Value::Number(-1.)));
        wait(&mut run, 14);
        face(&mut run, 0);
        run.command(Command::Use);
        assert_eq!(run.profile.armory, Some(kit));
        assert_eq!(run.firearm.rounds(kit), kit.stats().mag - 1);
        assert_eq!(run.firearm.total(kit), kit.stats().capacity - 1);
        assert_eq!(run.firearm.pressure(kit, run.t), before.pressure(kit, run.t));
        assert!(run.firearm.pressure(kit, run.t) < 1.);
    }
}

#[test]
fn nine_returned_refits_stay_ordered_bounded_and_distinct_in_a_reloaded_room() {
    let mut run = issued(0);
    run.act(&Act::Pause);
    let mut expected = stock(71);
    for index in (0..SLOTS).rev() {
        let kit = expected[index];
        let foundry = if kit.foundry == Gun::Jovian { Gun::Dorset } else { Gun::Jovian };
        run.act(&Act::Armory { foundry, variant: kit.variant, sight: 0 });
        expected[index] = Loadout::new(foundry, kit.variant, 0).unwrap();
    }
    let file = run.saved.unwrap();
    let intro = file.intro.as_ref().unwrap();
    assert_eq!(file.armory, Some(expected[0]));
    assert_eq!(intro.rack, Some(0));
    assert_eq!(intro.rack_fits, expected[1..]);
    assert_eq!(intro.mounts()[1..], expected[1..]);
    assert_eq!(file.normalized().as_ref(), Some(&file));
    assert!(file.json().len() < 8192);
}

#[test]
fn occupied_hands_hide_the_swap_and_cannot_be_bypassed_by_use() {
    let mut run = issued(1);
    run.pose(Action::Idle);
    run.shoot();
    assert_eq!(run.firearm.queue, 2);
    face(&mut run, 2);
    let blocked = |run: &mut Run| {
        assert_eq!(run.near_mount(), None);
        run.command(Command::Use);
        assert_eq!(run.profile.armory, Some(stock(71)[1]));
    };
    blocked(&mut run);
    run.command(Command::Reload);
    wait(&mut run, 12);
    assert_eq!(run.firearm.queue, 0);
    assert!(run.firearm.pending);
    blocked(&mut run);
    wait(&mut run, 30);
    assert_eq!(run.action, Action::Reload);
    blocked(&mut run);
    wait(&mut run, 95);
    assert_eq!(run.near_mount(), Some(2));
    run.player.hp = 50.;
    run.profile.haul.field.medkit[0] = 1;
    run.command(Command::Utility);
    assert!(run.patch.is_some());
    blocked(&mut run);
    run.patch = None;
    run.command(Command::Frag);
    assert!(run.live_frag());
    blocked(&mut run);
}

#[test]
fn an_empty_hook_cannot_redirect_a_second_press_to_the_adjacent_gun() {
    let mut run = issued(0);
    wait(&mut run, 14);
    run.player.z = 297.2;
    run.player.yaw = -3. * PI / 4.;
    assert_eq!(run.near_mount(), None);
    run.drain();
    run.command(Command::Use);
    assert!(run.drain().is_empty());
    assert_eq!(run.profile.armory, Some(stock(71)[0]));
    run.player.yaw = -PI / 4.;
    assert_eq!(run.near_mount(), Some(2));
    run.command(Command::Use);
    assert_eq!(run.profile.armory, Some(stock(71)[2]));
}

#[test]
fn backtracking_preserves_the_current_checkpoint_and_the_gatling() {
    for stage in [Step::Survivors, Step::Vault] {
        let mut run = issued(0);
        run.mount(run.saved.clone().unwrap(), stage);
        assert!(run.has_rack());
        assert!(run.bounded(0., 298.).1 >= 298.);
        if stage == Step::Vault {
            assert_eq!(run.gun, Some(Gun::Gatling));
            run.load(Gun::Gatling, 17);
        }
        face(&mut run, 9);
        run.command(Command::Use);
        assert_eq!(run.profile.armory, Some(stock(71)[9]));
        assert_eq!(run.step, stage);
        assert_eq!(run.saved.as_ref().unwrap().save, stage);
        if stage == Step::Vault {
            assert_eq!(run.rounds(Gun::Gatling), Some(17));
            run.command(Command::Secondary);
            assert_eq!(run.gun, Some(Gun::Gatling));
            assert_eq!(run.ammo.len(), 2);
        }
    }
}

#[test]
fn legacy_files_keep_the_old_pickup_and_the_throw_drill_keeps_its_own_supply() {
    let mut profile = Profile::new_file();
    profile.rescue_done = true;
    profile.starter = Some(Gun::Saturnian);
    let mut run = Run::new(profile, None, Options::default(), 17);
    run.start(Step::Search);
    assert!(!run.has_rack());
    assert_eq!(run.wall_at(0., 300., 0.), 0.);
    run.reset_player(294., 0.);
    run.command(Command::Use);
    assert_eq!(run.gun, Some(Gun::Saturnian));
    assert_eq!(run.profile.armory, None);
    assert_eq!(run.step, Step::Breach);
    let mut drill = Run::at_title(None, Options::default(), 17);
    drill.act(&Act::ThrowDrill);
    assert!(!drill.has_rack());
    assert!(drill.can_frag());
}

#[test]
fn the_first_weapon_cannot_be_announced_or_taken_blind_during_the_blast() {
    let mut run = search(47);
    breach(&mut run);
    run.reset_player(298.2, -1.96);
    run.player.yaw = -PI / 2.;
    let announced = |run: &mut Run| {
        run.drain()
            .into_iter()
            .filter(|event| matches!(event, crate::Event::Announce { text } if text.contains("Armory")))
            .count()
    };
    assert_eq!(announced(&mut run), 0);
    assert_eq!(rack(&run).get("near"), Some(&Value::Number(-1.)));
    run.command(Command::Use);
    assert_eq!(run.gun, None);
    wait(&mut run, 72);
    assert_eq!(announced(&mut run), 1);
    assert_eq!(rack(&run).get("near"), Some(&Value::Number(0.)));
    wait(&mut run, 30);
    assert_eq!(announced(&mut run), 0);
    run.command(Command::Use);
    assert_eq!(run.profile.armory, Some(stock(47)[0]));
}

#[test]
fn facing_between_two_mounts_picks_the_one_in_view_and_never_the_one_behind() {
    for (angle, expected) in [(PI / 2., None), (-PI / 4., Some(2)), (-3. * PI / 4., Some(0))] {
        let mut run = search(77);
        breach(&mut run);
        wait(&mut run, 72);
        run.reset_player(297.2, -1.96);
        run.player.yaw = angle;
        let active = rack(&run);
        assert_eq!(active.get("near"), Some(&Value::Number(expected.map_or(-1., f64::from))));
        run.command(Command::Use);
        assert_eq!(run.profile.armory, expected.map(|index| stock(77)[index as usize]));
    }
}

#[test]
fn a_return_to_the_rack_during_the_drop_never_claims_or_loses_the_delivery() {
    let mut run = issued(0);
    run.host.clear();
    wait(&mut run, 20);
    run.enter(Step::Throw);
    run.reset_player(-49., 0.);
    run.command(Command::SelectGatling);
    wait(&mut run, 1);
    run.command(Command::Ordnance);
    wait(&mut run, 150);
    assert_eq!(run.step, Step::Heavy);
    let landed = run.thrown.unwrap();
    face(&mut run, 9);
    assert!(run.has_rack());
    assert!(run.wall_at(3.16, 294., 0.) > 3.);
    run.command(Command::Use);
    assert_eq!(run.profile.armory, Some(stock(71)[9]));
    assert_eq!(run.thrown, Some(landed));
    assert_eq!(run.step, Step::Heavy);
    wait(&mut run, 20);
    (run.player.x, run.player.z) = (landed.x, landed.z);
    run.command(Command::Use);
    assert_eq!(run.step, Step::Vault);
    assert_eq!(run.gun, Some(Gun::Gatling));
}
