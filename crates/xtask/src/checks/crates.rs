use super::Problem;
use super::comments::rust_code;
use super::layers::resolve;
use serde_json::Value;
use std::path::Path;
use std::process::Command;

/// What a crate may depend on: other crates of this workspace, and outside crates. `*` allows any. A crate may hold
/// unsafe code only with the reason it needs it; no other may. A crate kept off the standard library (`no_std`) says
/// so at the top of its `lib.rs`. A new crate is declared here in the same change that adds it.
#[derive(Debug)]
pub struct CrateRule {
    pub name: &'static str,
    pub workspace: &'static [&'static str],
    pub outside: &'static [&'static str],
    pub unsafe_code: Option<&'static str>,
    pub no_std: bool,
}

/// Why a door crate holds unsafe code.
const DOOR: &str = "a WebAssembly door hands raw memory between JavaScript and Rust";

/// Every crate of the workspace. The rules and the roots reach nothing, a mind nothing but the roots, the mission
/// nothing but software maths, minds, the rules and the roots, and the room and the Company nothing but the mission and
/// the rules, so each runs the same anywhere. The roots use the standard library for the machine's square root and
/// nothing else. Only xtask, the tools, runs commands, and it never reaches the protocol.
pub const CRATES: &[CrateRule] = &[
    CrateRule { name: "rules", workspace: &[], outside: &[], unsafe_code: None, no_std: true },
    CrateRule { name: "roots", workspace: &[], outside: &[], unsafe_code: None, no_std: false },
    CrateRule { name: "mind", workspace: &["roots"], outside: &[], unsafe_code: None, no_std: true },
    CrateRule { name: "room", workspace: &["mission", "rules"], outside: &[], unsafe_code: None, no_std: true },
    CrateRule { name: "company", workspace: &["mission", "rules"], outside: &[], unsafe_code: None, no_std: true },
    CrateRule {
        name: "protocol",
        workspace: &["mission", "room", "rules"],
        outside: &["flatbuffers"],
        unsafe_code: Some("the code flatc writes reads a verified message with unchecked loads"),
        no_std: false,
    },
    CrateRule { name: "door", workspace: &[], outside: &[], unsafe_code: Some(DOOR), no_std: false },
    CrateRule {
        name: "room-wasm",
        workspace: &["company", "door", "protocol", "room", "rules"],
        outside: &[],
        unsafe_code: Some(DOOR),
        no_std: false,
    },
    CrateRule { name: "mind-wasm", workspace: &["door", "mind"], outside: &[], unsafe_code: Some(DOOR), no_std: false },
    CrateRule {
        name: "mission",
        workspace: &["mind", "roots", "rules"],
        outside: &["libm"],
        unsafe_code: None,
        no_std: true,
    },
    CrateRule {
        name: "mission-wasm",
        workspace: &["company", "door", "mission"],
        outside: &[],
        unsafe_code: Some(DOOR),
        no_std: false,
    },
    CrateRule { name: "xtask", workspace: &["rules", "mission"], outside: &["*"], unsafe_code: None, no_std: false },
];

/// The workspace as cargo reads its manifests (`cargo metadata` without the dependencies' own), so a dependency
/// counts however its table is spelled. Offline and locked: it reads the manifests and fetches nothing.
pub fn metadata(root: &Path) -> Result<String, String> {
    let cargo = std::env::var("CARGO").unwrap_or_else(|_| "cargo".to_owned());
    let output = Command::new(cargo)
        .args(["metadata", "--no-deps", "--format-version", "1", "--locked", "--offline"])
        .current_dir(root)
        .output()
        .map_err(|error| format!("cargo metadata: {error}"))?;
    if !output.status.success() {
        return Err(format!("cargo metadata failed: {}", String::from_utf8_lossy(&output.stderr).trim()));
    }
    String::from_utf8(output.stdout).map_err(|error| format!("cargo metadata: {error}"))
}

/// Each crate's run-time dependencies from `cargo metadata`, by the folder under `crates/` its manifest stands in:
/// a crate of the workspace by its folder, any other by its package's real name, renames and inherited entries
/// followed. Development and build dependencies never ship.
fn dependencies(metadata: &str) -> Result<Vec<(String, Vec<String>)>, String> {
    let read: Value = serde_json::from_str(metadata).map_err(|error| format!("cargo metadata: {error}"))?;
    let crates = format!("{}/crates/", read["workspace_root"].as_str().unwrap_or_default().replace('\\', "/"));
    let folder = |path: &str| {
        let path = path.replace('\\', "/");
        path.strip_prefix(&crates).and_then(|inside| inside.split('/').next()).map(str::to_owned)
    };
    let packages = read["packages"].as_array().map_or(&[][..], Vec::as_slice);
    Ok(packages
        .iter()
        .filter_map(|package| {
            let listed = package["dependencies"].as_array().map_or(&[][..], Vec::as_slice);
            let shipped = listed.iter().filter(|dependency| dependency["kind"].is_null()).map(|dependency| {
                let named = dependency["name"].as_str().unwrap_or_default().to_owned();
                dependency["path"].as_str().and_then(folder).unwrap_or(named)
            });
            Some((folder(package["manifest_path"].as_str()?)?, shipped.collect()))
        })
        .collect())
}

fn allows(list: &[&str], name: &str) -> bool {
    list.contains(&"*") || list.contains(&name)
}

/// An attribute from its `#` to its closing `]`, across lines, skipping brackets inside strings.
fn attribute(from: &str) -> &str {
    let mut depth = 0;
    let mut in_string = false;
    let mut escaped = false;
    for (at, ch) in from.char_indices() {
        if in_string {
            in_string = escaped || ch != '"';
            escaped = !escaped && ch == '\\';
            continue;
        }
        match ch {
            '"' => in_string = true,
            '[' => depth += 1,
            ']' if depth == 1 => return &from[..=at],
            ']' => depth -= 1,
            _ => {}
        }
    }
    from
}

/// Every attribute of a Rust file's code, from its `#` to its closing `]`: wherever it stands in a line, as in a
/// macro's body that formatting skips, with any space between its marks. Comments and strings are not read.
fn attributes(text: &str) -> Vec<&str> {
    let code = rust_code(text);
    let opens = |at: usize| {
        let rest = code[at + 1..].trim_start();
        rest.strip_prefix('!').unwrap_or(rest).trim_start().starts_with('[')
    };
    code.match_indices('#').filter(|(at, _)| opens(*at)).map(|(at, _)| attribute(&text[at..])).collect()
}

/// Whether a source file has an attribute that names unsafe code in any form: `allow`, `expect`, a list, inside
/// `cfg_attr`, or spread over lines.
fn allows_unsafe(text: &str) -> bool {
    attributes(text).iter().any(|attribute| attribute.contains("unsafe_code"))
}

/// The file of each `#[path = "..."]` in a source file that is not in `crate_root`: a module's file brought in
/// from another crate or from outside every crate takes none of its own crate's rules. An absolute path is never in
/// it.
fn paths_outside(path: &str, text: &str, crate_root: &str) -> Vec<String> {
    let named = |attribute: &str| {
        let inside = attribute.trim_start_matches(['#', '!']).trim_start().strip_prefix('[')?.trim_start();
        let value = inside.strip_prefix("path")?.trim_start().strip_prefix('=')?.trim_start().strip_prefix('"')?;
        value.split_once('"').map(|(file, _)| file.to_owned())
    };
    let outside = |file: &String| {
        file.starts_with(['/', '\\']) || file.contains(':') || !resolve(path, file).starts_with(crate_root)
    };
    attributes(text).into_iter().filter_map(named).filter(outside).collect()
}

/// Whether a manifest takes the workspace's lints, without which the workspace's `unsafe_code = "deny"` does not
/// reach it.
fn takes_workspace_lints(manifest: &str) -> bool {
    let mut in_lints = false;
    manifest.lines().map(str::trim).any(|line| {
        if let Some(header) = line.strip_prefix('[') {
            in_lints = header.split(']').next().map(str::trim) == Some("lints");
            return false;
        }
        in_lints && line.split_once('=').is_some_and(|(key, value)| key.trim() == "workspace" && value.trim() == "true")
    })
}

/// Only a crate given a reason for it may allow unsafe code, no Rust file outside every crate may, and no crate
/// takes a module's file from outside itself.
pub fn check_unsafe(sources: &[(String, String)]) -> Vec<Problem> {
    unsafe_against(CRATES, sources)
}

fn unsafe_against(rules: &[CrateRule], sources: &[(String, String)]) -> Vec<Problem> {
    let mut problems = Vec::new();
    for (path, text) in sources.iter().filter(|(path, _)| path.ends_with(".rs")) {
        let name = path.strip_prefix("crates/").and_then(|rest| rest.split_once('/')).map(|(name, _)| name);
        if allows_unsafe(text) && !rules.iter().any(|rule| Some(rule.name) == name && rule.unsafe_code.is_some()) {
            let message = match name {
                Some(name) => format!("{name} may hold no unsafe code: CRATES gives it no reason to"),
                None => "outside every crate, so no crate's reason covers it: no unsafe code here".to_owned(),
            };
            problems.push(Problem::new("crates", path, None, message));
        }
        let Some(name) = name else { continue };
        for file in paths_outside(path, text, &format!("crates/{name}/")) {
            let message = format!("#[path] brings in {file}, outside {name}: a module's file stays in its crate");
            problems.push(Problem::new("crates", path, None, message));
        }
    }
    problems
}

/// The attributes that keep a crate off the standard library, without their spaces: always, or but in its tests.
const NO_STD: [&str; 2] = ["#![no_std]", "#![cfg_attr(not(test),no_std)]"];

/// Whether a crate's root keeps it off the standard library: it holds one of `NO_STD`, and no `extern crate std`
/// brings the library back.
fn without_std(root: &str) -> bool {
    let plain = |attribute: &&str| attribute.split_whitespace().collect::<String>();
    let code = rust_code(root).split_whitespace().collect::<Vec<_>>().join(" ");
    let brought_back = code
        .match_indices("extern crate std")
        .any(|(at, word)| !code[at + word.len()..].starts_with(|ch: char| ch.is_alphanumeric() || ch == '_'));
    attributes(root).iter().map(plain).any(|attribute| NO_STD.contains(&attribute.as_str())) && !brought_back
}

/// Each crate `CRATES` keeps off the standard library says so at the top of its `lib.rs`: without it, `std` comes
/// back quietly and its platform's behaviour with it.
pub fn check_no_std(sources: &[(String, String)]) -> Vec<Problem> {
    no_std_against(CRATES, sources)
}

fn no_std_against(rules: &[CrateRule], sources: &[(String, String)]) -> Vec<Problem> {
    let root = |name: &str| format!("crates/{name}/src/lib.rs");
    rules
        .iter()
        .filter(|rule| rule.no_std && !sources.iter().any(|(path, text)| *path == root(rule.name) && without_std(text)))
        .map(|rule| {
            let message =
                format!("{} builds without the standard library: say so, #![cfg_attr(not(test), no_std)]", rule.name);
            Problem::new("crates", &root(rule.name), None, message)
        })
        .collect()
}

/// What a cargo configuration may not set: compiler flags, which can silence the workspace's lints for every crate
/// (`-A unsafe_code`), and a cap on lints. A crate's lints are the workspace's manifest's alone.
const LINT_OVERRIDES: [&str; 2] = ["rustflags", "cap-lints"];

/// Whether a file is a cargo configuration, which cargo reads in the folder it runs in and in each one above it.
pub fn is_cargo_config(path: &str) -> bool {
    let mut parts = path.rsplit('/');
    matches!(parts.next(), Some("config" | "config.toml")) && parts.next() == Some(".cargo")
}

/// No cargo configuration in the repository holds one of `LINT_OVERRIDES`, in any case, wherever it stands: in a
/// table, a key, an alias's arguments or a comment.
pub fn check_config(configs: &[(String, String)]) -> Vec<Problem> {
    let mut problems = Vec::new();
    for (path, text) in configs.iter().filter(|(path, _)| is_cargo_config(path)) {
        for (index, line) in text.lines().enumerate() {
            if let Some(word) = LINT_OVERRIDES.iter().find(|word| line.to_ascii_lowercase().contains(*word)) {
                let message = format!("cargo's config may not set {word}: lints are set in Cargo.toml alone");
                problems.push(Problem::new("crates", path, Some(index + 1), message));
            }
        }
    }
    problems
}

/// Every crate takes the workspace's lints, is declared, is a member of the workspace, and depends only on what its
/// rule allows, as `cargo metadata` reads its manifest.
pub fn check(manifests: &[(String, String)], metadata: &str) -> Vec<Problem> {
    check_against(CRATES, manifests, metadata)
}

fn check_against(rules: &[CrateRule], manifests: &[(String, String)], metadata: &str) -> Vec<Problem> {
    let workspace: Vec<&str> =
        manifests.iter().filter_map(|(path, _)| path.strip_prefix("crates/")?.strip_suffix("/Cargo.toml")).collect();
    let mut problems = Vec::new();
    let read = dependencies(metadata).unwrap_or_else(|error| {
        problems.push(Problem::new("crates", "Cargo.toml", None, error));
        Vec::new()
    });
    for (path, text) in manifests {
        let Some(name) = path.strip_prefix("crates/").and_then(|rest| rest.strip_suffix("/Cargo.toml")) else {
            continue;
        };
        if !takes_workspace_lints(text) {
            let message = format!("{name} must take the workspace's lints: add `[lints]` with `workspace = true`");
            problems.push(Problem::new("crates", path, None, message));
        }
        let Some(rule) = rules.iter().find(|rule| rule.name == name) else {
            let message = format!("crate \"{name}\" is not declared: add it to CRATES");
            problems.push(Problem::new("crates", path, None, message));
            continue;
        };
        let Some((_, shipped)) = read.iter().find(|(folder, _)| folder == name) else {
            let message = format!("{name} is no member of the workspace, so cargo reads none of its dependencies");
            problems.push(Problem::new("crates", path, None, message));
            continue;
        };
        for dependency in shipped {
            let (list, kind) = if workspace.contains(&dependency.as_str()) {
                (rule.workspace, "crate")
            } else {
                (rule.outside, "outside crate")
            };
            if !allows(list, dependency) {
                let message = format!("{name} may not depend on the {kind} \"{dependency}\"");
                problems.push(Problem::new("crates", path, None, message));
            }
        }
    }
    problems
}

#[cfg(test)]
#[path = "crates_tests.rs"]
mod tests;
