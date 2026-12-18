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

/// Made-up `cargo metadata` of a workspace at `/w`: each crate under `crates/` with its run-time dependencies, each a
/// package's name, or `crates/<folder>` for one of the workspace's, named by its path; and a development dependency,
/// which never ships.
fn read(crates: &[(&str, &[&str])]) -> String {
    let package = |(folder, shipped): &(&str, &[&str])| {
        let mut listed: Vec<String> = shipped
            .iter()
            .map(|dependency| match dependency.strip_prefix("crates/") {
                Some(inside) => format!(r#"{{"name":"{inside}","kind":null,"path":"/w/crates/{inside}"}}"#),
                None => format!(r#"{{"name":"{dependency}","kind":null}}"#),
            })
            .collect();
        listed.push(r#"{"name":"proptest","kind":"dev"}"#.to_owned());
        format!(r#"{{"manifest_path":"/w/crates/{folder}/Cargo.toml","dependencies":[{}]}}"#, listed.join(","))
    };
    let packages: Vec<String> = crates.iter().map(package).collect();
    format!(r#"{{"workspace_root":"/w","packages":[{}]}}"#, packages.join(","))
}

/// Each crate's manifest, taking the workspace's lints.
fn linted(crates: &[(&str, &[&str])]) -> Vec<(String, String)> {
    crates.iter().map(|(folder, _)| (format!("crates/{folder}/Cargo.toml"), LINTS.to_owned())).collect()
}

/// The check over the made-up rules.
fn check(crates: &[(&str, &[&str])]) -> Vec<Problem> {
    check_against(RULES, &linted(crates), &read(crates))
}

fn messages(found: &[Problem]) -> Vec<&str> {
    found.iter().map(|problem| problem.message.as_str()).collect()
}

fn check_unsafe(sources: &[(String, String)]) -> Vec<Problem> {
    unsafe_against(RULES, sources)
}

fn manifests(list: &[(&str, &str)]) -> Vec<(String, String)> {
    list.iter().map(|(path, text)| ((*path).to_owned(), (*text).to_owned())).collect()
}

#[test]
fn every_spelling_of_a_dependency_is_read_as_cargo_reads_it() {
    static MADE: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
    let made = MADE.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let root = std::env::temp_dir().join(format!("xtask-crates-{}-{made}", std::process::id()));
    let package = |name: &str| format!("[package]\nname = \"{name}\"\nversion = \"0.0.0\"\nedition = \"2024\"\n");
    let crates = [
        ("door", package("door")),
        ("world", format!("dependencies = {{ door = {{ path = \"../door\" }} }}\n{}", package("world"))),
        (
            "sea",
            format!(
                "{}[\"dependencies\"]\ndoor = {{ path = \"../door\" }}\njson = {{ version = \"1\", package = \"tokio\" }}\n\
                 inherited.workspace = true\ndotted.version = \"1\"\n[dependencies.table]\nversion = \"1\"\n\
                 [target.'cfg(unix)'.dependencies]\nweb-sys = \"0.3\"\n\
                 [target.\"x86_64-pc-windows-gnu\".dependencies.mio]\nversion = \"1\"\n\
                 [dev-dependencies]\nproptest = \"1\"\n[build-dependencies]\ncc = \"1\"\n",
                package("sea")
            ),
        ),
    ];
    for (name, manifest) in &crates {
        std::fs::create_dir_all(root.join("crates").join(name).join("src")).unwrap();
        std::fs::write(root.join("crates").join(name).join("src/lib.rs"), "").unwrap();
        std::fs::write(root.join("crates").join(name).join("Cargo.toml"), manifest).unwrap();
    }
    let workspace = "[workspace]\nresolver = \"3\"\nmembers = [\"crates/*\"]\n\
                     [workspace.dependencies]\ninherited = { version = \"1\", package = \"serde\" }\n";
    std::fs::write(root.join("Cargo.toml"), workspace).unwrap();
    let metadata = metadata(&root);
    std::fs::remove_dir_all(&root).unwrap();
    let mut read = dependencies(&metadata.unwrap()).unwrap();
    read.iter_mut().for_each(|(_, shipped)| shipped.sort());
    read.sort();
    let sea = ["door", "dotted", "mio", "serde", "table", "tokio", "web-sys"].map(str::to_owned).to_vec();
    assert_eq!(
        read,
        [("door".to_owned(), vec![]), ("sea".to_owned(), sea), ("world".to_owned(), vec!["door".to_owned()])]
    );
}

#[test]
fn a_workspace_crate_is_known_by_its_folder_whatever_its_package_is_called() {
    let renamed = r#"{"workspace_root":"/w","packages":[{"manifest_path":"/w/crates/world/Cargo.toml",
        "dependencies":[{"name":"serde","kind":null,"path":"/w/crates/xtask"}]}]}"#;
    let manifests = linted(&[("world", &[]), ("xtask", &[])]);
    let found = check_against(RULES, &manifests, renamed);
    assert_eq!(
        messages(&found),
        [
            "world may not depend on the crate \"xtask\"",
            "xtask is no member of the workspace, so cargo reads none of its dependencies"
        ]
    );
}

#[test]
fn a_crate_cargo_does_not_read_or_metadata_it_cannot_is_a_problem() {
    let found = check_against(RULES, &linted(&[("world", &[])]), &read(&[]));
    assert_eq!(messages(&found), ["world is no member of the workspace, so cargo reads none of its dependencies"]);
    let found = check_against(RULES, &[], "not metadata");
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].file, "Cargo.toml");
}

#[test]
fn a_crate_must_take_the_workspace_lints() {
    let metadata = read(&[("world", &[])]);
    let found = check_against(RULES, &manifests(&[("crates/world/Cargo.toml", "[dependencies]\n")]), &metadata);
    assert_eq!(found.len(), 1);
    assert!(found[0].message.contains("workspace's lints"));
    for text in ["[lints]\nworkspace = false\n", "[lints.rust]\nworkspace = true\n"] {
        assert_eq!(check_against(RULES, &manifests(&[("crates/world/Cargo.toml", text)]), &metadata).len(), 1);
    }
    assert!(check_against(RULES, &manifests(&[("crates/world/Cargo.toml", LINTS)]), &metadata).is_empty());
}

#[test]
fn allowed_dependencies_pass() {
    let found = check(&[("world", &["serde"]), ("xtask", &["crates/world", "tokio"])]);
    assert!(found.is_empty(), "{found:?}");
}

#[test]
fn the_rules_crate_may_not_reach_a_platform_or_another_crate() {
    let found = check(&[("world", &["tokio", "crates/xtask"]), ("xtask", &[])]);
    assert_eq!(
        messages(&found),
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
fn the_rules_the_walker_combat_and_the_mission_are_kept_off_the_standard_library() {
    let kept = "#![cfg_attr(not(test), no_std)]\n";
    let names = ["rules", "walker", "combat", "mission"];
    let sources = |bare: &str| {
        names.map(|name| (format!("crates/{name}/src/lib.rs"), if name == bare { "pub fn step() {}\n" } else { kept }))
    };
    let sources = |bare: &str| sources(bare).map(|(path, text)| (path, text.to_owned()));
    assert!(check_no_std(&sources("")).is_empty());
    for name in names {
        let found = check_no_std(&sources(name));
        assert_eq!(found.len(), 1, "{name}");
        assert_eq!(found[0].file, format!("crates/{name}/src/lib.rs"));
    }
}

#[test]
fn every_crate_of_the_workspace_is_declared() {
    assert!(super::check(&linted(&[("xtask", &[])]), &read(&[("xtask", &[])])).is_empty());
}

#[test]
fn the_walker_reaches_only_software_maths_the_rules_nothing_and_the_room_only_the_mission_and_the_rules() {
    let crates: [(&str, &[&str]); 5] = [
        ("walker", &["libm", "rand"]),
        ("rules", &["libm"]),
        ("mission", &["libm", "crates/rules"]),
        ("room", &["crates/rules", "crates/mission", "crates/protocol"]),
        ("protocol", &[]),
    ];
    let found = super::check(&linted(&crates), &read(&crates));
    assert_eq!(
        messages(&found),
        [
            "walker may not depend on the outside crate \"rand\"",
            "rules may not depend on the outside crate \"libm\"",
            "room may not depend on the crate \"protocol\""
        ]
    );
}

#[test]
fn the_tools_may_reach_the_rules_but_not_the_protocol() {
    let crates: [(&str, &[&str]); 3] =
        [("xtask", &["crates/rules", "crates/protocol"]), ("rules", &[]), ("protocol", &[])];
    let found = super::check(&linted(&crates), &read(&crates));
    assert_eq!(messages(&found), ["xtask may not depend on the crate \"protocol\""]);
}

#[test]
fn an_undeclared_crate_is_a_problem() {
    let found = check(&[("sea", &[])]);
    assert_eq!(found.len(), 1);
    assert!(found[0].message.contains("not declared"));
}

#[test]
fn a_cargo_config_that_sets_compiler_flags_or_caps_lints_is_refused() {
    for (path, text) in [
        (".cargo/config.toml", "[alias]\nxtask = \"run\"\n\n[build]\nrustflags = [\"-A\", \"unsafe_code\"]\n"),
        ("crates/xtask/.cargo/config", "[target.'cfg(unix)']\nRustFlags = \"-Aunsafe_code\"\n"),
        (".cargo/config.toml", "[alias]\nlint = \"clippy --config build.rustflags=['-Aunsafe_code']\"\n"),
        (".cargo/config.toml", "[alias]\nquiet = \"rustc -- --cap-lints allow\"\n"),
    ] {
        let found = check_config(&manifests(&[(path, text)]));
        assert_eq!(found.len(), 1, "{path}: {text}");
        assert_eq!(found[0].line, Some(text.lines().count()), "{text}");
    }
}

#[test]
fn a_cargo_config_without_flags_and_other_files_pass() {
    let alias = "[alias]\nxtask = \"run --quiet --locked --package xtask --\"\n";
    assert!(check_config(&manifests(&[(".cargo/config.toml", alias)])).is_empty());
    let elsewhere = "rustflags = [\"-A\", \"unsafe_code\"]\n";
    assert!(check_config(&manifests(&[("tools/config.toml", elsewhere), ("cargo/config", elsewhere)])).is_empty());
}
