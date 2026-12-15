//! The protocol's version: the first four bytes, big-endian, of a SHA-256 over the compiled schemas, the walker's,
//! combat's and the flight's agreement fingerprints and the fingerprint of the course the room steps them on. Any
//! change to the compiled schemas moves it, a field renamed too, and so does one to any fingerprint; a comment or a
//! schema laid out afresh leaves it as it was, so no page reloads for nothing. The limits on what a message may hold
//! are in none of them, so a change to them leaves it as it was too.

use std::io::Write;
use std::process::{Command, Stdio};

/// The version of the schemas as flatc compiled them (`flatc::compiled`), in order, and of the fingerprints of what
/// the room and the page must step alike, in order.
pub fn version(compiled: &[Vec<u8>], fingerprints: &[u64]) -> Result<u32, String> {
    let mut hashed = compiled.concat();
    hashed.extend(fingerprints.iter().flat_map(|fingerprint| fingerprint.to_le_bytes()));
    let digest = sha256(&hashed)?;
    digest.get(..8).and_then(|first| u32::from_str_radix(first, 16).ok()).ok_or_else(|| format!("no digest: {digest}"))
}

/// The SHA-256 of `bytes` in hexadecimal.
// shortcut: coreutils' sha256sum, as tools/install-flatc.sh needs anyway; on a Mac, `shasum -a 256` once one builds.
fn sha256(bytes: &[u8]) -> Result<String, String> {
    let mut child = Command::new("sha256sum")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|error| format!("sha256sum: {error}"))?;
    child.stdin.take().ok_or("sha256sum took no input")?.write_all(bytes).map_err(|error| error.to_string())?;
    let output = child.wait_with_output().map_err(|error| error.to_string())?;
    let said = String::from_utf8_lossy(&output.stdout);
    said.split_whitespace().next().filter(|_| output.status.success()).map(str::to_owned).ok_or_else(|| said.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::files::repo_root;
    use crate::flatc;

    /// A schema compiled by the pinned flatc, which `cargo xtask schema` installs, as the version reads one.
    fn compiled(schema: &str) -> Vec<u8> {
        let root = repo_root();
        let flatc = flatc::path(&root).unwrap();
        assert!(flatc.is_file(), "{} is missing: run `cargo xtask schema` first", flatc.display());
        static COMPILED: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
        let count = COMPILED.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let folder = std::env::temp_dir().join(format!("xtask-version-{}-{count}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("probe.fbs"), schema).unwrap();
        let compiled = flatc::compiled(&flatc, &folder, &["probe.fbs"], &folder).unwrap();
        std::fs::remove_dir_all(&folder).unwrap();
        compiled.concat()
    }

    const SCHEMA: &str = "// The probe.\ntable Probe {\n  x: double;\n  y: double;\n}\nroot_type Probe;\n";

    #[test]
    fn the_sha256_is_coreutils_own() {
        let empty = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
        assert_eq!(sha256(b"").unwrap(), empty);
    }

    #[test]
    fn the_same_schemas_and_fingerprints_give_the_same_version() {
        let schemas = [b"one".to_vec(), b"two".to_vec()];
        assert_eq!(version(&schemas, &[7, 9]).unwrap(), version(&schemas, &[7, 9]).unwrap());
    }

    #[test]
    fn a_change_to_what_the_walker_does_or_to_the_course_moves_the_version() {
        let schemas = [b"one".to_vec()];
        let before = version(&schemas, &[7, 9]).unwrap();
        assert_ne!(version(&schemas, &[8, 9]).unwrap(), before, "the walker");
        assert_ne!(version(&schemas, &[7, 10]).unwrap(), before, "the course");
    }

    #[test]
    fn a_field_added_moves_the_version() {
        let wider = SCHEMA.replace("y: double;", "y: double;\n  z: double;");
        assert_ne!(version(&[compiled(SCHEMA)], &[7]).unwrap(), version(&[compiled(&wider)], &[7]).unwrap());
    }

    #[test]
    fn a_field_renamed_moves_the_version_though_the_bytes_that_cross_stay_the_same() {
        let renamed = SCHEMA.replace("y: double;", "z: double;");
        assert_ne!(version(&[compiled(SCHEMA)], &[7]).unwrap(), version(&[compiled(&renamed)], &[7]).unwrap());
    }

    #[test]
    fn a_comment_or_a_schema_laid_out_afresh_leaves_the_version_as_it_was() {
        let commented = SCHEMA.replace("// The probe.", "// A probe, with a longer comment.\n/// And its doc.");
        let relaid = "table Probe { x: double; y: double; } root_type Probe;";
        let before = version(&[compiled(SCHEMA)], &[7]).unwrap();
        assert_eq!(version(&[compiled(&commented)], &[7]).unwrap(), before);
        assert_eq!(version(&[compiled(relaid)], &[7]).unwrap(), before);
    }
}
