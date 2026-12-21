//! Starter tuning for The Hollow Orbit. Each enemy owns its rolls, independent of
//! kill order, effects, how many shots landed and the campaign's weapon selection.

use super::{Item, Kind};
use crate::tables::Kind as Enemy;

// Cumulative cutoffs, in ten-thousandths. Each row improves every threshold,
// Common through Legendary. The remaining tail is Isotope. The introduction
// uses Normal, independent of the player's damage assistance setting.
const TIERS: [[u32; 4]; 5] = [
    [7000, 9400, 9900, 9992], // Easy
    [5600, 8700, 9700, 9970], // Normal
    [4300, 7600, 9400, 9920], // Hard
    [3000, 6400, 8900, 9840], // Brutal
    [1700, 5000, 8200, 9690], // Grim
];
const NORMAL: usize = 1;

fn tier(difficulty: usize, roll: u32) -> u32 {
    TIERS[difficulty].iter().map(|&cutoff| u32::from(roll >= cutoff)).sum()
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

/// Normal enemies release at most one item. The Bulwark always releases credits
/// and alloy, and keeps the better of two quality rolls if a kit drops.
pub(super) fn items(alias: &str, set_drops: &[(u32, usize)], base: u32, enemy: Enemy) -> [Option<Item>; 3] {
    let roll = dice(alias, base);
    let boss = enemy == Enemy::Bulwark;
    let sequence = (base % crate::haul::SLOTS) / 4;
    // Dorset replaced the perimeter, relay guards and three waves in place.
    // Keep their original payout slots so existing claims and retries agree.
    let light = match enemy {
        Enemy::Soldier => match sequence {
            0..10 => !matches!(sequence, 2 | 4 | 5 | 9),
            10..22 => !matches!((sequence - 10) % 6, 1 | 4),
            22..31 => (sequence - 22) % 4 != 3,
            31..45 => (sequence - 31) % 4 != 3,
            _ => !(sequence - 45).is_multiple_of(3),
        },
        _ => enemy == Enemy::Skitter,
    };
    let lane = set_drops.iter().find(|&&(kill, _)| kill == sequence).map_or_else(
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
    let alloy = if boss { 6 + roll(3, 4) } else { 1 + roll(3, 3) };
    // Leave the retired half of this lane empty. Existing kit IDs, odds and
    // qualities must match the original deployment when a checkpoint resumes.
    let kit = (boss || lane == 2) && roll(4, 2) == 1;
    let quality = roll(5, 10_000);
    let best = if boss { quality.max(roll(6, 10_000)) } else { quality };
    [
        (boss || lane == 0).then_some(Item { id: base, kind: Kind::Credits, tier: 0, count: credits }),
        (boss || lane == 1).then_some(Item { id: base + 1, kind: Kind::Alloy, tier: 0, count: alloy }),
        kit.then_some(Item { id: base + 2, kind: Kind::Medkit, tier: tier(NORMAL, best), count: 1 }),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tables::Step;

    const BREACH: &[(u32, usize)] = Step::Breach.stage().set_drops;

    #[test]
    fn retired_rolls_stay_empty_and_existing_drops_keep_their_ids() {
        assert_eq!(items("Pilot", BREACH, 16, Enemy::Skitter), [None; 3]);
        assert_eq!(
            items("Raum", BREACH, 16, Enemy::Skitter),
            [None, None, Some(Item { id: 18, kind: Kind::Medkit, tier: 1, count: 1 })]
        );
        assert_eq!(
            items("Pilot", &[], 0, Enemy::Bulwark),
            [
                Some(Item { id: 0, kind: Kind::Credits, tier: 0, count: 97 }),
                Some(Item { id: 1, kind: Kind::Alloy, tier: 0, count: 7 }),
                None,
            ]
        );
        assert_eq!(
            items("Kestrel", &[], 0, Enemy::Bulwark)[2],
            Some(Item { id: 2, kind: Kind::Medkit, tier: 0, count: 1 })
        );
    }

    #[test]
    fn every_step_up_improves_every_rarity_threshold() {
        for difficulty in 0..5 {
            let mut counts = [0_u32; 5];
            for roll in 0..10_000 {
                let grade = tier(difficulty, roll);
                counts[grade as usize] += 1;
                if difficulty > 0 {
                    assert!(grade >= tier(difficulty - 1, roll));
                }
            }
            assert!(counts.iter().all(|&n| n > 0));
        }
        assert!(TIERS.windows(2).all(|pair| (0..4).all(|i| pair[1][i] < pair[0][i])));
    }
}
