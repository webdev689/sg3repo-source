---
type: pick
status: ported
area: architecture
from:
  - crates/navmesh/src
  - crates/navmesh/tests
  - crates/movement/src/blocks.rs
  - crates/movement/src/heights.rs
  - crates/movement/src/terrain.rs
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# The Navmesh and Its Bake

No Shores' navmesh: where a foe can walk and the way there, baked from a course's blocks over its ground
([[The Navmesh Comes Over From No Shores, Built From Stargrim's Own Levels]]). How it works now: [[The Navmesh]].

## What comes over

- The whole crate: the bake in slices (the ground sampled, voxelised, eroded by the body's radius, split into regions,
  outlined and cut into convex polys), the links for climbs and drops, the shooter spots, the anchored bake and meshes
  joined, the A* with its taut corners and kept ways, the obstacles laid at run time, and the reach queries.
- Its tests, 64 of them, as Stargrim's own. Each bake comes out byte for byte as No Shores' over seven scenes.

## What is better

- It depends on no game's movement. What it read of No Shores' `movement` crate, the blocks, the heights and the
  ground's trait, is its own `ground` module, and the rules a link is laid by come in through `Walker`, which a game
  gives. Its tests step a body by a `Walker` of their own.

## What stays behind

- `tests/testground.rs`, which reads No Shores' Testground course and its JSON.
- No Shores' `movement` crate: Stargrim's foes move by the mission's own rules, and the wreck's foes neither jump nor
  drop, so the wreck bakes with no walker.
