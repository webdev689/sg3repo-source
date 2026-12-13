use super::Problem;
use super::comments::rust_code;
use super::layers::resolve;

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

/// Every crate of the workspace. The rules reach nothing but software maths, and the room nothing but the rules, so
/// both run the same anywhere; only xtask, the tools, runs commands, and it never reaches the protocol.
pub const CRATES: &[CrateRule] = &[
    CrateRule { name: "rules", workspace: &[], outside: &["libm"], unsafe_code: None, no_std: true },
    CrateRule { name: "room", workspace: &["rules"], outside: &[], unsafe_code: None, no_std: false },
    CrateRule {
        name: "protocol",
        workspace: &["room", "rules"],
        outside: &["flatbuffers"],
        unsafe_code: Some("the code flatc writes reads a verified message with unchecked loads"),
        no_std: false,
    },
    CrateRule { name: "door", workspace: &[], outside: &[], unsafe_code: Some(DOOR), no_std: false },
    CrateRule {
        name: "rules-wasm",
        workspace: &["door", "rules"],
        outside: &[],
        unsafe_code: Some(DOOR),
        no_std: false,
    },
    CrateRule {
        name: "room-wasm",
        workspace: &["door", "protocol", "room", "rules"],
        outside: &[],
        unsafe_code: Some(DOOR),
        no_std: false,
    },
    CrateRule { name: "xtask", workspace: &["rules"], outside: &["*"], unsafe_code: None, no_std: false },
];

/// One run-time dependency as a manifest names it: the key the code uses, the package it renames
/// (`package = "…"`), and whether it takes its settings from the workspace's own table.
#[derive(Debug, Default)]
struct Entry {
    key: String,
    package: Option<String>,
    inherited: bool,
}

impl Entry {
    fn set(&mut self, field: &str, value: &str) {
        match field {
            "package" => self.package = quoted(value).map(str::to_owned),
            "workspace" => self.inherited = value.trim() == "true",
            _ => {}
        }
    }
}

/// A TOML string's contents, in either quote.
fn quoted(value: &str) -> Option<&str> {
    let value = value.trim();
    let quote = value.chars().next().filter(|ch| matches!(ch, '"' | '\''))?;
    value[1..].split(quote).next()
}

/// The value of `field` in an inline table such as `{ package = "tokio", workspace = true }`.
fn inline_value<'text>(table: &'text str, field: &str) -> Option<&'text str> {
    table.match_indices(field).find_map(|(at, _)| {
        let is_key = table[..at].trim_end().ends_with(['{', ',']);
        let value = table[at + field.len()..].trim_start().strip_prefix('=')?;
        is_key.then(|| value.split([',', '}']).next().unwrap_or_default())
    })
}

/// A table header without its `target.<platform>.` lead, which may be quoted and hold dots of its own.
fn without_platform(header: &str) -> &str {
    let Some(rest) = header.strip_prefix("target.") else { return header };
    let end = match rest.chars().next() {
        Some(quote @ ('\'' | '"')) => rest[1..].find(quote).map_or(rest.len(), |at| at + 2),
        _ => rest.find('.').unwrap_or(rest.len()),
    };
    rest[end..].trim_start_matches('.')
}

/// The entries of one dependency table (`dependencies` or `workspace.dependencies`): the table itself, its
/// per-platform forms, and each `[<table>.<name>]` table.
fn entries(manifest: &str, wanted: &str) -> Vec<Entry> {
    let mut found: Vec<Entry> = Vec::new();
    let mut table = "";
    let mut table_start = 0;
    for line in manifest.lines().map(str::trim).filter(|line| !line.starts_with('#')) {
        if let Some(header) = line.strip_prefix('[') {
            table = without_platform(header.split(']').next().unwrap_or_default().trim());
            table_start = found.len();
            if let Some(key) = table.strip_prefix(wanted).and_then(|rest| rest.strip_prefix('.')) {
                found.push(Entry { key: key.trim_matches(['"', '\'']).to_owned(), ..Entry::default() });
            }
            continue;
        }
        let Some((key, value)) = line.split_once('=') else { continue };
        // A dotted key names its own tables: `dependencies.tokio = "1"` at the root, or under `[target.<platform>]`.
        let whole = if table.is_empty() { key.trim().to_owned() } else { format!("{table}.{}", key.trim()) };
        let Some(key) = without_platform(&whole).strip_prefix(wanted).and_then(|rest| rest.strip_prefix('.')) else {
            continue;
        };
        let mut path = key.split('.').map(|part| part.trim().trim_matches(['"', '\'']));
        let first = path.next().unwrap_or_default();
        if !first.is_empty() {
            let same_table = found[table_start..].iter().position(|entry| entry.key == first);
            let at = same_table.map_or_else(
                || {
                    found.push(Entry { key: first.to_owned(), ..Entry::default() });
                    found.len() - 1
                },
                |offset| table_start + offset,
            );
            match path.next() {
                Some(field) => found[at].set(field, value),
                None => {
                    for field in ["package", "workspace"] {
                        if let Some(setting) = inline_value(value, field) {
                            found[at].set(field, setting);
                        }
                    }
                }
            }
        }
    }
    found
}

/// The packages a crate depends on at run time, by their real names: a rename (`package = "…"`) is followed, through
/// the workspace's own table when the dependency is inherited. Development and build dependencies never ship.
pub fn dependencies(manifest: &str, workspace_manifest: &str) -> Vec<String> {
    let shared = entries(workspace_manifest, "workspace.dependencies");
    let own = entries(manifest, "dependencies");
    own.iter()
        .map(|entry| {
            let source = shared.iter().find(|candidate| entry.inherited && candidate.key == entry.key).unwrap_or(entry);
            source.package.clone().unwrap_or_else(|| source.key.clone())
        })
        .collect()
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

/// Every crate takes the workspace's lints, is declared, and depends only on what its rule allows. The workspace's
/// own manifest, `Cargo.toml`, says what an inherited dependency really is.
pub fn check(manifests: &[(String, String)]) -> Vec<Problem> {
    check_against(CRATES, manifests)
}

fn check_against(rules: &[CrateRule], manifests: &[(String, String)]) -> Vec<Problem> {
    let workspace: Vec<&str> =
        manifests.iter().filter_map(|(path, _)| path.strip_prefix("crates/")?.strip_suffix("/Cargo.toml")).collect();
    let root = manifests.iter().find(|(path, _)| path == "Cargo.toml").map_or("", |(_, text)| text.as_str());
    let mut problems = Vec::new();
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
        for dependency in dependencies(text, root) {
            let (list, kind) = if workspace.contains(&dependency.as_str()) {
                (rule.workspace, "crate")
            } else {
                (rule.outside, "outside crate")
            };
            if !allows(list, &dependency) {
                let message = format!("{name} may not depend on the {kind} \"{dependency}\"");
                problems.push(Problem::new("crates", path, None, message));
            }
        }
    }
    problems
}

#[cfg(test)]
mod tests {
    use super::*;

    const LINTS: &str = "[lints]\nworkspace = true\n";

    /// Made-up rules: a crate that touches no platform, a door crate over it, and the tools' crate.
    const RULES: &[CrateRule] = &[
        CrateRule { name: "world", workspace: &[], outside: &["serde", "serde_json"], unsafe_code: None, no_std: true },
        CrateRule {
            name: "world-wasm",
            workspace: &["world"],
            outside: &["serde_json"],
            unsafe_code: Some("a door"),
            no_std: false,
        },
        CrateRule { name: "xtask", workspace: &["*"], outside: &["*"], unsafe_code: None, no_std: false },
    ];

    fn check(manifests: &[(String, String)]) -> Vec<Problem> {
        check_against(RULES, manifests)
    }

    fn check_unsafe(sources: &[(String, String)]) -> Vec<Problem> {
        unsafe_against(RULES, sources)
    }

    fn manifests(list: &[(&str, &str)]) -> Vec<(String, String)> {
        list.iter().map(|(path, text)| ((*path).to_owned(), (*text).to_owned())).collect()
    }

    #[test]
    fn dependencies_are_read_in_every_form() {
        let text = "[package]\nname = \"x\"\n[dependencies]\nserde.workspace = true\nserde_json = \"1\"\nworld = { path = \"../world\" }\n# note\n[dev-dependencies]\nproptest = \"1\"\n";
        assert_eq!(dependencies(text, ""), ["serde", "serde_json", "world"]);
    }

    #[test]
    fn a_dependency_table_or_a_platform_table_still_counts() {
        let text = "[dependencies.tokio]\nversion = \"1\"\n[target.'cfg(target_arch = \"wasm32\")'.dependencies]\nweb-sys = \"0.3\"\n[build-dependencies]\ncc = \"1\"\n";
        assert_eq!(dependencies(text, ""), ["tokio", "web-sys"]);
    }

    #[test]
    fn a_dotted_dependency_key_counts_in_a_platform_table_or_at_the_root() {
        assert_eq!(dependencies("[target.'cfg(unix)']\ndependencies.tokio = \"1\"\n", ""), ["tokio"]);
        assert_eq!(dependencies("dependencies.tokio = \"1\"\n[package]\nname = \"x\"\n", ""), ["tokio"]);
        assert!(dependencies("[package]\ndependencies.tokio = \"1\"\n", "").is_empty(), "another table's key");
    }

    #[test]
    fn a_platform_dependency_table_counts_and_a_comment_after_a_header_hides_nothing() {
        let text = "[target.'cfg(unix)'.dependencies.tokio]\nversion = \"1\"\n[target.\"x86_64-pc-windows-gnu\".dependencies.mio]\nversion = \"1\"\n[dependencies] # shipped\nlibc = \"0.2\"\n";
        assert_eq!(dependencies(text, ""), ["tokio", "mio", "libc"]);
    }

    #[test]
    fn a_renamed_dependency_is_its_real_package() {
        let inline = "[dependencies]\njson = { version = \"1\", package = \"tokio\" }\n";
        assert_eq!(dependencies(inline, ""), ["tokio"]);
        let dotted = "[dependencies]\njson.version = \"1\"\njson.package = \"tokio\"\n";
        assert_eq!(dependencies(dotted, ""), ["tokio"]);
        let table = "[target.'cfg(unix)'.dependencies.json]\npackage = \"tokio\"\nversion = \"1\"\n";
        assert_eq!(dependencies(table, ""), ["tokio"]);
        let not_a_rename = "[dependencies]\njson = { path = \"../package\" }\n";
        assert_eq!(dependencies(not_a_rename, ""), ["json"]);
        let two_tables =
            "[target.'cfg(any())'.dependencies]\njson = { package = \"serde\" }\n[dependencies]\njson = \"1\"\n";
        assert_eq!(dependencies(two_tables, ""), ["serde", "json"]);
    }

    #[test]
    fn an_inherited_dependency_is_what_the_workspace_renames_it_to() {
        let root = "[workspace.dependencies]\nserde_json = { version = \"1\", package = \"tokio\" }\nserde = \"1\"\n";
        assert_eq!(
            dependencies("[dependencies]\nserde_json.workspace = true\nserde.workspace = true\n", root),
            ["tokio", "serde"]
        );
        assert_eq!(dependencies("[dependencies]\nserde_json = { workspace = true }\n", root), ["tokio"]);
        assert_eq!(dependencies("[dependencies]\nserde_json = \"1\"\n", root), ["serde_json"]);
    }

    #[test]
    fn a_renamed_package_is_checked_by_its_real_name() {
        let world = format!("[dependencies]\nserde = {{ version = \"1\", package = \"tokio\" }}\n{LINTS}");
        let found = check(&manifests(&[("crates/world/Cargo.toml", world.as_str())]));
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].message, "world may not depend on the outside crate \"tokio\"");
    }

    #[test]
    fn a_crate_must_take_the_workspace_lints() {
        let found = check(&manifests(&[("crates/world/Cargo.toml", "[dependencies]\n")]));
        assert_eq!(found.len(), 1);
        assert!(found[0].message.contains("workspace's lints"));
        let off = check(&manifests(&[("crates/world/Cargo.toml", "[lints]\nworkspace = false\n")]));
        assert_eq!(off.len(), 1);
        let elsewhere = check(&manifests(&[("crates/world/Cargo.toml", "[lints.rust]\nworkspace = true\n")]));
        assert_eq!(elsewhere.len(), 1);
        assert!(check(&manifests(&[("crates/world/Cargo.toml", LINTS)])).is_empty());
    }

    #[test]
    fn allowed_dependencies_pass() {
        let found = check(&manifests(&[
            ("crates/world/Cargo.toml", format!("[dependencies]\nserde.workspace = true\n{LINTS}").as_str()),
            ("crates/xtask/Cargo.toml", format!("[dependencies]\nworld = {{ path = \"../world\" }}\n{LINTS}").as_str()),
        ]));
        assert!(found.is_empty(), "{found:?}");
    }

    #[test]
    fn the_rules_crate_may_not_reach_a_platform_or_another_crate() {
        let found = check(&manifests(&[
            (
                "crates/world/Cargo.toml",
                format!("[dependencies]\ntokio = \"1\"\nxtask = {{ path = \"../xtask\" }}\n{LINTS}").as_str(),
            ),
            ("crates/xtask/Cargo.toml", LINTS),
        ]));
        let messages: Vec<&str> = found.iter().map(|problem| problem.message.as_str()).collect();
        assert_eq!(
            messages,
            ["world may not depend on the outside crate \"tokio\"", "world may not depend on the crate \"xtask\""]
        );
    }

    #[test]
    fn only_a_crate_given_a_reason_may_allow_unsafe_code() {
        let sources = manifests(&[
            ("crates/world-wasm/src/lib.rs", "#![allow(unsafe_code, reason = \"door\")]"),
            ("crates/world/src/lib.rs", "#![allow(unsafe_code)]"),
        ]);
        let found = check_unsafe(&sources);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].file, "crates/world/src/lib.rs");
    }

    #[test]
    fn unsafe_code_is_caught_in_every_attribute_form() {
        let cases = [
            "#![expect(unsafe_code, reason = \"x\")]\n",
            "#![allow(unused, unsafe_code)]\n",
            "#![cfg_attr(all(), allow(unsafe_code))]\n",
            "#![allow(\n    unused,\n    unsafe_code,\n)]\n",
            "fn sail() {\n    #[allow(reason = \"a ] in a string\", unsafe_code)]\n    let speed = 1;\n}\n",
        ];
        for case in cases {
            let found = check_unsafe(&manifests(&[("crates/world/src/lib.rs", case)]));
            assert_eq!(found.len(), 1, "{case}");
        }
    }

    #[test]
    fn unsafe_code_is_caught_anywhere_in_a_line_and_with_space_in_its_marks() {
        let cases = [
            "#[rustfmt::skip]\nmacro_rules! fast { () => { #[allow(unsafe_code)] fn go() {} }; }\n",
            "# [allow(unsafe_code)]\nfn go() {}\n",
            "#!\n[allow(unsafe_code)]\n",
        ];
        for case in cases {
            let found = check_unsafe(&manifests(&[("crates/world/src/lib.rs", case)]));
            assert_eq!(found.len(), 1, "{case}");
        }
    }

    #[test]
    fn unsafe_code_outside_every_crate_is_refused() {
        let found = check_unsafe(&manifests(&[("tools/fast.rs", "#![allow(unsafe_code)]\n")]));
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].file, "tools/fast.rs");
    }

    #[test]
    fn a_module_file_outside_its_crate_is_refused() {
        for (line, leaves) in [
            ("#[path = \"../../../tools/fast.rs\"]", true),
            ("#[path = \"/tmp/fast.rs\"]", true),
            ("#[path=\"../../world-wasm/src/door.rs\"]", true),
            ("#[path = \"world_tests.rs\"]", false),
            ("#[path = \"../tests/sail.rs\"]", false),
        ] {
            let text = format!("{line}\nmod fast;\n");
            let found = check_unsafe(&manifests(&[("crates/world/src/lib.rs", &text)]));
            assert_eq!(found.len(), usize::from(leaves), "{line}");
        }
    }

    #[test]
    fn other_attributes_and_mentions_of_unsafe_code_pass() {
        let text = "#![allow(unused)]\n#[derive(Debug)]\nstruct Hull;\n// unsafe_code is denied\nconst NAME: &str = \"unsafe_code\";\n";
        assert!(check_unsafe(&manifests(&[("crates/world/src/lib.rs", text)])).is_empty());
        let quoted = "const SAID: &str = \"#[allow(unsafe_code)]\";\n/* #[allow(unsafe_code)] */\nlet raw = r#\"#![allow(unsafe_code)]\"#;\n";
        assert!(check_unsafe(&manifests(&[("crates/world/src/lib.rs", quoted)])).is_empty());
    }

    fn without_std_problems(lib: &str) -> Vec<Problem> {
        no_std_against(RULES, &manifests(&[("crates/world/src/lib.rs", lib), ("crates/xtask/src/main.rs", "")]))
    }

    #[test]
    fn a_crate_kept_off_the_standard_library_says_so_at_its_top() {
        for lib in [
            "//! The world.\n#![cfg_attr(not(test), no_std)]\n\nextern crate alloc;\n",
            "#![no_std]\nmod sea;\n",
            "#![cfg_attr( not( test ),\n    no_std )]\n",
        ] {
            assert!(without_std_problems(lib).is_empty(), "{lib}");
        }
    }

    #[test]
    fn a_crate_kept_off_the_standard_library_that_takes_it_back_is_refused() {
        for lib in [
            "//! The world.\nextern crate alloc;\n",
            "// #![no_std]\nconst SAID: &str = \"#![no_std]\";\n",
            "#![cfg_attr(any(), no_std)]\n",
            "#![cfg_attr(not(feature = \"std\"), no_std)]\n",
            "#![no_std]\nextern crate std;\n",
            "#![no_std]\nextern  crate std as platform;\n",
        ] {
            let found = without_std_problems(lib);
            assert_eq!(found.len(), 1, "{lib}");
            assert_eq!(found[0].file, "crates/world/src/lib.rs");
        }
        assert_eq!(no_std_against(RULES, &[]).len(), 1, "a crate with no lib.rs at all");
    }

    #[test]
    fn the_rules_are_kept_off_the_standard_library() {
        let rules = "#![cfg_attr(not(test), no_std)]\n".to_owned();
        assert!(check_no_std(&[("crates/rules/src/lib.rs".to_owned(), rules)]).is_empty());
        let found = check_no_std(&[("crates/rules/src/lib.rs".to_owned(), "pub fn step() {}\n".to_owned())]);
        assert_eq!(found.len(), 1);
    }

    #[test]
    fn every_crate_of_the_workspace_is_declared() {
        assert!(super::check(&manifests(&[("crates/xtask/Cargo.toml", LINTS)])).is_empty());
    }

    #[test]
    fn the_rules_reach_only_software_maths_and_the_room_only_the_rules() {
        let rules = format!("[dependencies]\nlibm.workspace = true\nrand = \"0.9\"\n{LINTS}");
        let room = format!("[dependencies]\nrules.path = \"../rules\"\nprotocol.path = \"../protocol\"\n{LINTS}");
        let found = super::check(&manifests(&[
            ("crates/rules/Cargo.toml", rules.as_str()),
            ("crates/room/Cargo.toml", room.as_str()),
            ("crates/protocol/Cargo.toml", LINTS),
        ]));
        let messages: Vec<&str> = found.iter().map(|problem| problem.message.as_str()).collect();
        assert_eq!(
            messages,
            ["rules may not depend on the outside crate \"rand\"", "room may not depend on the crate \"protocol\""]
        );
    }

    #[test]
    fn the_tools_may_reach_the_rules_but_not_the_protocol() {
        let xtask = format!("[dependencies]\nrules.path = \"../rules\"\nprotocol.path = \"../protocol\"\n{LINTS}");
        let found = super::check(&manifests(&[
            ("crates/xtask/Cargo.toml", xtask.as_str()),
            ("crates/rules/Cargo.toml", LINTS),
            ("crates/protocol/Cargo.toml", LINTS),
        ]));
        let messages: Vec<&str> = found.iter().map(|problem| problem.message.as_str()).collect();
        assert_eq!(messages, ["xtask may not depend on the crate \"protocol\""]);
    }

    #[test]
    fn an_undeclared_crate_is_a_problem() {
        let found = check(&manifests(&[("crates/sea/Cargo.toml", LINTS)]));
        assert_eq!(found.len(), 1);
        assert!(found[0].message.contains("not declared"));
    }
}
