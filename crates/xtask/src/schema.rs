//! `cargo xtask schema`: the messages' code, made from the schemas in `crates/protocol` by the pinned flatc, into
//! `generated/messages/{rust,ts}`, with the protocol's version and the rules' tick beside it; and a copy of each schema
//! the Rust was made from, and the digest of what the mission was built from. The folder is made whole under another
//! name and swapped in by rename, so a build never reads it half-made.

use crate::{flatc, protocol_version};
use std::path::Path;
use std::process::Command;

/// The schemas, in the order the protocol's version reads them.
const SCHEMAS: [&str; 2] = ["to_room.fbs", "from_room.fbs"];
const SCHEMA_FOLDER: &str = "crates/protocol";
const MADE: &str = "generated/messages";

/// Makes the messages' code and swaps it in; the protocol's version it wrote.
pub fn run(root: &Path) -> Result<u32, String> {
    let flatc = flatc::installed(root)?;
    pins_agree(root, &flatc::pinned(root)?)?;
    let made = root.join(MADE);
    let fresh = root.join(format!("{MADE}.new-{}", std::process::id()));
    let made_fresh = make(&flatc, root, &fresh);
    if made_fresh.is_err() {
        // Best effort: a leftover folder is ignored by git and replaced by the next run.
        let _ = std::fs::remove_dir_all(&fresh);
    }
    let version = made_fresh?;
    let old = root.join(format!("{MADE}.old-{}", std::process::id()));
    if made.exists() {
        std::fs::rename(&made, &old).map_err(|error| format!("{}: {error}", made.display()))?;
    }
    std::fs::rename(&fresh, &made).map_err(|error| format!("{}: {error}", fresh.display()))?;
    if old.exists() {
        std::fs::remove_dir_all(&old).map_err(|error| format!("{}: {error}", old.display()))?;
    }
    Ok(version)
}

/// Writes the code, the version, the layouts and the scripted runs into `out`.
fn make(flatc: &Path, root: &Path, out: &Path) -> Result<u32, String> {
    let folder = root.join(SCHEMA_FOLDER);
    let (rust, ts, compiled) = (out.join("rust"), out.join("ts"), out.join("compiled"));
    flatc::run(Command::new(flatc).arg("--rust").arg("-o").arg(&rust).args(SCHEMAS).current_dir(&folder))?;
    flatc::run(Command::new(flatc).arg("--ts").arg("-o").arg(&ts).args(SCHEMAS).current_dir(&folder))?;
    as_repo_typescript(&ts)?;
    let built_from = protocol_version::mission_digest(root)?;
    let version = protocol_version::version(
        &flatc::compiled(flatc, &folder, &SCHEMAS, &compiled)?,
        &[mission::agreement::fingerprint(), built_from],
    )?;
    std::fs::remove_dir_all(&compiled).map_err(|error| format!("{}: {error}", compiled.display()))?;
    write(&rust.join("version.rs"), &format!("{version}\n"))?;
    // The protocol crate's build refuses code made from other schemas than the repository's, and a version made before
    // what the mission is built from last changed: these copies and the digest say which.
    for schema in SCHEMAS {
        std::fs::copy(folder.join(schema), rust.join(schema)).map_err(|error| format!("{schema}: {error}"))?;
    }
    write(&rust.join("mission.digest"), &format!("{built_from}\n"))?;
    write(&ts.join("version.ts"), &format!("export const PROTOCOL = {version};\n"))?;
    write(&ts.join("rules.ts"), &rules_ts())?;
    write(&ts.join("flight.ts"), &flight_ts())?;
    Ok(version)
}

/// Use the same rate, reach and action durations in the client and the simulation, and the room's limits on what a page
/// sends.
fn rules_ts() -> String {
    use rules::recovery::{LIFT_TICKS, LOWER_TICKS, REACH, REVIVE_TICKS};
    use rules::{ACTS_MOST, INPUTS_MOST, SLACK_TICKS, TICK_HZ};
    format!(
        "// Made by `cargo xtask schema` from the rules.\n\
         export const TICK_HZ = {TICK_HZ};\n\
         export const INPUTS_MOST = {INPUTS_MOST};\n\
         export const ACTS_MOST = {ACTS_MOST};\n\
         export const SLACK_TICKS = {SLACK_TICKS};\n\
         export const RECOVERY_REACH = {REACH};\n\
         export const LIFT_TICKS = {LIFT_TICKS};\n\
         export const LOWER_TICKS = {LOWER_TICKS};\n\
         export const REVIVE_TICKS = {REVIVE_TICKS};\n"
    )
}

/// Attack warnings project the room's flight path. Sample once at build time so the page
/// neither reimplements the pack's spline nor receives a table in every snapshot.
fn flight_ts() -> String {
    use mission::traversal::{BOOST_CONTACT, GRAVITY, JUMP_SPEED, TAKEOFF, boost_rise};
    let rise: Vec<_> = (0..=BOOST_CONTACT).map(boost_rise).collect();
    format!(
        "// Made by `cargo xtask schema` from mission::traversal.\n\
         export const TAKEOFF = {TAKEOFF};\n\
         export const GRAVITY = {GRAVITY};\n\
         export const JUMP_SPEED = {JUMP_SPEED};\n\
         export const BOOST_RISE = {rise:?};\n"
    )
}

/// flatc's TypeScript, made fit for the toolchain, which runs TypeScript as it is: each relative import names the
/// `.ts` file that is there, each enum is the object TypeScript would make of it (Node strips types, and an enum is
/// more than a type), and each file is left unchecked: flatc's own tests check its code, which leaves imports and a
/// type parameter unused that this repository's strict options refuse.
fn as_repo_typescript(folder: &Path) -> Result<(), String> {
    let entries = std::fs::read_dir(folder).map_err(|error| format!("{}: {error}", folder.display()))?;
    for entry in entries {
        let path = entry.map_err(|error| error.to_string())?.path();
        if path.is_dir() {
            as_repo_typescript(&path)?;
        } else if path.extension().is_some_and(|extension| extension == "ts") {
            let text = std::fs::read_to_string(&path).map_err(|error| format!("{}: {error}", path.display()))?;
            let enums = enums_as_objects(&relative_imports_as_ts(&text))
                .map_err(|error| format!("{error} in {}", path.display()))?;
            write(&path, &format!("// @ts-nocheck\n{enums}"))?;
        }
    }
    Ok(())
}

/// Each `export enum Name { A = 0, ... }` flatc writes, as the object TypeScript makes of an enum (each name to its
/// number and each number back to its name) and a type of its numbers.
fn enums_as_objects(text: &str) -> Result<String, String> {
    let mut out = String::new();
    let mut lines = text.lines();
    while let Some(line) = lines.next() {
        let Some(name) = line.strip_prefix("export enum ").and_then(|rest| rest.strip_suffix(" {")) else {
            out.push_str(line);
            out.push('\n');
            continue;
        };
        let mut members = Vec::new();
        for member in lines.by_ref().map(str::trim).take_while(|member| *member != "}") {
            let (key, value) =
                member.trim_end_matches(',').split_once(" = ").ok_or(format!("enum {name}: {member}"))?;
            members.push((key.to_owned(), value.parse::<i64>().map_err(|_| format!("enum {name}: {member}"))?));
        }
        out.push_str(&format!("export const {name} = {{\n"));
        for (key, value) in &members {
            out.push_str(&format!("  {key}: {value},\n"));
        }
        for (key, value) in &members {
            out.push_str(&format!("  '{value}': '{key}',\n"));
        }
        let numbers: Vec<String> = members.iter().map(|(_, value)| value.to_string()).collect();
        out.push_str(&format!("}} as const;\nexport type {name} = {};\n", numbers.join(" | ")));
    }
    Ok(out)
}

/// The schemas name no namespace, so flatc writes every file into one folder and no import climbs out of it: flatc
/// still names `../` for an enum reached through a struct inside a struct (`Input`'s `Controls`' `Buttons`).
fn relative_imports_as_ts(text: &str) -> String {
    let lines = text.lines().map(|line| {
        let line = line.replace("from '../", "from './");
        let relative = line.contains("from './");
        match line.strip_suffix(".js';") {
            Some(start) if relative => format!("{start}.ts';\n"),
            _ => format!("{line}\n"),
        }
    });
    lines.collect()
}

fn write(path: &Path, text: &str) -> Result<(), String> {
    std::fs::write(path, text).map_err(|error| format!("{}: {error}", path.display()))
}

/// flatc writes the code that the flatbuffers crate and the npm package read, so all three are the one version: the
/// crate's pin in Cargo.toml, and the package's in package.json.
fn pins_agree(root: &Path, flatc: &str) -> Result<(), String> {
    for (file, prefix) in [("Cargo.toml", "flatbuffers = \"="), ("package.json", "\"flatbuffers\": \"")] {
        let pin = pin_in(root, file, prefix)?;
        if pin != flatc {
            return Err(format!("{file} pins flatbuffers {pin}, but tools/install-flatc.sh pins flatc {flatc}"));
        }
    }
    Ok(())
}

/// The version after `prefix` on a line of `file`, up to its closing quote.
fn pin_in(root: &Path, file: &str, prefix: &str) -> Result<String, String> {
    let text = std::fs::read_to_string(root.join(file)).map_err(|error| format!("{file}: {error}"))?;
    let pin = text.lines().find_map(|line| line.trim().strip_prefix(prefix)?.split('"').next());
    pin.map(str::to_owned).ok_or_else(|| format!("{file} pins no flatbuffers"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_relative_import_names_the_typescript_file() {
        let text = "import * as flatbuffers from 'flatbuffers';\nimport { Input } from './input.js';\n";
        let rewritten = "import * as flatbuffers from 'flatbuffers';\nimport { Input } from './input.ts';\n";
        assert_eq!(relative_imports_as_ts(text), rewritten);
    }

    #[test]
    fn an_enum_is_written_as_the_object_typescript_makes_of_it() {
        let text = "import { Hello } from './hello.ts';\n\n\nexport enum ToRoomBody {\n  NONE = 0,\n  Hello = 1,\n  Inputs = 2\n}\n\nexport function f() {}\n";
        let object = "export const ToRoomBody = {\n  NONE: 0,\n  Hello: 1,\n  Inputs: 2,\n  '0': 'NONE',\n  '1': 'Hello',\n  '2': 'Inputs',\n} as const;\nexport type ToRoomBody = 0 | 1 | 2;\n";
        let written = format!("import {{ Hello }} from './hello.ts';\n\n\n{object}\nexport function f() {{}}\n");
        assert_eq!(enums_as_objects(text), Ok(written));
    }

    #[test]
    fn an_enum_member_without_its_number_is_refused() {
        let refused = enums_as_objects("export enum Kind {\n  A,\n}\n");
        assert_eq!(refused, Err("enum Kind: A,".to_owned()));
    }

    #[test]
    fn an_import_flatc_sends_up_a_folder_names_the_one_folder_there_is() {
        let text = "import { Buttons } from '../buttons.js';\n";
        assert_eq!(relative_imports_as_ts(text), "import { Buttons } from './buttons.ts';\n");
    }

    #[test]
    fn an_import_from_a_package_is_left_as_it_is() {
        let text = "import { thing } from 'package/thing.js';\n";
        assert_eq!(relative_imports_as_ts(text), text);
    }

    /// A folder holding the given files, for one test.
    fn folder_with(name: &str, files: &[(&str, &str)]) -> std::path::PathBuf {
        let folder = std::env::temp_dir().join(format!("xtask-schema-{}-{name}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        for (file, text) in files {
            std::fs::write(folder.join(file), text).unwrap();
        }
        folder
    }

    #[test]
    fn pins_that_agree_pass() {
        let files =
            [("Cargo.toml", "flatbuffers = \"=25.9.23\"\n"), ("package.json", "  \"flatbuffers\": \"25.9.23\",\n")];
        let folder = folder_with("agree", &files);
        assert_eq!(pins_agree(&folder, "25.9.23"), Ok(()));
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn a_page_without_the_flatbuffers_package_is_refused() {
        let files = [("Cargo.toml", "flatbuffers = \"=25.9.23\"\n"), ("package.json", "{}\n")];
        let folder = folder_with("no-npm", &files);
        assert_eq!(pins_agree(&folder, "25.9.23"), Err("package.json pins no flatbuffers".to_owned()));
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn a_package_pinned_to_another_version_than_flatc_is_refused() {
        let files =
            [("Cargo.toml", "flatbuffers = \"=25.9.23\"\n"), ("package.json", "  \"flatbuffers\": \"^25.9.23\",\n")];
        let folder = folder_with("npm", &files);
        assert!(pins_agree(&folder, "25.9.23").unwrap_err().starts_with("package.json pins flatbuffers ^25.9.23"));
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn a_crate_pinned_to_another_version_than_flatc_is_refused() {
        let folder = folder_with("crate", &[("Cargo.toml", "flatbuffers = \"=26.12.11\"\n")]);
        assert!(pins_agree(&folder, "25.9.23").unwrap_err().starts_with("Cargo.toml pins flatbuffers 26.12.11"));
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    fn the_rules_are_written_as_their_tick_rate() {
        assert_eq!(
            rules_ts(),
            "// Made by `cargo xtask schema` from the rules.\n\
             export const TICK_HZ = 60;\n\
             export const INPUTS_MOST = 8;\n\
             export const ACTS_MOST = 256;\n\
             export const SLACK_TICKS = 6;\n\
             export const RECOVERY_REACH = 1.65;\n\
             export const LIFT_TICKS = 126;\n\
             export const LOWER_TICKS = 114;\n\
             export const REVIVE_TICKS = 180;\n"
        );
    }
}
