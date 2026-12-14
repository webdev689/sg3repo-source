//! `cargo xtask schema`: the messages' code, made from the schemas in `crates/protocol` by the pinned flatc, into
//! `generated/messages/{rust,ts}`, with the protocol's version, the rules', the walker's and the flight's layouts and
//! their scripted runs beside it, and a copy of each schema the Rust was made from and of the rules' agreed.txt as it
//! stood.
//! The folder is made whole under another name and swapped in by rename, so a build never reads it half-made.

use crate::{flatc, flight_ts, protocol_version, walker_ts};
use std::path::Path;
use std::process::Command;

/// The schemas, in the order the protocol's version reads them.
const SCHEMAS: [&str; 2] = ["to_room.fbs", "from_room.fbs"];
const SCHEMA_FOLDER: &str = "crates/protocol";
/// The rules' pinned fingerprint, which the version is made with.
const AGREED: &str = "crates/rules/agreed.txt";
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
    let version = protocol_version::version(
        &flatc::compiled(flatc, &folder, &SCHEMAS, &compiled)?,
        rules::agreement::fingerprint(),
    )?;
    std::fs::remove_dir_all(&compiled).map_err(|error| format!("{}: {error}", compiled.display()))?;
    write(&rust.join("version.rs"), &format!("{version}\n"))?;
    // The protocol crate's build refuses code made from other schemas than the repository's, and a version made before
    // the rules' pinned fingerprint last changed: these copies say which.
    for schema in SCHEMAS {
        std::fs::copy(folder.join(schema), rust.join(schema)).map_err(|error| format!("{schema}: {error}"))?;
    }
    std::fs::copy(root.join(AGREED), rust.join("agreed.txt")).map_err(|error| format!("{AGREED}: {error}"))?;
    write(&ts.join("version.ts"), &format!("export const PROTOCOL = {version};\n"))?;
    write(&ts.join("layout.ts"), &layout_ts())?;
    write(&ts.join("agreement.ts"), &agreement_ts())?;
    write(&ts.join("walkerLayout.ts"), &walker_ts::layout_ts())?;
    write(&ts.join("walkerAgreement.ts"), &walker_ts::agreement_ts())?;
    write(&ts.join("flightLayout.ts"), &flight_ts::layout_ts())?;
    write(&ts.join("flightAgreement.ts"), &flight_ts::agreement_ts())?;
    Ok(version)
}

/// The rules' layout as TypeScript constants, so the page never restates it by hand; every number in the order the
/// rules' door hands them over, which the page holds the module it loads to; and the rules' tick rate, which the
/// page plays its ticks at.
fn layout_ts() -> String {
    let mut text = String::from("// Made by `cargo xtask schema` from the rules' layout.\n");
    text.push_str(&format!("export const TICK_HZ = {};\n", rules::TICK_HZ));
    for (name, value) in rules::layout::EXPORTED {
        text.push_str(&format!("export const {name} = {value};\n"));
    }
    let order: Vec<String> = rules::layout::EXPORTED.iter().map(|(_, value)| value.to_string()).collect();
    text.push_str(&format!("export const LAYOUT: readonly number[] = [{}];\n", order.join(", ")));
    text
}

/// The rules' scripted run and sweep for the page's test, which drives them through the rules' WebAssembly to the
/// fingerprint pinned in `crates/rules/agreed.txt`: written from the agreement itself, so the two languages cannot
/// drift apart. Each of the sweep's cases is a probe's numbers, then its controls', in the layout's order.
fn agreement_ts() -> String {
    use rules::agreement::{SCRIPT, START, sweep};
    let start: Vec<String> = START.to_floats().iter().map(|number| ts_number(*number)).collect();
    let mut text = String::from("// Made by `cargo xtask schema` from the rules' agreement.\n");
    text.push_str(&format!("export const START: readonly number[] = [{}];\n", start.join(", ")));
    text.push_str("export const SCRIPT: readonly (readonly [number, number, number])[] = [\n");
    for (ticks, x, y) in SCRIPT {
        text.push_str(&format!("  [{ticks}, {}, {}],\n", ts_number(x), ts_number(y)));
    }
    text.push_str("];\n");
    text.push_str("export const SWEEP: readonly (readonly number[])[] = [\n");
    for (probe, controls) in sweep() {
        let numbers: Vec<String> =
            probe.to_floats().iter().chain(&controls.to_floats()).map(|n| ts_number(*n)).collect();
        text.push_str(&format!("  [{}],\n", numbers.join(", ")));
    }
    text.push_str("];\n");
    text
}

/// A number as TypeScript reads it back to the same bits: Rust writes the shortest decimal that rounds back to its
/// value, as JavaScript reads one, and the numbers that are not finite by name.
pub(crate) fn ts_number(number: f64) -> String {
    if number.is_nan() {
        "Number.NaN".to_owned()
    } else if number.is_infinite() {
        if number > 0.0 { "Number.POSITIVE_INFINITY" } else { "Number.NEGATIVE_INFINITY" }.to_owned()
    } else {
        format!("{number:?}")
    }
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

fn relative_imports_as_ts(text: &str) -> String {
    let lines = text.lines().map(|line| {
        let relative = line.contains("from './") || line.contains("from '../");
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
    fn the_layout_names_every_number_the_rules_export() {
        let layout = layout_ts();
        for (name, value) in rules::layout::EXPORTED {
            assert!(layout.contains(&format!("export const {name} = {value};\n")), "{name} is missing");
        }
        assert!(layout.contains("export const LAYOUT: readonly number[] = [4, 0, 1, 2, 3, 2, 0, 1, 6];\n"));
        assert!(layout.contains("export const TICK_HZ = 60;\n"));
    }

    #[test]
    fn the_scripted_run_and_the_sweep_are_written_with_every_number_as_typescript_reads_it() {
        let text = agreement_ts();
        assert!(text.contains("export const START: readonly number[] = [0.25, -0.5, 0.0, 0.0];\n"), "{text}");
        assert!(text.contains("  [90, 1.0, 0.0],\n"), "{text}");
        assert!(text.contains("  [10, Number.NaN, Number.POSITIVE_INFINITY],\n"), "{text}");
        let rows = rules::agreement::SCRIPT.len() + rules::agreement::sweep().len();
        assert_eq!(text.matches("\n  [").count(), rows);
        assert!(text.contains("export const SWEEP: readonly (readonly number[])[] = [\n"), "{text}");
        assert!(text.contains(", 2.2250738585072014e-308, -2.2250738585072014e-308],\n"), "{text}");
    }

    #[test]
    fn a_number_is_written_so_that_it_reads_back_to_its_bits() {
        assert_eq!(ts_number(-0.0), "-0.0");
        assert_eq!(ts_number(0.1), "0.1");
        assert_eq!(ts_number(f64::NEG_INFINITY), "Number.NEGATIVE_INFINITY");
        assert_eq!(ts_number(1e-300), "1e-300");
    }
}
