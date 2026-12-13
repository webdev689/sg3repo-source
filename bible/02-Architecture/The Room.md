---
type: system
status: live
code:
  - crates/room/src/lib.rs
  - crates/room/src/players.rs
  - crates/room/src/inputs.rs
  - crates/room/src/snapshots.rs
  - crates/room-wasm/src/lib.rs
---
# The Room

The one authority over a shared space: players join a room, send it their inputs, and are sent what it holds after
each tick. It runs [[The Rules]], and trusts nothing a player sends.

## How it works

- `room` is logic alone: no network, no clock, no messages. Its host lets players join and leave, hands it inputs,
  ticks it at the rules' rate and sends each player the snapshot built for them ([[The Server]]).
- A player's number starts at 1 and is never given twice while the room lives. A room holds at most `PLAYERS_MOST`
  players, a placeholder until the owner sets it.
- **Inputs** are numbered for each player and taken in order. One the room already has is passed over, so a page may
  send its recent inputs again on a lossy link; one that skips a number is refused. The numbers wrap past the largest.
- **Fair play.** Each tick steps a player's waiting inputs: at most `CATCH_UP` (3), and never more than the ticks
  since they joined plus `SLACK_TICKS` (6), so no one moves faster than the clock. At most `WAITING_LIMIT` (30) wait;
  past that the oldest are let go and counted as taken. A player whose inputs stop stands still with no control held,
  and time away is not banked: `resumed` starts their allowance again from the clock. The tick a player says their
  screen showed, `seen`, moves at most `SEEN_STEP` (4) a tick and is never older than `VIEW_LAG` (24) ticks.
- **Holding.** The host can hold a player's inputs: each is still taken in order, but played as no control held. The
  snapshot says so, so the page predicts the same.
- **Snapshots.** The room keeps the last two seconds of ticks and builds each player's snapshot on the tick their
  screen last showed: the bodies that changed since then, to the bit, their own always, and the players gone since.
  When that tick is not kept, the snapshot holds every body. Snapshots go out every `SNAPSHOT_EVERY` (2) ticks, 30 a
  second, while the rules step 60.
- Who sees whom is decided in one place, `view`; for now everyone sees everyone.
- A tick runs in a fixed order, listed on `Room::tick`, and each content system takes its own place in that list.

## Through WebAssembly

`room-wasm` holds one room for each instance and imports nothing. It exports `reserve`, `release`, `room_open`,
`room_join` (0 when full), `room_leave`, `room_hold`, `room_input`, `room_tick` (1 when snapshots are due),
`room_snapshot_for`, `room_welcome` and `room_layout` (the protocol, the most bytes a message may have, and how many
times a second the host ticks it).
`room_input` answers with a number:

| Number | Answer |
|---|---|
| 0 | Taken |
| 1 | Not a message to a room |
| 2 | Out of order: an input skipped one |
| 3 | No such player, or no room open |
| 4 | Too big: over the most bytes a message may have |
| 5 | Refused: a hello in another protocol |

Its tests drive two players through the door and check that each page's prediction equals its body in the room's
snapshots, to the bit.

## Limits

- No lag compensation: the room does not wind time back to judge what a player saw. `seen` is kept, held to range,
  for when it does.
- `PLAYERS_MOST` and the probe are placeholders.
