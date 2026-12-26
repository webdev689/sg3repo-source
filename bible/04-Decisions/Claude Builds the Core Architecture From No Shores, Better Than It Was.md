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
| Joining again waits 1, 2, 4 and 8 seconds, then 15 | [[The Connection]] |
| The input carries the look's bearing and tilt, and what is held as bits | [[Messages]] |

Links: [[Architecture]], [[Porting from No Shores]], [[Stargrim Is a Shared Space Action RPG, Built Architecture First]]
