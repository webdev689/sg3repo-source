//! The intro stays contained, and its systems carry over (the owner's decision of that name): a shared system never
//! asks which of the intro's steps the run is at. Its rules (`crates/mission/src`) name a step as `Step::`, and the
//! page (`client/src`) compares one by name, `step === 'breach'`, or looks a step up, `includes(run.step)` and
//! `[run.step]`. Each file that did so when the rule came in is listed with how many times, and a count may only
//! fall. The intro's own files, its script and its table of steps, name them freely.

use super::Problem;
use super::size::is_test_file;
use std::collections::BTreeMap;

/// The intro's own files. In the rules: the table of its steps, its script and the moments the script plays, its
/// map (the wreck's walls and passages, and where the player may stand), its objectives (the buses, the recorders and
/// the relays), its scripted fights and rescue (the first contact and the first recovery), and the scripted pilot
/// that flies it. On the page: the table of its steps, its objectives, its dialogue and its score, its map's orders and
/// guidance, its props (the wreck's, the stations' and the vault's), its first contact, its first recovery, and the
/// sound of its opening flight and of its siege.
const INTRO: [&str; 33] = [
    "crates/mission/src/tables.rs",
    "crates/mission/src/steps.rs",
    "crates/mission/src/script.rs",
    "crates/mission/src/maze.rs",
    "crates/mission/src/bounds.rs",
    "crates/mission/src/passages.rs",
    "crates/mission/src/route.rs",
    "crates/mission/src/contact.rs",
    "crates/mission/src/rescue.rs",
    "crates/mission/src/agreement.rs",
    "client/src/rules/mission.ts",
    "client/src/platform/introStage.ts",
    "client/src/page/introObjective.ts",
    "client/src/mission/dialogue.ts",
    "client/src/mission/passageDialogue.ts",
    "client/src/mission/records.ts",
    "client/src/mission/scene/guidance.ts",
    "client/src/mission/scene/watchOrders.ts",
    "client/src/mission/scene/stations.ts",
    "client/src/mission/scene/stage.ts",
    "client/src/mission/scene/scare.ts",
    "client/src/mission/scene/contactHud.ts",
    "client/src/mission/scene/vault.ts",
    "client/src/mission/wreck/conduit.ts",
    "client/src/mission/wreck/compartments.ts",
    "client/src/mission/scene/rescueCamera.ts",
    "client/src/mission/scene/rescueGuide.ts",
    "client/src/mission/scene/rescuePaint.ts",
    "client/src/mission/crew/rescueCarry.ts",
    "client/src/game/rescueTrack.ts",
    "client/src/game/threatMusic.ts",
    "client/src/game/surveyTrack.ts",
    "client/src/platform/panthers.ts",
];

/// Every shared file that asked for the intro's steps when the rule came in, and how many times.
const TIED: [(&str, usize); 0] = [
];

/// The files this check reads: the rules and the page, less their tests, which may play the intro.
pub fn reads(path: &str) -> bool {
    let rules = path.starts_with("crates/mission/src/") && path.ends_with(".rs") && !path.ends_with("/tests.rs");
    let page = path.starts_with("client/src/") && path.ends_with(".ts");
    (rules || page) && !is_test_file(path)
}

fn ident(letter: char) -> bool {
    letter.is_ascii_alphanumeric() || letter == '_'
}

/// Where `needle` starts a word: the character before it is not part of a name.
fn words<'a>(text: &'a str, needle: &'a str) -> impl Iterator<Item = usize> + 'a {
    text.match_indices(needle).map(|(at, _)| at).filter(|&at| !text[..at].chars().next_back().is_some_and(ident))
}

/// A run's step read through a chain of names, `step` or `run.step`, as the whole of what follows `open`.
fn steps_after(text: &str, open: &str, close: char) -> usize {
    text.match_indices(open)
        .filter(|(at, _)| {
            let inside = &text[at + open.len()..];
            let chain: String =
                inside.chars().take_while(|&letter| ident(letter) || letter == '.' || letter == '?').collect();
            inside[chain.len()..].starts_with(close) && (chain == "step" || chain.ends_with(".step"))
        })
        .count()
}

/// How many times a file asks which of the intro's steps the run is at.
pub fn ties(path: &str, text: &str) -> usize {
    if path.ends_with(".rs") {
        // A file's own tests follow its code.
        let code = text.split("#[cfg(test)]").next().unwrap_or(text);
        return words(code, "Step::").count();
    }
    let compared = words(text, "step === '").count() + words(text, "step !== '").count();
    compared + steps_after(text, "includes(", ')') + steps_after(text, "[", ']')
}

pub fn check(sources: &[(String, String)]) -> Vec<Problem> {
    check_against(sources, &INTRO, &TIED)
}

pub fn check_against(sources: &[(String, String)], intro: &[&str], tied: &[(&str, usize)]) -> Vec<Problem> {
    let tied: BTreeMap<&str, usize> = tied.iter().copied().collect();
    let mut problems = Vec::new();
    let mut seen = Vec::new();
    for (path, text) in sources.iter().filter(|(path, _)| reads(path) && !intro.contains(&path.as_str())) {
        let count = ties(path, text);
        let recorded = tied.get(path.as_str()).copied().unwrap_or(0);
        seen.push(path.as_str());
        if count > recorded {
            problems.push(Problem::new(
                "intro",
                path,
                None,
                format!(
                    "asks for the intro's steps {count} times, over the {recorded} recorded: a shared system takes \
                     its settings from the mission, and the intro's own case goes into the intro's script"
                ),
            ));
        } else if count < recorded {
            let fix = if count == 0 { "drop it from".to_owned() } else { format!("lower it to {count} in") };
            let message = format!("asks for the intro's steps {count} times now: {fix} checks/intro.rs");
            problems.push(Problem::new("intro", path, None, message));
        }
    }
    for path in tied.keys().filter(|path| !seen.contains(path)) {
        problems.push(Problem::new("intro", path, None, "is gone or no longer read: drop it from checks/intro.rs"));
    }
    problems
}

#[cfg(test)]
#[path = "intro_tests.rs"]
mod tests;
