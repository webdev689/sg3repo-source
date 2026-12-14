//! The walker's numbers for the page, written by `cargo xtask schema` beside the rules' own, so the page never
//! restates them by hand: its layout, the move each pose shows by, and a body standing; and its course, scripted run
//! and sweep for the page's test, which drives them through the walker's WebAssembly to the fingerprint pinned in
//! `crates/walker/agreed.txt`, written from the agreement itself so the two languages cannot drift apart.

use crate::schema::ts_number;
use walker::agreement::{COURSE, SCRIPT, START, controls_of, sweep};
use walker::layout::EXPORTED;
use walker::{Pose, standing};

/// A list of numbers as a TypeScript array's items.
fn numbers(floats: &[f64]) -> String {
    floats.iter().map(|number| ts_number(*number)).collect::<Vec<_>>().join(", ")
}

/// The walker's layout as TypeScript constants; every number in the order its door hands them over, which the page
/// holds the module it loads to; the move each pose's number shows by; and a body standing settled at the origin,
/// facing north, which the page sets down where it likes.
pub fn layout_ts() -> String {
    let mut text = String::from("// Made by `cargo xtask schema` from the walker's layout.\n");
    for (name, value) in EXPORTED {
        text.push_str(&format!("export const {name} = {value};\n"));
    }
    let order: Vec<String> = EXPORTED.iter().map(|(_, value)| value.to_string()).collect();
    text.push_str(&format!("export const WALKER_LAYOUT: readonly number[] = [{}];\n", order.join(", ")));
    let poses: Vec<String> = Pose::ALL.iter().map(|pose| format!("'{}'", pose.name())).collect();
    text.push_str(&format!("export const POSES = [{}] as const;\n", poses.join(", ")));
    let body = standing(0.0, 0.0, 0.0, 0.0).to_floats();
    text.push_str(&format!("export const STANDING: readonly number[] = [{}];\n", numbers(&body)));
    text
}

/// The walker's agreement for the page's test: its course's blocks, the body it starts from, each phase of its
/// script as its ticks then its controls' numbers, and each of its sweep's cases as a body's numbers then its
/// controls', all in the layout's order.
pub fn agreement_ts() -> String {
    let rows = |name: &str, rows: &mut dyn Iterator<Item = Vec<f64>>| {
        let mut text = format!("export const {name}: readonly (readonly number[])[] = [\n");
        rows.for_each(|row| text.push_str(&format!("  [{}],\n", numbers(&row))));
        text.push_str("];\n");
        text
    };
    let mut text = String::from("// Made by `cargo xtask schema` from the walker's agreement.\n");
    text.push_str(&format!("export const START: readonly number[] = [{}];\n", numbers(&START.to_floats())));
    text.push_str(&rows("COURSE", &mut COURSE.iter().map(|block| block.to_floats().to_vec())));
    let phases = SCRIPT.iter().map(|phase| [f64::from(phase.0)].into_iter().chain(controls_of(phase).to_floats()));
    text.push_str(&rows("SCRIPT", &mut phases.map(Iterator::collect)));
    let cases = sweep().into_iter().map(|(body, controls)| body.to_floats().into_iter().chain(controls.to_floats()));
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
    fn the_layout_names_every_number_the_walker_exports_and_every_pose_by_its_move() {
        let layout = layout_ts();
        for (name, value) in EXPORTED {
            assert!(layout.contains(&format!("export const {name} = {value};\n")), "{name} is missing");
        }
        assert!(layout.contains("export const WALKER_LAYOUT: readonly number[] = [0, 1, 2, "), "{layout}");
        assert!(layout.contains("export const POSES = ['idle', 'walk', 'run', 'crouch', 'crouch_walk', 'jump', "));
        assert!(layout.contains("export const STANDING: readonly number[] = [0.0, 0.0, 0.0, 0.0, "), "{layout}");
    }

    #[test]
    fn the_course_script_and_sweep_are_written_with_every_number_reading_back_to_its_bits() {
        let text = agreement_ts();
        let lines: Vec<&str> = text.lines().filter(|line| line.starts_with("  [")).collect();
        assert_eq!(lines.len(), COURSE.len() + SCRIPT.len() + sweep().len());
        let written: Vec<u64> = lines.iter().flat_map(|line| row(line)).map(f64::to_bits).collect();
        let course = COURSE.iter().flat_map(walker::Block::to_floats);
        let script =
            SCRIPT.iter().flat_map(|phase| [f64::from(phase.0)].into_iter().chain(controls_of(phase).to_floats()));
        let cases =
            sweep().into_iter().flat_map(|(body, controls)| body.to_floats().into_iter().chain(controls.to_floats()));
        let expected: Vec<u64> = course.chain(script).chain(cases).map(f64::to_bits).collect();
        assert_eq!(written, expected);
    }
}
