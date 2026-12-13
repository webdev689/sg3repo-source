//! `cargo xtask decisions`: the owner's decisions over the code a change touches, printed before the change is made,
//! so the ratios and laws they set are read while tuning, not found while writing the note afterwards. A changed file
//! leads to each note whose `code:` names it, and that note to the decision notes it links.

use crate::checks::vault::{VAULT_ROOT, code_refs_of, wikilinks_of};
use crate::files::{Repo, repo_root};
use std::collections::BTreeMap;
use std::process::Command;

/// Where the owner's decisions are kept, one note each.
const DECISIONS: &str = "bible/04-Decisions/";

/// Each decision note the notes over the changed files link, by its title, with the notes that led to it.
pub fn decisions_for(
    changed: &[String],
    notes: &[(String, String)],
    files: &[String],
) -> BTreeMap<String, Vec<String>> {
    let mut found: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for (path, text) in notes {
        let covers = |changed: &String| {
            code_refs_of(text).iter().any(|code| {
                let named = code.target.split('#').next().unwrap_or_default().trim_end_matches('/');
                !named.is_empty() && (changed == named || changed.starts_with(&format!("{named}/")))
            })
        };
        if !changed.iter().any(covers) {
            continue;
        }
        let title = path.rsplit('/').next().unwrap_or(path).trim_end_matches(".md");
        for link in wikilinks_of(text) {
            let decision = format!("{DECISIONS}{}.md", link.target);
            if files.contains(&decision) {
                let notes = found.entry(link.target).or_default();
                if !notes.iter().any(|note| note == title) {
                    notes.push(title.to_owned());
                }
            }
        }
    }
    found
}

/// The files changed against `base` (`origin/main` unless named): committed since they parted, uncommitted, and new.
fn changed(base: &str) -> Result<Vec<String>, String> {
    let mut changed = Vec::new();
    let since = format!("{base}...HEAD");
    for args in [
        &["diff", "--name-only", &since][..],
        &["diff", "--name-only", "HEAD"],
        &["ls-files", "--others", "--exclude-standard"],
    ] {
        let output = Command::new("git")
            .args(args)
            .current_dir(repo_root())
            .output()
            .map_err(|error| format!("git diff: {error}"))?;
        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr).trim().to_owned());
        }
        changed.extend(String::from_utf8_lossy(&output.stdout).lines().map(str::to_owned));
    }
    changed.sort();
    changed.dedup();
    Ok(changed)
}

/// Prints the decisions over the files changed against `base`; false when the change could not be read.
pub fn report(base: &str) -> bool {
    let (changed, repo) = match (changed(base), Repo::load()) {
        (Ok(changed), Ok(repo)) => (changed, repo),
        (Err(error), _) | (_, Err(error)) => {
            println!("decisions: the change could not be read: {error}");
            return false;
        }
    };
    let (notes, _) = repo.sources(|path| path.starts_with(VAULT_ROOT) && path.ends_with(".md"));
    let found = decisions_for(&changed, &notes, &repo.files);
    if found.is_empty() {
        println!("decisions: none over the {} file(s) changed against {base}", changed.len());
    }
    for (decision, notes) in &found {
        println!("{DECISIONS}{decision}.md  (from {})", notes.join(", "));
    }
    true
}

#[cfg(test)]
mod tests {
    use super::decisions_for;

    fn note(code: &str, body: &str) -> String {
        format!("---\ntype: system\ncode:\n  - {code}\n---\n# Note\n\n{body}\n")
    }

    #[test]
    fn a_changed_file_leads_to_the_decisions_its_notes_link() {
        let notes = [
            ("bible/03-Systems/Alpha.md".to_owned(), note("crates/alpha/src/one.rs#FIRST", "[[Decision One]]")),
            ("bible/03-Systems/Beta.md".to_owned(), note("crates/beta/src/", "[[Decision Two|two]]")),
            ("bible/03-Systems/Gamma.md".to_owned(), note("crates/gamma/src/lib.rs", "[[Decision Three]]")),
        ];
        let files = [
            "bible/04-Decisions/Decision One.md",
            "bible/04-Decisions/Decision Two.md",
            "bible/04-Decisions/Decision Three.md",
        ]
        .map(str::to_owned);
        let changed = ["crates/alpha/src/one.rs", "crates/beta/src/inner/two.rs"].map(str::to_owned);
        let found = decisions_for(&changed, &notes, &files);
        assert_eq!(found.keys().collect::<Vec<_>>(), ["Decision One", "Decision Two"]);
        assert_eq!(found["Decision Two"], ["Beta"]);
    }

    #[test]
    fn a_link_to_a_note_that_is_no_decision_is_not_printed() {
        let notes = [("bible/03-Systems/Alpha.md".to_owned(), note("crates/alpha/src/one.rs", "[[Beta]]"))];
        let files = ["bible/03-Systems/Beta.md".to_owned()];
        assert!(decisions_for(&["crates/alpha/src/one.rs".to_owned()], &notes, &files).is_empty());
    }
}
