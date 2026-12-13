use crate::files::repo_root;
use std::process::Command;

/// One toolchain step: a name for the report, and cargo's arguments.
#[derive(Debug)]
struct Step {
    name: &'static str,
    args: &'static [&'static str],
}

/// The toolchain's own checks, in the order a failure is cheapest to read.
const STEPS: [Step; 3] = [
    Step { name: "format (Rust)", args: &["fmt", "--all", "--check"] },
    Step {
        name: "lints (Rust)",
        args: &["clippy", "--workspace", "--all-targets", "--locked", "--", "-D", "warnings"],
    },
    Step { name: "tests (Rust)", args: &["test", "--workspace", "--locked", "--no-fail-fast"] },
];

/// Runs each step and stops at the first that fails, naming it.
pub fn run_all() -> Result<(), String> {
    let root = repo_root();
    let cargo = std::env::var("CARGO").unwrap_or_else(|_| "cargo".to_owned());
    for step in &STEPS {
        println!("== {}: {cargo} {}", step.name, step.args.join(" "));
        let ran = Command::new(&cargo).args(step.args).current_dir(&root).status();
        if !ran.is_ok_and(|status| status.success()) {
            println!("== {} failed", step.name);
            return Err(step.name.to_owned());
        }
    }
    Ok(())
}
