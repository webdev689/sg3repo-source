//! `cargo xtask wasm`: the rules' and the room's WebAssembly, built for release into `generated/wasm`. A module is
//! refused when it imports anything, as the page and the room host hand it nothing, or when it outgrows its budget,
//! so a change that drags in formatting or panics' messages shows at once. The modules ship in the public page, so
//! the build writes no path of the machine that made them into them, and a module that still holds one is refused.

use std::path::{Path, PathBuf};
use std::process::Command;

/// Each module: its crate, the name it is copied to, and the most bytes it may have, about twice its size when the
/// budget was set.
const MODULES: [(&str, &str, u64); 2] = [("rules-wasm", "rules", 34_000), ("room-wasm", "room", 140_000)];
const TARGET: &str = "wasm32-unknown-unknown";
const MADE: &str = "generated/wasm";

/// Builds and copies each module; each one's name and size.
pub fn run(root: &Path) -> Result<Vec<(&'static str, u64)>, String> {
    let cargo = std::env::var("CARGO").unwrap_or_else(|_| "cargo".to_owned());
    let mut build = Command::new(cargo);
    build.args(["build", "--release", "--locked", "--target", TARGET]).current_dir(root);
    // The checkout's own build folder, whatever CARGO_TARGET_DIR says, so the modules are found where they are built.
    build.arg("--target-dir").arg(root.join("target"));
    let remapped = machine_folders(root);
    let flags: Vec<String> =
        remapped.iter().map(|(folder, name)| format!("--remap-path-prefix={}={name}", folder.display())).collect();
    build.env("CARGO_ENCODED_RUSTFLAGS", flags.join("\u{1f}"));
    for (package, ..) in MODULES {
        build.args(["-p", package]);
    }
    if !build.status().is_ok_and(|status| status.success()) {
        return Err(format!("{build:?} failed"));
    }
    let made = root.join(MADE);
    std::fs::create_dir_all(&made).map_err(|error| format!("{}: {error}", made.display()))?;
    let mut sizes = Vec::new();
    for (package, name, budget) in MODULES {
        let built =
            root.join("target").join(TARGET).join("release").join(format!("{}.wasm", package.replace('-', "_")));
        let bytes = std::fs::read(&built).map_err(|error| format!("{}: {error}", built.display()))?;
        let size = bytes.len() as u64;
        if size > budget {
            return Err(format!("{name}.wasm is {size} bytes, over its budget of {budget}: see what it took in"));
        }
        if imports(&bytes)? > 0 {
            return Err(format!("{name}.wasm imports from its host, which hands it nothing"));
        }
        let held: Vec<PathBuf> = remapped.iter().map(|(folder, _)| folder.clone()).chain(home()).collect();
        if let Some(path) = machine_path_in(&bytes, &held) {
            return Err(format!("{name}.wasm holds {}, a path of the machine that built it", path.display()));
        }
        let copy = made.join(format!("{name}.wasm"));
        std::fs::write(&copy, &bytes).map_err(|error| format!("{}: {error}", copy.display()))?;
        sizes.push((name, size));
    }
    Ok(sizes)
}

fn home() -> Option<PathBuf> {
    std::env::var_os("HOME").map(PathBuf::from)
}

/// The folders whose paths a build writes into a module's panic locations, each with the name it is written as
/// instead: the crates' downloads and the toolchain, which sit in the builder's home by default, and the checkout.
fn machine_folders(root: &Path) -> Vec<(PathBuf, &'static str)> {
    let set_or_home = |variable: &str, folder: &str| {
        std::env::var_os(variable).map(PathBuf::from).or_else(|| home().map(|home| home.join(folder)))
    };
    let folders = [(set_or_home("CARGO_HOME", ".cargo"), "/cargo"), (set_or_home("RUSTUP_HOME", ".rustup"), "/rustup")];
    folders
        .into_iter()
        .filter_map(|(folder, name)| Some((folder?, name)))
        .chain([(root.to_path_buf(), "/stargrim")])
        .collect()
}

/// The first of `paths` a module holds, but a root too short to tell from any other slash.
fn machine_path_in<'a>(module: &[u8], paths: &'a [PathBuf]) -> Option<&'a Path> {
    let holds = |path: &&PathBuf| {
        let bytes = path.as_os_str().as_encoded_bytes();
        bytes.len() > 1 && module.windows(bytes.len()).any(|window| window == bytes)
    };
    paths.iter().find(holds).map(PathBuf::as_path)
}

/// How many imports a module declares: the count that opens its import section (id 2), or 0 without one.
fn imports(module: &[u8]) -> Result<u32, String> {
    let mut rest = module.strip_prefix(b"\0asm\x01\0\0\0").ok_or("not a WebAssembly module")?;
    while let Some((&id, after)) = rest.split_first() {
        let (length, after) = leb128(after)?;
        let length = usize::try_from(length).map_err(|error| error.to_string())?;
        let section = after.get(..length).ok_or("a section runs past the module's end")?;
        if id == 2 {
            return Ok(leb128(section)?.0);
        }
        rest = &after[length..];
    }
    Ok(0)
}

/// An unsigned LEB128 number of at most 32 bits, and the bytes after it.
fn leb128(bytes: &[u8]) -> Result<(u32, &[u8]), String> {
    let mut value = 0_u32;
    for (index, &byte) in bytes.iter().enumerate().take(5) {
        value |= u32::from(byte & 0x7f) << (7 * index);
        if byte & 0x80 == 0 {
            return Ok((value, &bytes[index + 1..]));
        }
    }
    Err("a number runs past the module's end, or past 32 bits".to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    const HEADER: &[u8] = b"\0asm\x01\0\0\0";

    #[test]
    fn a_module_without_an_import_section_imports_nothing() {
        // A type section holding one function type with no parameters and no results.
        let module = [HEADER, &[1, 4, 1, 0x60, 0, 0]].concat();
        assert_eq!(imports(&module), Ok(0));
    }

    #[test]
    fn an_import_section_is_counted_past_the_sections_before_it() {
        // A type section, then an import section: one function `a.b` of type 0.
        let module = [HEADER, &[1, 4, 1, 0x60, 0, 0], &[2, 7, 1, 1, b'a', 1, b'b', 0, 0]].concat();
        assert_eq!(imports(&module), Ok(1));
    }

    #[test]
    fn a_section_longer_than_the_module_is_refused() {
        let module = [HEADER, &[2, 9, 1]].concat();
        assert!(imports(&module).is_err());
    }

    #[test]
    fn a_module_that_holds_a_path_of_the_machine_is_found_out() {
        let paths = [PathBuf::from("/home/sailor/.cargo"), PathBuf::from("/home/sailor")];
        let module = b"\0asm/cargo/registry/src/a.rs\0/home/sailor/.cargo/registry/src/b.rs";
        assert_eq!(machine_path_in(module, &paths), Some(paths[0].as_path()));
        assert_eq!(machine_path_in(b"\0asm/cargo/registry/src/a.rs", &paths), None);
        assert_eq!(machine_path_in(b"\0asm/", &[PathBuf::from("/")]), None);
    }

    #[test]
    fn a_number_is_read_across_its_bytes() {
        assert_eq!(leb128(&[0xe5, 0x8e, 0x26, 9]), Ok((624_485, &[9_u8][..])));
    }
}
