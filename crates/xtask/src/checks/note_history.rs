//! A note says how things are now; an old value or an earlier plan goes in the pull request, never the bible. These are
//! the shapes history takes when it slips into a note's line, kept few and exact so the vault as it stands has none.

use super::Problem;

/// The history a lowercased line holds, by its shape, or `None`.
fn history_in(line: &str) -> Option<&'static str> {
    let number_after = |shape: &str| {
        line.match_indices(shape)
            .any(|(at, _)| line[at + shape.len()..].starts_with(|mark: char| mark.is_ascii_digit()))
    };
    if number_after("from above ") {
        Some("an old value (`from above N`)")
    } else if line.match_indices("(from ").any(|(at, _)| only_a_number(&line[at + "(from ".len()..])) {
        Some("an old value (`(from N)`)")
    } else if number_after("the brief's ") {
        Some("an earlier plan's value (`the brief's N`)")
    } else if line.split(|mark: char| !mark.is_ascii_alphabetic()).any(|word| word == "previously") {
        Some("what was before (`previously`)")
    } else {
        None
    }
}

/// Whether text opens with a number, perhaps one unit word after it, and its parenthesis closes there: `12)`, `0.5 m)`.
fn only_a_number(text: &str) -> bool {
    let Some(inside) = text.split_once(')').map(|(inside, _)| inside) else { return false };
    let mut parts = inside.split(' ');
    let number = parts.next().unwrap_or_default();
    let unit = parts.next();
    number.starts_with(|mark: char| mark.is_ascii_digit())
        && number.chars().all(|mark| mark.is_ascii_digit() || mark == '.' || mark == ',')
        && unit
            .is_none_or(|unit| !unit.is_empty() && unit.chars().all(|mark| mark.is_ascii_alphabetic() || mark == '%'))
        && parts.next().is_none()
}

/// Whether a note's line starts a block of its own (a blank line, a heading, a list item, a table row, a quote or a
/// fence), where a quote left open on the line before has ended.
fn starts_a_block(line: &str) -> bool {
    let start = line.trim_start();
    let numbered = start
        .split_once(". ")
        .is_some_and(|(number, _)| !number.is_empty() && number.chars().all(|mark| mark.is_ascii_digit()));
    start.is_empty() || numbered || ["#", "|", ">", "```", "- ", "* ", "+ "].iter().any(|lead| start.starts_with(lead))
}

pub fn check(notes: &[(String, String)]) -> Vec<Problem> {
    let mut problems = Vec::new();
    for (path, text) in notes {
        // Quoted words are another's, kept exactly (the owner's in a decision), or code a note names: a quote block,
        // and what stands in backticks or double quotes, straight or curly, are not the note's own. A quote wraps
        // onto the lines below it, so whether one is open carries to the next line, up to its block's end.
        let mut quoting = false;
        for (index, line) in text.lines().enumerate() {
            if starts_a_block(line) {
                quoting = false;
            }
            if line.trim_start().starts_with('>') {
                continue;
            }
            let mut said = String::new();
            for (part, words) in line.split('`').enumerate() {
                if part % 2 == 1 {
                    said.push(' ');
                    continue;
                }
                for mark in words.chars() {
                    match mark {
                        '"' => quoting = !quoting,
                        '\u{201c}' => quoting = true,
                        '\u{201d}' => quoting = false,
                        _ if !quoting => said.push(mark),
                        _ => continue,
                    }
                    if matches!(mark, '"' | '\u{201c}' | '\u{201d}') {
                        said.push(' ');
                    }
                }
            }
            if let Some(found) = history_in(&said.to_lowercase()) {
                let message = format!("{found} is history: say how it is now, and put the old in the pull request");
                problems.push(Problem::new("note history", path, Some(index + 1), message));
            }
        }
    }
    problems
}

#[cfg(test)]
mod tests {
    use super::check;

    fn lines_refused(text: &str) -> Vec<Option<usize>> {
        check(&[("bible/02-Systems/Foes.md".to_owned(), text.to_owned())]).into_iter().map(|found| found.line).collect()
    }

    #[test]
    fn a_note_line_holding_history_is_refused() {
        let text = "| Alcoves | 40 in a hundred, from above 90 |\n\
                    The chapel's aisle is 0.8 m (from 0.5 m) wide.\n\
                    Its shares fell (from 12).\n\
                    The chapel keeps the brief's 0.5 m step.\n\
                    Previously the guard stood at the door.\n";
        assert_eq!(lines_refused(text), [Some(1), Some(2), Some(3), Some(4), Some(5)]);
    }

    #[test]
    fn the_same_words_saying_how_it_is_now_pass() {
        let text = "It walks home healing (from 20 m, about 6 s).\n\
                    A day (from 09:00 UTC) counts once.\n\
                    It stands in the room a body takes (from 0.25 m to 1.8 m over the planks).\n\
                    The zone is planned from above, then the brief's areas.\n\
                    Its ground (from the bake) and a ledge (from 4 to 6 m), previously-unseen nothing.\n";
        assert_eq!(lines_refused(text), [Some(5)], "a hyphen does not hide `previously`");
        assert!(lines_refused(&text.replace(", previously-unseen nothing", "")).is_empty());
        assert!(lines_refused("It refuses `from above N` and `previously`, quoted.\n").is_empty());
    }

    #[test]
    fn the_owners_words_quoted_exactly_pass_and_the_note_around_them_is_still_read() {
        let text = "> Previously a foe swung at 0.3 s; make it 0.35 (from 0.3).\n\
                    The owner chose \"previously as now, from above 90\" for the shares.\n\
                    The owner chose \u{201c}the brief's 0.5 m\u{201d} for the step.\n\
                    The owner chose \"the same\"; previously it was other.\n";
        assert_eq!(lines_refused(text), [Some(4)], "only what the note itself says");
    }

    #[test]
    fn a_quote_wrapped_onto_the_next_line_is_read_as_one() {
        let closed = "The owner said \"keep\nit\". It is 1 m (from 0.5 m).\n";
        assert_eq!(lines_refused(closed), [Some(2)], "the note's own words after the quote closes");
        let tail = "The owner said \"keep it as\nit was previously\" for the step.\n";
        assert!(lines_refused(tail).is_empty(), "the quote's wrapped tail is the owner's");
        let left_open = "The owner said \"keep\n\nPreviously it was other.\n";
        assert_eq!(lines_refused(left_open), [Some(3)], "a blank line ends a quote left open");
    }
}
