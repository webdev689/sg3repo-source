//! Starter tuning for the drops. Each enemy owns its rolls, independent of
//! kill order, effects, how many shots landed and the campaign's weapon selection.
//! The mission's stage says which kills drop a set item, and an enemy's rank and class how much it pays.

use super::{Item, Kind};
use crate::stage::Stage;
use crate::tables::Kind as Enemy;

// Cumulative Medpatch cutoffs in ten-thousandths. Keep the Common and Uncommon
// ranges intact. Every higher roll is Rare. The introduction uses Normal
// independent of the player's damage assistance setting.
const MEDPATCH_TIERS: [[u32; 2]; 5] = [
    [7000, 9400], // Easy
    [5600, 8700], // Normal
    [4300, 7600], // Hard
    [3000, 6400], // Brutal
    [1700, 5000], // Grim
];
const NORMAL: usize = 1;

fn medpatch_tier(difficulty: usize, roll: u32) -> u32 {
    MEDPATCH_TIERS[difficulty].iter().map(|&cutoff| u32::from(roll >= cutoff)).sum()
}

/// The alias identifies the pilot in the opening campaign. The same deployment
/// resumed at a checkpoint must give the same items even under a new run seed.
fn dice(alias: &str, base: u32) -> impl Fn(u32, u32) -> u32 {
    let pilot = alias.bytes().fold(0x811c_9dc5_u32, |hash, byte| (hash ^ u32::from(byte)).wrapping_mul(0x0100_0193));
    move |purpose, sides| {
        let mut word = pilot ^ base.wrapping_mul(0x9e37_79b9) ^ purpose;
        word = (word ^ (word >> 16)).wrapping_mul(0x7feb_352d);
        word = (word ^ (word >> 15)).wrapping_mul(0x846c_a68b);
        (word ^ (word >> 16)) % sides
    }
}

/// Of a hundred kills on a mission, how many leave Credits, and how many Credits: a few, as the mission is what pays.
const MISSION_CREDITS: [u32; 2] = [1, 5];

/// What a kill on a mission leaves: rarely a few Credits, rarely ammo, and never anything else.
pub(super) fn on_mission(alias: &str, stage: &Stage, word: u32, id: u32) -> Option<Item> {
    let [credits, many] = MISSION_CREDITS;
    let chance = dice(alias, word)(1, 100);
    let (kind, count) = if chance < credits { (Kind::Credits, many) } else { (Kind::Ammo, 1) };
    (chance < credits + stage.ammo_drops).then_some(Item { id, kind, tier: 0, count })
}

/// Normal enemies release at most one item, and ammo only where nothing else fell. The Bulwark always releases credits,
/// and keeps the better of two quality rolls if a kit drops. No kill leaves alloy: its lane and its ID stay empty, so
/// that every other item keeps its own.
pub(super) fn items(alias: &str, stage: &Stage, base: u32, enemy: Enemy, light: bool) -> [Option<Item>; 4] {
    let roll = dice(alias, base);
    let boss = enemy == Enemy::Bulwark;
    let sequence = (base % crate::haul::SLOTS) / 4;
    let lane = stage.set_drops.iter().find(|&&(kill, _)| kill == sequence).map_or_else(
        || {
            let thresholds = if light { [32, 42, 45] } else { [49, 71, 85] };
            let chance = roll(1, 100);
            thresholds.partition_point(|&threshold| threshold <= chance)
        },
        |&(_, lane)| lane,
    );
    let credits = if boss {
        90 + roll(2, 31)
    } else if light {
        4 + roll(2, 6)
    } else {
        10 + roll(2, 11)
    };
    // Leave the retired half of this lane empty. Keep the original kit IDs,
    // odds and random draws when a checkpoint resumes.
    let kit = (boss || lane == 2) && roll(4, 2) == 1;
    let ammo = !boss && !kit && lane > 1 && roll(7, 100) < stage.ammo_drops;
    let quality = roll(5, 10_000);
    let best = if boss { quality.max(roll(6, 10_000)) } else { quality };
    [
        (boss || lane == 0).then_some(Item { id: base, kind: Kind::Credits, tier: 0, count: credits }),
        None,
        kit.then_some(Item { id: base + 2, kind: Kind::Medkit, tier: medpatch_tier(NORMAL, best), count: 1 }),
        ammo.then_some(Item { id: base + 3, kind: Kind::Ammo, tier: 0, count: 1 }),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tables::Step;

    const BREACH: &Stage = &Step::Breach.stage();
    const PLAIN: &Stage = &Stage { set_drops: &[], ..Step::Breach.stage() };

    #[test]
    fn retired_rolls_stay_empty_and_existing_drops_keep_their_ids() {
        assert_eq!(items("Pilot", BREACH, 16, Enemy::Skitter, true), [None; 4]);
        assert_eq!(
            items("Raum", BREACH, 16, Enemy::Skitter, true),
            [None, None, Some(Item { id: 18, kind: Kind::Medkit, tier: 1, count: 1 }), None]
        );
        assert_eq!(
            items("Pilot", PLAIN, 0, Enemy::Bulwark, false),
            [Some(Item { id: 0, kind: Kind::Credits, tier: 0, count: 97 }), None, None, None,]
        );
        assert_eq!(
            items("Kestrel", PLAIN, 0, Enemy::Bulwark, false)[2],
            Some(Item { id: 2, kind: Kind::Medkit, tier: 0, count: 1 })
        );
    }

    #[test]
    fn the_top_medpatch_rolls_are_rare_and_keep_their_pickup_ids() {
        // These two rolls land in the former Legendary and Isotope ranges.
        assert_eq!(
            items("Blade", BREACH, 16, Enemy::Skitter, true),
            [None, None, Some(Item { id: 18, kind: Kind::Medkit, tier: 2, count: 1 }), None]
        );
        assert_eq!(
            items("Shade", &Step::Boss.stage(), 0, Enemy::Bulwark, false),
            [
                Some(Item { id: 0, kind: Kind::Credits, tier: 0, count: 106 }),
                None,
                Some(Item { id: 2, kind: Kind::Medkit, tier: 2, count: 1 }),
                None,
            ]
        );
    }

    #[test]
    fn ammo_is_rare_and_falls_only_where_nothing_else_does() {
        const DRY: &Stage = &Stage { ammo_drops: 0, ..*PLAIN };
        for light in [true, false] {
            let (mut kills, mut found) = (0, 0);
            for pilot in 0..200 {
                let name = alloc::format!("Pilot {pilot}");
                for slot in 0..crate::haul::SLOTS / 4 {
                    let [credits, none, kit, ammo] = items(&name, PLAIN, 4 * slot, Enemy::Soldier, light);
                    let others = [credits, None, kit, None];
                    assert_eq!(none, None, "no kill leaves alloy");
                    assert_eq!(others, items(&name, DRY, 4 * slot, Enemy::Soldier, light));
                    assert!(ammo.is_none() || others == [None; 4]);
                    kills += 1;
                    found += u32::from(ammo.is_some());
                }
            }
            let share = f64::from(found) / f64::from(kills);
            assert!((0.01..0.06).contains(&share), "{share}");
        }
        assert_eq!(items("Pilot", &Stage { ammo_drops: 100, ..*PLAIN }, 0, Enemy::Bulwark, false)[3], None);
    }

    #[test]
    fn every_step_up_improves_both_medpatch_thresholds() {
        for difficulty in 0..MEDPATCH_TIERS.len() {
            let mut counts = [0_u32; 3];
            for roll in 0..10_000 {
                let grade = medpatch_tier(difficulty, roll);
                counts[grade as usize] += 1;
                if difficulty > 0 {
                    assert!(grade >= medpatch_tier(difficulty - 1, roll));
                }
            }
            assert!(counts.iter().all(|&n| n > 0));
            if difficulty == NORMAL {
                assert_eq!(counts, [5600, 3100, 1300]);
            }
        }
        assert!(MEDPATCH_TIERS.windows(2).all(|pair| (0..2).all(|i| pair[1][i] < pair[0][i])));
    }
}
