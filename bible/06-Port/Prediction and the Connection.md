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

No Shores' link from the browser to its room, online or alone, with the player's own run predicted
([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]). How it works now: [[The Connection]],
[[Prediction]].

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
- At most nine ticks for one long frame: 0.14 seconds of it, with the share of a tick carried.
- The link's lag, smoothed as TCP smooths its round trip, in the `?perf` readout.

## What is better

- The page steps the room's own rules, the same crate built as WebAssembly, and the two agree to the bit
  ([[The Rules Agree to the Bit]]), so nothing is corrected: the room answers with a fingerprint, and a page that came
  out otherwise joins again from its file.
- Which rooms and accounts the game uses is chosen by the address only on this machine's loopback address, and the
  deployed pair is named in one place, empty until the game is deployed: no address carries the session to another's
  servers, and the repository names no host.
- The session's token lives in the game thread's store, never on the page.
- What follows each close is one table keyed by the rooms' own table of closes, so a close the rooms add does not
  compile until the game knows what to do with it; where the game stops, the player reads the rooms' own words.

## What stays behind

- Everything of No Shores' game the rooms carry beside a walking body: fights, gear, ships, the sea, characters,
  guilds, quests and the rest, with their messages. They come with the parts that need them.
- Rooms chosen by name or difficulty in the address, test rooms, and the room's opening work alone (a navmesh baked,
  a sea laid): Stargrim has each player's own room and the city
  ([[The Intro Is Solo, Sol Court Holds 16, and Missions and a Vessel Hold Four]]).
- Sign-in on the page and the accounts' other asks, since brought over ([[Accounts]]), but for those that wait on
  [[Open Questions]].
- The extra ticks a slow frame makes up on foot.
- Snapshots, their smoothing, and corrections eased on screen.
