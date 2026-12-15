//! The protocol's code is made by `cargo xtask schema` and is not kept in git: without it, or when it was made from
//! schemas, a walker's, combat's or the flight's fingerprint or a course other than these, say how to make it, rather
//! than fail later on a missing file or build on old code.

use std::path::{Component, Path};

/// The schemas, each with the code flatc makes of it.
const SCHEMAS: [(&str, &str); 2] =
    [("to_room.fbs", "to_room_generated.rs"), ("from_room.fbs", "from_room_generated.rs")];
/// The walker's pinned fingerprint, the course the room steps it on, and combat's and the flight's pinned fingerprints,
/// part of the protocol's version, from this crate's folder.
const PINNED: [&str; 4] =
    ["../walker/agreed.txt", "../walker/src/course.rs", "../combat/agreed.txt", "../flight/agreed.txt"];

fn main() {
    let here = Path::new(env!("CARGO_MANIFEST_DIR"));
    let made = here.join("../../generated/messages/rust");
    let remake = "run `cargo xtask schema` from the repository's root";
    for file in SCHEMAS.map(|(_, code)| code).into_iter().chain(["version.rs"]) {
        let path = made.join(file);
        println!("cargo::rerun-if-changed={}", path.display());
        assert!(path.is_file(), "generated/messages/rust/{file} is missing: {remake}");
    }
    // `cargo xtask schema` keeps beside the code a copy of each schema it made the code from, and of each fingerprint
    // and the course it made the version from: a change pinned since, or a course changed since, leaves the version
    // old.
    for source in SCHEMAS.map(|(schema, _)| schema).into_iter().chain(PINNED) {
        let name = kept_as(source);
        let (now, used) = (here.join(source), made.join(&name));
        println!("cargo::rerun-if-changed={}", now.display());
        println!("cargo::rerun-if-changed={}", used.display());
        let same = std::fs::read(&now).ok().is_some_and(|text| std::fs::read(&used).is_ok_and(|was| was == text));
        assert!(same, "generated/messages was made from another {name} than the one in crates/: {remake}");
    }
}

/// The name the copy of `source` is kept under beside the code: its crate's name before its file's, as two crates pin
/// an `agreed.txt`, or its file's alone for a schema, which sits in this crate's folder. `cargo xtask schema` names it
/// the same way.
fn kept_as(source: &str) -> String {
    let path = Path::new(source);
    let file = path.file_name().and_then(|name| name.to_str()).unwrap_or(source);
    match path.components().nth(1) {
        Some(Component::Normal(owner)) => format!("{}.{file}", owner.to_string_lossy()),
        _ => file.to_owned(),
    }
}
