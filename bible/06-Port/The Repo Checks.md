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
  its tests. The layers and html checks come with [[The TypeScript Toolchain]].
- Format, lints and tests for Rust, the workspace's lint settings, No Shores' maths lints in `clippy.toml` (the float
  methods a platform may round its own way, the clocks, the hash maps), and one CI job that runs the whole check.
- The rules those checks hold: [[Small Files]], [[Generated Files Stay Out of Git]] and
  [[Notes Say How It Works Now]].

## What stays behind

- The shader, fighter offset, test seed and Python checks, for code Stargrim does not have.
- The migrations check, which names a migration by its timestamp: Stargrim keeps D1's numbered names
  (`0001_accounts.sql`), as `wrangler d1 migrations create` writes them.
- The plain text and dialogue checks, which read the game's words through the words editor: they come with it.
- The split of the tests over several runners, and the deploy and render workflows. The TypeScript steps come with
  [[The TypeScript Toolchain]].
- No Shores' crate rules, which belong to its game crates.
- The schema, pins and client tests checks, though Stargrim has the code they read: the first holds each table's
  fields to their order on `main`, the second refuses a fingerprint copied out of its one file (Stargrim's one, the
  rules', is in `crates/rules/agreed.txt`, which the Rust test and the page's test both read), and the third refuses
  a page test that reads the rules' source.
