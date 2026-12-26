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

The client is two threads, the page's and the game's, with a third when a player plays alone, the room's own worker,
another from the first press on, which makes the voices of the lines, and one more from the first mission on, which
composes the planets' music ([[The Planets' Music and Air]]).
Its code sits in layers that import only downward ([[The Client Has One-Way Layers]]):

| Layer | Runs in | Does |
|---|---|---|
| `page` | The page | Hears the player, plays sound, shows the canvas and the lines the player reads |
| `platform` | Both | The messages between the threads, what the game may ask of the page, and how both size and scale a picture |
| `rules` | The game thread | The mission's rules, through their WebAssembly door |
| `net` | The game thread | Reaches the room, signs in, and holds the player's run to the room's |
| `gpu` | The game thread | Draws with WebGPU |
| `mission` | The game thread | Draws The Hollow Orbit and its HUD, as ChatGPT built them |
| `game` | The game thread | Plays the mission: its loop, its input, and the frames it draws |
| `room` | Its own worker | The room a player plays alone |
| `music` | Its own worker | Composes a planet's music and plays it into samples, a part ahead of the page |
| `speech` | Its own worker | Makes the voice of each line a character says, so the page goes on hearing the player |

The page hosts the input, the menus, the sound, the pointer's lock and the title film. The game's thread runs the
mission and draws into the canvas and the 2D layer's canvas over it, and the two speak in `ToGame` and `ToPage`
messages. The worker starts as the page loads. While the opening plays it loads its code, then as much of what the game
boots with as the film can spare the link for, and the title's start hands the game `begun`.

Each part has its own note:

- [[The Game Thread]]: the game in a worker, and what the page does for it.
- [[GPU Drawing]]: how the game thread draws.
- [[Performance]]: what runs on which thread, what a frame never does, and how its cost is measured.
- [[The Rules]]: the tick and the fingerprint every part that steps agrees on, the same to the bit in the room and
  in every browser, and the WebAssembly door the mission is called through.
- [[Adaptive Navigation]] covers walkable geometry, tile updates, shared pursuit and player grip checks.
- [[The Room]]: the one authority over a shared space, which steps each player's run of the mission with their inputs
  in order and answers each with its run's fingerprint.
- [[Messages]]: every message between a browser and its room, one schema for each direction, with the protocol's
  version that turns away a page built on another.
- [[Accounts]]: sign-in on its own Worker over D1. Every player starts as a guest; a room learns who joins through a
  one-time ticket, never the player's token.
- [[Friends and Companies]]: friends, blocks, and Companies of up to four who play together.
- [[The Server]]: the rooms online, a Durable Object for each, behind a Worker that turns away each join no room
  would take; the same host runs the room a player plays alone.
- [[The Connection]]: how the game reaches its room, online or alone, signs in, and holds on to it.
- [[The Shared City]]: how up to 16 players see each other in Sol Court.
- [[The Shared Vessel]]: how a Company of up to four walks its leader's vessel.
- [[The Shared Mission]]: how a Company of up to four plays one mission.
- [[The Shared Orbit]]: how up to 50 players see each other's vessels around a planet.
- [[Prediction]]: the player's own run played at once in the page, and held to the room's by its fingerprint.
- [[The Art]]: the art, film and sound, out of Stargrim's own R2 bucket by the hash of each file's bytes.
- [[The Website]]: ChatGPT's page at `stargrim.com`'s root, its media from ChatGPT's pack.
- [[The Launcher]]: ChatGPT's page at `stargrim.com/launcher/`, with the update notes, which opens the game.
- [[The Discord Bot]]: Stargrim's Discord bot at `bot.stargrim.com`, and its panel at `stargrim.com/panel/`.
- [[The Desktop App]]: Stargrim for Windows, the Mac and Linux, around the game `stargrim.com` serves, updating itself.
