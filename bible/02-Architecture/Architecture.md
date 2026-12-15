---
type: system
status: live
code:
  - crates/xtask/src/checks/layers.rs#LAYERS
---
# Architecture

The core Stargrim is built on, which comes first before anything else
([[Stargrim Is a Shared Space Action RPG, Built Architecture First]]). It comes over from No Shores whole and
refined ([[Porting from No Shores]]).

## What the owner requires of it

- **The server is the only authority.**
- **Multi-threaded.**
- **The GPU does the heavy work**, not the CPU.
- **All of No Shores' performance work** comes over, refined.

## How it works

The client is two threads, the page's and the game's, and a third when a player plays alone: the room's own worker.
Its code sits in layers that import only downward ([[The Client Has One-Way Layers]]):

| Layer | Runs in | Does |
|---|---|---|
| `page` | The page | Hears the player, plays sound, shows the canvas and the lines the player reads |
| `platform` | Both | The messages between the threads, and what the game may ask of the page |
| `rules` | The game's, the testground's and the testspace's threads | The walker and combat, and the flight, through their WebAssembly doors |
| `net` | The game's, the testground's and the testspace's threads | Reaches the room, signs in, predicts the player's moves, on foot or in a ship |
| `gpu` | The game thread | Draws with WebGPU |
| `game` | The game thread | Runs the frames and holds the world |
| `room` | Its own worker | The room a player plays alone, in the game, the testground or the testspace |
| `forge` | The testground's and the testspace's threads | Stacks the forge's strips into a figure, and reads the ship's sheets |
| `testground` | The testground's thread | The testground: its course, its figure, the others in its room and both views ([[Testground]]) |
| `testspace` | The testspace's thread | The testspace: the ship and the others' in its room, the drones and the sky ([[Testspace]]) |

Each part has its own note:

- [[The Game Thread]]: the game in a worker, and what the page does for it.
- [[GPU Drawing]]: how the game thread draws.
- [[The Rules]]: the tick and the fingerprint every part that steps agrees on, the same to the bit in the room and
  in every browser, and the WebAssembly doors combat (with the walker) and the flight are called through.
- [[The Room]]: the one authority over a shared space, which takes each player's inputs in order and sends each the
  snapshot built for them.
- [[Messages]]: every message between a browser and its room, one schema for each direction, with the protocol's
  version that turns away a page built on another.
- [[Accounts]]: sign-in on its own Worker over D1. Every player starts as a guest; a room learns who joins through a
  one-time ticket, never the player's token.
- [[The Server]]: the rooms online, a Durable Object for each, behind a Worker that turns away each join no room
  would take; the same host runs the room a player plays alone.
- [[The Connection]]: how the game reaches its room, online or alone, signs in, and holds on to it.
- [[Prediction]]: the player's own moves shown at once, corrected by the room's word, and everyone else drawn between
  the room's snapshots.
