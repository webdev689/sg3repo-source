//! The protocol's code is made by `cargo xtask schema` and is not kept in git: without it, or when it was made from
//! schemas other than these, say how to make it, rather than fail later on a missing file or build on old code.

use std::path::Path;

/// The schemas, each with the code flatc makes of it.
const SCHEMAS: [(&str, &str); 2] =
    [("to_room.fbs", "to_room_generated.rs"), ("from_room.fbs", "from_room_generated.rs")];

fn main() {
    let schemas = Path::new(env!("CARGO_MANIFEST_DIR"));
    let made = schemas.join("../../generated/messages/rust");
    let remake = "run `cargo xtask schema` from the repository's root";
    for file in SCHEMAS.map(|(_, code)| code).into_iter().chain(["version.rs"]) {
        let path = made.join(file);
        println!("cargo::rerun-if-changed={}", path.display());
        assert!(path.is_file(), "generated/messages/rust/{file} is missing: {remake}");
    }
    // `cargo xtask schema` keeps beside the code a copy of each schema it made the code from.
    for (schema, _) in SCHEMAS {
        let (now, used) = (schemas.join(schema), made.join(schema));
        println!("cargo::rerun-if-changed={}", now.display());
        println!("cargo::rerun-if-changed={}", used.display());
        let same = std::fs::read(&now).ok().is_some_and(|text| std::fs::read(&used).is_ok_and(|was| was == text));
        assert!(same, "generated/messages was made from another {schema} than crates/protocol's: {remake}");
    }
}
