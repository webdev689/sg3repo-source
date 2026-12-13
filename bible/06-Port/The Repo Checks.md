---
type: pick
status: ported
area: tooling
from:
  - crates/xtask/
  - Cargo.toml
  - .cargo/config.toml
  - rust-toolchain.toml
  - rustfmt.toml
  - clippy.toml
  - .github/workflows/ci.yml
commit: 21f3122779106dd68a779512b04fe3e5fbfbebb3
---
# The Repo Checks

No Shores' own checks, run as `cargo xtask check` before anything merges
([[No Shores' Toolkit and Checks Come Over to Stargrim]]).

## What comes over

- `cargo xtask check`, `cargo xtask repo` and `cargo xtask decisions`.
- The checks with something to read here: layout, size, comments, assets, crates, vault and note history, each with
  its tests.
- Format, lints and tests for Rust, the workspace's lint settings, and one CI job that runs the whole check.
- The rules those checks hold: [[Small Files]], [[Generated Files Stay Out of Git]] and
  [[Notes Say How It Works Now]].

## What stays behind

- The checks for code Stargrim does not have yet: shaders, the messages' schema, fingerprints, fighter offsets, test
  seeds, client tests, database migrations and the Python tools. The layers and html checks come with
  [[The TypeScript Toolchain]].
- The plain text and dialogue checks, which read the game's words through the words editor: they come with it.
- The split of the tests over several runners, and the deploy and render workflows. The TypeScript steps come with
  [[The TypeScript Toolchain]].
- No Shores' crate rules and its maths lints, which belong to its game crates.
