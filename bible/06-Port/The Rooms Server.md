---
type: pick
status: ported
area: architecture
from:
  - server/worker.ts
  - server/roomOpening.ts
  - server/joinRequest.ts
  - server/health.ts
  - server/budget.ts
  - server/address.ts
  - server/roomExports.ts
  - server/roomDoor.ts
  - server/roomDoorTypes.ts
  - server/roomNames.ts
  - server/roomTimes.ts
  - server/wasm.d.ts
  - server/wrangler.jsonc
  - server/budget.test.ts
  - server/health.test.ts
  - server/joinRequest.test.ts
  - server/roomDoor.test.ts
  - client/src/network/roomThread.ts
  - client/src/network/roomServe.ts
  - client/src/network/roomWorker.ts
  - client/src/network/roomThread.test.ts
  - client/src/network/roomServe.test.ts
commit: 21f3122779106dd68a779512b04fe3e5fbfbebb3
---
# The Rooms Server

No Shores' rooms online: a Worker with a Durable Object for each room's name, hosting the room's WebAssembly for the
sockets that join it, and a worker of the page's that runs a room for playing alone
([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]). How it works here: [[The Server]].

## What comes over

- A Worker that sends each join of `/room/<name>` to that name's object, refuses a name no room has before an object
  is made, answers `/health` for anyone, and takes a join it refuses to close it with a reason the page reads.
- A Durable Object on SQLite for each room, its sockets accepted the standard way, its room in memory.
- The room's ticks catching up a late timer whole, and snapshots sent after a fire's ticks.
- One account playing once in a room, the older socket closed; a full room refused plainly.
- A trap closing every socket and resetting the object; a message's size checked before the room reads it; a check
  of the module's exports as it loads; the door lending bytes through `reserve` and `release`.
- A room alone on a thread of its own, off the game's frames.

## What is better

- **One host for both.** The rooms online and the room alone run the same host in `shared/`, over a socket and a
  clock, and the room alone speaks the same bytes as one online. No Shores had a host for each, each with its own
  messages.
- **Nothing joins before sign-in.** A page says hello with a one-time ticket, which the accounts redeem; only then
  does the player join the room. No Shores joined first and named the player by a token sent later, the bearer token
  itself.
- **The Worker refuses more before any object is made**: a request that is no WebSocket, a page not allowed, a page
  built on another protocol, and joins past Cloudflare's counts for one address and one network. No Shores checked no
  page's origin, and counted no joins.
- **One network plays in at most a few places in a room**, an IPv6 address counted by its /48, so no one network
  fills a room. The places are judged once a player is signed in, so one taking back their own place from another tab
  or a dropped link holds no more, and the sockets that do not play yet are held to a few of their own. No Shores
  capped only one address's sockets waiting to sign in, which let one address play in every place.
- **Catch-up has a cap**: 6 ticks a fire, so a long stall is not run in one burst. No Shores caught up all of it.
- **A token bucket** for each socket, 120 a second with 120 at once, so no second takes more than 240. No Shores
  counted 240 in each second of the clock, so 480 could come across a second's edge.
- **One table of closes**, each in plain words, and the room's answers numbered once and held to the room's own by a
  test.
- **A room stops ticking when empty**, and holds no WebAssembly until its first join.
- **The host is tested on a clock moved by hand**, with the real `room.wasm`: catch-up, every refusal, and a trap.
- **The server imports none of the client's code**; what both need is in `shared/`
  ([[Shared Code Imports Neither Side]]).
- **`exports` declares the object**, not a migration list.

## What stays behind

- Every room of No Shores' world: the sea, nodes, runs, forests, the Dive, Breaches, outposts, homes and the Test
  Ground, with their names, openings, storage and alarms.
- Characters kept by the accounts, presence at sea, developers' powers, the bake's node files and test runs.
- Gear messages, words sent as text, and the count of messages taken sent back to the page.
- The rooms alone told and ticked by the game's thread through messages of their own.
