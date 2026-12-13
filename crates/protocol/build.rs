//! The protocol's code is made by `cargo xtask schema` and is not kept in git: without it, say how to make it, rather
//! than fail later on a missing file.

fn main() {
    let made = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../generated/messages/rust");
    for file in ["to_room_generated.rs", "from_room_generated.rs", "version.rs"] {
        let path = made.join(file);
        println!("cargo::rerun-if-changed={}", path.display());
        assert!(
            path.is_file(),
            "generated/messages/rust/{file} is missing: run `cargo xtask schema` from the repository's root"
        );
    }
}
