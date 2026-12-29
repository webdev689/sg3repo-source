use super::*;
use crate::json::{Value, parse};
use crate::tables::{Gun, Step};
use crate::{Act, Event, Input, Options, Profile};

fn campaign(step: Step) -> Run {
    let mut file = Profile::new_file();
    file.alias = "Pilot".into();
    file.starter = Some(Gun::Dorset);
    let mut run = Run::new(file, None, Options::default(), 141);
    run.start(step);
    run.drain();
    run
}

fn fields(run: &Run, name: &str) -> Vec<Value> {
    let state = parse(&run.state_json()).unwrap();
    let Some(Value::Array(items)) = state.get("loot").unwrap().get(name) else { panic!("missing loot.{name}") };
    items.clone()
}

fn left_at(run: &mut Run, x: f64, z: f64) {
    run.loot.drops.push(Pickup {
        item: Item { id: 23, kind: Kind::Credits, tier: 0, count: 5 },
        from: [x, z],
        at: [x, 0., z],
        born: 0.,
    });
    run.t = LAND;
}

#[test]
fn a_real_kill_flies_lands_and_only_pays_once_even_across_a_retry() {
    let mut run = campaign(Step::Breach);
    let vent = &mut run.host[0];
    (vent.x, vent.z, vent.t) = (0., 290., 4.);
    run.kill(0);
    run.kill(0);
    assert_eq!(run.kills, 1);
    assert_eq!(run.loot.drops.len(), 1);
    let drop = run.loot.drops[0];
    let [x, y, z] = drop.at;
    assert_eq!(drop.item.kind, Kind::Credits);
    assert!(z > 291. && z <= 292. && x.abs() < 0.5 && y == 0.);
    assert_eq!(fields(&run, "drops")[0].get("kind").unwrap().text(), Some("credits"));
    assert!(fields(&run, "receipts").is_empty());
    run.player.x = x;
    run.player.z = z;
    run.t = LAND - crate::tick::DT;
    run.sweep_loot();
    assert_eq!(run.profile.haul.field.credits, 0);
    run.paused = true;
    run.tick(&Input::default());
    assert_eq!(run.profile.haul.field.credits, 0);
    run.paused = false;
    run.tick(&Input::default());
    assert_eq!(run.profile.haul.field.credits, u64::from(drop.item.count));
    assert_eq!(run.profile.haul.bank.credits, 0);
    assert!(fields(&run, "drops").is_empty());
    assert_eq!(fields(&run, "receipts")[0].get("id").unwrap().number(), Some(f64::from(drop.item.id)));
    let save = run.saved.clone().unwrap();
    assert!(save.claimed(drop.item.id));
    run.dead = true;
    run.act(&Act::Retry { flip_damage: false });
    run.kill(0);
    assert!(run.loot.drops.is_empty() && run.loot.receipts.is_empty());
    run.mount(save, Step::Breach);
    run.kill(0);
    assert!(run.loot.drops.is_empty() && run.loot.receipts.is_empty());
    assert_eq!(run.profile.haul.field.credits, u64::from(drop.item.count));
}

#[test]
fn one_bulwark_gives_resources_and_an_optional_kit_in_one_save() {
    let mut run = campaign(Step::Vault);
    run.enter(Step::Boss);
    run.kill(0);
    assert_eq!(run.step, Step::Exit);
    let drops = &run.loot.drops;
    let count = drops.len();
    assert!((1..=2).contains(&count));
    assert_eq!(drops[0].item.kind, Kind::Credits);
    if let Some(kit) = drops.get(1) {
        assert_eq!(kit.item.kind, Kind::Medkit);
        assert_eq!(kit.item.count, 1);
        assert!(kit.item.tier <= 2);
        assert!(kit.at[0] > drops[0].at[0]);
    }
    let [x, _, z] = drops[0].at;
    (run.player.x, run.player.z) = (x, z);
    run.drain();
    run.t = LAND;
    run.sweep_loot();
    run.sweep_loot();
    assert!(run.loot.drops.is_empty());
    assert_eq!(run.loot.receipts.len(), count);
    assert_eq!(run.drain().iter().filter(|ev| matches!(ev, Event::Save { .. })).count(), 1);
    run.t += RECEIPT_SECONDS;
    run.sweep_loot();
    assert!(!run.state_json().contains("\"loot\""));
}

#[test]
fn the_shutter_and_a_breakable_rail_stop_pickups_until_they_open() {
    let mut run = campaign(Step::Breach);
    left_at(&mut run, 0., 283.4);
    (run.player.x, run.player.z) = (0., 284.6);
    assert!(run.landing([0., 283.4], 0., 0.)[2] < 284.);
    run.sweep_loot();
    assert!(run.loot.receipts.is_empty());
    run.age = 12.;
    run.sweep_loot();
    assert_eq!(run.loot.receipts.len(), 1);

    let mut run = campaign(Step::Pad);
    left_at(&mut run, -7., -96.72);
    (run.player.x, run.player.z) = (-7., -95.28);
    run.sweep_loot();
    assert!(run.loot.receipts.is_empty());
    run.blast_cover(-7., -96., 0.);
    run.sweep_loot();
    assert_eq!(run.loot.receipts.len(), 1);
}

#[test]
fn the_disc_craters_height_distance_and_expiry_follow_mission_time() {
    let mut run = campaign(Step::Pad);
    assert_eq!(run.loot_floor(0., -101., 0.), 0.122);
    left_at(&mut run, 12., -111.);
    run.blast_cover(12., -111., 0.);
    (run.player.x, run.player.z) = (12. + REACH + 0.01, -111.);
    run.sweep_loot();
    assert_eq!(run.loot.drops[0].at[1], -0.36);
    run.player.x = 12.;
    run.player.motion.height = 0.8;
    run.sweep_loot();
    assert!(run.loot.receipts.is_empty());
    run.player.motion.height = 0.;
    run.t = LIFETIME;
    run.sweep_loot();
    assert!(run.loot.receipts.is_empty() && run.loot.drops.is_empty());
    assert_eq!(run.profile.haul.field.credits, 0);
}

#[test]
fn gear_bursts_preserve_the_latest_credit_receipt_and_its_merge_window() {
    let mut field = Field::default();
    let coin = |id| Item { id, kind: Kind::Credits, tier: 0, count: 4 };
    field.receipt(coin(1), 1.);
    for id in 2..=50 {
        field.receipt(Item { id, kind: Kind::Medkit, tier: 1, count: 1 }, 1. + f64::from(id) / 60.);
    }
    assert_eq!(field.receipts.len(), MAX_RECEIPTS);
    assert_eq!(field.receipts[0], Receipt { item: coin(1), total: 4, at: 1. });
    assert_eq!(field.receipts[1].item.id, 28);
    field.receipt(coin(51), 3.);
    assert_eq!(field.receipts.len(), MAX_RECEIPTS);
    assert_eq!(*field.receipts.last().unwrap(), Receipt { item: coin(51), total: 8, at: 3. });
    assert!(field.receipts.windows(2).all(|pair| pair[0].at <= pair[1].at));
}

#[test]
fn a_credit_chain_refreshes_the_latest_receipt_without_recounting_earlier_pickups() {
    let mut field = Field::default();
    let coin = |id| Item { id, kind: Kind::Credits, tier: 0, count: 4 };
    field.receipt(coin(1), 1.);
    field.receipt(Item { kind: Kind::Alloy, ..coin(2) }, 2.);
    field.receipt(coin(3), 4.);
    field.receipt(coin(4), 8.);
    assert_eq!(field.receipts.len(), 2);
    assert_eq!(field.receipts[0].item.kind, Kind::Alloy);
    assert_eq!(field.receipts[1], Receipt { at: 8., item: coin(4), total: 12 });
    field.receipt(coin(5), 13.);
    assert_eq!(field.receipts[2].total, 4);
}

#[test]
fn currency_receipts_merge_past_a_full_stack_and_write_exact_totals() {
    for kind in [Kind::Credits, Kind::Alloy, Kind::Shards] {
        let mut field = Field::default();
        field.found(1, kind, 0, u32::MAX, 1.);
        field.found(2, kind, 0, 8, 2.);
        field.found(3, kind, 0, u32::MAX, 3.);
        assert_eq!(field.receipts.len(), 1);
        assert_eq!(field.receipts[0].item.count, u32::MAX);
        assert_eq!(field.receipts[0].total, 8_589_934_598);
        let mut text = crate::json::Text::default();
        let mut out = Writer::new(&mut text);
        out.open("", "{");
        field.write(&mut out);
        out.close("}");
        let data = parse(&text.0).unwrap();
        let Value::Array(rows) = data.get("loot").unwrap().get("receipts").unwrap() else { panic!("no receipt") };
        assert_eq!(rows[0].get("count").and_then(Value::number), Some(8_589_934_598.));
        field.found(4, kind, 0, 2, 8.);
        assert_eq!(field.receipts[1].total, 2);
    }
}

#[test]
fn a_different_checkpoint_entry_and_kill_order_keep_the_same_rolls() {
    let mut direct = campaign(Step::Pad);
    let mut resumed = campaign(Step::Breach);
    resumed.enter(Step::Emerge);
    resumed.enter(Step::Pad);
    assert_ne!(direct.host[0].id, resumed.host[0].id);
    let generators = (direct.random, direct.scatter);
    let count = direct.host.len();
    for index in 0..count {
        direct.drop_loot(index);
        resumed.drop_loot(count - index - 1);
    }
    assert!(!direct.loot.drops.is_empty());
    resumed.loot.drops.reverse();
    assert_eq!(direct.loot.drops, resumed.loot.drops);
    assert_eq!(generators, (direct.random, direct.scatter));
}

#[test]
fn scripted_strafe_and_practice_never_grant_field_items() {
    let mut run = campaign(Step::Breach);
    run.fell(0);
    assert!(run.loot.drops.is_empty());
    run.profile.practice = true;
    run.kill(4);
    assert!(run.loot.drops.is_empty());
    run.profile.practice = false;
    run.profile.drill = true;
    run.kill(5);
    assert!(run.loot.drops.is_empty());
}

#[test]
fn a_drop_touching_the_front_of_cover_can_be_reached_only_from_that_side() {
    let mut run = campaign(Step::Pad);
    // A skitter died 7 cm from a rail. Its centre is clear of the solid face
    // but inside the extra 8 cm used to prevent pickups through the joints.
    left_at(&mut run, -24.44, -118.59);
    (run.player.x, run.player.z) = (-24.95, -119.57);
    run.sweep_loot();
    assert!(run.loot.receipts.is_empty());
    (run.player.x, run.player.z) = (-24.95, -118.43);
    run.sweep_loot();
    assert_eq!(run.loot.receipts.len(), 1);
    assert!(run.loot.drops.is_empty());
}

#[test]
fn the_fletcher_pass_preserves_dorset_casualties_but_does_not_pay_for_them() {
    let mut pass = campaign(Step::Pad);
    let mut strike = campaign(Step::Pad);
    pass.enter(Step::Strafe);
    pass.advance_fletcher(6.3);
    for index in 0..strike.host.len() {
        strike.blast_soldier(index, 0., crate::casualty::Blast::Strike);
    }
    assert_eq!(pass.kills, 16);
    assert_eq!(pass.kills, strike.kills);
    assert_eq!((pass.unconfirmed_kills, strike.unconfirmed_kills), (0, 16));
    assert!(pass.host.iter().all(|foe| foe.hp == 0. && foe.down_at.is_some()));
    assert!(pass.loot.drops.is_empty());
    assert!(!strike.loot.drops.is_empty());
}

#[test]
fn a_lesser_drops_nothing_and_the_relay_horde_pays_what_the_smaller_sections_did() {
    // Credits before the horde: 21 soldiers paid the heavier drop and 47 the lighter one.
    let before = 21. * 0.49 * 15. + 47. * 0.32 * 6.5;
    let mut run = campaign(Step::Pad);
    let mut paid = 0.;
    let names = 60;
    for name in 0..names {
        run.enter(Step::Pad);
        run.profile.alias = alloc::format!("Pilot{name}");
        run.host.clear();
        run.perimeter();
        run.route.alerted = [true, false];
        run.relay_guard(-1.);
        run.route.alerted = [true; 2];
        run.relay_guard(1.);
        (1..=3).for_each(|n| run.wave(n));
        assert_eq!(run.host.len(), 128, "one checkpoint numbers 128 for loot");
        for index in 0..run.host.len() {
            run.loot.drops.clear();
            run.drop_loot(index);
            assert!(run.host[index].rank != Rank::Lesser || run.loot.drops.is_empty());
            let credits = run.loot.drops.iter().filter(|drop| drop.item.kind == Kind::Credits);
            paid += credits.fold(0., |sum, drop| sum + f64::from(drop.item.count));
        }
    }
    let ratio = paid / f64::from(names) / before;
    assert!((0.8..1.2).contains(&ratio), "{ratio}");
}

#[test]
fn a_field_save_and_retry_never_double_credit_the_same_mission_encounter() {
    let mut run = campaign(Step::Breach);
    let mut intro = crate::profile::Intro::new(321);
    intro.rack = Some(1);
    run.profile.intro = Some(intro);
    run.profile.armory = crate::armory::Loadout::new(Gun::Dorset, 1, 0);
    run.profile.rescue_done = true;
    run.kill(0);
    run.kill(0);
    run.save();
    assert_eq!(run.unconfirmed_kills, 1);
    assert_eq!(run.saved.as_ref().unwrap().intro.as_ref().unwrap().kills, 0);

    run.dead = true;
    run.act(&Act::Retry { flip_damage: false });
    assert_eq!(run.unconfirmed_kills, 0);
    run.kill(0);
    run.checkpoint(Step::Survivors);
    run.checkpoint(Step::Survivors);
    let file = run.saved.clone().unwrap();
    assert_eq!(file.intro.as_ref().unwrap().kills, 1);
    run.mount(file, Step::Survivors);
    assert_eq!(run.profile.intro.unwrap().kills, 1);
}

#[test]
fn ammo_waits_for_a_spent_reserve_and_is_neither_claimed_nor_saved() {
    let mut run = campaign(Step::Breach);
    let ammo = Item { id: 23, kind: Kind::Ammo, tier: 0, count: 1 };
    let (x, z) = (run.player.x, run.player.z);
    run.loot.drops.push(Pickup { item: ammo, from: [x, z], at: [x, 0., z], born: run.t - LAND });
    run.sweep_loot();
    assert_eq!(run.loot.drops.len(), 1, "no fitted primary takes it");
    run.profile.armory = crate::armory::Loadout::new(Gun::Dorset, 0, 0);
    run.issue_primary(Gun::Dorset);
    run.sweep_loot();
    assert_eq!(run.loot.drops.len(), 1, "a full reserve leaves it");
    run.shoot();
    let before = run.clone();
    run.sweep_loot();
    assert!(run.loot.drops.is_empty());
    assert_eq!(run.loot.receipts[0].item, ammo);
    assert_eq!(run.rounds(Gun::Dorset), before.rounds(Gun::Dorset), "the magazine still needs its reload");
    assert_eq!((&run.saved, &run.profile), (&before.saved, &before.profile));
}

#[test]
fn scavenger_takes_a_quarter_more_from_dropped_ammo_and_no_more_than_the_gun_holds() {
    let taken = |perks: &str, drops: u32| {
        let mut run = campaign(Step::Breach);
        let raw = alloc::format!(r#"{{"foundry":"Dorset","variant":0,"sight":0,"perks":[{perks}]}}"#);
        run.profile.armory = crate::armory::Loadout::parse(&parse(&raw).unwrap());
        run.issue_primary(Gun::Dorset);
        run.spend_reserve();
        // The reserve is the primary's own, so it fills the same with another weapon in hand.
        run.gun = None;
        let [x, z] = [run.player.x, run.player.z];
        for id in 0..drops {
            let item = Item { id: 23 + id, kind: Kind::Ammo, tier: 0, count: 1 };
            run.loot.drops.push(Pickup { item, from: [x, z], at: [x, 0., z], born: run.t - LAND });
        }
        run.sweep_loot();
        run.supply_left(Gun::Dorset).unwrap()
    };
    let (plain, most) = taken("", 1);
    assert_eq!(plain * 4, most);
    assert_eq!(taken(r#""Deadeye""#, 1).0, plain);
    assert_eq!(taken(r#""Scavenger""#, 1).0, plain * 5 / 4);
    assert_eq!(taken(r#""Scavenger""#, 4), (most, most));
}

/// A mission on a finished file, as every one is played.
fn mission() -> Run {
    use crate::conquest::tests::{deployed, land, orders};
    let mut run = deployed(&mut land(7), &orders(7, 1, true));
    run.profile.cleared = true;
    run.profile.armory = crate::armory::Loadout::new(Gun::Dorset, 0, 0);
    run.issue_primary(Gun::Dorset);
    run
}

#[test]
fn a_kill_on_a_mission_rarely_leaves_credits_or_ammo_and_nothing_else() {
    let mut run = mission();
    let left = |run: &mut Run, kind: Enemy, rank: Rank| {
        let mut found = Vec::new();
        for _ in 0..4000 {
            run.host.clear();
            run.loot.clear();
            let at = run.spawn(kind, run.player.x, run.player.z - 3., 0.);
            run.host[at].rank = rank;
            run.kill(at);
            assert!(run.loot.drops.len() < 2);
            found.extend(run.loot.drops.iter().map(|drop| (drop.item.kind, drop.item.count)));
        }
        found
    };
    let paid = [(Enemy::Husk, Rank::Minor, 5), (Enemy::Soldier, Rank::Major, 10), (Enemy::Bulwark, Rank::Boss, 10)];
    for (kind, rank, credits) in paid {
        let found = left(&mut run, kind, rank);
        let share = |what| found.iter().filter(|&&one| one == what).count() as f64 / 4000.;
        assert!((0.005..0.015).contains(&share((Kind::Credits, credits))), "{kind:?} {rank:?} {found:?}");
        assert!((0.03..0.05).contains(&share((Kind::Ammo, 1))), "{kind:?} {rank:?} {found:?}");
        assert!(
            found.iter().all(|&one| one == (Kind::Credits, credits) || one == (Kind::Ammo, 1)),
            "{kind:?} {rank:?} {found:?}"
        );
    }
    assert_eq!(left(&mut run, Enemy::Husk, Rank::Lesser), []);
}

#[test]
fn enemy_credits_take_space_and_stay_on_the_ground_when_full() {
    let mut run = mission();
    let raw = parse(
        r#"{"packs":[{"width":2,"height":1,"items":[]}],"weapons":[],
        "supplies":[{"id":"field","kind":"credits","width":1,"height":1,"count":1,"tier":0,"yield":[1,0,0]}]}"#,
    )
    .unwrap();
    run.operation.as_mut().unwrap().finds_mut().load(&raw, &[0]).unwrap();
    let pack = run.profile.haul.field;
    let (x, z) = (run.player.x, run.player.z);
    for id in [40, 44] {
        let item = Item { id, kind: Kind::Credits, tier: 0, count: 5 };
        run.loot.drops.push(Pickup { item, from: [x, z], at: [x, 0., z], born: run.t - LAND });
    }
    run.sweep_loot();
    assert!(run.loot.drops.is_empty());
    assert_eq!(run.loot.receipts[0].total, 10, "the player is told of them");
    assert_eq!(run.profile.haul.field, pack);
    let state = parse(&run.state_json()).unwrap();
    let told = state.get("conquest").unwrap().get("cargo").unwrap().get("pack").unwrap();
    let Some(Value::Array(items)) = told.get("items") else { panic!("no pack") };
    assert_eq!(items.len(), 2);
    assert!(items.iter().all(|item| item.get("count").and_then(Value::number) == Some(5.)));
    let item = Item { id: 48, kind: Kind::Credits, tier: 0, count: 5 };
    run.loot.drops.push(Pickup { item, from: [x, z], at: [x, 0., z], born: run.t - LAND });
    run.sweep_loot();
    assert_eq!(run.loot.drops.len(), 1);
    assert_eq!(run.loot.receipts[0].total, 10);
}

#[test]
fn two_commanders_can_pack_the_same_local_serial_but_a_partial_manifest_never_loads() {
    let mut finds = crate::spoils::Finds::default();
    let pack = r#"{"width":5,"height":4,"items":[{"id":"i7","kind":"frag","count":1,"tier":0,
        "width":1,"height":1,"yield":[1,0,0]}]}"#;
    let both = alloc::format!(r#"{{"packs":[{pack},{pack}],"supplies":[],"weapons":[]}}"#);
    let manifest = parse(&both).unwrap();
    assert!(finds.load(&manifest, &[0, 1]).is_some());
    assert_eq!(finds.spares(0, "frag"), [1, 0, 0]);
    assert_eq!(finds.spares(1, "frag"), [1, 0, 0]);
    let original = finds.clone();
    let invalid = both.replace("i7", "i8");
    assert!(finds.load(&parse(&invalid).unwrap(), &[0, 0]).is_none());
    assert_eq!(finds, original);
    let incomplete = invalid.replace(r#""weapons":[]"#, r#""weapons":null"#);
    assert!(finds.load(&parse(&incomplete).unwrap(), &[0, 1]).is_none());
    assert_eq!(finds, original);
}

#[test]
fn a_kill_upstairs_drops_on_that_deck_and_cannot_be_taken_from_below() {
    let mut run = campaign(Step::Breach);
    run.stand_on(crate::land::vertical::tests::tower(0.));
    (run.player.x, run.player.z, run.player.motion.height) = (2.3, -3.6, 3.2);
    let at = run.landing([2.3, -3.6], 6.4, 0.);
    assert!((at[1] - 6.4).abs() < 0.01);
    left_at(&mut run, at[0], at[2]);
    run.loot.drops[0].at = at;
    run.sweep_loot();
    assert_eq!(run.loot.drops.len(), 1);
    assert!((run.loot.drops[0].at[1] - 6.4).abs() < 0.01);
    run.player.motion.height = 6.4;
    run.sweep_loot();
    assert!(run.loot.drops.is_empty());
}
