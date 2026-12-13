---
type: system
status: live
code:
  - crates/rules/src/lib.rs
  - crates/rules/src/probe.rs
  - crates/rules/src/layout.rs
  - crates/rules/src/agreement.rs
  - crates/rules/tests/agree.rs
  - crates/rules/agreed.txt
  - crates/door/src/lib.rs
  - crates/rules-wasm/src/lib.rs
  - crates/xtask/src/wasm.rs
  - client/src/rules/rules.ts
  - shared/doors.ts
  - clippy.toml
---
# The Rules

The game's rules: the room runs them as the one authority, and each browser runs them again to show its own moves at
once. They come out the same to the bit wherever they run, so the room never has to correct a prediction made with
the same inputs ([[The Rules Agree to the Bit]]).

## How it works

- `rules::step` takes a state and the controls held, and returns the state one tick on. It is pure: no clock, no
  random number, nothing of the platform. The rules tick `TICK_HZ` times a second (60), and any timer counts ticks.
- The crate builds without the standard library and depends on `libm` alone, with its `arch` feature off, so every
  target takes the same software path for its maths.
- For now the rules move one thing, the probe: a point with a velocity, pushed by two control axes. Its numbers in
  `probe.rs` are placeholders, not game design, and go when the owner sets how things move.
- Controls are held to range where they enter: an axis that is no number counts as 0, and one past 1 or -1 as that
  end. A speed whose square would overflow is scaled down before it is held to the top speed, so a finite state
  always steps to a finite one. In a debug build, every state a step returns is checked to be finite.
- `layout.rs` lays each type out as 64-bit floats in a fixed order. That is how a state crosses a WebAssembly door,
  what a fingerprint is taken over (FNV-1a over each float's little-endian bits), and what `cargo xtask schema` writes
  out for TypeScript as `generated/messages/ts/layout.ts`.
- `agreement.rs` holds a scripted run that drives the probe every way the rules act, and a sweep where the script
  never goes, each case stepped once. The sweep starts with rows at the edges where the rules compare: a probe one
  step leaves at exactly the stopping speed, one it leaves at exactly the top speed, and the axes 0 and -0, 1 and -1,
  a float either side of 1, and the smallest normal number. Then come 256 probes and controls drawn from a fixed seed
  (SplitMix64) at scales spread over the orders of magnitude a float holds, down below the smallest normal number:
  axes that small, far positions, and speeds whose square overflows. Their fingerprint is pinned in
  `crates/rules/agreed.txt`, and it is part of the protocol's version ([[Messages]]), so a change to what the rules do
  to any of these moves it. A change that none of them meets, such as one only at numbers between those drawn, does
  not.

## Through WebAssembly

- The `door` crate holds the memory a door hands across: `reserve` and `release` for bytes JavaScript writes into,
  and `hand_over`, which hands bytes of any length out as one number, the address in its high 32 bits and the length
  in its low 32. With the code flatc writes, it is the only code that makes or reads raw memory.
- `rules-wasm` is the rules for the page. It exports `reserve`, `release`, `rules_step` and `rules_layout`. The page
  reserves one exchange buffer for good, writes a probe and its controls into it, steps them, and reads the next probe
  from the same bytes, through a fresh view each time, as the memory may grow (`client/src/rules/rules.ts`). At load it
  checks the module's exports by name and kind, and `rules_layout` against the layout it was built with.
- A test runs the agreement's scripted run and sweep, as `cargo xtask schema` writes them out, through the page's
  door and reaches the fingerprint pinned in `agreed.txt`, so the page's side agrees to the bit with the room's
  ([[Prediction]]). Another holds the room's WebAssembly to it: a player sends the script's controls and then the
  sweep's, from rest, and after each input the room's snapshot puts their body where the page's door steps it, to the
  bit. No player's body goes where the sweep's far probes and huge speeds are, so no test steps those in the room's
  module.
- `cargo xtask wasm` builds this module and the room's for release into `generated/wasm/`
  ([[The Doors Import Nothing]]). The toolchain's library source, where rust-src is installed, is written as
  `/rustc/` and the compiler's commit, as a toolchain without it writes it, so the bytes are the same either way.

## Limits

- The probe stands in for the movement the owner has not set.
- The page's side is tested in Node's engine. A browser's engine runs it only when the game is played.
