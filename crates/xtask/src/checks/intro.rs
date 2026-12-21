//! The intro stays contained, and its systems carry over (the owner's decision of that name): a shared system never
//! asks which of the intro's steps the run is at. Its rules (`crates/mission/src`) name a step as `Step::`, and the
//! page (`client/src`) compares one by name, `step === 'breach'`, or looks a step up, `includes(run.step)` and
//! `[run.step]`. Each file that did so when the rule came in is listed with how many times, and a count may only
//! fall. The intro's own files, its script and its table of steps, name them freely.

use super::Problem;
use super::size::is_test_file;
use std::collections::BTreeMap;

/// The intro's own files: the table of its steps and its script, its map (the wreck's walls and passages), its
/// objectives (the buses, the recorders and the relays), its scripted fights and rescue (the first contact and the
/// first recovery), the scripted pilot that flies it, and the sound of its opening flight over Raum.
const INTRO: [&str; 10] = [
    "crates/mission/src/tables.rs",
    "crates/mission/src/steps.rs",
    "crates/mission/src/maze.rs",
    "crates/mission/src/passages.rs",
    "crates/mission/src/route.rs",
    "crates/mission/src/contact.rs",
    "crates/mission/src/rescue.rs",
    "crates/mission/src/agreement.rs",
    "client/src/rules/mission.ts",
    "client/src/game/surveyTrack.ts",
];

/// Every shared file that asked for the intro's steps when the rule came in, and how many times.
const TIED: [(&str, usize); 66] = [
    ("client/src/game/controls.ts", 11),
    ("client/src/game/fallTrack.ts", 1),
    ("client/src/game/game.ts", 4),
    ("client/src/game/homeRoute.ts", 6),
    ("client/src/game/menuState.ts", 10),
    ("client/src/game/rescueTrack.ts", 1),
    ("client/src/game/shell.ts", 35),
    ("client/src/game/shellAction.ts", 9),
    ("client/src/game/sparks.ts", 1),
    ("client/src/game/speechTrack.ts", 3),
    ("client/src/game/threatMusic.ts", 13),
    ("client/src/gpu/passage.ts", 5),
    ("client/src/mission/arms/blade.ts", 2),
    ("client/src/mission/crew/fieldPlayer.ts", 5),
    ("client/src/mission/crew/native.ts", 1),
    ("client/src/mission/crew/rescueCarry.ts", 4),
    ("client/src/mission/dialogue.ts", 28),
    ("client/src/mission/passageDialogue.ts", 2),
    ("client/src/mission/records.ts", 2),
    ("client/src/mission/recovery.ts", 2),
    ("client/src/mission/scene/cameraClearance.ts", 1),
    ("client/src/mission/scene/chart.ts", 3),
    ("client/src/mission/scene/contactHud.ts", 1),
    ("client/src/mission/scene/feedback.ts", 1),
    ("client/src/mission/scene/frame.ts", 2),
    ("client/src/mission/scene/gear.ts", 6),
    ("client/src/mission/scene/guidance.ts", 15),
    ("client/src/mission/scene/hud.ts", 1),
    ("client/src/mission/scene/paint.ts", 9),
    ("client/src/mission/scene/perspective.ts", 3),
    ("client/src/mission/scene/quickOrbitals.ts", 6),
    ("client/src/mission/scene/rescueCamera.ts", 2),
    ("client/src/mission/scene/rescueGuide.ts", 1),
    ("client/src/mission/scene/rescuePaint.ts", 1),
    ("client/src/mission/scene/scare.ts", 3),
    ("client/src/mission/scene/signals.ts", 2),
    ("client/src/mission/scene/stage.ts", 2),
    ("client/src/mission/scene/stations.ts", 5),
    ("client/src/mission/scene/support.ts", 5),
    ("client/src/mission/scene/supportCue.ts", 6),
    ("client/src/mission/scene/supportHud.ts", 1),
    ("client/src/mission/scene/touch.ts", 3),
    ("client/src/mission/scene/traversal.ts", 1),
    ("client/src/mission/scene/vault.ts", 2),
    ("client/src/mission/scene/watchOrders.ts", 15),
    ("client/src/mission/scene/weapon.ts", 1),
    ("client/src/mission/wreck/compartments.ts", 1),
    ("client/src/mission/wreck/conduit.ts", 2),
    ("client/src/mission/wrist.ts", 1),
    ("client/src/page/commanderCard.ts", 1),
    ("client/src/page/menu.ts", 2),
    ("client/src/page/menuPauseText.ts", 21),
    ("client/src/page/pauseInventory.ts", 8),
    ("client/src/platform/panthers.ts", 4),
    ("crates/mission/src/brood.rs", 1),
    ("crates/mission/src/commands.rs", 16),
    ("crates/mission/src/faction.rs", 2),
    ("crates/mission/src/faction/movement.rs", 3),
    ("crates/mission/src/foes.rs", 4),
    ("crates/mission/src/foes/routing.rs", 2),
    ("crates/mission/src/frag.rs", 2),
    ("crates/mission/src/profile.rs", 6),
    ("crates/mission/src/run.rs", 5),
    ("crates/mission/src/support.rs", 11),
    ("crates/mission/src/tick.rs", 40),
    ("crates/mission/src/traversal.rs", 2),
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
