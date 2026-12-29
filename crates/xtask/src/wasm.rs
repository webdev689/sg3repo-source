//! `cargo xtask wasm`: the room's and the mission's WebAssembly, built for release into `generated/wasm`.
//! A module is refused when it imports anything, as the page and the room host hand it nothing, or when it outgrows
//! its budget, so a change that drags in formatting or panics' messages shows at once. The modules ship in the public
//! page, so the build writes no path of the machine that made them into them, and a module that still holds one is
//! refused.

use std::path::{Path, PathBuf};
use std::process::Command;

/// Each module: its crate, the name it is copied to, and the most bytes it may have, some 10 KB above its size, so a
/// change that drags in formatting or panics' messages shows at once. The room's holds the mission's rules, as it
/// steps each player's run. Built for size, both hold the missions', some 55 KB of them, a Company's on one, 80, the
/// vehicles', 110, what is called down from orbit, 65, what a mission finds and pays, 10, a fight for command posts,
/// 95, enemies who climb with a tool to mend with, 25, and a squad that rides along, 15. Built for speed, as they are,
/// each is some 280 KB more. Field packs, searches and settlement add 25, sloped ground and storeys 50, patrols and
/// nests 20, the garrison with its vehicles 35, the ways round walls, hulls and upper floors 28, Expeditions 125,
/// Conquest's battles 130, the enemies' attacks 56, and weapon profiles, fitted parts and squad fire come on top.
const MODULES: [(&str, &str, u64); 2] = [("room-wasm", "room", 1_928_000), ("mission-wasm", "mission", 1_954_000)];
const TARGET: &str = "wasm32-unknown-unknown";
const MADE: &str = "generated/wasm";

/// Builds and copies each module; each one's name and size.
pub fn run(root: &Path) -> Result<Vec<(&'static str, u64)>, String> {
    let cargo = std::env::var("CARGO").unwrap_or_else(|_| "cargo".to_owned());
    let mut build = Command::new(cargo);
    build.args(["build", "--release", "--locked", "--target", TARGET]).current_dir(root);
    // The checkout's own build folder, whatever CARGO_TARGET_DIR says, so the modules are found where they are built.
    build.arg("--target-dir").arg(root.join("target"));
    let remapped = machine_folders(root)?;
    let mut flags: Vec<String> =
        remapped.iter().map(|(folder, name)| format!("--remap-path-prefix={}={name}", folder.display())).collect();
    // The linker reserves five bytes per relocation. These release modules are stripped,
    // so it can write the final indices at their actual width without invalidating debug offsets.
    flags.push("-Clink-arg=--compress-relocations".to_owned());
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
/// instead: the crates' downloads and the toolchain, which sit in the builder's home by default, the toolchain's
/// library source, and the checkout. Where two hold a path, the later one names it.
fn machine_folders(root: &Path) -> Result<Vec<(PathBuf, String)>, String> {
    let set_or_home = |variable: &str, folder: &str| {
        std::env::var_os(variable).map(PathBuf::from).or_else(|| home().map(|home| home.join(folder)))
    };
    let folders = [(set_or_home("CARGO_HOME", ".cargo"), "/cargo"), (set_or_home("RUSTUP_HOME", ".rustup"), "/rustup")];
    let library = library_source(&rustc(root, &["--print", "sysroot"])?, &rustc(root, &["-vV"])?)?;
    Ok(folders
        .into_iter()
        .filter_map(|(folder, name)| Some((folder?, name.to_owned())))
        .chain([library, (root.to_path_buf(), "/stargrim".to_owned())])
        .collect())
}

/// Where the toolchain's library source sits when rust-src is installed, and the name a toolchain without it writes
/// in its place, so the module is the same either way: `/rustc/` and the compiler's commit, from `rustc -vV`.
fn library_source(sysroot: &str, verbose: &str) -> Result<(PathBuf, String), String> {
    let commit = verbose.lines().find_map(|line| line.strip_prefix("commit-hash: "));
    let commit = commit.ok_or_else(|| format!("`rustc -vV` names no commit: {verbose}"))?;
    Ok((Path::new(sysroot.trim()).join("lib/rustlib/src/rust"), format!("/rustc/{}", commit.trim())))
}

/// What the checkout's rustc prints with `arguments`.
fn rustc(root: &Path, arguments: &[&str]) -> Result<String, String> {
    let output = Command::new("rustc").args(arguments).current_dir(root).output();
    let output = output.map_err(|error| format!("rustc {}: {error}", arguments.join(" ")))?;
    if !output.status.success() {
        return Err(format!("rustc {} failed", arguments.join(" ")));
    }
    String::from_utf8(output.stdout).map_err(|error| error.to_string())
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
    fn the_library_source_is_named_as_a_toolchain_without_it_names_it() {
        let verbose = "rustc 1.97.0 (2d8144b78 2026-07-07)\nbinary: rustc\ncommit-hash: 2d8144b78805\nhost: x\n";
        let named = library_source("/home/sailor/.rustup/toolchains/stable\n", verbose);
        let folder = PathBuf::from("/home/sailor/.rustup/toolchains/stable/lib/rustlib/src/rust");
        assert_eq!(named, Ok((folder, "/rustc/2d8144b78805".to_owned())));
        assert!(library_source("/sysroot", "rustc 1.97.0\n").is_err());
    }

    #[test]
    fn the_library_source_comes_after_the_toolchain_holding_it_so_its_own_name_wins() {
        let folders = machine_folders(&crate::files::repo_root()).unwrap();
        let place = |name: &str| folders.iter().position(|(_, each)| each.starts_with(name));
        let (toolchain, library) = (place("/rustup"), place("/rustc/").unwrap());
        assert!(toolchain.is_none_or(|toolchain| toolchain < library), "{folders:?}");
    }

    #[test]
    fn a_number_is_read_across_its_bytes() {
        assert_eq!(leb128(&[0xe5, 0x8e, 0x26, 9]), Ok((624_485, &[9_u8][..])));
    }
}
