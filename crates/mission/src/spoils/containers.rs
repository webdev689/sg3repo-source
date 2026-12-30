//! One search table for every piece of furniture. The row describes frequency, not equipment grade.
//! The ground decides the shared pile once. Only a successful first search spends a personal gun.
use super::cargo::{Grid, Slot};
use super::search::Stock;
use super::{Find, Finds};
use crate::loot::Kind;
use crate::maths::Random;
use alloc::format;
use alloc::vec::Vec;

pub(super) const GUNS: usize = 4;
const ROWS: [[u32; 5]; 5] = [
    [705, 220, 60, 10, 5],
    [625, 260, 90, 17, 8],
    [550, 290, 120, 29, 11],
    [470, 320, 150, 45, 15],
    [380, 350, 180, 70, 20],
];
const GRADES: [[u32; 3]; 5] = [[70, 25, 5], [60, 30, 10], [50, 35, 15], [40, 38, 22], [30, 40, 30]];
const ALLOY: [u32; 5] = [40, 70, 120, 180, 280];
const SHARDS: [u32; 5] = [8, 13, 18, 24, 32];
const CHEAP: [&str; 8] =
    ["rationTin", "enamelMug", "playingCards", "workLamp", "harmonica", "fieldCompass", "pocketRadio", "wristwatch"];
const TRADE: [&str; 5] = ["wire", "coil", "surveyCamera", "lens", "regulator"];
const RARE: [&str; 3] = ["archive", "brassTelescope", "prism"];
pub(super) const SCRAP: [&str; 7] =
    ["bentPlate", "cableBundle", "crackedVisor", "deadBattery", "burntBoard", "seizedMotor", "brokenPump"];
pub(super) const BLADES: [&str; 4] = ["honorblade", "shiv", "cleaver", "estoc"];
pub(super) const PROTECTION: [&str; 6] = ["scoutVest", "fieldVest", "siegeVest", "scoutHelm", "fieldHelm", "siegeHelm"];
pub(super) const PARTS: [&str; 7] = ["grip", "laser", "dot", "optic", "scope", "extended", "light"];

struct Dice(Random);
impl Dice {
    fn at(seed: u32, id: usize, stream: usize) -> Self {
        let state = seed ^ (id as u32 + 1).wrapping_mul(0x9e37_79b9) ^ (stream as u32 + 1).wrapping_mul(0x85eb_ca6b);
        let mut dice = Random { state };
        dice.draw();
        Self(dice)
    }
    fn below(&mut self, n: u32) -> u32 {
        (self.0.draw() * f64::from(n)) as u32
    }
    fn pick(&mut self, weights: &[u32]) -> usize {
        let ticket = self.below(weights.iter().sum());
        let mut end = 0;
        weights
            .iter()
            .position(|&share| {
                end += share;
                ticket < end
            })
            .unwrap_or_default()
    }
    fn any(&mut self, choices: &[&'static str]) -> &'static str {
        choices[self.below(choices.len() as u32) as usize]
    }
}

/// One disjoint draw in ten thousand. Shards replace Alloy, never a personal find.
pub(super) fn shared(seed: u32, id: usize, level: usize) -> Option<Kind> {
    let ticket = Dice::at(seed, id, 0).below(10_000);
    if ticket < SHARDS[level] {
        Some(Kind::Shards)
    } else if ticket < SHARDS[level] + ALLOY[level] {
        Some(Kind::Alloy)
    } else {
        None
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
struct Pick {
    kind: &'static str,
    count: u32,
    tier: u32,
}
impl Pick {
    const fn one(kind: &'static str) -> Self {
        Self { kind, count: 1, tier: 0 }
    }
    const fn pile(kind: &'static str, count: u32) -> Self {
        Self { kind, count, tier: 0 }
    }
    const fn gear(kind: &'static str, tier: u32) -> Self {
        Self { kind, count: 1, tier }
    }
}

fn draw(dice: &mut Dice, level: usize, minimum: usize, gun: bool) -> Pick {
    let row = minimum + dice.pick(&ROWS[level][minimum..]);
    // Renormalize the remaining half of Rarest when its gun is unavailable.
    let ticket = if row == 4 && !gun { 50 + dice.below(50) } else { dice.below(100) };
    let one = Pick::one;
    // Equipment takes a share of each difficulty-weighted row. Keep shared currency, locked-cache
    // guarantees and the weapon half of Rarest untouched. No extra draws or extra slot per search.
    match (row, ticket) {
        (0, 51..53) | (1, 75..78) | (2, 68..72) | (3, 44..48) | (4, 78..84) => {
            Pick::gear(dice.any(&PROTECTION), row as u32)
        }
        // Each rarity must consume its own fixed number of draws so that rolling a blade
        // preserves the seeded contents of every other lane.
        (1, 78..80) => {
            let blade = dice.any(&BLADES);
            dice.below(2);
            Pick::gear(blade, 1)
        }
        (0, 53..55) | (2, 85..87) | (3, 48..52) | (4, 68..71) => Pick::gear(dice.any(&BLADES), row as u32),
        (0, 0..51) => one(dice.any(&CHEAP)),
        // Two common tickets go to blades. Keep the expected material yield from scrap
        // near 0.49 units per Common roll by weighting motors and pumps more heavily.
        (0, 55..96) => one(SCRAP[dice.pick(&[17, 17, 17, 17, 17, 10, 5])]),
        (0, _) => Pick::pile("credits", 2 + dice.below(6)),
        (1, 0..75) => Pick::pile("material", 1 + dice.below(2)),
        (1, 80..90) => Pick::gear(dice.any(&PARTS), dice.below(2)),
        (1, _) => one(TRADE[dice.pick(&[35, 25, 15, 15, 10])]),
        (2, 0..68) => {
            let kind = if ticket < 34 { "medkit" } else { dice.any(&["frag", "frag", "inferno", "vortex"]) };
            Pick::gear(kind, dice.pick(&GRADES[level]) as u32)
        }
        (2, 72..85) => one("highGrade"),
        (2, 87..94) => Pick::gear(dice.any(&PARTS), 2),
        (2, _) => one(RARE[dice.pick(&[45, 35, 20])]),
        (3, 0..44) => one("repairTool"),
        (3, 52..68) => Pick::gear(dice.any(&PARTS), 3),
        (3, 68..86) => Pick::pile("highGrade", 2),
        (3, _) => one("relic"),
        (4, 0..50) => one("weapon"),
        (4, 50..68) => one("anomalous"),
        (4, 71..78) => one(dice.any(&["dusk", "glacier", "solar"])),
        (4, 84..96) => one("core"),
        _ => Pick::gear(dice.any(&PARTS), 4),
    }
}

fn contents(
    seed: u32,
    id: usize,
    seat: usize,
    level: usize,
    cache: Option<&str>,
    mut gun: bool,
) -> impl Iterator<Item = Pick> {
    let mut dice = Dice::at(seed, id, seat + 1);
    let (count, better) = match cache {
        Some("vault") => (3, 3),
        Some("hold") => (2, 1),
        _ => (1 + dice.below(3), 0),
    };
    (0..count).map(move |i| {
        let pick = draw(&mut dice, level, if i < better { 2 } else { 0 }, gun);
        gun &= pick.kind != "weapon";
        pick
    })
}

impl Finds {
    pub(super) fn container(&self, find: &Find, id: usize, seat: usize) -> Option<Grid> {
        let serial = self.seats[seat].guns;
        let gun = self.stock.container_gun(seat, serial);
        let mut items = Vec::with_capacity(4);
        for (lane, pick) in contents(self.seed, id, seat, self.level, find.cache, gun.is_some()).enumerate() {
            let slot = if pick.kind == "weapon" { gun?.clone() } else { self.stock.prize(pick, seat, id, lane)? };
            items.push(slot);
        }
        if let Some(kind) = find.shared {
            let count = if kind == Kind::Shards { 5 } else { 2 };
            let mut slot = self.stock.one(kind.name(), format!("field-{seat}-{id}-s"), count, 0)?;
            slot.shared =
                (0..count).map(|unit| ((id as u32) << 16) | unit).filter(|unit| !self.spent.contains(unit)).collect();
            if !slot.shared.is_empty() {
                slot.resize(slot.shared.len() as u32);
                items.push(slot);
            }
        }
        Grid::container(items)
    }
}

impl Stock {
    fn prize(&self, pick: Pick, seat: usize, id: usize, lane: usize) -> Option<Slot> {
        let serial = format!("field-{seat}-{id}-{lane}");
        self.one(pick.kind, serial.clone(), pick.count, pick.tier).or_else(|| {
            // Older recorded deployments predate the expanded catalog and have only a few blanks.
            if self.modern() && !PROTECTION.contains(&pick.kind) && !BLADES.contains(&pick.kind) {
                None
            } else {
                self.one("material", serial, 1, 0)
            }
        })
    }
}

#[cfg(test)]
#[path = "container_tests.rs"]
mod tests;
