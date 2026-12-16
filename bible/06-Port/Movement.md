---
type: pick
status: ported
area: rules
from:
  - crates/movement/src/lib.rs
  - crates/movement/src/body.rs
  - crates/movement/src/floats.rs
  - crates/movement/src/step.rs
  - crates/movement/src/blocks.rs
  - crates/movement/tests/agree.rs
  - crates/movement/tests/moves.rs
  - crates/movement/tests/edges.rs
  - crates/movement/tests/walls.rs
  - crates/movement/tests/overhead.rs
  - crates/movement-wasm/src/lib.rs
  - client/src/rules/movementRules.ts
  - client/src/rules/movementRules.test.ts
  - client/src/player/others.ts
  - bible/05-Decisions/The Player Does Not Crouch, and C Lets Go.md
commit: 22d1dc55bfac06a3a84378ba83d5f8e4fb7b4dcd
---
# Movement

No Shores' movement rules: walking, running, crouching, jumping, mantling and vaulting over blocks
([[The Testground Brings the Forge Over for One Human in Outfits, in Grim Sci-Fi]]).

## What comes over

- Walking, running, jumping, mantling and vaulting, on flat ground and blocks, with No Shores' numbers kept as named
  constants: the paces, the jump and the pull, the body's size, the step, the settling before a jump, the mantle's
  reach and the vault's height and depth, and the time a way over a lip takes ([[The Walker]]).
- Steps up and down, sliding along a side, being pushed out of a block, slabs walked under, ceilings met, and the
  checks that keep a mantle or a vault out of and away from blocks.
- Its tests, as Stargrim's own: the moves, the edges and corners of a course, walls and overheads.
- The agreement run with its pinned fingerprint, and the WebAssembly door, in the shape the rules' have.

## What is better

- The crouch comes back, which No Shores had taken out: 1 m tall, No Shores' crouched height before, with a
  placeholder pace. Under something too low to stand the body stays crouched, and a jump there is refused.
- Every timer counts whole ticks at the rules' tick, so a mantle's or a vault's time is the same everywhere.
- Each body reads as a pose named by the move its drawing plays, and its progress over a lip, written by the walker,
  so the page has no movement logic of its own.
- A mantle caught from as far back as the look ahead reaches sets the body down on the top, where No Shores' set
  it down short of the lip and let it fall.
- The door refuses a step whose next body would not be finite, and a course with a block turned inside out.
- The scripted run shows every pose and goes over lips every way, and the sweep starts at each edge where the walker
  compares.

## What stays behind

- Climbing, hanging and shimmying; a lip too high to mantle is not held, and the body falls past it. Riding and its
  boost.
- Terrain, slopes, decks of heights, fences, platforms and the open sea's rim: the ground is flat.
- The grid that finds a body's near blocks: a course of a few hundred blocks is scanned whole.
- The gait skills lay on a body.
