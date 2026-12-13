---
type: rule
status: in force
---
# The Doors Import Nothing

A WebAssembly module the page or a room's host loads imports nothing from its host, stays within its size budget,
and holds no path of the machine that built it.

## Why

A module that imports nothing reaches no clock, no random number and nothing of its host, so what it computes is the
same everywhere ([[The Rules Agree to the Bit]]). A budget of about twice its size when set shows at once when a
change drags in more than it needs ([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]).
The modules ship in the public page: a path from the builder's home would publish their user name, and would make the
bytes differ from one machine to the next.

## How it is checked

`cargo xtask wasm`, the second step of `cargo xtask check`, after the messages' code, reads each module's imports and
its size ([[Running the Checks]]). It builds with the crates' downloads (`CARGO_HOME`), the toolchain (`RUSTUP_HOME`),
the toolchain's library source and the checkout remapped to neutral names (`--remap-path-prefix`), so a module is the
same bytes on every machine, and refuses a module that still holds one of those folders or the home folder.
