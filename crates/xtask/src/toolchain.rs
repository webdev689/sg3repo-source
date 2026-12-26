use crate::files::repo_root;
use crate::shaders;
use std::path::Path;
use std::process::Command;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Program {
    Cargo,
    Npm,
    /// Python's own test runner, for the tools written in Python.
    Python,
    /// The shaders check, run here: `cargo xtask shaders`.
    Shaders,
}

/// A part of the check, which CI runs on a machine of its own beside the others.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Part {
    /// The repo checks, and Rust's own.
    Rust,
    /// What reads the TypeScript without playing it, the shaders and the builds.
    TypeScript,
    /// The TypeScript's tests, the longest step of all.
    Tests,
    /// The moving pixels, and the tests of the tools written in Python.
    Pixels,
}

impl Part {
    /// Each part by the name it is asked for.
    pub const NAMED: [(&str, Self); 4] =
        [("rust", Self::Rust), ("typescript", Self::TypeScript), ("tests", Self::Tests), ("pixels", Self::Pixels)];

    pub fn named(name: &str) -> Option<Self> {
        Self::NAMED.iter().find(|(known, _)| *known == name).map(|(_, part)| *part)
    }
}

/// One toolchain step: a name for the report, the program and its arguments.
#[derive(Debug)]
struct Step {
    name: &'static str,
    program: Program,
    args: &'static [&'static str],
}

impl Step {
    /// The command as it is typed to run the step alone.
    fn command(&self) -> String {
        match self.program {
            Program::Cargo => format!("cargo {}", self.args.join(" ")),
            Program::Npm => format!("npm {}", self.args.join(" ")),
            Program::Python => format!("python3 {}", self.args.join(" ")),
            Program::Shaders => "cargo xtask shaders".to_owned(),
        }
    }
}

/// The toolchains' own checks, each with the part it is in, Rust and TypeScript side by side, in the order a failure is
/// cheapest to read: layout, then lints, types, the shaders, tests and the moving pixels, and the builds last: the
/// Workers bundled as a deploy would bundle them, uploaded nowhere, and the client.
const STEPS: [(Part, Step); 13] = [
    (Part::Rust, Step { name: "format (Rust)", program: Program::Cargo, args: &["fmt", "--all", "--check"] }),
    (
        Part::TypeScript,
        Step { name: "format (TypeScript)", program: Program::Npm, args: &["run", "-s", "format:check"] },
    ),
    // With the mission's field for the survey, which no other build here turns on.
    (
        Part::Rust,
        Step {
            name: "lints (Rust)",
            program: Program::Cargo,
            args: &[
                "clippy",
                "--workspace",
                "--all-targets",
                "--features",
                "mission-wasm/operations",
                "--locked",
                "--",
                "-D",
                "warnings",
            ],
        },
    ),
    (Part::TypeScript, Step { name: "lints (TypeScript)", program: Program::Npm, args: &["run", "-s", "lint"] }),
    (Part::TypeScript, Step { name: "types (TypeScript)", program: Program::Npm, args: &["run", "-s", "check:types"] }),
    (Part::TypeScript, Step { name: "shaders (valid WGSL)", program: Program::Shaders, args: &[] }),
    (
        Part::Rust,
        Step {
            name: "tests (Rust)",
            program: Program::Cargo,
            args: &["test", "--workspace", "--locked", "--no-fail-fast"],
        },
    ),
    (Part::Tests, Step { name: "tests (TypeScript)", program: Program::Npm, args: &["run", "-s", "test"] }),
    // The game's renderers, drawing in a headless Chrome.
    (Part::Pixels, Step { name: "moving pixels", program: Program::Npm, args: &["run", "-s", "crawl"] }),
    // The Stargrim builds' loader and the art's table, offline: no download and no media.
    (
        Part::Pixels,
        Step {
            name: "tests (Python)",
            program: Program::Python,
            args: &["-B", "-m", "unittest", "discover", "-s", "tools/stargrim", "-p", "test_*.py"],
        },
    ),
    (Part::TypeScript, Step { name: "build (Workers)", program: Program::Npm, args: &["run", "-s", "bundle"] }),
    (Part::TypeScript, Step { name: "build (panel)", program: Program::Npm, args: &["run", "-s", "build:panel"] }),
    (Part::TypeScript, Step { name: "build (client)", program: Program::Npm, args: &["run", "-s", "build"] }),
];

/// What every step runs with: Wrangler, which bundles the Workers, sends no metrics and asks Cloudflare for nothing,
/// so the check needs no key and no network to reach them.
const OFFLINE: [(&str, &str); 2] = [("CLOUDFLARE_CF_FETCH_ENABLED", "false"), ("WRANGLER_SEND_METRICS", "false")];

/// The installs the TypeScript steps need, each in its folder and run only when `needs_install` says so there: the
/// repo's tools, and the desktop app's Electron, whose types its shell is checked with. The app's install runs no
/// scripts: Electron's would download Electron itself, which no check starts.
const INSTALLS: [(&str, Step); 2] = [
    ("", Step { name: "install (TypeScript)", program: Program::Npm, args: &["ci"] }),
    (
        "desktop",
        Step {
            name: "install (desktop app)",
            program: Program::Npm,
            args: &["ci", "--prefix", "desktop", "--ignore-scripts"],
        },
    ),
];

/// Whether the TypeScript tools must be laid first: none are, or the lock changed since they were. `npm ci` writes
/// `node_modules/.package-lock.json` as it ends; it deletes and lays every package anew, which takes a while, so a
/// check runs it only when the tools are missing or behind the lock.
fn needs_install(root: &Path) -> bool {
    let modified = |path: &Path| std::fs::metadata(path).and_then(|meta| meta.modified()).ok();
    match (modified(&root.join("node_modules/.package-lock.json")), modified(&root.join("package-lock.json"))) {
        (Some(installed), Some(locked)) => installed < locked,
        _ => true,
    }
}

/// Runs the installs that are needed, then each step of `part`, or of the whole check, and stops at the first that
/// fails, naming it and the command that runs it alone.
pub fn run(part: Option<Part>) -> Result<(), String> {
    let root = repo_root();
    let cargo = std::env::var("CARGO").unwrap_or_else(|_| "cargo".to_owned());
    let installs = INSTALLS.iter().filter(|(folder, _)| needs_install(&root.join(folder))).map(|(_, step)| step);
    let steps = STEPS.iter().filter(|(of, _)| part.is_none_or(|part| part == *of)).map(|(_, step)| step);
    for step in installs.chain(steps) {
        println!("== {}: {}", step.name, step.command());
        let passed = match step.program {
            Program::Shaders => shaders::pass(),
            Program::Cargo | Program::Npm | Program::Python => {
                let program = match step.program {
                    Program::Npm => "npm",
                    Program::Python => "python3",
                    Program::Cargo | Program::Shaders => cargo.as_str(),
                };
                let ran = Command::new(program).args(step.args).envs(OFFLINE).current_dir(&root).status();
                ran.is_ok_and(|status| status.success())
            }
        };
        if !passed {
            println!("== {} failed: `{}` runs it alone", step.name, step.command());
            return Err(step.name.to_owned());
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{INSTALLS, OFFLINE, Part, Program, STEPS, needs_install};
    use std::time::{Duration, SystemTime};

    fn at(name: &str) -> usize {
        STEPS.iter().position(|(_, step)| step.name.starts_with(name)).expect(name)
    }

    #[test]
    fn each_language_is_formatted_then_linted_then_tested_and_the_build_comes_last() {
        for language in ["(Rust)", "(TypeScript)"] {
            let order = ["format", "lints", "tests"].map(|kind| at(&format!("{kind} {language}")));
            assert!(order.is_sorted(), "{language}: {order:?}");
        }
        assert!(at("lints (TypeScript)") < at("types (TypeScript)") && at("types") < at("tests (TypeScript)"));
        assert!(at("types (TypeScript)") < at("shaders") && at("shaders") < at("tests (Rust)"));
        assert!(at("tests (TypeScript)") < at("build (Workers)"));
        assert_eq!(STEPS.last().map(|(_, step)| step.name), Some("build (client)"));
    }

    #[test]
    fn ci_runs_each_part_of_the_check_by_its_name() {
        let workflow = std::fs::read_to_string(crate::files::repo_root().join(".github/workflows/check.yml"));
        let names = Part::NAMED.map(|(name, _)| name).join(", ");
        assert!(workflow.expect("check.yml").contains(&format!("\n        part: [{names}]\n")), "{names}");
        for (part, step) in &STEPS {
            assert!(Part::NAMED.iter().any(|(_, named)| named == part), "{} is in no part CI runs", step.name);
        }
        for (name, part) in Part::NAMED {
            assert_eq!(Part::named(name), Some(part));
        }
        assert_eq!(Part::named("everything"), None);
    }

    #[test]
    fn the_workers_are_bundled_offline() {
        let manifest = std::fs::read_to_string(crate::files::repo_root().join("package.json")).expect("package.json");
        let bundle = manifest.lines().find(|line| line.contains("\"bundle\":")).expect("a bundle script");
        for worker in ["accounts", "rooms", "art", "www", "bot", "site"] {
            let deploy = format!("deploy --dry-run --outdir ../../target/workers/{worker}");
            assert!(bundle.contains(&format!("wrangler {deploy}")), "{worker}: {bundle}");
        }
        assert_eq!(OFFLINE, [("CLOUDFLARE_CF_FETCH_ENABLED", "false"), ("WRANGLER_SEND_METRICS", "false")]);
    }

    #[test]
    fn every_npm_step_runs_a_script_package_json_has() {
        let manifest = std::fs::read_to_string(crate::files::repo_root().join("package.json")).expect("package.json");
        for (_, step) in STEPS.iter().filter(|(_, step)| step.program == Program::Npm) {
            let script = step.args.last().expect(step.name);
            assert!(manifest.contains(&format!("\"{script}\":")), "{}: no script \"{script}\"", step.name);
        }
    }

    #[test]
    fn a_failing_step_names_the_command_that_runs_it_alone() {
        assert_eq!(STEPS[0].1.command(), "cargo fmt --all --check");
        assert_eq!(STEPS[at("lints (TypeScript)")].1.command(), "npm run -s lint");
        assert_eq!(INSTALLS.map(|(_, step)| step.command()), ["npm ci", "npm ci --prefix desktop --ignore-scripts"]);
        assert_eq!(STEPS[at("shaders")].1.command(), "cargo xtask shaders");
    }

    #[test]
    fn the_xtask_command_never_rewrites_the_lock() {
        let config = std::fs::read_to_string(crate::files::repo_root().join(".cargo/config.toml")).expect("config");
        let alias = config.lines().find(|line| line.starts_with("xtask =")).expect("the xtask alias");
        assert!(alias.contains(" --locked "), "{alias}");
    }

    #[test]
    fn the_tools_are_laid_when_missing_or_behind_the_lock_and_not_otherwise() {
        let root = std::env::temp_dir().join(format!("xtask-install-{}", std::process::id()));
        std::fs::create_dir_all(root.join("node_modules")).unwrap();
        let stamp = |path: &str, age: u64| {
            let file = std::fs::File::create(root.join(path)).unwrap();
            file.set_modified(SystemTime::UNIX_EPOCH + Duration::from_secs(1_000_000 - age)).unwrap();
        };
        stamp("package-lock.json", 60);
        let missing = needs_install(&root);
        stamp("node_modules/.package-lock.json", 30);
        let fresh = needs_install(&root);
        stamp("node_modules/.package-lock.json", 90);
        let behind = needs_install(&root);
        std::fs::remove_dir_all(&root).unwrap();
        assert_eq!((missing, fresh, behind), (true, false, true));
    }
}
