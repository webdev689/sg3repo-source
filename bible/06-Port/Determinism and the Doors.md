---
type: pick
status: ported
area: architecture
from:
  - crates/movement/src/lib.rs
  - crates/movement/src/floats.rs
  - crates/movement/tests/agree.rs
  - crates/movement-wasm/src/lib.rs
  - crates/land/tests/support/pinned.rs
  - clippy.toml
  - Cargo.toml
commit: 21f3122779106dd68a779512b04fe3e5fbfbebb3
---
# Determinism and the Doors

No Shores' way of keeping its rules the same to the bit on the server and in every browser, and the small WebAssembly
doors its page calls them through ([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]).

## What comes over

- Software maths from `libm` with its `arch` feature off, but for the square root, which is the machine's
  (`crates/roots`); a fixed 60 Hz tick, controls held to range where they enter, and the lint list that refuses the
  platform's maths and its clocks ([[The Rules Agree to the Bit]]).
- A layout of plain floats for each type, and a scripted agreement run with a pinned fingerprint ([[The Rules]]).
  The run's test also checks that the script drives every way the rules act, and the fingerprint is part of the
  protocol's version.
- WebAssembly doors that import nothing, with reserved bytes in and one number out for an answer of any length
  ([[The Doors Import Nothing]]). The memory code is one shared crate, and each module has a size budget.
- The rules build without the standard library, and hash maps are refused across the workspace.

## What stays behind

- No Shores' movement itself, which is its own game's: Stargrim's move by the mission's rules ([[The Rules]]).
- The land crate's pinned results, which are for No Shores' world.
