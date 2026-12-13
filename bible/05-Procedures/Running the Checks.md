---
type: procedure
code:
  - crates/xtask/src/main.rs
  - crates/xtask/src/checks/mod.rs
  - crates/xtask/src/toolchain.rs
  - .github/workflows/check.yml
---
# Running the Checks

A change is done when `cargo xtask check` passes in CI on its pull request's head. CI runs it on every pull request
and on `main`, and a merge waits for it to be green.

- `cargo xtask check`: the repo checks, then format, lints (`-D warnings`) and every test. Its last line says passed
  or failed, and the commit it covered.
- `cargo xtask repo`: the repo checks alone, in about a second. Run it before every push; the toolkit's commit and
  push guards run it too ([[Using the Toolkit]]).
- `cargo xtask decisions`: the owner's decisions over the files a change touches, read before making it. A changed
  file leads to each note whose `code:` names it, and that note to the decisions it links.

## The repo checks

| Check | What it refuses |
|---|---|
| layout | A top-level entry not on its list; a folder under `crates/` that is no crate, or a crate not named after its folder. |
| size | A source file over 600 lines, or a test file over 800 ([[Small Files]]). |
| comments | A comment over 8 lines, one that carries history or points into the bible ([[Comments Say Why]]), and a comment line past 120 characters. |
| assets | A file over 1 MB, and media or builds outside `bible/Attachments/` ([[Generated Files Stay Out of Git]]). |
| crates | A crate not declared in `CRATES`, a dependency its entry does not allow, a crate without the workspace's lints, and unsafe code outside a door crate. |
| vault | A link that resolves to no note, a `code:` path that does not exist or does not define its symbol, and a note's line past 120 characters ([[Notes Say How It Works Now]]). |
| note history | A note's line that tells history: an old value, an earlier plan ([[Writing Notes]]). |

The toolkit in `tools/claude-toolkit/` is kept as its author ships it: the size, comments and assets checks skip it.

## Adding to them

A new check comes with its tests, on made-up input beside it, and with the rule it holds. A new top-level folder is
added to the layout check's list, and a new crate to `CRATES`, in the change that makes it.
