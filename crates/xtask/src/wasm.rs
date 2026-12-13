//! `cargo xtask wasm`: the rules' and the room's WebAssembly, built for release into `generated/wasm`. A module is
//! refused when it imports anything, as the page and the room host hand it nothing, or when it outgrows its budget,
//! so a change that drags in formatting or panics' messages shows at once.

use std::path::Path;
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
        let copy = made.join(format!("{name}.wasm"));
        std::fs::write(&copy, &bytes).map_err(|error| format!("{}: {error}", copy.display()))?;
        sizes.push((name, size));
    }
    Ok(sizes)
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
    fn a_number_is_read_across_its_bytes() {
        assert_eq!(leb128(&[0xe5, 0x8e, 0x26, 9]), Ok((624_485, &[9_u8][..])));
    }
}
