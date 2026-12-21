//! The interface keeps its three faces: Barlow Condensed for headings, Space Grotesk for labels and descriptions, DM
//! Mono for counters and readings, loaded by the names below. The page (`client/src`) may load no other, and may not
//! set text in another first; a face of the system's may only stand behind one of them.

use super::Problem;
use super::size::is_test_file;

const FACES: [&str; 3] = ["Barlow", "Space", "DM"];

/// The faces a browser has without loading one: naming one first sets text in it.
const SYSTEM: [&str; 13] = [
    "monospace",
    "ui-monospace",
    "sans-serif",
    "ui-sans-serif",
    "serif",
    "system-ui",
    "cursive",
    "Arial",
    "Helvetica",
    "Verdana",
    "Georgia",
    "Courier",
    "Times",
];

/// What is painted on the world's own walls and machines, as its art has it, and the developer's readout.
const NOT_INTERFACE: [&str; 4] = [
    "client/src/mission/wreck/bulkhead.ts",
    "client/src/mission/wreck/cabinet.ts",
    "client/src/mission/wreck/ductTrim.ts",
    "client/src/page/perfReadout.ts",
];

/// The face named at the start of `text`, its quotes left off.
fn face(text: &str) -> &str {
    let text = text.trim_start_matches([' ', '\'', '"', '`']);
    let end = text.find(|letter: char| !letter.is_ascii_alphanumeric() && letter != '-').unwrap_or(text.len());
    &text[..end]
}

/// The faces of `line` it may not name: one loaded, one a style names as its family, and one after a size.
fn strays(line: &str) -> Vec<&str> {
    let after = |mark: &'static str| line.match_indices(mark).map(move |(at, _)| face(&line[at + mark.len()..]));
    let named = after("new FontFace(").chain(after("font-family:")).filter(|name| {
        // `font-family:var(--title)` and a face held in a constant name none here.
        !name.is_empty() && !FACES.contains(name) && !matches!(*name, "var" | "inherit")
    });
    let sized = ["px ", "em ", "rem "].into_iter().flat_map(after).filter(|name| SYSTEM.contains(name));
    named.chain(sized).collect()
}

pub fn check(sources: &[(String, String)]) -> Vec<Problem> {
    let interface = sources.iter().filter(|(path, _)| {
        path.starts_with("client/src/")
            && path.ends_with(".ts")
            && !is_test_file(path)
            && !NOT_INTERFACE.contains(&path.as_str())
    });
    let mut problems = Vec::new();
    for (path, text) in interface {
        for (index, line) in text.lines().enumerate() {
            for name in strays(line) {
                let message = format!(
                    "sets text in `{name}`: the interface's faces are Barlow for headings, Space for labels and DM \
                     for numbers, and a system face only stands behind one of them"
                );
                problems.push(Problem::new("faces", path, Some(index + 1), message));
            }
        }
    }
    problems
}

#[cfg(test)]
mod tests {
    use super::{check, strays};

    #[test]
    fn a_face_of_ours_comes_first() {
        assert!(strays("ctx.font = 'bold 12px DM, monospace';").is_empty());
        assert!(strays("ctx.font = size + 'px Space';").is_empty());
        assert!(strays("ctx.font = size + 'px ' + font + ', sans-serif';").is_empty());
        assert!(strays("font-family:var(--title);font-family:DM,monospace;border:1px solid").is_empty());
        assert_eq!(strays("ctx.font = 'bold 11px monospace';"), ["monospace"]);
        assert_eq!(strays("font: '16px system-ui, sans-serif',"), ["system-ui"]);
        assert_eq!(strays("font-family:'Orbitron',sans-serif"), ["Orbitron"]);
        assert_eq!(strays("new FontFace('Orbitron', url)"), ["Orbitron"]);
    }

    #[test]
    fn only_the_games_interface_is_read() {
        let stray = "ctx.font = '11px monospace';".to_owned();
        let at = |path: &str| check(&[(path.to_owned(), stray.clone())]).len();
        assert_eq!(at("client/src/mission/scene/hud.ts"), 1);
        assert_eq!(at("client/src/mission/wreck/cabinet.ts"), 0);
        assert_eq!(at("client/src/page/notice.test.ts"), 0);
        assert_eq!(at("site/style.css"), 0);
    }
}
