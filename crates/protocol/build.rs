//! The protocol's code is made by `cargo xtask schema` and is not kept in git: without it, or when it was made from
//! schemas or a mission other than these, say how to make it, rather than fail later on a missing file or build on old
//! code.

use std::path::Path;

/// The schemas, each with the code flatc makes of it.
const SCHEMAS: [(&str, &str); 2] =
    [("to_room.fbs", "to_room_generated.rs"), ("from_room.fbs", "from_room_generated.rs")];
/// What the mission is built from, part of the protocol's version, from the repository's root: the Rust in each
/// folder, but its tests' own files, and each other file whole. `cargo xtask schema` takes them the same way.
const MISSION: [&str; 12] = [
    "crates/company/src",
    "crates/mind/src",
    "crates/mission/src",
    "crates/roots/src",
    "crates/rules/src",
    "client/src/mission/operations/ground-marks.tsv",
    "crates/mission/agreed.txt",
    "crates/mission/src/squad/wits/instinct.txt",
    "shared/crew/meleeStats.ts",
    "shared/rooms/rally.ts",
    "tools/stargrim/bulwark-poses.tsv",
    "tools/stargrim/dorset-impact.tsv",
];

fn main() {
    let here = Path::new(env!("CARGO_MANIFEST_DIR"));
    let made = here.join("../../generated/messages/rust");
    let remake = "run `cargo xtask schema` from the repository's root";
    for file in SCHEMAS.map(|(_, code)| code).into_iter().chain(["version.rs", "mission.digest"]) {
        let path = made.join(file);
        println!("cargo::rerun-if-changed={}", path.display());
        assert!(path.is_file(), "generated/messages/rust/{file} is missing: {remake}");
    }
    // `cargo xtask schema` keeps beside the code a copy of each schema it made the code from, and the digest of what
    // the mission was built from when it made the version: a change to either since leaves the version old.
    for schema in SCHEMAS.map(|(schema, _)| schema) {
        let (now, used) = (here.join(schema), made.join(schema));
        println!("cargo::rerun-if-changed={}", now.display());
        println!("cargo::rerun-if-changed={}", used.display());
        let same = std::fs::read(&now).ok().is_some_and(|text| std::fs::read(&used).is_ok_and(|was| was == text));
        assert!(same, "generated/messages was made from another {schema} than the one in crates/: {remake}");
    }
    let root = here.join("../..");
    let mut files = Vec::new();
    for source in MISSION {
        println!("cargo::rerun-if-changed={}", root.join(source).display());
        gather(&root, source, &mut files);
    }
    files.sort();
    let digest = files.iter().fold(0xcbf2_9ce4_8422_2325, |digest, file| {
        let bytes = std::fs::read(root.join(file)).unwrap_or_default();
        let header = file.bytes().chain([0]).chain((bytes.len() as u64).to_le_bytes());
        header.chain(bytes).fold(digest, |digest, byte| (digest ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3))
    });
    let used = std::fs::read_to_string(made.join("mission.digest")).unwrap_or_default();
    assert!(
        used.trim() == digest.to_string(),
        "generated/messages was made from another mission than the one in crates/: {remake}"
    );
}

/// `source` itself when it is a file, else every Rust file in it at any depth that is not a test's own (`tests.rs`,
/// `*_tests.rs`).
fn gather(root: &Path, source: &str, files: &mut Vec<String>) {
    let Ok(entries) = std::fs::read_dir(root.join(source)) else {
        files.push(source.to_owned());
        return;
    };
    for name in entries.flatten().map(|entry| entry.file_name().to_string_lossy().into_owned()) {
        let inner = format!("{source}/{name}");
        if root.join(&inner).is_dir() {
            gather(root, &inner, files);
        } else if name.ends_with(".rs") && name != "tests.rs" && !name.ends_with("_tests.rs") {
            files.push(inner);
        }
    }
}
