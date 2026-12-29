//! Save boundaries for recovered supplies, kept separate from drop generation.

use super::*;
use crate::json::parse;
use crate::profile::normalize;
use crate::tables::Gun;
use crate::{Act, Command, Options, Run, Step};

fn pilot() -> Profile {
    let mut file = Profile::new_file();
    file.alias = "Kestrel".into();
    file.starter = Some(Gun::Crimson);
    file.save = Step::Breach;
    file
}

#[test]
fn checkpoint_retry_and_reload_keep_claims_and_amounts_together() {
    let mut run = Run::new(pilot(), None, Options::default(), 17);
    run.start(Step::Breach);
    let id = 4 * SLOTS + 31;
    assert!(run.profile.collect(id, Kind::Credits, 0, 35));
    assert!(run.profile.collect(id + 1, Kind::Medkit, 4, 1));
    assert!(run.profile.collect(id + 2, Kind::Alloy, 0, 3));
    assert!(!run.profile.collect(id + 1, Kind::Medkit, 1, 1), "a reroll cannot change a claim");
    run.save();
    let recovered = run.saved.clone().unwrap();
    assert_eq!(recovered, run.profile);
    assert_eq!(recovered.haul.bank, Stock::default());
    run.dead = true;
    run.act(&Act::Retry { flip_damage: true });
    assert_eq!(run.profile, recovered);
    assert!(!run.profile.collect(id, Kind::Credits, 0, 35));
    run.enter(Step::Survivors);
    assert!(run.profile.collect(id + SLOTS, Kind::Credits, 0, 7), "same local ID in another encounter");
    assert!(run.profile.collect(id + 3, Kind::Medkit, 2, 1), "an earlier drop can still be reached");
    run.act(&Act::Title { save: true });
    run.cross();
    assert_eq!(run.step, Step::Survivors);
    assert!(!run.profile.collect(id + 3, Kind::Medkit, 2, 1));
    let field = run.profile.haul.field;
    assert_eq!((field.credits, field.alloy), (42, 3));
    assert_eq!(field.medkit, [0, 0, 1, 0, 1]);
    assert_eq!(field.plate, [0; 5]);
}

#[test]
fn only_successful_extraction_deposits_the_haul_and_boarding_does_not_repeat_it() {
    let mut file = pilot();
    file.haul.bank.credits = 26;
    for tier in 0..5 {
        assert!(file.collect(tier + 5, Kind::Medkit, tier, tier + 1));
    }
    assert!(file.collect(11, Kind::Credits, 0, 19));
    assert!(file.collect(12, Kind::Alloy, 0, 3));
    let mut run = Run::new(file, None, Options::default(), 7);
    run.start(Step::Axis);
    run.command(Command::Skip);
    assert_eq!(run.step, Step::Boarding);
    assert_eq!(run.saved.as_ref().unwrap().haul.bank.credits, 26);
    run.command(Command::Skip);
    let bank = Stock { credits: 45, alloy: 3, plate: [0; 5], medkit: [1, 2, 3, 4, 5] };
    assert_eq!(run.step, Step::Meeting);
    assert_eq!(run.saved, Some(run.profile.clone()));
    assert_eq!(run.profile.haul, Haul { bank, ..Haul::default() });
    // Older files can still own Medpatches in all five acquisition bins.
    let restored = normalize(&parse(&run.profile.json()).unwrap()).unwrap();
    assert_eq!(restored.haul.bank.medkit, [1, 2, 3, 4, 5]);
    run.command(Command::Skip);
    run.act(&Act::BoardVessel);
    assert_eq!(run.step, Step::Orbit);
    assert_eq!(run.profile.haul.bank, bank);
    assert!(!run.profile.collect(11, Kind::Credits, 0, 19));
    run.profile.secure_haul();
    run.act(&Act::Title { save: true });
    run.cross();
    assert_eq!(run.step, Step::Orbit);
    assert_eq!(run.profile.haul, Haul { bank, ..Haul::default() });
}

#[test]
fn a_drill_or_practice_never_enriches_the_campaign() {
    for (practice, drill) in [(false, true), (true, false), (true, true)] {
        let mut file = pilot();
        file.practice = practice;
        file.drill = drill;
        assert!(!file.collect(0, Kind::Credits, 0, 12));
        file.haul.field.alloy = 99;
        file.secure_haul();
        assert_eq!(file.haul.bank, Stock::default());
    }
}

#[test]
fn invalid_counts_overflows_and_unreceipted_cargo_cannot_pay() {
    let raw = r#"{"version":3,"alias":"Kestrel","starter":"Dorset","save":"vault",
        "haul":{"bank":{"credits":9007199254740991,"alloy":1.4,"plate":[-1,2,4294967296,"6",true,14]},
        "field":{"credits":500},"claims":[-1]}}"#;
    let mut file = normalize(&parse(raw).unwrap()).unwrap();
    assert_eq!(file.haul.bank, Stock { credits: MAX_BALANCE, plate: [0, 2, 0, 0, 0], ..Stock::default() });
    assert_eq!(file.haul.field, Stock::default());
    assert!(!file.collect(1, Kind::Credits, 0, 1));
    assert!(!file.collect(1, Kind::Medkit, 5, 1));
    assert!(!file.collect(1, Kind::Medkit, 0, 0));
    assert!(!file.collect(u32::MAX, Kind::Medkit, 2, 1));
    assert!(!file.claimed(1));
    file.haul.bank.alloy = MAX_BALANCE - u64::from(u32::MAX);
    assert!(file.collect(1, Kind::Alloy, 0, u32::MAX));
    assert!(!file.collect(2, Kind::Alloy, 0, 1));
    assert!(!file.claimed(2));
    let orbit = file.json().replace(r#""cleared":false"#, r#""cleared":true"#);
    assert_eq!(normalize(&parse(&orbit).unwrap()).unwrap().haul.field, Stock::default());
}

#[test]
fn large_balances_cross_the_old_limit_and_retain_every_unit_through_extraction() {
    let mut file = pilot();
    file.haul.bank.credits = u64::from(u32::MAX);
    file.haul.bank.alloy = MAX_BALANCE - 3;
    file.haul.paid = [1 << 32, MAX_BALANCE - 1];
    assert!(file.collect(1, Kind::Credits, 0, 5));
    assert!(file.collect(2, Kind::Alloy, 0, 3));
    let mut file = file.normalized().unwrap();
    assert!(!file.collect(1, Kind::Credits, 0, 5));
    assert!(!file.collect(3, Kind::Alloy, 0, 1));
    assert!(!file.claimed(3));
    file.secure_haul();
    assert_eq!(file.haul.bank.credits, (1 << 32) + 4);
    assert_eq!(file.haul.bank.alloy, MAX_BALANCE);
    assert_eq!(file.haul.paid, [1 << 32, MAX_BALANCE - 1]);
    assert_eq!(file.normalized(), Some(file));
}

#[test]
fn what_missions_paid_stays_with_the_bank_it_was_paid_into() {
    let raw = r#"{"version":3,"alias":"Kestrel","starter":"Dorset","save":"vault",
        "haul":{"bank":{"alloy":6},"paid":[80,16],"field":{"alloy":4},"claims":[1]}}"#;
    let mut file = normalize(&parse(raw).unwrap()).unwrap();
    file.secure_haul();
    assert_eq!((file.haul.bank.alloy, file.haul.paid), (10, [80, 16]), "a pack's own Alloy is no mission's pay");
    assert_eq!(file.normalized(), Some(file));
    for invalid in ["-1", "0.5", "9007199254740992", "null"] {
        let save = raw.replace("16", invalid);
        assert_eq!(normalize(&parse(&save).unwrap()).unwrap().haul.paid, [80, 0]);
    }
    let spent = r#"{"version":3,"alias":"Kestrel","save":"orbit","haul":{"bank":{},"paid":[0,16]}}"#;
    let file = normalize(&parse(spent).unwrap()).unwrap();
    assert!(file.json().contains(r#""paid":[0,16]"#), "an empty bank forgot what it was paid");
}

#[test]
fn even_a_full_claim_map_round_trips_under_the_account_save_limit() {
    let mut file = pilot();
    let full = Stock { credits: MAX_BALANCE, alloy: MAX_BALANCE, plate: [u32::MAX; 5], medkit: [u32::MAX; 5] };
    file.haul =
        Haul { bank: full, paid: [MAX_BALANCE; 2], field: full, claims: vec![u32::MAX; WORDS], mission: u32::MAX };
    assert!(file.json().len() < 12_288, "{} bytes", file.json().len());
    assert_eq!(file.normalized(), Some(file));
}

#[test]
fn another_missions_pickups_never_hide_a_drop() {
    let mut file = pilot();
    assert!(file.collect(7, Kind::Credits, 0, 5));
    file.claims_for(1);
    assert!(!file.claimed(7), "the intro's pickup hid the next mission's drop of the same number");
    assert!(file.collect(7, Kind::Credits, 0, 5));
    assert!(file.json().contains("\"mission\":1"));
    let mut saved = file.normalized().expect("a file");
    assert_eq!(saved, file);
    saved.claims_for(1);
    assert!(saved.claimed(7), "the claims came back as the next mission's");
}
