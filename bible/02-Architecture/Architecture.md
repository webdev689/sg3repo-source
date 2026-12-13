---
type: system
status: live
code:
  - crates/xtask/src/checks/layers.rs#LAYERS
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

The client is two threads, and its code sits in layers that import only downward
([[The Client Has One-Way Layers]]):

| Layer | Runs in | Does |
|---|---|---|
| `page` | The page | Hears the player, plays sound, shows the canvas and the lines the player reads |
| `platform` | Both | The messages between the threads, and what the game may ask of the page |
| `gpu` | The game thread | Draws with WebGPU |
| `game` | The game thread | Runs the frames and holds the world |

- [[The Game Thread]]: the game in a worker, and what the page does for it.
- [[GPU Drawing]]: how the game thread draws.
- The server, as the only authority, and prediction, with the game's rules in Rust run in the browser too, are the
  `net` and `rules` layers; they come next. Accounts come with them.
