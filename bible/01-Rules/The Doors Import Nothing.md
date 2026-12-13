---
type: rule
status: in force
---
# The Doors Import Nothing

A WebAssembly module the page or a room's host loads imports nothing from its host, and stays within its size budget.

## Why

A module that imports nothing reaches no clock, no random number and nothing of its host, so what it computes is the
same everywhere ([[The Rules Agree to the Bit]]). A budget of about twice its size when set shows at once when a
change drags in more than it needs ([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]).

## How it is checked

`cargo xtask wasm`, the last step of `cargo xtask check`, reads each module's imports and its size
([[Running the Checks]]).
