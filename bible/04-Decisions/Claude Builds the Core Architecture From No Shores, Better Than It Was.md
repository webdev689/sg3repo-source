---
type: decision
date: 2026-12-13
status: in force
---
# Claude Builds the Core Architecture From No Shores, Better Than It Was

Shown No Shores' core in five parts, each a port of its own:

1. The game thread: the game runs in its own background thread, so the page itself only handles keys, mouse, sound
   and saving.
2. GPU drawing: WebGPU only; the GPU does the heavy drawing work, not the processor.
3. The server: the server is the only authority. Players join rooms, and both sides read their messages from one
   shared definition, so they can't drift apart. A client on the wrong version gets reloaded.
4. Prediction: the same game rules run in the browser, so moves feel instant, and the server corrects them.
5. Accounts: sign-in.

The owner answered:

> "1. I want you to do all of this. Take your time, be as detailed as possible, and make this even better than what
> we are porting. 2. When finished do a deep comprehensive audit 3. When finished with that do a 2nd deep
> comprehensive audit. This is your baby. Nail the foundational archetecture, be as detailed as possible and come
> back when this is finished in full."

## What it settles

- All five parts of No Shores' core come over, as they were shown: the game thread, GPU drawing (WebGPU only), the
  server, prediction and accounts.
- Each is built better than No Shores has it, not copied.
- The work is checked by two deep audits, one after the other, before it goes to the owner.
- The engineering calls within the five parts are Claude's, each listed below.
- The game's design stays the owner's: that is the standing rule (`CLAUDE.md`), not something this answer says.

## Claude's calls

Each is the owner's to change.

Those of the walker, dress, combat, ships and the testspace went with that code
([[Space Combat Goes, and the Codebase Is Cleaned Up for the Turn]]).

| Call | Where |
|---|---|
| One room host, the same code online (a Durable Object for each room) and alone (a worker beside the game) | [[The Server]] |
| A room learns who joins from a one-time join ticket, never from the player's session token | [[Accounts]] |
| Every player is a guest account from their first visit | [[Accounts]] |
| A room holds at most 16 players (`PLAYERS_MOST`), since the owner's number for Sol Court | [[The Intro Is Solo, Sol Court Holds 16, and Missions and a Vessel Hold Four]] |
| The rules step 60 times a second; a room sends its snapshots 30 times a second | [[The Room]] |
| The accounts' limits on each route, and a named session that lapses after 30 days unseen | [[Accounts]] |
| Messages in FlatBuffers, one schema for each direction | [[Messages]] |
| The accounts and the rooms served at their `workers.dev` addresses (`workers_dev: true`); the site and the bot have since had addresses at stargrim.com | [[Deploying]] |
| D1's numbered migration names (`0001_accounts.sql`) | [[The Repo Checks]] |
| The rooms' limits: joins a minute, each socket's token bucket, the most ticks a late timer catches up, and the wait for a hello | [[The Server]] |
| How many places one network holds in a room, a placeholder (an open question) | [[The Server]] |
| A join ticket lasts a minute | [[Accounts]] |
| Housekeeping on the hour by a Cron Trigger, and a guest unused for 30 days deleted | [[Accounts]] |
| An account keeps the 20 sessions it used last | [[Accounts]] |
| The accounts answer only the game's pages, the origins in `PAGES` | [[Accounts]] |
| The game thread saves in IndexedDB itself | [[The Game Thread]] |
| Online only with rooms and accounts on this machine's loopback address, until [[Everything Merges and Deploys]] | [[The Connection]] |
| Joining again waits 1, 2, 4 and 8 seconds, then 15 | [[The Connection]] |
| The room steps the walker on the testground's course in place of the probe | [[The Room]] |
| A dress crosses as text its page writes, at most 256 bytes of printable ASCII, shown at most once a second | [[The Room]] |
| A page draws each part of another's dress it does not know as the first figure's | Testground |
| Combat's times are whole ticks: a draw's frame six, the blade's blow at tick 18 of 45, the reload 114, the sights 20 | Combat |
| The page reaches the walker and combat through one WebAssembly door, `combat.wasm` | Combat |
| The input carries the look's tilt, an ask and the weapons' buttons as bits | [[Messages]] |
| A fighter's arms that combat cannot hold are refused where they enter, in the room and the page | Combat |
| One room holds players on foot and in ships, as No Shores' holds them ashore and at sea; the hello says which a player joins as | [[The Room]] |
| A pilot's own world, but for its hits, and others' crafts send only the numbers that changed since the snapshot the page holds, exact; worlds are kept only with the ticks a snapshot goes out on | [[Messages]] |
| A ship's input carries its six axes and its buttons as bits, in a vector of its own; a message holds at most 8 inputs of either kind | [[Messages]] |
| The testspace draws its own ship carried on from the predicted world, as before, off it by what is left of the room's correction, eased as a walker's | [[Prediction]] |

Links: [[Architecture]], [[Porting from No Shores]], [[Stargrim Is a Shared Space Action RPG, Built Architecture First]]
