//! flatc, the FlatBuffers compiler, at the one version `tools/install-flatc.sh` pins: installed into the build folder
//! on its first use, and refused at any other version.

use std::path::{Path, PathBuf};
use std::process::Command;

/// The script that pins flatc's version and installs it.
const INSTALLER: &str = "tools/install-flatc.sh";

/// The version the installer pins, from its `VERSION=` line.
pub fn pinned(root: &Path) -> Result<String, String> {
    let script = std::fs::read_to_string(root.join(INSTALLER)).map_err(|error| format!("{INSTALLER}: {error}"))?;
    let version = script.lines().find_map(|line| line.strip_prefix("VERSION="));
    version.map(str::to_owned).ok_or_else(|| format!("{INSTALLER} pins no VERSION="))
}

/// Where the pinned flatc lives once installed: `target/flatc/<version>/flatc`.
pub fn path(root: &Path) -> Result<PathBuf, String> {
    Ok(root.join("target").join("flatc").join(pinned(root)?).join("flatc"))
}

/// The pinned flatc, installed first if it is missing; refused unless it says it is that version.
pub fn installed(root: &Path) -> Result<PathBuf, String> {
    let (version, flatc) = (pinned(root)?, path(root)?);
    if !flatc.is_file() {
        let folder = flatc.parent().unwrap_or(root);
        run(Command::new("bash").arg(INSTALLER).arg(folder).current_dir(root))?;
    }
    let said = run(Command::new(&flatc).arg("--version"))?;
    if said.trim() != format!("flatc version {version}") {
        return Err(format!("flatc {version} is pinned, but {} says \"{}\"", flatc.display(), said.trim()));
    }
    Ok(flatc)
}

/// Each schema in `folder`, by file name, compiled to its binary schema: the types, fields and order flatc reads from
/// it, without its comments or layout. flatc runs in the schemas' folder on bare names, so no path reaches the bytes.
pub fn compiled(flatc: &Path, folder: &Path, schemas: &[&str], out: &Path) -> Result<Vec<Vec<u8>>, String> {
    run(Command::new(flatc).args(["--binary", "--schema", "-o"]).arg(out).args(schemas).current_dir(folder))?;
    schemas
        .iter()
        .map(|name| {
            let compiled = out.join(Path::new(name).with_extension("bfbs"));
            std::fs::read(&compiled).map_err(|error| format!("{}: {error}", compiled.display()))
        })
        .collect()
}

/// Runs a command to its end: its output, or why it failed with what it said.
pub fn run(command: &mut Command) -> Result<String, String> {
    let named = format!("{command:?}");
    let output = command.output().map_err(|error| format!("{named}: {error}"))?;
    if !output.status.success() {
        let said = String::from_utf8_lossy(&output.stderr);
        return Err(format!("{named} failed: {}", said.trim()));
    }
    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}
