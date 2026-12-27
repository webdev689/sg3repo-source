use super::*;
use crate::armory::{Loadout, SUPPLY};
use crate::json::parse;
use crate::parts::{Action, Options, Status};
use crate::profile::Profile;
use crate::tables::Kind;
use crate::tick::DT;
use crate::{Act, Held};

/// What a player reads for each perk, on the page itself.
const WORDS: &str = include_str!("../../../../shared/crew/marketWeapon.ts");

/// The sentence a player reads for `name`.
fn text(name: &str) -> &'static str {
    let quoted = WORDS.split_once(&format!("  '{name}':"));
    let entry = quoted.or_else(|| WORDS.split_once(&format!("  {name}:"))).expect(name).1;
    entry.split_once("',").unwrap().0
}

fn armed(foundry: Gun, variant: u32, perks: &str) -> Loadout {
    let raw = format!(r#"{{"foundry":"{}","variant":{variant},"sight":0,"perks":[{perks}]}}"#, foundry.name());
    Loadout::parse(&parse(&raw).unwrap()).unwrap()
}

/// A range with a gun of `perks` in hand and nothing before it.
fn range(foundry: Gun, variant: u32, perks: &str) -> Run {
    let mut run = Run::new(Profile::new_file(), None, Options::default(), 4827);
    run.act(&Act::ThrowDrill);
    run.change_primary(armed(foundry, variant, perks));
    run.t = 1.;
    run.pose(Action::Idle);
    (run.player.pitch, run.player.y) = (0., 1.);
    run.host.clear();
    run
}

fn target(run: &mut Run, distance: f64, hp: f64) -> usize {
    let index = run.spawn(Kind::Husk, run.player.x, run.player.z - distance, 0.);
    (run.host[index].lift, run.host[index].hp) = (0., hp);
    index
}

/// Kills a target of its own with a round, and clears it away.
fn kill(run: &mut Run) {
    run.host.clear();
    let index = target(run, 4., 0.1);
    run.t += 1.;
    run.pose(Action::Idle);
    run.shoot();
    assert_eq!(run.host[index].status, Status::Death);
}

/// The damage a round does now to a fresh target of `hp`.
fn damage(run: &mut Run, hp: f64) -> f64 {
    run.host.clear();
    let index = target(run, 4., hp);
    run.shoot();
    hp - run.host[index].hp
}

#[test]
fn every_perk_of_the_page_is_one_the_rules_know_and_no_other_counts() {
    for (name, perk) in PERKS {
        assert!(!text(name).is_empty());
        let kit = armed(Gun::Crimson, 0, &format!(r#""{name}""#));
        assert!(kit.perks.has(perk) && kit.perks.0.count_ones() == 1, "{name}");
    }
    let table = WORDS.split_once("const universal").unwrap().1.split_once("function integer").unwrap().0;
    assert_eq!(table.matches(".',").count(), PERKS.len());
    assert_eq!(armed(Gun::Dorset, 0, r#""Berserk",4"#).perks, Perks::default());
}

#[test]
fn a_gun_keeps_its_perks_through_a_change_of_sight_and_no_other_gun_gains_them() {
    let mut run = range(Gun::Dorset, 0, r#""Momentum""#);
    run.act(&Act::Pause);
    run.act(&Act::Armory { foundry: Gun::Dorset, variant: 0, sight: 1 });
    assert!(run.active_kit().unwrap().perks.has(Perk::Momentum));
    run.act(&Act::Armory { foundry: Gun::Dorset, variant: 3, sight: 0 });
    assert!(!run.active_kit().unwrap().perks.has(Perk::Momentum));
}

#[test]
fn the_steadying_perks_tighten_a_shot_by_what_they_say() {
    let mut run = range(Gun::Dorset, 0, r#""Deadeye","Momentum","Entrenched""#);
    let kit = run.profile.armory.unwrap();
    assert_eq!(run.poise(kit), [1.; 2]);
    run.firearm.edge.precise = 4;
    assert!((run.poise(kit)[0] - 0.68).abs() < 1e-9);
    assert!(text("Deadeye").contains("by 8%. Up to four stacks"));
    run.firearm.edge = Edge::default();
    run.player.motion.low = true;
    assert_eq!(run.poise(kit), [1., 0.65]);
    assert!(text("Entrenched").contains("35%"));
    run.player.motion.low = false;
    kill(&mut run);
    assert_eq!(run.poise(kit), [0.8, 0.75]);
    assert!(text("Momentum").contains("by 20% and reduces recoil buildup by 25% for 3 seconds"));
    run.t += MOMENTUM;
    assert_eq!(run.poise(kit), [1.; 2]);
}

#[test]
fn deadeye_counts_weak_points_in_a_row_and_starts_over_on_a_miss() {
    let mut run = range(Gun::Dorset, 0, r#""Deadeye""#);
    target(&mut run, 4., 500.);
    run.aim = 1.;
    for hits in [1, 2, 3, 4, 4] {
        run.t += 1.;
        run.shoot();
        assert_eq!(run.firearm.edge.precise, hits);
    }
    run.player.yaw = 1.;
    run.t += 1.;
    run.shoot();
    assert_eq!(run.firearm.edge.precise, 0);
}

#[test]
fn the_hard_hitting_perks_add_what_they_say() {
    let plain = damage(&mut range(Gun::Dorset, 0, ""), 5.);
    let mut run = range(Gun::Dorset, 0, r#""Executioner""#);
    assert_eq!(damage(&mut run, 5.), plain);
    run.t += 1.;
    let full = run.host[0].full;
    let weak = damage(&mut run, full * 0.29);
    assert!((weak / plain - 1.15).abs() < 1e-9, "{weak} {plain}");
    assert!(text("Executioner").contains("15% more damage to enemies below 30%"));
    let mut run = range(Gun::Dorset, 0, r#""Last Reserve""#);
    run.firearm.supply = SUPPLY / 5;
    assert_eq!(damage(&mut run, 5.), plain);
    run.t += 1.;
    assert!((damage(&mut run, 5.) / plain - 1.1).abs() < 1e-9);
    assert!(text("Last Reserve").contains("10% more damage when below 20%"));
    assert_eq!(range(Gun::Dorset, 0, r#""Scavenger""#).scavenged(100), 125);
    assert!(text("Scavenger").contains("25% more ammunition"));
    let mut run = range(Gun::Crimson, 0, r#""Cold Blooded""#);
    let kit = run.profile.armory.unwrap();
    for stacks in [1, 2, 3, 4, 5, 5] {
        kill(&mut run);
        assert!((run.power(kit) - (1. + 0.04 * f64::from(stacks))).abs() < 1e-9);
    }
    run.t += COLD;
    assert_eq!(run.power(kit), 1.);
    assert!(text("Cold Blooded").contains("4% damage per direct kill, up to five stacks. Four seconds"));
}

#[test]
fn withdrawal_starts_slow_and_hits_harder_once_hot() {
    let mut run = range(Gun::Crimson, 0, r#""Withdrawal""#);
    let kit = run.profile.armory.unwrap();
    assert_eq!((run.rate(kit), run.power(kit)), (0.9, 1.));
    let shots = kit.arms().mag * 3 / 4;
    while run.heat(kit) < HOT {
        run.t += 1.;
        run.shoot();
    }
    assert!(run.firearm.rounds(kit) <= kit.arms().mag - shots);
    assert!((run.rate(kit) - 1.).abs() < 1e-9 && (run.power(kit) - 1.15).abs() < 1e-9);
    assert!(text("Withdrawal").contains("15% damage at 75% heat. The cold fire-rate penalty of 10%"));
    // The deadline of the next round is the slower one.
    let next = |perks: &str| {
        let mut run = range(Gun::Crimson, 0, perks);
        run.shoot();
        run.firearm.next - run.t
    };
    assert!((next("") / next(r#""Withdrawal""#) - 0.9).abs() < 1e-9);
}

#[test]
fn the_hurrying_perks_shorten_a_reload_while_they_last() {
    let mut run = range(Gun::Dorset, 0, r#""Desperation","Field Medic""#);
    run.pose(Action::Reload);
    assert_eq!(run.quickness(), 1.);
    run.player.hp = 34.;
    assert_eq!(run.quickness(), 1.25);
    assert!(text("Desperation").contains("25% faster when below 35 health"));
    run.aided(true);
    assert_eq!(run.quickness(), 1.5);
    run.player.hp = 35.;
    assert_eq!(run.quickness(), 1.25);
    assert!(text("Field Medic").contains("by 25% for 6 seconds"));
    run.t += MEDIC;
    assert_eq!(run.quickness(), 1.);
    run.aided(false);
    assert_eq!(run.quickness(), 1., "only a revive hurries the hands");
}

#[test]
fn a_third_kill_in_four_seconds_opens_a_well_that_holds_and_wears_down() {
    let mut run = range(Gun::Crimson, 0, "");
    run.start(crate::Step::Breach);
    run.change_primary(armed(Gun::Crimson, 0, r#""Red Planet""#));
    let (x, z) = (run.player.x, run.player.z);
    let chain = |run: &mut Run, waits: &[f64]| {
        for wait in waits {
            run.t += wait;
            run.direct_kill([x, 0., z - 4.]);
        }
    };
    chain(&mut run, &[0., CHAINED, 1.]);
    assert!(run.wells.chain.is_none(), "the first kill has gone cold");
    chain(&mut run, &[1.]);
    assert!(run.wells.chain.is_some());
    assert!(text("Red Planet").contains("Three direct kills in 4 seconds"));
    run.host.clear();
    let near = run.spawn(Kind::Husk, x + 2., z - 4., 0.);
    let far = run.spawn(Kind::Husk, x, z - 16., 0.);
    (run.host[near].status, run.host[near].hp) = (Status::Attack, 50.);
    let beyond = run.host[far].hp;
    let (mut bites, mut hp) = (0, 50.);
    while run.wells.chain.is_some() {
        run.step_by(DT, &Held::default());
        if run.host[near].hp < hp {
            bites += 1;
            assert_eq!(run.host[near].status, Status::Idle, "a bite breaks its blow off");
        }
        hp = run.host[near].hp;
    }
    assert!((9..=10).contains(&bites), "{bites} bites in two seconds");
    assert!((run.host[near].x - x).abs() < 1., "it is drawn in");
    assert_eq!(run.host[far].hp, beyond);
    chain(&mut run, &[1.; 3]);
    assert!(run.wells.chain.is_none(), "it rests for fifteen seconds");
    assert!(text("Red Planet").contains("Cooldown of 15 seconds"));
    chain(&mut run, &[RESTS, 1., 1.]);
    assert!(run.wells.chain.is_some());
}

#[test]
fn the_page_is_told_what_each_perk_has_going() {
    let read = |run: &Run| parse(&run.state_json()).unwrap().get("armory").unwrap().clone();
    assert!(read(&range(Gun::Crimson, 0, "")).get("edge").is_none());
    let mut run = range(Gun::Crimson, 0, r#""Cold Blooded""#);
    kill(&mut run);
    run.t += 1.;
    let armory = read(&run);
    let edge = armory.get("edge").unwrap();
    assert_eq!(edge.get("stacks").unwrap().number(), Some(1.));
    assert_eq!(edge.get("killed").unwrap().number(), Some(1.));
    let mut run = range(Gun::Crimson, 0, r#""Red Planet""#);
    kill(&mut run);
    run.t += 1.;
    let armory = read(&run);
    let edge = armory.get("edge").unwrap();
    assert_eq!(edge.get("chain"), Some(&Value::Array(alloc::vec![Value::Number(1.)])));
}

#[test]
fn a_manifest_cannot_add_an_off_foundry_special_or_exceed_the_legendary_pool() {
    let specials = r#""Cold Blooded","Red Planet","Withdrawal""#;
    assert_eq!(armed(Gun::Jovian, 0, specials).perks, Perks::default());
    let crimson = armed(Gun::Crimson, 0, specials);
    assert_eq!(crimson.perks.0.count_ones(), 1);
    assert!(crimson.perks.has(Perk::ColdBlooded));
    let over = armed(Gun::Dorset, 0, r#""Scavenger","Deadeye","Entrenched","Momentum","Last Reserve""#);
    assert_eq!(over.perks.0.count_ones(), 4);
}
