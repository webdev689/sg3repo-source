---
type: pick
status: ported
area: architecture
from:
  - crates/room/src/lib.rs
  - crates/room/src/players.rs
  - crates/room/src/inputs.rs
  - crates/room/src/stepping.rs
  - crates/room/src/room_tests.rs
  - crates/room/src/fair_tests.rs
  - crates/room-wasm/src/lib.rs
  - crates/room-wasm/src/sent.rs
  - crates/room-wasm/src/snapshot_door.rs
  - crates/protocol/build.rs
  - crates/protocol/src/lib.rs
  - crates/protocol/messages.fbs
  - crates/xtask/src/checks/schema.rs
  - crates/xtask/src/checks/versions.rs
  - server/protocolVersion.ts
  - tools/schema.mjs
  - tools/install-flatc.sh
commit: 21f3122779106dd68a779512b04fe3e5fbfbebb3
---
# The Room and Its Messages

No Shores' room, the server's one authority over a shared space, and the messages a browser and a room trade
([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]).

## What comes over

- The room as logic its host ticks: join, leave, hold, numbered inputs taken in order, and the fair-play limits with
  their tests ([[The Room]]). The room here does not depend on the messages, so it is tested alone.
- Snapshots built for each player on the tick their screen showed, with only what changed. A snapshot also says when
  the room holds the player's inputs, so the page predicts as the room steps.
- The schema and the code flatc makes from it, with one schema, root and identifier for each direction, so neither
  side reads the other's message as its own ([[Messages]]).
- The protocol's version, taken over the schemas as flatc compiles them, so a comment never moves it, and over the
  rules' agreement fingerprint, so a change to the rules does.
- A pinned flatc with its checksum, held to the same version as the flatbuffers crate and the npm package. The code
  is made by `cargo xtask schema`, in Rust, and swapped in whole.
- The verifier held to two tables and the size of an honest message, and a message over 1 KiB refused unread.
- A door of eleven exports that answers with a short list of numbers.

## What stays behind

- Lag compensation, left for later: winding time back to judge what a player saw. The room keeps `seen` for it.
- Everything No Shores' room carries for its own game, and the exports, messages and tests for it.
- The hand-written TypeScript door: the page's side comes with the page.
