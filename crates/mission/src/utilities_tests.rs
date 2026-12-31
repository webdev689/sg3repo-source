use super::*;
use crate::armory::Loadout;
use crate::loot::Kind;
use crate::tables::Gun;
use crate::{Command, Options, Profile, Step};

fn field(foundry: Gun) -> Run {
    let mut file = Profile::new_file();
    file.alias = "Marlow".into();
    file.starter = Some(foundry);
    file.armory = Loadout::new(foundry, 0, 0);
    file.save = Step::Breach;
    let mut run = Run::new(file, None, Options::default(), 41);
    run.start(Step::Breach);
    run.t = 1.;
    run.pose(Action::Idle);
    run
}

#[test]
fn a_crate_fills_carried_firearms_even_when_wielding_ordnance() {
    let mut run = field(Gun::Dorset);
    run.shoot();
    assert_eq!(run.rounds(Gun::Dorset), Some(35));
    run.load(Gun::Jovian, 2);
    run.load(Gun::Gatling, 17);
    run.gun = Some(Gun::Gatling);
    run.player.hp = 43.;
    run.frags = 1;
    let mut stock = 2;
    let before = run.clone();
    assert!(run.can_use_ammo_crate(stock));
    assert!(!run.use_ammo_crate(&mut 0));
    assert_eq!(run, before);
    assert!(run.use_ammo_crate(&mut stock));
    assert_eq!(stock, 1);
    assert_eq!(run.rounds(Gun::Jovian), Some(Gun::Jovian.arms().mag));
    assert_eq!(run.rounds(Gun::Dorset), Some(36));
    assert!(run.state_json().contains(r#""reserve":564"#));
    assert_eq!(run.gun, Some(Gun::Gatling));
    assert_eq!(run.rounds(Gun::Gatling), Some(17));
    assert_eq!((run.frags, run.player.hp, run.ordnance), (1, 43., before.ordnance));
    assert!(!run.use_ammo_crate(&mut stock));
    assert_eq!(stock, 1);
}

#[test]
fn an_orbital_delivery_during_use_preserves_the_crate_and_the_chamber() {
    let mut run = field(Gun::Saturnian);
    run.shoot();
    let mut stock = 1;
    assert!(run.can_use_ammo_crate(stock));
    run.resupply_primary(crate::armory::SUPPLY);
    let supplied = run.clone();
    assert!(!run.use_ammo_crate(&mut stock));
    assert_eq!(stock, 1);
    assert_eq!(run, supplied);
    run.ammo.clear();
    run.load(Gun::Gatling, 0);
    assert!(!run.use_ammo_crate(&mut stock));
    assert_eq!(run.ammo, [(Gun::Gatling, 0)]);
}

#[test]
fn crimson_charge_is_restored_without_cooling_or_shortening_a_vent() {
    let mut run = field(Gun::Crimson);
    run.shoot();
    run.t += 1.;
    run.command(Command::Reload);
    assert_eq!(run.action, Action::Reload);
    let mut expected = run.clone();
    expected.resupply_primary(crate::armory::SUPPLY);
    let mut stock = 1;
    assert!(run.use_ammo_crate(&mut stock));
    assert_eq!(run, expected);
    assert_eq!(run.rounds(Gun::Crimson), Some(35));
    assert_eq!(stock, 0);
}

#[test]
fn a_confirmed_patch_only_spends_the_selected_field_grade_and_keeps_its_claim() {
    for (tier, grade, amount) in [
        (0, Medpatch::Common, 25.),
        (1, Medpatch::Uncommon, 50.),
        (2, Medpatch::Rare, 75.),
        (3, Medpatch::Rare, 75.),
        (4, Medpatch::Rare, 75.),
    ] {
        let mut run = field(Gun::Dorset);
        run.player.hp = 10.;
        run.player.lag = 10.;
        run.profile.haul.bank.medkit = [3; 5];
        assert!(run.profile.collect(5, Kind::Medkit, tier, 1));
        assert!(run.can_use_medpatch(grade));
        assert!(run.use_medpatch(grade));
        assert_eq!(run.player.hp, 10. + amount);
        assert_eq!(run.player.lag, run.player.hp);
        assert_eq!((run.repair, run.amount), (run.t, Some(amount)));
        let saved = run.saved.as_ref().unwrap();
        assert_eq!(saved.haul.field.medkit, [0; 5]);
        assert_eq!(saved.haul.bank.medkit, [3; 5]);
        assert!(saved.claimed(5));
        assert!(!run.use_medpatch(grade));
    }
}

#[test]
fn a_bionic_arm_only_blocks_the_patch_and_a_full_actor_never_spends_one() {
    let mut run = field(Gun::Jovian);
    run.player.hp = 91.75;
    assert!(run.profile.collect(7, Kind::Medkit, 0, 2));
    let before = run.clone();
    let file = r#"{"handling":"H1","skill":"F1","habit":"T1","conditioning":"C3","drills":[],"effects":[],
        "bionics":["left arm"]}"#;
    run.soldier = crate::soldier::Soldier::read(&crate::json::parse(file).unwrap()).unwrap();
    assert!(!run.use_medpatch(Medpatch::Common));
    run.soldier = before.soldier;
    assert!(!run.use_medpatch(Medpatch::Rare));
    assert_eq!(run, before);
    run.profile.steel = Some(true);
    assert!(!run.use_medpatch(Medpatch::Common));
    run.shoot();
    assert!(run.use_ammo_crate(&mut 1));
    run.profile.steel = None;
    assert!(run.use_medpatch(Medpatch::Common));
    assert_eq!((run.player.hp, run.amount), (100., Some(9.)));
    assert!(!run.use_medpatch(Medpatch::Common));
    assert_eq!(run.profile.haul.field.medkit[0], 1);
}

#[test]
fn contact_must_be_continuous_and_cannot_transfer_between_machines() {
    let actor = field(Gun::Jovian);
    let mut tool = RepairTool::default();
    let mut hp = 55.;
    for target in [9, 9, 10, 10] {
        assert!(!tool.tick(&actor, Some(Contact { target, hp: &mut hp, max_hp: 60. }), 2, 60.));
    }
    assert_eq!(hp, 55.);
    assert!(tool.tick(&actor, Some(Contact { target: 10, hp: &mut hp, max_hp: 60. }), 2, 60.));
    assert_eq!(hp, 56.);
    assert!(!tool.tick(&actor, None, 2, 60.));
    assert_eq!(tool.ticks(), 0);
    assert!(!tool.tick(&actor, Some(Contact { target: 10, hp: &mut hp, max_hp: 60. }), 2, 60.));
    assert_eq!(hp, 56.);
}

#[test]
fn the_drill_caps_condition_and_stops_at_invalid_contacts() {
    let actor = field(Gun::Jovian);
    let mut tool = RepairTool::default();
    let target = 3;
    let mut hp = 59.75;
    assert!(tool.tick(&actor, Some(Contact { target, hp: &mut hp, max_hp: 60. }), 0, 60.));
    assert_eq!(hp, 60.);
    assert_eq!(tool.ticks(), 0);
    for (mut hp, max_hp, rate) in [(60., 60., 10.), (0., 60., 7.), (6., f64::INFINITY, 1.), (6., 60., f64::NAN)] {
        let before = hp;
        assert!(!tool.tick(&actor, Some(Contact { target, hp: &mut hp, max_hp }), 0, rate));
        assert_eq!(hp, before);
    }
}

#[test]
fn the_room_rechecks_the_actor_after_starting_a_use() {
    let mut actor = field(Gun::Dorset);
    actor.player.hp = 30.;
    actor.shoot();
    assert!(actor.profile.collect(9, Kind::Medkit, 0, 1));
    let mut stock = 1;
    assert!(actor.can_use_medpatch(Medpatch::Common));
    assert!(actor.can_use_ammo_crate(stock));
    for condition in 0..3 {
        let mut blocked = actor.clone();
        match condition {
            0 => blocked.paused = true,
            1 => blocked.dead = true,
            _ => blocked.player.hp = 0.,
        }
        let before = blocked.clone();
        assert!(!blocked.use_medpatch(Medpatch::Common));
        assert!(!blocked.use_ammo_crate(&mut stock));
        let mut hp = 9.;
        let contact = Contact { target: 1, hp: &mut hp, max_hp: 10. };
        assert!(!RepairTool::default().tick(&blocked, Some(contact), 0, 60.));
        assert_eq!(hp, 9.);
        assert_eq!(stock, 1);
        assert_eq!(blocked, before);
    }
}

#[test]
fn the_slot_raises_the_patch_that_fills_the_gap_and_heals_half_a_second_into_its_use() {
    let held = crate::events::Held::default();
    let mut run = field(Gun::Dorset);
    run.profile.haul.field.medkit = [2, 1, 0, 0, 0];
    run.player.hp = 80.;
    run.command(Command::Utility);
    assert_eq!(run.patch.and_then(|patch| patch.patch), Some(Medpatch::Common), "25% fills a 20 HP gap");
    run.patch = None;
    run.player.hp = 43.;
    let uncommon = r#""item":{"kind":"medkit","grade":1"#;
    assert!(run.state_json().contains(uncommon), "at rest, the slot shows the patch its press raises");
    run.command(Command::Utility);
    assert_eq!(run.patch.and_then(|patch| patch.patch), Some(Medpatch::Uncommon), "no patch fills 57 HP: the largest");
    assert!(run.state_json().contains(r#""utility":{"held":true,"stock":3,"item":{"kind":"medkit","grade":1"#));
    let rounds = run.rounds(Gun::Dorset);
    let (mut ticks, mut before) = (0, run.player.hp);
    while run.patch.is_some_and(|patch| !patch.committed) {
        before = run.player.hp;
        run.step_by(DT, &crate::events::Held { fire: true, ..held });
        ticks += 1;
    }
    assert_eq!(run.rounds(Gun::Dorset), rounds, "the patch holds the hands: no shot");
    assert_eq!(ticks, 63, "the enter clip, then USE_TICKS into the use");
    assert_eq!(run.amount, Some(libm::ceil(min(50., 100. - before))), "half of maximum HP, capped at full");
    assert!(run.player.hp > before);
    assert_eq!(run.profile.haul.field.medkit, [2, 0, 0, 0, 0]);
    assert!(run.state_json().contains(r#""utilityConfirmation":{"kind":"medkit""#));
    while run.patch.is_some() {
        run.step_by(DT, &held);
    }
    run.player.hp = 100.;
    run.command(Command::Utility);
    assert_eq!(run.patch, None, "a full soldier raises nothing");
}

#[test]
fn a_reload_holds_both_hands_so_no_patch_rises_until_it_ends() {
    let held = crate::events::Held::default();
    let mut run = field(Gun::Dorset);
    run.profile.haul.field.medkit = [1, 0, 0, 0, 0];
    run.player.hp = 50.;
    run.pose(Action::Reload);
    run.command(Command::Utility);
    assert_eq!(run.patch, None);
    while run.action == Action::Reload {
        run.step_by(DT, &held);
    }
    run.command(Command::Utility);
    assert!(run.patch.is_some());
    assert_eq!(run.profile.haul.field.medkit[0], 1);
}

#[test]
fn a_patch_is_put_away_unspent_when_the_soldier_throws() {
    let mut run = field(Gun::Dorset);
    run.profile.haul.field.medkit = [1, 0, 0, 0, 0];
    run.player.hp = 50.;
    run.frags = 1;
    run.command(Command::Utility);
    assert!(run.patch.is_some());
    run.pose(Action::Frag);
    run.step_by(DT, &crate::events::Held::default());
    assert_eq!(run.patch, None);
    assert_eq!(run.profile.haul.field.medkit[0], 1);
}

#[test]
fn a_drawn_blade_heals_as_a_gun_does_and_a_strike_puts_the_patch_away_unspent() {
    let held = crate::events::Held::default();
    let mut run = field(Gun::Dorset);
    run.profile.haul.field.medkit = [2, 0, 0, 0, 0];
    run.player.hp = 50.;
    run.command(Command::Blade);
    run.command(Command::Utility);
    assert_eq!(run.patch, None, "both hands draw the blade");
    for _ in 0..60 {
        run.step_by(DT, &held);
    }
    run.command(Command::Utility);
    assert!(run.patch.is_some());
    while run.patch.is_some_and(|patch| !patch.committed) {
        run.step_by(DT, &crate::events::Held { fire: true, ..held });
        assert!(!run.blade.striking(), "the patch holds the hands: no strike");
    }
    assert_eq!(run.profile.haul.field.medkit[0], 1);
    while run.patch.is_some() {
        run.step_by(DT, &held);
    }
    assert!(run.blade.active(), "the blade comes back up");
    run.player.hp = 50.;
    run.command(Command::Utility);
    assert!(run.patch.is_some());
    run.command(Command::Quick);
    run.step_by(DT, &held);
    assert!(run.blade.striking());
    assert_eq!(run.patch, None);
    assert_eq!(run.profile.haul.field.medkit[0], 1);
}

/// A deployed soldier with two spare patches and a spare frag, plus locked supplies of both kinds.
fn packed() -> Run {
    use crate::conquest::tests::{deployed, land, orders};
    let mut run = deployed(&mut land(5), &orders(7, 1, true));
    run.pose(Action::Idle);
    let goods = crate::json::parse(
        r#"{"packs":[{"width":5,"height":4,"items":[
      {"id":"i1","kind":"medkit","width":2,"height":1,"count":1,"tier":0,"yield":[1,0,0],"locked":true},
      {"id":"i2","kind":"medkit","width":2,"height":1,"count":2,"tier":2,"yield":[2,0,0],"x":2},
      {"id":"i3","kind":"frag","width":1,"height":1,"count":1,"tier":0,"yield":[1,0,0],"y":1,"locked":true},
      {"id":"i4","kind":"frag","width":1,"height":1,"count":1,"tier":0,"yield":[1,0,0],"x":1,"y":1}
    ]}],"weapons":[],"supplies":[]}"#,
    )
    .unwrap();
    run.operation.as_mut().unwrap().finds_mut().load(&goods, &[0]).unwrap();
    run
}

#[test]
fn empty_slot_stays_empty_on_resupply_and_leaves_collected_and_packed_patches_intact() {
    let mut run = packed();
    let raw = r#"{"handling":"","skill":"","habit":"","conditioning":"","drills":[],"effects":[],"bionics":[],
        "utility":"none"}"#;
    run.soldier = crate::soldier::Soldier::read(&crate::json::parse(raw).unwrap()).unwrap();
    run.fill_slot();
    run.stock_up();
    assert!(run.tool.is_none());
    assert_eq!(run.profile.haul.field.medkit, [0; 5]);
    assert!(!run.short_of_supplies());
    run.player.hp = 10.;
    assert!(!run.use_medpatch(Medpatch::Rare));
    run.profile.haul.field.medkit[0] = 1;
    assert!(!run.use_medpatch(Medpatch::Common));
    run.command(Command::Utility);
    assert!(run.patch.is_none());
    assert!(run.state_json().contains(r#""utilityEmpty":true"#));
    assert_eq!(run.profile.haul.field.medkit[0], 1);
    run.soldier = crate::soldier::Soldier::default();
    assert_eq!(run.spare_patches(), [0, 0, 2]);
    assert_eq!(run.next_patch(), Some(Medpatch::Common));
}

#[test]
fn packed_patches_follow_the_issued_lot_and_a_lock_or_a_tool_keeps_them_intact() {
    let mut run = packed();
    run.profile.haul.field.medkit = [1, 0, 0, 0, 0];
    run.player.hp = 10.;
    assert_eq!(run.next_patch(), Some(Medpatch::Common));
    assert!(run.use_medpatch(Medpatch::Common));
    assert_eq!(run.player.hp, 35.);
    assert!(!run.use_medpatch(Medpatch::Common));
    assert_eq!(run.next_patch(), Some(Medpatch::Rare));
    assert!(run.state_json().contains(r#""stock":2,"item":{"kind":"medkit","grade":2"#));
    run.command(Command::Utility);
    assert!(run.patch.is_some());
    run.t += 1.1;
    run.advance_patch();
    assert_eq!(run.player.hp, 100.);
    assert_eq!(run.spare_patches(), [0, 0, 1]);
    run.player.hp = 10.;
    let patch = run.soldier;
    let file = r#"{"handling":"H1","skill":"F1","habit":"T1","conditioning":"C3","drills":[],"effects":[],"bionics":[],"utility":"repairTool"}"#;
    run.soldier = crate::soldier::Soldier::read(&crate::json::parse(file).unwrap()).unwrap();
    assert!(!run.use_medpatch(Medpatch::Rare));
    run.soldier = patch;
    assert!(run.use_medpatch(Medpatch::Rare));
    assert_eq!(run.player.hp, 85.);
    assert_eq!(run.next_patch(), None);
}

#[test]
fn a_spare_frag_leaves_the_pack_only_at_release_and_can_be_put_away_before_then() {
    let mut run = packed();
    run.frags = 0;
    assert_eq!(run.frag_count(), 1);
    assert!(run.state_json().contains(r#""frags":1"#));
    run.command(Command::Frag);
    assert_eq!(run.action, Action::Frag);
    assert_eq!(run.frag_count(), 1);
    let mut moved = run.clone();
    assert_eq!(moved.consume_spare("frag", None), Some(0));
    for one in [&mut run, &mut moved] {
        one.act = crate::tables::FRAG_RELEASE_AT;
        one.update_frag();
        assert_eq!(one.frag_count(), 0);
    }
    assert!(run.frag.is_some());
    assert!(moved.frag.is_none());
    assert!(!moved.can_frag());
}

#[test]
fn a_soldier_throws_what_their_slot_holds_then_what_is_in_the_pack() {
    use crate::parts::{Grenade, GrenadeKind};
    let mut run = packed();
    let throwing = |throwable: &str| {
        let file = format!(
            r#"{{"handling":"H1","skill":"F1","habit":"T1","conditioning":"C3","drills":[],"effects":[],"bionics":[]{throwable}}}"#
        );
        crate::soldier::Soldier::read(&crate::json::parse(&file).unwrap()).unwrap()
    };
    // One neither bought nor brought is no more than a frag.
    run.soldier = throwing(r#","throwable":"vortex""#);
    assert_eq!(run.issued_grenade(), Grenade::default());
    assert!(!run.state_json().contains(r#""grenade""#));
    run.soldier = throwing(r#","throwable":"vortex","brought":1"#);
    let brought = Grenade { kind: GrenadeKind::Vortex, grade: 1 };
    assert_eq!(run.issued_grenade(), brought);
    run.profile.supplies.grenades = [Some(2), Some(0)];
    assert_eq!(run.issued_grenade(), brought, "the better of the two");
    run.profile.supplies.grenades[1] = Some(2);
    assert_eq!(run.issued_grenade().grade, 2);
    assert!(run.state_json().contains(r#""grenade":{"kind":"vortex","grade":2}"#));
    run.frags = 1;
    assert_eq!(run.take_grenade(), Some(Grenade { grade: 2, ..brought }));
    // The pack has one frag that is not locked.
    assert_eq!(run.take_grenade(), Some(Grenade::default()));
    assert_eq!((run.take_grenade(), run.frag_count()), (None, 0));
}

#[test]
fn the_smallest_patch_that_covers_the_wound_is_spent_even_if_a_larger_one_was_packed_first() {
    let mut run = packed();
    run.profile.haul.field.medkit.fill(0);
    // Unlock the Common, then put it after the Rare by moving it to a new row.
    run.cargo(2 << 15);
    run.cargo((1 << 17) | (1 << 15) | (2 << 3));
    assert_eq!(run.spare_patches(), [1, 0, 2]);
    run.player.hp = 90.;
    assert_eq!(run.next_patch(), Some(Medpatch::Common));
    assert!(run.use_medpatch(Medpatch::Common));
    assert_eq!(run.spare_patches(), [0, 0, 2]);

    // The grade chosen on draw cannot spend a different grade on contact.
    let mut run = packed();
    run.profile.haul.field.medkit.fill(0);
    run.cargo(2 << 15);
    run.player.hp = 35.;
    assert_eq!(run.next_patch(), Some(Medpatch::Rare));
    run.command(Command::Utility);
    assert!(run.patch.is_some());
    run.cargo((1 << 17) | (2 << 15) | (1 << 9));
    run.t += 1.1;
    run.advance_patch();
    assert_eq!(run.player.hp, 35.);
    assert_eq!(run.spare_patches(), [1, 0, 0]);
}
