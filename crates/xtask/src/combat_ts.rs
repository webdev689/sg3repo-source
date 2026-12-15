//! Combat's numbers for the page, written by `cargo xtask schema` beside the walker's, so the page never restates them
//! by hand: its layout, the names its numbers stand for, the arms stowed, and the timings the page shows the arms by;
//! and its agreement's script for the page's test, which drives it through combat's WebAssembly to the fingerprint
//! pinned in `crates/combat/agreed.txt`, written from the agreement itself so the two languages cannot drift apart.

use crate::schema::ts_number;
use combat::agreement::{SCRIPT, START};
use combat::aim::{PITCH_LIMIT, RAISE_TICKS};
use combat::arms::{Ask, BLADE_DRAW_FRAMES, PLACEHOLDER_DRAW_FRAME_TICKS, RIFLE_DRAW_FRAMES};
use combat::blade::{CHAIN_RESTS, LANDS_TICKS, STRIKE_FRAMES, SWING_TICKS, Way};
use combat::layout::EXPORTED;
use combat::rifle::{FRAME_TICKS, PLACEHOLDER_ROUNDS, RELOAD_FRAMES, RELOAD_TICKS, ROUND_FRAMES, SHOT_FRAMES};
use combat::{Arms, Weapon};

/// A list of numbers as a TypeScript array's items.
fn numbers(floats: &[f64]) -> String {
    floats.iter().map(|number| ts_number(*number)).collect::<Vec<_>>().join(", ")
}

/// The name the page knows an ask by.
fn ask_name(ask: Ask) -> &'static str {
    match ask {
        Ask::Nothing => "nothing",
        Ask::Key(Weapon::Blade) => "blade",
        Ask::Key(Weapon::Rifle) => "rifle",
        Ask::Ready => "ready",
        Ask::Want(None) => "want_none",
        Ask::Want(Some(Weapon::Blade)) => "want_blade",
        Ask::Want(Some(Weapon::Rifle)) => "want_rifle",
    }
}

/// The name the page knows a weapon's number by, 0 for none.
fn weapon_name(weapon: Option<Weapon>) -> &'static str {
    match weapon {
        None => "none",
        Some(Weapon::Blade) => "blade",
        Some(Weapon::Rifle) => "rifle",
    }
}

/// The name the page knows a way of the blade by: the side cut, the overhead and the thrust.
fn way_name(way: Way) -> &'static str {
    match way {
        Way::Left => "left",
        Way::Down => "down",
        Way::Up => "up",
    }
}

/// Names in order as a TypeScript tuple.
fn names(names: impl Iterator<Item = &'static str>) -> String {
    names.map(|name| format!("'{name}'")).collect::<Vec<_>>().join(", ")
}

/// Combat's layout as TypeScript constants; every number in the order its door hands them over after the walker's,
/// which the page holds the module it loads to; the names of each ask, weapon and way by number; the arms stowed,
/// which a fighter the page sets down starts with; and how long each part of the arms takes, in ticks and frames.
pub fn layout_ts() -> String {
    let mut text = String::from("// Made by `cargo xtask schema` from combat's layout.\n");
    for (name, value) in EXPORTED {
        text.push_str(&format!("export const {name} = {value};\n"));
    }
    let order = walker::layout::EXPORTED.iter().chain(&EXPORTED).map(|(_, value)| value.to_string());
    text.push_str(&format!(
        "export const COMBAT_LAYOUT: readonly number[] = [{}];\n",
        order.collect::<Vec<_>>().join(", ")
    ));
    text.push_str(&format!("export const ASKS = [{}] as const;\n", names(Ask::ALL.into_iter().map(ask_name))));
    let weapons = [None].into_iter().chain(Weapon::ALL.map(Some));
    text.push_str(&format!("export const WEAPONS = [{}] as const;\n", names(weapons.map(weapon_name))));
    text.push_str(&format!("export const WAYS = [{}] as const;\n", names(Way::CHAIN.into_iter().map(way_name))));
    text.push_str(&format!("export const STOWED: readonly number[] = [{}];\n", numbers(&Arms::STOWED.to_floats())));
    for (name, value) in [
        ("BLADE_DRAW_TICKS", BLADE_DRAW_FRAMES * PLACEHOLDER_DRAW_FRAME_TICKS),
        ("RIFLE_DRAW_TICKS", RIFLE_DRAW_FRAMES * PLACEHOLDER_DRAW_FRAME_TICKS),
        ("SWING_TICKS", SWING_TICKS),
        ("STRIKE_FRAMES", STRIKE_FRAMES),
        ("LANDS_TICKS", LANDS_TICKS),
        ("CHAIN_RESTS", CHAIN_RESTS),
        ("RIFLE_FRAME_TICKS", FRAME_TICKS),
        ("ROUND_FRAMES", ROUND_FRAMES),
        ("SHOT_FRAMES", SHOT_FRAMES),
        ("RELOAD_TICKS", RELOAD_TICKS),
        ("RELOAD_FRAMES", RELOAD_FRAMES),
        ("PLACEHOLDER_ROUNDS", PLACEHOLDER_ROUNDS),
        ("RAISE_TICKS", RAISE_TICKS),
    ] {
        text.push_str(&format!("export const {name} = {value};\n"));
    }
    text.push_str(&format!("export const PITCH_LIMIT = {};\n", ts_number(PITCH_LIMIT)));
    text
}

/// Combat's agreement for the page's test: the fighter it starts from, and each phase of its script as its ticks,
/// then the walker's controls' numbers and the arms', all in the layout's order.
pub fn agreement_ts() -> String {
    let mut text = String::from("// Made by `cargo xtask schema` from combat's agreement.\n");
    text.push_str(&format!("export const START: readonly number[] = [{}];\n", numbers(&START.to_floats())));
    text.push_str("export const SCRIPT: readonly (readonly number[])[] = [\n");
    for (ticks, controls) in &SCRIPT {
        let row = [f64::from(*ticks)].into_iter().chain(controls.walker.to_floats()).chain(controls.arms.to_floats());
        text.push_str(&format!("  [{}],\n", numbers(&row.collect::<Vec<f64>>())));
    }
    text.push_str("];\n");
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_layout_names_every_number_combat_exports_after_the_walkers_and_every_ask_by_its_number() {
        let layout = layout_ts();
        for (name, value) in EXPORTED {
            assert!(layout.contains(&format!("export const {name} = {value};\n")), "{name} is missing");
        }
        let walker = walker::layout::EXPORTED.len();
        assert!(layout.contains("export const COMBAT_LAYOUT: readonly number[] = [0, 1, 2, "), "{layout}");
        let order = layout.lines().find(|line| line.starts_with("export const COMBAT_LAYOUT")).unwrap();
        assert_eq!(order.matches(", ").count() + 1, walker + EXPORTED.len());
        let asks =
            "export const ASKS = ['nothing', 'blade', 'rifle', 'ready', 'want_none', 'want_blade', 'want_rifle']";
        assert!(layout.contains(asks), "{layout}");
        assert!(layout.contains("export const WEAPONS = ['none', 'blade', 'rifle'] as const;\n"), "{layout}");
        assert!(layout.contains("export const WAYS = ['left', 'down', 'up'] as const;\n"), "{layout}");
        assert!(layout.contains("export const BLADE_DRAW_TICKS = 48;\nexport const RIFLE_DRAW_TICKS = 30;\n"));
    }

    #[test]
    fn the_script_is_written_with_every_number_reading_back_to_its_bits() {
        let text = agreement_ts();
        let lines: Vec<&str> = text.lines().filter(|line| line.starts_with("  [")).collect();
        assert_eq!(lines.len(), SCRIPT.len());
        for (line, (ticks, controls)) in lines.iter().zip(&SCRIPT) {
            let inner = line.trim().trim_start_matches('[').trim_end_matches("],");
            let read: Vec<u64> = inner.split(", ").map(|number| number.parse::<f64>().unwrap().to_bits()).collect();
            let row =
                [f64::from(*ticks)].into_iter().chain(controls.walker.to_floats()).chain(controls.arms.to_floats());
            assert_eq!(read, row.map(f64::to_bits).collect::<Vec<u64>>(), "{line}");
        }
    }
}
