---
type: system
status: planned
code: []
---
# Architecture

The core Stargrim is built on, which comes first before anything else
([[Stargrim Is a Shared Space Action RPG, Built Architecture First]]). It comes over from No Shores, refined, one pick
at a time ([[Porting from No Shores]]).

## What the owner requires of it

- **The server is the only authority.**
- **Multi-threaded.**
- **The GPU does the heavy work**, not the CPU.
- **All of No Shores' performance work** comes over, refined.

## How it works

Each part has its own note:

- [[The Rules]]: the game's rules, the same to the bit in the room and in every browser, and the WebAssembly doors
  they are called through.
- [[The Room]]: the one authority over a shared space, which takes each player's inputs in order and sends each the
  snapshot built for them.
- [[Messages]]: every message between a browser and its room, one schema for each direction, with the protocol's
  version that turns away a page built on another.
- [[Accounts]]: sign-in on its own Worker over D1. Every player starts as a guest; a room learns who joins through a
  one-time ticket, never the player's token.
- [[The Server]]: the rooms online, a Durable Object for each, behind a Worker that turns away each join no room
  would take; the same host runs the room a player plays alone.
