---
type: pick
status: ported
area: architecture
from:
  - client/src/network/roomConnection.ts
  - client/src/network/roomAddress.ts
  - client/src/network/roomThread.ts
  - client/src/network/accounts.ts
  - client/src/network/snapshots.ts
  - client/src/network/prediction.ts
  - client/src/network/linkMeasure.ts
  - client/src/player/settle.ts
  - client/src/player/glide.ts
  - client/src/game/lateTicks.ts
  - client/src/game/rooms.ts
commit: 21f3122779106dd68a779512b04fe3e5fbfbebb3
---
# Prediction and the Connection

No Shores' link from the browser to its room, online or alone, with the player's own moves predicted and everyone
else drawn between snapshots ([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]). How it works
now: [[The Connection]], [[Prediction]].

## What comes over

- One link to the room whatever it is: a WebSocket online, a channel to a room on a thread of its own alone, with the
  same bytes.
- A guest made on first need, one for two asks at once, its session kept under the accounts it came from, and a
  one-time ticket before each join.
- The welcome's protocol checked, and a reload for a new build, once for each build.
- The closes read into a line and what follows: joining again after waits of 1, 2, 4, 8 and then 15 seconds, which
  start over once a join has held a minute, or not where the room would turn the player away again.
- A room silent too long let go and joined again, and no more inputs sent to a room the page has not heard from.
- Inputs numbered for each join, sent with the ones the room has not taken, and kept until it takes them.
- Snapshots laid over the one they name, with those built on one not held passed over.
- The room's word corrects the prediction by stepping again the inputs it has not taken; the correction is eased on
  screen, or shown at once when too far.
- Everyone else drawn between snapshots, a little behind, on a clock eased onto the snapshots', never past the newest.
- At most nine ticks for one long frame: 0.14 seconds of it, with the share of a tick carried.
- The link's lag, smoothed as TCP smooths its round trip, and its loss, in the `?perf` readout.

## What is better

- The page runs the room's own walker, the same crate built as WebAssembly, checked at load (its exports and its
  layout); a test drives the walker's pinned run through it to its fingerprint, and another holds the room's
  snapshots to it, to the bit ([[The Rules Agree to the Bit]]).
- A prediction the room's word agrees with, to the bit, is not stepped again: while the room agrees, a snapshot costs
  no step at all.
- Past the inputs a room can still take, a tick makes no input, rather than letting the oldest kept go, which would
  leave the prediction short of what the room still plays.
- Which rooms and accounts the game uses is chosen by the address only on this machine's loopback address, and the
  deployed pair is named in one place, empty until the game is deployed: no address carries the session to another's
  servers, and the repository names no host.
- The session's token lives in the game thread's store, never on the page.
- What follows each close is one table keyed by the rooms' own table of closes, so a close the rooms add does not
  compile until the game knows what to do with it; where the game stops, the player reads the rooms' own words.
- Every placeholder (the controls, the smoothing, the view's framing) is named so, in one place each.

## What stays behind

- Everything of No Shores' game the rooms carry beside a walking body: fights, gear, ships, the sea, characters,
  guilds, quests and the rest, with their messages. They come with the parts that need them.
- Rooms chosen by name or difficulty in the address, test rooms, and the room's opening work alone (a navmesh baked,
  a sea laid): Stargrim has one placeholder room ([[Which Rooms a Player Can Join]]).
- Sign-in on the page, and the accounts' other asks: they come with [[Accounts]]' open questions.
- The extra ticks a slow frame makes up on foot.
- Prediction of anything but the player's own body.
