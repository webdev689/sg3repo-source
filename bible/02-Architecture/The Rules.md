---
type: system
status: live
code:
  - crates/rules/src/lib.rs
  - crates/door/src/lib.rs
  - crates/xtask/src/wasm.rs
  - shared/doors.ts
  - clippy.toml
---
# The Rules

What every part of the game that steps agrees on: the tick, and the fingerprint its runs are held to. The room runs the
game as the one authority, and each browser runs the same steps again to show its own moves at once. They come out the
same to the bit wherever they run, so the room never has to correct a prediction made with the same inputs
([[The Rules Agree to the Bit]]). How a body moves is [[The Walker]]'s, its weapons and look [[Combat]]'s, and a ship
[[Flight]]'s.

## How it works

- The rules tick `TICK_HZ` times a second (60), and any timer counts ticks. `cargo xtask schema` writes the rate for
  TypeScript as `generated/messages/ts/rules.ts`.
- `rules::fingerprint` is FNV-1a over each float's little-endian bits, in order: what each crate that steps pins its
  agreement's run to. The rules crate builds without the standard library and depends on nothing.
- Each crate that steps builds without the standard library and depends on `libm` for its maths, with its `arch`
  feature off, so every target takes the same software path. Each is pure: no clock, no random number, nothing of
  the platform.

## Through WebAssembly

- The `door` crate holds the memory a door hands across: `reserve` and `release` for bytes JavaScript writes into,
  and `hand_over`, which hands bytes of any length out as one number, the address in its high 32 bits and the length
  in its low 32. With the code flatc writes, it is the only code that makes or reads raw memory.
- Each crate that steps has a door of its own for the page (`combat-wasm`, holding the walker too, and `flight-wasm`),
  and the room has `room-wasm`. At load the page checks a module's exports by name and kind (`shared/doors.ts`), and its
  layout against the layout it was built with.
- `cargo xtask wasm` builds them for release into `generated/wasm/` ([[The Doors Import Nothing]]). The toolchain's
  library source, where rust-src is installed, is written as `/rustc/` and the compiler's commit, as a toolchain
  without it writes it, so the bytes are the same either way.

## Limits

- The page's side is tested in Node's engine. A browser's engine runs it only when the game is played.
