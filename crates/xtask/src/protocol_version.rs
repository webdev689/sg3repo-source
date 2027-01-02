//! The protocol's version: the first four bytes, big-endian, of a SHA-256 over the compiled schemas, the mission's
//! agreement fingerprint and a digest of what the mission is built from, as the room and the page step its runs alike,
//! and read alike what a Company's room and pages tell each other, which the schemas hold as bytes and JSON.
//! Any change to the compiled schemas moves it, a field renamed too, and so does one to the fingerprint or to anything
//! the mission is built from, a comment there too: the agreement's one scripted flight does not reach all the mission
//! does. A comment in a schema or a schema laid out afresh leaves it as it was, so no page reloads for nothing. The
//! limits on what a message may hold are in none of them, so a change to them leaves it as it was too.

use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};

/// What the mission is built from, from the repository's root: the Rust in each folder, but its tests' own files, and
/// each other file whole, the ones its Rust includes, its pinned agreement, the shapes of a Company's JSON and the
/// marks of the ground that the room and the page each make (`pinnedGround.test.ts`). The protocol crate's build takes
/// them the same way, to refuse a version made before they last changed.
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

/// The version of the schemas as flatc compiled them (`flatc::compiled`), in order, and of the fingerprints of what
/// the room and the page must step alike, in order.
pub fn version(compiled: &[Vec<u8>], fingerprints: &[u64]) -> Result<u32, String> {
    let mut hashed = compiled.concat();
    hashed.extend(fingerprints.iter().flat_map(|fingerprint| fingerprint.to_le_bytes()));
    let digest = sha256(&hashed)?;
    digest.get(..8).and_then(|first| u32::from_str_radix(first, 16).ok()).ok_or_else(|| format!("no digest: {digest}"))
}

/// FNV-1a over each file the mission is built from, in order of its path from `root`: the path, a zero byte, the file's
/// length as eight little-endian bytes, then the file.
pub fn mission_digest(root: &Path) -> Result<u64, String> {
    let mut files = Vec::new();
    for source in MISSION {
        gather(root, source, &mut files)?;
    }
    files.sort();
    let mut digest = 0xcbf2_9ce4_8422_2325;
    for file in &files {
        let bytes = std::fs::read(root.join(file)).map_err(|error| format!("{file}: {error}"))?;
        let header = file.bytes().chain([0]).chain((bytes.len() as u64).to_le_bytes());
        digest =
            header.chain(bytes).fold(digest, |digest, byte| (digest ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3));
    }
    Ok(digest)
}

/// `source` itself when it is a file, else every Rust file in it at any depth that is not a test's own (`tests.rs`,
/// `*_tests.rs`).
fn gather(root: &Path, source: &str, files: &mut Vec<String>) -> Result<(), String> {
    let folder = root.join(source);
    if !folder.is_dir() {
        files.push(source.to_owned());
        return Ok(());
    }
    for entry in std::fs::read_dir(&folder).map_err(|error| format!("{source}: {error}"))? {
        let name = entry.map_err(|error| format!("{source}: {error}"))?.file_name().to_string_lossy().into_owned();
        let inner = format!("{source}/{name}");
        if root.join(&inner).is_dir() {
            gather(root, &inner, files)?;
        } else if name.ends_with(".rs") && name != "tests.rs" && !name.ends_with("_tests.rs") {
            files.push(inner);
        }
    }
    Ok(())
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
    fn a_change_to_what_the_mission_does_moves_the_version() {
        let schemas = [b"one".to_vec()];
        assert_ne!(version(&schemas, &[8]).unwrap(), version(&schemas, &[7]).unwrap());
    }

    #[test]
    fn a_change_to_what_the_mission_is_built_from_moves_the_version_but_one_to_a_tests_own_file_does_not() {
        let root = std::env::temp_dir().join(format!("xtask-mission-{}", std::process::id()));
        let files = [
            ("crates/mission/src/foes/navigation.rs", "const WIDTH: usize = 61;\n"),
            ("crates/mission/src/profile_tests.rs", "fn a_test() {}\n"),
            ("crates/company/src/turn.rs", "const FIRE: u8 = 1;\n"),
            ("crates/company/src/turn_tests.rs", "fn a_test() {}\n"),
            ("shared/crew/meleeStats.ts", "export const meleeStats = {};\n"),
            ("shared/rooms/rally.ts", "export const PADS = 4;\n"),
            ("client/src/mission/operations/ground-marks.tsv", "at\n"),
            ("crates/roots/src/lib.rs", "pub fn sqrt() {}\n"),
            ("crates/rules/src/lib.rs", "pub const TICK_HZ: u32 = 60;\n"),
            ("crates/mission/agreed.txt", "mission.agreement 0\n"),
            ("tools/stargrim/bulwark-poses.tsv", "pose\n"),
            ("tools/stargrim/dorset-impact.tsv", "joint\n"),
        ];
        for (file, text) in files {
            std::fs::create_dir_all(root.join(file).parent().unwrap()).unwrap();
            std::fs::write(root.join(file), text).unwrap();
        }
        let version_now = || version(&[b"one".to_vec()], &[7, mission_digest(&root).unwrap()]).unwrap();
        let before = version_now();
        for tests in ["crates/mission/src/profile_tests.rs", "crates/company/src/turn_tests.rs"] {
            std::fs::write(root.join(tests), "fn another_test() {}\n").unwrap();
            assert_eq!(version_now(), before, "{tests}");
        }
        for built_from in [
            "crates/mission/src/foes/navigation.rs",
            "crates/company/src/turn.rs",
            "shared/crew/meleeStats.ts",
            "shared/rooms/rally.ts",
            "client/src/mission/operations/ground-marks.tsv",
            "tools/stargrim/dorset-impact.tsv",
        ] {
            let before = version_now();
            std::fs::write(root.join(built_from), "changed\n").unwrap();
            assert_ne!(version_now(), before, "{built_from}");
        }
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn every_file_the_mission_includes_is_in_what_it_is_built_from() {
        let root = repo_root();
        let listed: Vec<_> = MISSION.iter().map(|source| root.join(source).canonicalize().unwrap()).collect();
        let mut files = Vec::new();
        for source in MISSION {
            gather(&root, source, &mut files).unwrap();
        }
        for file in files.iter().filter(|file| file.ends_with(".rs")) {
            let text = std::fs::read_to_string(root.join(file)).unwrap();
            for included in ["include_bytes!(\"", "include_str!(\""].iter().flat_map(|call| text.split(call).skip(1)) {
                let name = included.split('"').next().unwrap();
                let path = root.join(file).parent().unwrap().join(name).canonicalize().unwrap();
                assert!(listed.contains(&path), "{file} includes {name}, which the version is not made with");
            }
        }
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
