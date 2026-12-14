//! The structure checks. Each is a function over the repository's files, tested on made-up input beside it.

mod assets;
mod comments;
mod crates;
mod html;
pub mod layers;
mod layout;
mod marked_comments;
mod note_history;
mod python;
mod script_comments;
mod size;
pub mod vault;

use crate::files::Repo;
use std::fmt;

/// One finding: which check, where, and what to do about it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Problem {
    pub check: &'static str,
    pub file: String,
    pub line: Option<usize>,
    pub message: String,
}

impl Problem {
    pub fn new(check: &'static str, file: &str, line: Option<usize>, message: impl Into<String>) -> Self {
        Self { check, file: file.to_owned(), line, message: message.into() }
    }
}

impl fmt::Display for Problem {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self.line {
            Some(line) => write!(formatter, "{}:{line}  [{}] {}", self.file, self.check, self.message),
            None => write!(formatter, "{}  [{}] {}", self.file, self.check, self.message),
        }
    }
}

/// Kept as its author ships it: the co-dev's toolkit. Our code rules are for the code we write.
const KEPT_AS_SHIPPED: [&str; 1] = ["tools/claude-toolkit/"];

fn kept_as_shipped(path: &str) -> bool {
    KEPT_AS_SHIPPED.iter().any(|root| path.starts_with(root))
}

/// Every extension a TypeScript or JavaScript file may carry; the checks that read scripts all use this one list.
const SCRIPT_EXTENSIONS: [&str; 7] = [".ts", ".mts", ".cts", ".tsx", ".js", ".mjs", ".cjs"];

pub fn is_script(path: &str) -> bool {
    SCRIPT_EXTENSIONS.iter().any(|extension| path.ends_with(extension))
}

/// Source files the size and comment checks read: a page, a shader and SQL among them.
fn is_code(path: &str) -> bool {
    let endings = [".rs", ".py", ".wgsl", ".sql"];
    !kept_as_shipped(path)
        && (endings.iter().any(|ending| path.ends_with(ending)) || is_script(path) || html::is_page(path))
}

/// Files beside the code whose comments the comments check reads: the schemas, the shell's scripts and config that
/// takes comments.
fn is_commented(path: &str) -> bool {
    let name = path.rsplit('/').next().unwrap_or(path);
    let config = name.starts_with("tsconfig") && name.ends_with(".json");
    let endings = [".fbs", ".jsonc", ".sh", ".toml", ".yml", ".yaml"];
    !kept_as_shipped(path) && (config || endings.iter().any(|ending| path.ends_with(ending)))
}

/// The files a check would read but cannot, since they are not UTF-8: each is a problem, never skipped.
fn unreadable(paths: &[String]) -> impl Iterator<Item = Problem> {
    paths.iter().map(|path| Problem::new("text", path, None, "not UTF-8, so no check can read it: save it as UTF-8"))
}

pub fn run_all(repo: &Repo) -> Vec<Problem> {
    let mut problems = layout::check(&repo.files, |path| repo.read(path));
    let (code, skipped) = repo.sources(is_code);
    problems.extend(unreadable(&skipped));
    problems.extend(size::check(&code));
    let vault = comments::vault_names(&repo.files);
    problems.extend(comments::check(&code, &vault));
    let (commented, skipped) = repo.sources(is_commented);
    problems.extend(unreadable(&skipped));
    problems.extend(comments::check(&commented, &vault));
    problems.extend(layers::check(&code));
    problems.extend(html::check_scripts(&code));
    problems.extend(html::check_pages(&code, &repo.files));
    let (tools, skipped) = repo.sources(python::is_tool);
    problems.extend(unreadable(&skipped));
    problems.extend(python::check(&tools));
    let sized: Vec<(String, u64)> =
        repo.files.iter().filter(|path| !kept_as_shipped(path)).map(|path| (path.clone(), repo.size(path))).collect();
    problems.extend(assets::check(&sized));
    let (manifests, skipped) =
        repo.sources(|path| path == "Cargo.toml" || (path.starts_with("crates/") && path.ends_with("/Cargo.toml")));
    problems.extend(unreadable(&skipped));
    match crates::metadata(&repo.root) {
        Ok(metadata) => problems.extend(crates::check(&manifests, &metadata)),
        Err(error) => problems.push(Problem::new("crates", "Cargo.toml", None, error)),
    }
    problems.extend(crates::check_unsafe(&code));
    problems.extend(crates::check_no_std(&code));
    let (configs, skipped) = repo.sources(crates::is_cargo_config);
    problems.extend(unreadable(&skipped));
    problems.extend(crates::check_config(&configs));
    let (notes, skipped) = repo.sources(|path| path.starts_with(vault::VAULT_ROOT) && path.ends_with(".md"));
    problems.extend(unreadable(&skipped));
    problems.extend(vault::check(&notes, &repo.files, |path| repo.read(path)));
    problems.extend(note_history::check(&notes));
    problems
}

#[cfg(test)]
mod tests {
    use super::{is_code, is_commented, is_script, kept_as_shipped};

    #[test]
    fn our_source_files_are_code() {
        assert!(is_code("client/src/main.ts"));
        assert!(is_code("crates/xtask/src/main.rs"));
        assert!(is_code("tools/bake.py"));
        assert!(is_code("client/index.html"));
    }

    #[test]
    fn every_script_extension_is_code() {
        for path in ["a.ts", "a.mts", "a.cts", "a.tsx", "a.js", "a.mjs", "a.cjs"] {
            assert!(is_script(path) && is_code(&format!("client/src/{path}")), "{path}");
        }
        assert!(!is_script("client/index.html"));
    }

    #[test]
    fn shaders_and_sql_are_code() {
        assert!(is_code("client/src/gpu/sea.wgsl") && is_code("server/accounts/migrations/0002_more.sql"));
    }

    #[test]
    fn the_comments_of_schemas_config_and_shell_scripts_are_read() {
        for path in ["a.fbs", "a.jsonc", "tsconfig.page.json", "a.sh", "Cargo.toml", ".github/a.yml", "a.yaml"] {
            assert!(is_commented(path), "{path}");
        }
        for path in ["package.json", "tools/claude-toolkit/a.sh", "Cargo.lock"] {
            assert!(!is_commented(path), "{path}");
        }
    }

    #[test]
    fn the_kept_toolkit_and_non_code_files_are_not() {
        assert!(!is_code("tools/claude-toolkit/check_tools.py"));
        assert!(!is_code("bible/Home.md"));
        assert!(kept_as_shipped("tools/claude-toolkit/hooks/rtk-guard.py"));
        assert!(!kept_as_shipped("tools/claude-toolkit.py"));
    }
}
