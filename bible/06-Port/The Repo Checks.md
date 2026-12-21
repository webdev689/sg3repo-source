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
  - tools/shaders.mjs
  - tools/shaderCalls.mjs
  - tools/shaderCalls.test.mjs
commit:
  - 21f3122779106dd68a779512b04fe3e5fbfbebb3
  - 22d1dc55bfac06a3a84378ba83d5f8e4fb7b4dcd
---
# The Repo Checks

No Shores' own checks, run as `cargo xtask check` before anything merges
([[No Shores' Toolkit and Checks Come Over to Stargrim]]).

## What comes over

- `cargo xtask check`, `cargo xtask repo`, `cargo xtask decisions` and `cargo xtask shaders`.
- The checks with something to read here: layout, size, comments, assets, crates, vault and note history, each with
  its tests. The layers and html checks come with [[The TypeScript Toolchain]].
- The shader check, with its tests, read at `22d1dc5`: every shader the client compiles validated as WGSL by naga,
  with the bitwise operators naga accepts unparenthesised and Chrome's Tint refuses.
- Format, lints and tests for Rust, the workspace's lint settings, No Shores' maths lints in `clippy.toml` (the float
  methods a platform may round its own way, the clocks, the hash maps), and one CI job that runs the whole check.
- The rules those checks hold: [[Small Files]], [[Generated Files Stay Out of Git]] and
  [[Notes Say How It Works Now]].

## What is better

- The shader check is one step: Rust finds each call and asks Node only for its constant's value, so no shader is
  written out to a folder, and no script of its own joins the client's.
- A shader's code is one constant; a record of shaders picked by a key is refused, as nothing here needs one.

## What stays behind

- The fighter offset and test seed checks, for code Stargrim does not have, and the Python check, which reads No
  Shores' Blender scripts for names they never define: Stargrim's Python tools are held by their own tests, which
  `cargo xtask check` runs.
- The migrations check, which names a migration by its timestamp: Stargrim keeps D1's numbered names
  (`0001_accounts.sql`), as `wrangler d1 migrations create` writes them.
- The plain text and dialogue checks, which read the game's words through the words editor: they come with it.
- The split of the tests over several runners, and the deploy and render workflows. The TypeScript steps come with
  [[The TypeScript Toolchain]].
- No Shores' crate rules, which belong to its game crates.
- The schema, pins and client tests checks, though Stargrim has the code they read: the first holds each table's
  fields to their order on `main`, the second refuses a fingerprint copied out of its one file (Stargrim's one, the
  mission's, is in `crates/mission/agreed.txt`, which the Rust test and the page's test both read), and the third
  refuses a page test that reads the rules' source.
