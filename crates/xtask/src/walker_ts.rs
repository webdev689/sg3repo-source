//! The walker's numbers for the page, written by `cargo xtask schema` beside the rules' own, so the page never
//! restates them by hand: its layout, the move each pose shows by, and a body standing; the course the room steps
//! every body on, which the page draws and predicts on; and its agreement's course, scripted run and sweep for the
//! page's test, which drives them through the walker's WebAssembly to the fingerprint pinned in
//! `crates/walker/agreed.txt`, written from the agreement itself so the two languages cannot drift apart.

use crate::schema::ts_number;
use walker::agreement::{COURSE, SCRIPT, START, controls_of, sweep};
use walker::layout::{EXPORTED, fingerprint};
use walker::{Mode, Pose, course, standing};

/// A list of numbers as a TypeScript array's items.
fn numbers(floats: &[f64]) -> String {
    floats.iter().map(|number| ts_number(*number)).collect::<Vec<_>>().join(", ")
}

/// The walker's layout as TypeScript constants; every number in the order its door hands them over, which the page
/// holds the module it loads to; the number of each mode a body may be in, by which the page refuses a body the room
/// sent in none; the move each pose's number shows by; and a body standing settled at the origin, facing north, which
/// the page sets down where it likes.
pub fn layout_ts() -> String {
    let mut text = String::from("// Made by `cargo xtask schema` from the walker's layout.\n");
    for (name, value) in EXPORTED {
        text.push_str(&format!("export const {name} = {value};\n"));
    }
    let order: Vec<String> = EXPORTED.iter().map(|(_, value)| value.to_string()).collect();
    text.push_str(&format!("export const WALKER_LAYOUT: readonly number[] = [{}];\n", order.join(", ")));
    let modes: Vec<String> = Mode::ALL.iter().map(|mode| (*mode as u8).to_string()).collect();
    text.push_str(&format!("export const MODES: readonly number[] = [{}];\n", modes.join(", ")));
    let poses: Vec<String> = Pose::ALL.iter().map(|pose| format!("'{}'", pose.name())).collect();
    text.push_str(&format!("export const POSES = [{}] as const;\n", poses.join(", ")));
    let body = standing(0.0, 0.0, 0.0, 0.0).to_floats();
    text.push_str(&format!("export const STANDING: readonly number[] = [{}];\n", numbers(&body)));
    text
}

/// The course the room steps every body on: where a body starts and the way it faces, then each block by the names
/// the page reads a block by.
pub fn course_ts() -> String {
    let start = &course::START;
    let mut text = String::from("// Made by `cargo xtask schema` from the walker's course.\n");
    text.push_str(&format!("export const START = [{}] as const;\n", numbers(&[start.x, start.y, start.z])));
    text.push_str(&format!("export const START_FACING = {};\n", ts_number(start.facing)));
    text.push_str("export const COURSE = [\n");
    for block in course::COURSE {
        let [min_x, min_y, max_x, max_y, top, bottom] =
            [block.min_x, block.min_y, block.max_x, block.max_y, block.top, block.bottom].map(ts_number);
        let fields =
            format!("minX: {min_x}, minY: {min_y}, maxX: {max_x}, maxY: {max_y}, top: {top}, bottom: {bottom}");
        text.push_str(&format!("  {{ {fields} }},\n"));
    }
    text.push_str("] as const;\n");
    text
}

/// The fingerprint of the course the room steps every body on: each block's numbers, then the start's, in the
/// layout's order. It is part of the protocol's version, so a page never plays a room on another course.
pub fn course_fingerprint() -> u64 {
    let blocks = course::COURSE.iter().flat_map(walker::Block::to_floats);
    fingerprint(&blocks.chain(course::START.to_floats()).collect::<Vec<f64>>())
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
        assert!(layout.contains("export const MODES: readonly number[] = [0, 1, 2, 3];\n"), "{layout}");
        assert!(layout.contains("export const POSES = ['idle', 'walk', 'run', 'crouch', 'crouch_walk', 'jump', "));
        assert!(layout.contains("export const STANDING: readonly number[] = [0.0, 0.0, 0.0, 0.0, "), "{layout}");
    }

    #[test]
    fn the_course_the_room_steps_on_is_written_with_every_number_reading_back_to_its_bits() {
        let text = course_ts();
        assert!(text.contains("export const START = [0.0, 8.0, 0.0] as const;\n"), "{text}");
        assert!(text.contains("export const START_FACING = 0.0;\n"), "{text}");
        assert!(text.contains("  { minX: -7.0, minY: -1.3, maxX: -4.0, maxY: -1.0, top: 1.0, bottom: 0.0 },\n"));
        let blocks: Vec<&str> = text.lines().filter(|line| line.starts_with("  { ")).collect();
        assert_eq!(blocks.len(), course::COURSE.len());
        for (line, block) in blocks.iter().zip(course::COURSE) {
            let fields = line.trim_start_matches("  { ").trim_end_matches(" },").split(", ");
            let read = fields.map(|field| field.split_once(": ").unwrap().1.parse::<f64>().unwrap().to_bits());
            assert_eq!(read.collect::<Vec<u64>>(), block.to_floats().map(f64::to_bits), "{line}");
        }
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
