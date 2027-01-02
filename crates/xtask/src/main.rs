//! The repository's own checks, run as `cargo xtask <command>`.
//! `check` is the one command every change passes: the repo's structure first, then the messages' code, the
//! WebAssembly, format, lints, types, shaders, tests and the client's build.
//! `repo` runs only the structure checks, which take about 5 seconds.
#![allow(clippy::print_stdout, reason = "a command-line tool reports to the terminal")]

mod checks;
mod decisions;
mod files;
mod flatc;
mod protocol_version;
mod schema;
mod shaders;
mod toolchain;
mod wasm;

use std::process::ExitCode;
use toolchain::Part;

const USAGE: &str = "usage: cargo xtask <command>

commands:
  check [part]
          everything CI runs: the repo checks first, then the messages' code, the WebAssembly, format, lints,
          types, shaders, tests, the moving pixels and the client's build; its last line the verdict. A part alone,
          as each of CI's machines runs one: rust, typescript, tests or pixels
  repo    only the repo checks: layout, file size, comments, layers, html, assets, crates, vault links and note
          history
  schema  the messages' code from crates/protocol's schemas, with the protocol's version, into generated/messages
  wasm    the room's, the mission's and the mind's WebAssembly, for release, into generated/wasm
  shaders every shader the client compiles, read by Node and validated as WGSL
  decisions [base]
          the owner's decisions over the files changed against base (origin/main): read them before the change";

fn main() -> ExitCode {
    let command = std::env::args().nth(1);
    let named = std::env::args().nth(2);
    let part = named.as_deref().and_then(Part::named);
    match command.as_deref() {
        Some("check") if named.is_none() || part.is_some() => check(part),
        Some("repo") => verdict(repo_checks_pass()),
        Some("schema") => verdict(schema_step(&files::repo_root())),
        Some("wasm") => verdict(wasm_step(&files::repo_root())),
        Some("shaders") => verdict(shaders::pass()),
        Some("decisions") => {
            let base = named.unwrap_or_else(|| "origin/main".to_owned());
            if decisions::report(&base) { ExitCode::SUCCESS } else { ExitCode::FAILURE }
        }
        _ => {
            println!("{USAGE}");
            ExitCode::from(2)
        }
    }
}

/// The check: the repo checks first, as they take seconds, then every toolchain step, and last a line with the
/// verdict and the commit, so a log's tail says both what failed and what it covered. Of a `part`, only what is in it.
fn check(part: Option<Part>) -> ExitCode {
    let root = files::repo_root();
    if let Some(reason) = files::foreign_build(
        &root,
        std::env::var_os("CARGO_TARGET_DIR")
            .or_else(|| std::env::var_os("CARGO_BUILD_TARGET_DIR"))
            .map(std::path::PathBuf::from),
    ) {
        println!("FAILED: not checked, {reason}");
        return ExitCode::FAILURE;
    }
    println!("== checking {}", root.display());
    // Read before the check, which takes minutes: a commit or an edit made meanwhile was never checked.
    let checked = checked_commit();
    // The diff as well as the status: an edit to a file already changed leaves the status as it was.
    let tree = || (git(&["status", "--porcelain"]), git(&["diff", "HEAD"]));
    let before = tree();
    let mut failed = Vec::new();
    if part.is_none_or(|part| part == Part::Rust) {
        println!("== repo checks: cargo xtask repo");
        if !repo_checks_pass() {
            println!("== repo checks failed: `cargo xtask repo` runs them alone");
            failed.push("repo checks".to_owned());
        }
    }
    // The toolchain builds the protocol crate from the messages' code, so without it there is nothing to run; the
    // WebAssembly comes before the toolchain because the client's tests load it, and Rust's own do not.
    if schema_step(&root) {
        if part != Some(Part::Rust) && !wasm_step(&root) {
            failed.push("WebAssembly".to_owned());
        }
        failed.extend(toolchain::run(part).err());
    } else {
        failed.push("messages' code".to_owned());
    }
    let changed = if tree() == before { "" } else { "; the tree changed during the check" };
    let only = part.map_or(String::new(), |part| format!("; only its {part:?} part"));
    if failed.is_empty() {
        println!("passed: {checked}{only}{changed}");
        ExitCode::SUCCESS
    } else {
        println!("FAILED ({}): {checked}{only}{changed}", failed.join(", "));
        ExitCode::FAILURE
    }
}

/// A git command's output in the checkout, or `None` when it fails.
fn git(args: &[&str]) -> Option<String> {
    std::process::Command::new("git")
        .args(args)
        .current_dir(files::repo_root())
        .output()
        .ok()
        .filter(|output| output.status.success())
        .map(|output| String::from_utf8_lossy(&output.stdout).trim().to_owned())
}

/// The commit a check ran on, and whether the tree held changes not in it: so a log of the check says what it
/// covered, and a claim of "tested" can be held to the commit it names.
fn checked_commit() -> String {
    match (git(&["rev-parse", "--short=12", "HEAD"]), git(&["status", "--porcelain"])) {
        (Some(head), Some(changes)) if changes.is_empty() => format!("checked {head}, nothing uncommitted"),
        (Some(head), Some(_)) => format!("checked {head} with uncommitted changes"),
        _ => "checked: no commit could be read".to_owned(),
    }
}

fn verdict(passed: bool) -> ExitCode {
    if passed { ExitCode::SUCCESS } else { ExitCode::FAILURE }
}

fn schema_step(root: &std::path::Path) -> bool {
    println!("== messages' code: cargo xtask schema");
    let made = schema::run(root);
    match &made {
        Ok(version) => println!("messages' code made: protocol {version}"),
        Err(error) => println!("== messages' code failed: {error}"),
    }
    made.is_ok()
}

fn wasm_step(root: &std::path::Path) -> bool {
    println!("== WebAssembly: cargo xtask wasm");
    let built = wasm::run(root);
    match &built {
        Ok(sizes) => sizes.iter().for_each(|(name, size)| println!("{name}.wasm: {size} bytes")),
        Err(error) => println!("== WebAssembly failed: {error}"),
    }
    built.is_ok()
}

fn repo_checks_pass() -> bool {
    let repo = match files::Repo::load() {
        Ok(repo) => repo,
        Err(error) => {
            println!("repo checks could not read the repository: {error}");
            return false;
        }
    };
    let problems = checks::run_all(&repo);
    if problems.is_empty() {
        println!("repo checks: {} files, no problems", repo.files.len());
        return true;
    }
    println!("repo checks: {} problem(s)", problems.len());
    for problem in &problems {
        println!("  {problem}");
    }
    false
}
