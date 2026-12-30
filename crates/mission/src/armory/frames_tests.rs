use super::*;
use crate::armory::{Loadout, MAGAZINE, SUPPLY, share_for, spend};
use crate::json::parse;
use crate::tables::Gun;

#[test]
fn fifteen_cadences_match_the_inventory_on_either_art_key() {
    let reference = include_str!("../../../../shared/armory.ts");
    let table = reference.split_once("const frames = [").unwrap().1.split_once("] as const").unwrap().0;
    assert_eq!(table.lines().filter(|line| line.contains('[')).count(), 15);
    for ((key, (id, profile)), legacy) in VARIANTS
        .iter()
        .copied()
        .enumerate()
        .map(|entry| (entry, true))
        .chain(EXTRA.map(|(key, id, profile)| ((key as usize, (id, profile)), false)))
    {
        let Variant { damage, rpm, range, reload, mag, capacity } = profile;
        let name = id.name();
        assert!(table.contains(&format!("[{key}, '{name}', {damage}, {rpm}, {range}, {reload}, {mag}, {capacity}]")));
        if legacy {
            let old = Loadout::new(Gun::Jovian, key as u32, 0).unwrap();
            assert_eq!(old.archetype, id);
            assert!(old.tuning.is_none());
        }
        for variant in [key, key ^ 1] {
            let raw = format!(r#"{{"foundry":"Dorset","variant":{variant},"archetype":"{name}"}}"#);
            let kit = Loadout::parse(&parse(&raw).unwrap()).unwrap();
            assert_eq!((kit.variant, kit.archetype), (key as u32, id));
            let stats = kit.stats();
            assert_eq!([stats.damage, stats.rpm, stats.range, stats.reload], [damage, rpm, range, reload]);
            assert_eq!((stats.mag, stats.capacity), (mag, capacity));
        }
    }
}

#[test]
fn tuning_and_optics_are_bounded_and_only_come_from_the_manifest() {
    let kit = |fields: &str| {
        let raw = format!(r#"{{"foundry":"Crimson","variant":8,{fields}}}"#);
        Loadout::parse(&parse(&raw).unwrap())
    };
    for bad in [
        r#""archetype":"medium""#,
        r#""tuning":{"mag":81}"#,
        r#""tuning":{"damage":71}"#,
        r#""tuning":{"spread":-1}"#,
        r#""tuning":{"recoil":0.5}"#,
        r#""tuning":{"cooldown":0}"#,
        r#""tuning":[] "#,
        r#""skin":"other""#,
        r#""tuning":{},"feed":"grip""#,
        r#""tuning":{},"under":"light""#,
        r#""sight":3,"tuning":{}"#,
    ] {
        assert_eq!(kit(bad), None, "{bad}");
    }
    assert_eq!(kit(r#""sight":2,"tuning":{}"#).unwrap().sight, 2);
    let raw = parse(r#"{"foundry":"Crimson","variant":4,"sight":3,"skin":"dusk","tuning":{"damage":70}}"#).unwrap();
    assert_eq!(Loadout::parse(&raw).unwrap().sight, 3);
    assert_eq!(Loadout::read(&raw, Some(Gun::Crimson)), Loadout::new(Gun::Crimson, 4, 0));
}

#[test]
fn issued_mounts_round_trip_without_applying_bonuses_twice() {
    let plain = Loadout::new(Gun::Jovian, 8, 0).unwrap();
    for rail in ["grip", "laser"] {
        for feed in ["light", "extended"] {
            let raw = format!(r#"{{"foundry":"Jovian","variant":8,"tuning":{{}},"under":"{rail}","feed":"{feed}"}}"#);
            let value = parse(&raw).unwrap();
            let issued = Loadout::parse(&value).unwrap();
            assert_eq!(issued.stats().mag, plain.stats().mag);
            assert_eq!(Loadout::read(&value, Some(Gun::Jovian)), Some(plain));
            let mut text = crate::json::Text::default();
            let mut writer = Writer::new(&mut text);
            issued.write_gear(&mut writer);
            assert!(text.0.contains(&format!(r#""under":"{rail}""#)));
            assert!(text.0.contains(&format!(r#""feed":"{feed}""#)));
        }
    }
}

#[test]
fn even_non_divisor_capacities_spend_one_round_per_shot() {
    for (bank, most) in [(SUPPLY, 990), (MAGAZINE, 86)] {
        for size in 1..=most {
            let mut full = bank;
            for count in (1..=size).rev() {
                assert_eq!(full * size / bank, count);
                assert_eq!(full, share_for(count, bank, size));
                spend(&mut full, bank, size);
            }
            assert_eq!(full, 0);
            // Pickups and swaps may also leave partial rounds.
            for mut share in 0..=bank {
                let rounds = share * size / bank;
                if rounds != 0 {
                    spend(&mut share, bank, size);
                    assert_eq!(share * size / bank, rounds - 1);
                }
            }
        }
    }
}

#[test]
fn atelier_finishes_survive_deployment_without_changing_the_gun() {
    let plain = Loadout::new(Gun::Dorset, 0, 0).unwrap().stats();
    for skin in ["nebula", "faultline", "undertow"] {
        let raw = format!(r#"{{"foundry":"Dorset","variant":0,"tuning":{{}},"skin":"{skin}"}}"#);
        let issued = Loadout::parse(&parse(&raw).unwrap()).unwrap();
        let actual = issued.stats();
        assert_eq!((actual.damage, actual.mag, actual.rpm), (plain.damage, plain.mag, plain.rpm));
        let mut output = crate::json::Text::default();
        issued.write_gear(&mut Writer::new(&mut output));
        assert!(output.0.contains(&format!(r#""skin":"{skin}""#)));
    }
}
