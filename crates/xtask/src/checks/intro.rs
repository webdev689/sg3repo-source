//! The intro stays contained, and its systems carry over (the owner's decision of that name): a shared system never
//! asks which of the intro's steps the run is at. Its rules (`crates/mission/src`) name a step as `Step::`, and the
//! page (`client/src`) compares one by name, `step === 'breach'`, or looks a step up, `includes(run.step)`,
//! `has(run.step)` and `[run.step]`, or does either through a name of its own, `const { step: s } = run`. A shared
//! file may not ask at all, but for the few in `CEILINGS`, whose counts only fall; the intro's own files, its script
//! and its table of steps, name them freely.

use std::cmp::Ordering;

use super::Problem;
use super::size::is_test_file;

/// The intro's own files. In the rules: the table of its steps, its script and the moments the script plays, its
/// map (the wreck's walls and passages, and where the player may stand), its objectives (the buses, the recorders and
/// the relays), its scripted fights and rescue (the first contact and the first recovery), its finale, and the
/// scripted pilot that flies it. On the page: the table of its steps, its objectives, its dialogue and its score, its
/// map's orders and guidance, its props (the wreck's, the stations' and the vault's), its first contact, its first
/// recovery, its last film, and the sound of its opening flight, of its siege and of its finale's films.
const INTRO: [&str; 38] = [
    "crates/mission/src/tables.rs",
    "crates/mission/src/steps.rs",
    "crates/mission/src/intro_actions.rs",
    "crates/mission/src/script.rs",
    "crates/mission/src/maze.rs",
    "crates/mission/src/bounds.rs",
    "crates/mission/src/passages.rs",
    "crates/mission/src/route.rs",
    "crates/mission/src/contact.rs",
    "crates/mission/src/rescue.rs",
    "crates/mission/src/finale.rs",
    "crates/mission/src/agreement.rs",
    "crates/mission/src/agreement/finale.rs",
    "client/src/rules/mission.ts",
    "client/src/platform/introStage.ts",
    "client/src/page/introObjective.ts",
    "client/src/mission/dialogue.ts",
    "client/src/mission/passageDialogue.ts",
    "client/src/mission/records.ts",
    "client/src/mission/scene/guidance.ts",
    "client/src/mission/scene/intake.ts",
    "client/src/mission/scene/watchOrders.ts",
    "client/src/mission/scene/stations.ts",
    "client/src/mission/scene/stage.ts",
    "client/src/mission/scene/scare.ts",
    "client/src/mission/scene/contactHud.ts",
    "client/src/mission/scene/vault.ts",
    "client/src/mission/scene/filmSound.ts",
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

/// The shared files that still draw some of the intro's own moments, and how many times each asks for its steps. A
/// count only falls: a file that asks less often takes its lower count here, and one that asks no more leaves the list.
const CEILINGS: [(&str, usize); 7] = [
    ("client/src/mission/scene/camera.ts", 14),
    ("client/src/mission/scene/compass.ts", 25),
    ("client/src/mission/scene/director.ts", 2),
    ("client/src/mission/scene/effects.ts", 4),
    ("client/src/mission/scene/hud.ts", 24),
    ("client/src/mission/scene/paint.ts", 38),
    ("client/src/mission/scene/world.ts", 33),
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

/// Every value a script compares to a word or looks up, as the chain of names it is read through: `run.step` in
/// `run.step === 'pad'`, `includes(run.step)`, `has(run.step)` and `[run.step]`. A called one, `step()`, counts too,
/// and so does one of a run that may be missing, `run?.step` or `run!.step`.
fn asked(text: &str) -> impl Iterator<Item = &str> {
    let chained = |letter: char| ident(letter) || ".?!".contains(letter);
    let compared = [" === '", " !== '"].into_iter().flat_map(move |sign| {
        text.match_indices(sign)
            .filter_map(move |(at, _)| text[..at].trim_end_matches("()").rsplit(|letter| !chained(letter)).next())
    });
    let looked_up = [("includes(", ')'), ("has(", ')'), ("[", ']')].into_iter().flat_map(move |(open, close)| {
        text.match_indices(open).filter_map(move |(at, _)| {
            let inside = &text[at + open.len()..];
            let (chain, rest) = inside.split_at(inside.find(|letter| !chained(letter))?);
            let rest = rest.strip_prefix("()").unwrap_or(rest);
            (rest.starts_with(close) || rest.starts_with(" ?? ")).then_some(chain)
        })
    });
    compared.chain(looked_up).map(|chain| chain.trim_matches('!'))
}

/// Whether a chain of names ends in `name`, as `run.step` ends in `step`.
fn ends_in(chain: &str, name: &str) -> bool {
    chain.strip_suffix(name).is_some_and(|before| before.is_empty() || before.ends_with(['.', '?']))
}

/// The names a script gives a run's step, by `const { step: s } = run` or `const s = run.step`, each with the code that
/// may read it: what follows, to the end of the block around it. The run may be one that can be missing, as in
/// `shell.run!` and `run?.step ?? ''`. Only a run's own step is one: a function that takes `{ step: walk }` from a
/// figure's pose reads a stride.
fn renamed(text: &str) -> impl Iterator<Item = (&str, &str)> {
    text.match_indices(" = ").filter_map(|(at, sign)| {
        let (before, after) = (&text[..at], &text[at + sign.len()..]);
        let (value, code) = after.split_at(after.find([',', ';', '\n'])?);
        let value = value.split(" ?? ").next()?.replace(['?', '!'], "");
        let name = if ends_in(&value, "run.step") {
            before.rsplit(char::is_whitespace).next()?
        } else if ends_in(&value, "run") {
            let taken = before.strip_suffix('}')?;
            let taken = &taken[taken.rfind("const {")?..];
            let from = &taken[words(taken, "step: ").next()? + "step: ".len()..];
            from.split(|letter| !ident(letter)).next()?
        } else {
            return None;
        };
        let mut depth = 0;
        let end = code.find(|letter| {
            depth += i32::from(letter == '{') - i32::from(letter == '}');
            depth < 0
        });
        Some((name, &code[..end.unwrap_or(code.len())]))
    })
}

/// How many times a file asks which of the intro's steps the run is at.
pub fn ties(path: &str, text: &str) -> usize {
    if path.ends_with(".rs") {
        // A file's own tests follow its code.
        let code = text.split("#[cfg(test)]").next().unwrap_or(text);
        return words(code, "Step::").count();
    }
    let named = asked(text).filter(|chain| ends_in(chain, "step")).count();
    let renamed = renamed(text).filter(|&(name, _)| name != "step");
    named + renamed.map(|(name, code)| asked(code).filter(|&chain| chain == name).count()).sum::<usize>()
}

pub fn check(sources: &[(String, String)]) -> Vec<Problem> {
    check_against(sources, &INTRO, &CEILINGS)
}

pub fn check_against(sources: &[(String, String)], intro: &[&str], ceilings: &[(&str, usize)]) -> Vec<Problem> {
    let shared = sources.iter().filter(|(path, _)| reads(path) && !intro.contains(&path.as_str()));
    shared
        .filter_map(|(path, text)| {
            let count = ties(path, text);
            let ceiling = ceilings.iter().find(|(file, _)| file == path).map_or(0, |&(_, ceiling)| ceiling);
            let message = match count.cmp(&ceiling) {
                Ordering::Equal => return None,
                Ordering::Greater => format!(
                    "asks for the intro's steps {count} times, and {ceiling} are let pass: a shared system takes its \
                     settings from the mission, and the intro's own case goes into the intro's script"
                ),
                Ordering::Less => format!(
                    "asks for the intro's steps {count} times, fewer than the {ceiling} let pass: lower its count in \
                     CEILINGS (crates/xtask/src/checks/intro.rs), or take it off that list at none"
                ),
            };
            Some(Problem::new("intro", path, None, message))
        })
        .collect()
}

#[cfg(test)]
#[path = "intro_tests.rs"]
mod tests;
