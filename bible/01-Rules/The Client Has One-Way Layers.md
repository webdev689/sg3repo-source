---
type: rule
status: in force
---
# The Client Has One-Way Layers

Every script in `client/src/` sits in a layer folder, and imports only the layers its own may: no layer imports one
above it.

| Layer | Runs on | May import |
|---|---|---|
| `platform` | Both threads | Nothing |
| `rules` | The game's thread | Nothing |
| `room` | Its own thread, for the room played alone | Nothing |
| `page` | The page's thread | `platform` |
| `gpu` | The game's thread | `platform` |
| `net` | The game's thread | `platform`, `rules` |
| `game` | The game's thread | `platform`, `gpu`, `net`, `rules` |
| `forge` | The testground's thread | `platform`, `gpu` |
| `testground` | The testground's thread | `platform`, `gpu`, `rules`, `game`, `forge` |

The five entry points stand above every layer: `page/main.ts`, `game/gameWorker.ts` and `room/roomWorker.ts`, and the
testground's page and worker, `page/testground/main.ts` and `testground/testgroundWorker.ts`. Nothing imports them
but each other, as the page starts the game's worker, the game the room's, and the testground's page its worker. Any
layer may import `shared/` ([[Shared Code Imports Neither Side]]).

## Why

A layer can be read, tested and changed knowing only the layers below it, and the page's code never reaches into the
game's thread, nor the game's into the page. The core's engineering calls are Claude's
([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]).

## How it is checked

The layers check ([[Running the Checks]]), on every way a script names a module: `import`, `export … from`,
`import()`, a worker's `new URL(…)` and `import.meta.glob`. A script beside the layers, or in a folder the check does
not list, is refused: a new layer is added to its list, with its place, in the change that makes it.
