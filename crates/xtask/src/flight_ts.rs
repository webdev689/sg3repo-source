//! The flight's numbers for the page, written by `cargo xtask schema` beside the rules' own, so the page never
//! restates them by hand: its layout, the names of its hits, thrusts and jets, the places on the craft its art shares,
//! and the world a flight starts from; and its scripted flight and sweep for the page's test, which drives them
//! through the flight's WebAssembly to the fingerprint pinned in `crates/flight/agreed.txt`, written from the
//! agreement itself so the two languages cannot drift apart.

use crate::schema::ts_number;
use flight::agreement::{SCRIPT, sweep};
use flight::craft::{BOOST, CRUISE, JETS};
use flight::layout::EXPORTED;
use flight::lock::LOCK_TICKS;
use flight::targets::{FULL_HP, TARGET_RADIUS};
use flight::weapons::{CONVERGE, LENS, MUZZLE_LEFT, MUZZLE_RIGHT, RACK, TUBE_LEFT, TUBE_RIGHT};
use flight::{HitKind, Thrust, start};

/// A list of numbers as a TypeScript array's items.
fn numbers(floats: &[f64]) -> String {
    floats.iter().map(|number| ts_number(*number)).collect::<Vec<_>>().join(", ")
}

/// A list of names as a TypeScript tuple's items.
fn names(names: &[&str]) -> String {
    names.iter().map(|name| format!("'{name}'")).collect::<Vec<_>>().join(", ")
}

/// The flight's layout as TypeScript constants; every number in the order its door hands them over, which the page
/// holds the module it loads to; each hit's, thrust's and jet's name by its number; the muzzles, tubes and lens in
/// the craft's body axes, a drone's reach and full strength, a full rack, the ticks a lock takes and how far ahead
/// the guns meet; and the world a flight starts from.
pub fn layout_ts() -> String {
    let mut text = String::from("// Made by `cargo xtask schema` from the flight's layout.\n");
    for (name, value) in EXPORTED {
        text.push_str(&format!("export const {name} = {value};\n"));
    }
    let order: Vec<String> = EXPORTED.iter().map(|(_, value)| value.to_string()).collect();
    text.push_str(&format!("export const FLIGHT_LAYOUT: readonly number[] = [{}];\n", order.join(", ")));
    text.push_str(&format!("export const HIT_KINDS = [{}] as const;\n", names(&HitKind::NAMES)));
    text.push_str(&format!("export const THRUSTS = [{}] as const;\n", names(&Thrust::NAMES)));
    text.push_str(&format!("export const JETS = [{}] as const;\n", names(&JETS)));
    for (name, place) in [
        ("MUZZLE_LEFT", MUZZLE_LEFT),
        ("MUZZLE_RIGHT", MUZZLE_RIGHT),
        ("TUBE_LEFT", TUBE_LEFT),
        ("TUBE_RIGHT", TUBE_RIGHT),
        ("LENS", LENS),
    ] {
        text.push_str(&format!("export const {name}: readonly number[] = [{}];\n", numbers(&place)));
    }
    text.push_str(&format!("export const TARGET_RADIUS = {};\n", ts_number(TARGET_RADIUS)));
    text.push_str(&format!("export const FULL_HP = {};\n", ts_number(FULL_HP)));
    text.push_str(&format!("export const RACK = {RACK};\n"));
    text.push_str(&format!("export const LOCK_TICKS = {LOCK_TICKS};\n"));
    text.push_str(&format!("export const CONVERGE = {};\n", ts_number(CONVERGE)));
    text.push_str(&format!("export const CRUISE = {};\n", ts_number(CRUISE)));
    text.push_str(&format!("export const BOOST = {};\n", ts_number(BOOST)));
    text.push_str(&format!("export const START_WORLD: readonly number[] = [{}];\n", numbers(&start().to_floats())));
    text
}

/// The flight's agreement for the page's test: each phase of its script as its ticks then its controls' numbers, and
/// each of its sweep's cases as a world's numbers then its controls', all in the layout's order. The script starts
/// from the start's world.
pub fn agreement_ts() -> String {
    let rows = |name: &str, rows: &mut dyn Iterator<Item = Vec<f64>>| {
        let mut text = format!("export const {name}: readonly (readonly number[])[] = [\n");
        rows.for_each(|row| text.push_str(&format!("  [{}],\n", numbers(&row))));
        text.push_str("];\n");
        text
    };
    let mut text = String::from("// Made by `cargo xtask schema` from the flight's agreement.\n");
    let phases = SCRIPT.iter().map(|(ticks, controls)| [f64::from(*ticks)].into_iter().chain(controls.to_floats()));
    text.push_str(&rows("SCRIPT", &mut phases.map(Iterator::collect)));
    let cases = sweep().into_iter().map(|(world, controls)| world.to_floats().into_iter().chain(controls.to_floats()));
    text.push_str(&rows("SWEEP", &mut cases.map(Iterator::collect)));
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The numbers of a row of the text, read back as Rust reads them.
    fn row(line: &str) -> Vec<f64> {
        let inner = line.trim().trim_start_matches('[').trim_end_matches("],");
        inner
            .split(", ")
            .map(|number| match number {
                "Number.NaN" => f64::NAN,
                "Number.POSITIVE_INFINITY" => f64::INFINITY,
                "Number.NEGATIVE_INFINITY" => f64::NEG_INFINITY,
                _ => number.parse().unwrap(),
            })
            .collect()
    }

    #[test]
    fn the_layout_names_every_number_the_flight_exports_and_every_hit_thrust_and_jet() {
        let layout = layout_ts();
        for (name, value) in EXPORTED {
            assert!(layout.contains(&format!("export const {name} = {value};\n")), "{name} is missing");
        }
        assert!(layout.contains("export const FLIGHT_LAYOUT: readonly number[] = [0, 1, 2, "), "{layout}");
        assert!(layout.contains("export const HIT_KINDS = ['none', 'spark', 'blast', 'down', 'burn'] as const;\n"));
        assert!(layout.contains("export const THRUSTS = ['none', 'low', 'high'] as const;\n"));
        assert!(layout.contains("export const JETS = ['nose_left', 'nose_right', 'nose_up', 'nose_down', "));
        assert!(layout.contains("export const MUZZLE_LEFT: readonly number[] = [-3.45, 1.7, 0.35];\n"));
        assert!(layout.contains("export const LENS: readonly number[] = [0.0, 6.6, -0.62];\n"));
        assert!(layout.contains(&format!("export const LOCK_TICKS = {LOCK_TICKS};\nexport const CONVERGE = 200.0;\n")));
        assert!(layout.contains("export const CRUISE = 45.0;\nexport const BOOST = 130.0;\n"));
        let line = layout.lines().find_map(|line| line.strip_prefix("export const START_WORLD: readonly number[] = "));
        let written: Vec<u64> =
            row(line.expect("the start's world").trim_end_matches("];")).into_iter().map(f64::to_bits).collect();
        assert_eq!(written, start().to_floats().map(f64::to_bits));
    }

    #[test]
    fn the_script_and_sweep_are_written_with_every_number_reading_back_to_its_bits() {
        let text = agreement_ts();
        let lines: Vec<&str> = text.lines().filter(|line| line.starts_with("  [")).collect();
        assert_eq!(lines.len(), SCRIPT.len() + sweep().len());
        let written: Vec<u64> = lines.iter().flat_map(|line| row(line)).map(f64::to_bits).collect();
        let script =
            SCRIPT.iter().flat_map(|(ticks, controls)| [f64::from(*ticks)].into_iter().chain(controls.to_floats()));
        let cases =
            sweep().into_iter().flat_map(|(world, controls)| world.to_floats().into_iter().chain(controls.to_floats()));
        let expected: Vec<u64> = script.chain(cases).map(f64::to_bits).collect();
        assert_eq!(written, expected);
    }
}
