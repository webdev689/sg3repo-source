//! Exercise the live roll path before carrying, selling or extracting the items.
use super::*;

fn credit(pick: Pick) -> u32 {
    match pick.kind {
        "credits" => pick.count,
        "rationTin" | "enamelMug" | "playingCards" => 1,
        "workLamp" | "harmonica" | "fieldCompass" => 2,
        "pocketRadio" | "wristwatch" => 3,
        "wire" => 5,
        "coil" => 10,
        "surveyCamera" => 12,
        "lens" => 15,
        "regulator" => 20,
        "archive" => 30,
        "brassTelescope" => 35,
        "prism" => 45,
        "relic" => 70,
        "core" => 100,
        _ => 0,
    }
}

fn row(pick: Pick) -> usize {
    if PROTECTION.contains(&pick.kind) || BLADES.contains(&pick.kind) {
        return pick.tier as usize;
    }
    if PARTS.contains(&pick.kind) {
        return (pick.tier as usize).max(1);
    }
    match pick.kind {
        "material" => 1,
        "highGrade" => 1 + pick.count as usize,
        "medkit" | "frag" | "inferno" | "vortex" => 2,
        "repairTool" | "relic" => 3,
        "weapon" | "core" | "anomalous" | "dusk" | "glacier" | "solar" => 4,
        name if RARE.contains(&name) => 2,
        name if TRADE.contains(&name) => 1,
        name if CHEAP.contains(&name) || SCRAP.contains(&name) || name == "credits" => 0,
        _ => panic!("unclassified find {pick:?}"),
    }
}

#[test]
fn every_ordinary_label_rolls_the_same_and_only_the_two_locked_finds_buy_a_floor() {
    for level in 0..5 {
        for seed in 0..2000 {
            let roll = |label| contents(seed, 7, 0, level, label, true).collect::<Vec<_>>();
            let ordinary = roll(None);
            for &label in &crate::spoils::search::CACHES[..5] {
                assert_eq!(roll(Some(label)), ordinary);
            }
            let vault = roll(Some("vault"));
            let tray = roll(Some("hold"));
            assert_eq!((vault.len(), tray.len()), (3, 2));
            assert!(vault.iter().all(|&pick| row(pick) >= 2) && row(tray[0]) >= 2);
            for items in [ordinary, vault, tray] {
                assert!(items.iter().filter(|pick| pick.kind == "weapon").count() <= 1);
            }
        }
    }
}

#[test]
fn all_six_pieces_can_roll_at_every_grade_and_harder_missions_improve_them() {
    let mut unique = [[false; 5]; 6];
    let mut previous = 0;
    for level in 0..5 {
        let mut points = 0;
        for seed in 0..50_000 {
            for pick in contents(seed, 17, 0, level, None, true) {
                if let Some(piece) = PROTECTION.iter().position(|&name| name == pick.kind) {
                    assert_eq!(pick.count, 1);
                    unique[piece][pick.tier as usize] = true;
                    points += pick.tier;
                }
            }
        }
        assert!(points > previous);
        previous = points;
    }
    assert!(unique.into_iter().flatten().all(|found| found));
}

#[test]
fn all_twenty_fixed_blades_can_drop_from_real_containers() {
    let mut seen = [[false; 5]; 4];
    for seed in 0..50_000 {
        for piece in contents(seed, 17, 0, 4, None, true) {
            if let Some(index) = BLADES.iter().position(|kind| *kind == piece.kind) {
                assert_eq!(piece.count, 1);
                seen[index][piece.tier as usize] = true;
            }
        }
    }
    assert!(seen.into_iter().flatten().all(|yes| yes));
}

#[test]
fn exhausted_guns_reroll_only_within_rarest_and_large_maps_keep_filling() {
    for level in 0..5 {
        let mut guns = 0;
        let mut total = 0;
        for id in 0..1020 {
            let items = contents(133, id, 1, level, None, guns < GUNS);
            for pick in items {
                guns += usize::from(pick.kind == "weapon");
                total += 1;
            }
            assert!(guns <= GUNS);
        }
        assert!(total > 1800 && total < 2300);
        if level == 4 {
            assert_eq!(guns, GUNS);
        }
        let mut dice = Dice::at(18, 42, 0);
        for _ in 0..500 {
            let pick = draw(&mut dice, level, 4, false);
            assert_eq!(row(pick), 4);
            assert_ne!(pick.kind, "weapon");
        }
    }
}

#[test]
#[expect(clippy::print_stdout, reason = "record the measured economy for the balance audit")]
fn twenty_containers_pay_the_decided_economy() {
    const MISSIONS: u32 = 20_000;
    for level in 0..5 {
        let mut totals = [0_u32; 9];
        let mut grades = [0_u32; 3];
        let mut rows = [0_u32; 5];
        let mut stacks = [0_u32; 3];
        let mut grenades = [0_u32; 3];
        let mut stream = Random { state: 815974 };
        for _ in 0..MISSIONS {
            stream.draw();
            let seed = stream.state;
            let mut guns = 0;
            for id in 0..20 {
                match shared(seed, id, level) {
                    Some(Kind::Alloy) => totals[7] += 1,
                    Some(Kind::Shards) => totals[8] += 1,
                    None => {}
                    _ => panic!("shared gear"),
                }
                let mut filled = 0;
                for pick in contents(seed, id, 0, level, None, guns < GUNS) {
                    filled += 1;
                    rows[row(pick)] += 1;
                    totals[0] += credit(pick);
                    totals[1] += match pick.kind {
                        "material" => pick.count,
                        "brokenPump" => 3,
                        "seizedMotor" => 2,
                        k if SCRAP.contains(&k) => 1,
                        _ => 0,
                    };
                    if let Some(i) = ["frag", "inferno", "vortex"].iter().position(|&k| k == pick.kind) {
                        grenades[i] += 1;
                        totals[3] += 1;
                        grades[pick.tier as usize] += 1;
                    }
                    if pick.kind == "medkit" {
                        totals[2] += 1;
                        grades[pick.tier as usize] += 1;
                    }
                    totals[4] += u32::from(pick.kind == "repairTool");
                    totals[5] += u32::from(row(pick) >= 3);
                    guns += usize::from(pick.kind == "weapon");
                }
                stacks[filled - 1] += 1;
            }
            totals[6] += guns as u32;
        }
        let means = totals.map(|n| f64::from(n) / f64::from(MISSIONS));
        std::println!("economy {level} {MISSIONS} {means:?}");
        let near = |actual: f64, wanted: f64, tolerance: f64| {
            assert!((actual - wanted).abs() < tolerance, "tier {level}, got {actual}, wanted {wanted}")
        };
        for (n, expected) in rows.into_iter().zip(ROWS[level]) {
            near(f64::from(n) / f64::from(rows.iter().sum::<u32>()), f64::from(expected) / 1000., 0.002);
        }
        for (n, expected) in grades.into_iter().zip(GRADES[level]) {
            near(f64::from(n) / f64::from(grades.iter().sum::<u32>()), f64::from(expected) / 100., 0.015);
        }
        for (n, expected) in grenades.into_iter().zip([0.5, 0.25, 0.25]) {
            near(f64::from(n) / f64::from(grenades.iter().sum::<u32>()), expected, 0.018);
        }
        for n in stacks {
            near(f64::from(n) / f64::from(MISSIONS * 20), 1. / 3., 0.005);
        }
        near(means[7], f64::from(ALLOY[level]) / 500., 0.02);
        near(means[8], f64::from(SHARDS[level]) / 500., 0.006);
        if level == 1 || level == 4 {
            let expected =
                if level == 1 { [58., 24., 1.2, 1.2, 0.3, 1., 0.16] } else { [84., 24., 2.5, 2.5, 1.3, 3.6, 0.40] };
            for ((actual, wanted), tolerance) in
                means.into_iter().zip(expected).zip([1.6, 1., 0.12, 0.12, 0.09, 0.09, 0.025])
            {
                near(actual, wanted, tolerance);
            }
        }
    }
}

#[path = "pressure_tests.rs"]
mod pressure_tests;
