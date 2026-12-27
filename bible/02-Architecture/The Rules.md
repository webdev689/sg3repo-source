---
type: system
status: live
code:
  - crates/rules/src/lib.rs
  - crates/roots/src/lib.rs
  - crates/mission/src/stage.rs
  - client/src/platform/missionStage.ts
  - client/src/platform/introStage.ts
  - crates/door/src/lib.rs
  - crates/xtask/src/wasm.rs
  - shared/doors.ts
  - clippy.toml
---
# The Rules

What every part of the game that steps agrees on: the tick, and the fingerprint its runs are held to. The room runs the
game as the one authority, and each browser runs the same steps again to show its own moves at once. They come out the
same to the bit wherever they run, so the room never has to correct a prediction made with the same inputs
([[The Rules Agree to the Bit]]). What steps is the mission ([[The Hollow Orbit's Parts]]).

## How it works

- The rules tick `TICK_HZ` times a second (60), and any timer counts ticks. `cargo xtask schema` writes the rate for
  TypeScript along with the recovery reach and lift, set-down and revive durations in `generated/messages/ts/rules.ts`.
- `mission::json::Fingerprint` is FNV-1a over the state as the mission writes it, each number by its eight
  little-endian bytes rather than its digits: what the mission pins its agreement's run to. The rules crate builds
  without the standard library and depends on nothing.
- A mission tells the shared systems what it wants through its stage (`mission::stage::Stage`), which the run
  carries and each step of the mission sets. A system reads the stage and never asks which step the run is at
  ([[The Intro Stays Contained, and Its Systems Carry Over]]). The page has its own (`platform/missionStage.ts`), which
  the intro's table fills from the run's step (`platform/introStage.ts`).
- Each crate that steps builds without the standard library and depends on `libm` for its maths, with its `arch`
  feature off, so every target takes the same software path. A square root is the machine's own (`crates/roots`), which
  every machine rounds the same: in software it costs many times as much, and a full fight takes one to two thousand a
  tick. The lint refuses `libm::sqrt` (`clippy.toml`). Each crate is pure: no clock, no random number, nothing of the
  platform.

## Through WebAssembly

- The `door` crate holds the memory a door hands across: `reserve` and `release` for bytes JavaScript writes into,
  and `hand_over`, which hands bytes of any length out as one number, the address in its high 32 bits and the length
  in its low 32. With the code flatc writes, it is the only code that makes or reads raw memory.
- The mission has its door for the page, `mission-wasm`, and the room has `room-wasm`, which holds the mission too.
  Whoever loads a module checks its exports by name and kind (`shared/doors.ts`); the room's host also checks the
  protocol in `room.wasm`'s layout against the one it was built with.
- The page reads a mission's state as JSON each tick, which costs a lone player's page more than the rules' own tick,
  so the text has only what the page draws or says; the fingerprint is over the rest too (`Writer::unseen`). The marks
  on the ground are left out while they stay as the page last read them, and it puts back those it kept
  (`rules/missionWasm.ts`). `MissionState` (`rules/mission.ts`) is its one type, which the drawing's `Run` is made
  from; `game/writtenState.test.ts` plays the opening and each kind of mission and has the compiler hold the states
  met there to that type, so a field that none of its runs reaches goes unchecked.
- `cargo xtask wasm` builds them for release into `generated/wasm/` ([[The Doors Import Nothing]]). The toolchain's
  library source, where rust-src is installed, is written as `/rustc/` and the compiler's commit, as a toolchain
  without it writes it, so the bytes are the same either way.

## Limits

- The page's side is tested in Node's engine. A browser's engine runs it only when the game is played.
