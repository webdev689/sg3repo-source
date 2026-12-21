---
type: decision
date: 2026-12-21
status: in force
---
# The Navmesh Comes Over From No Shores, Built From Stargrim's Own Levels

> "I mean.. it would be a huge future proofing. No?"

> "Let's go ahead and do a full navmesh port and adapt it to stargrim"

The owner's answer when Claude advised that No Shores' navmesh wait for the first map beyond the wreck, since the
wreck's foes already find their way on ChatGPT's grid.

## What it settles

- **The whole navmesh comes over now**, as a crate of its own, for the maps and foes still to come.
- **It is adapted to Stargrim**: it bakes from a level's own geometry, the wreck's first, the same in the room and in
  the page.

## Not yet settled

- Whether the wreck's foes leave ChatGPT's grid for the navmesh. The owner picks once the two are seen side by side.

## Claude's calls

| Call | Where |
|---|---|
| The navmesh takes no game's movement: its ground and blocks are its own, and a game's rules for a crossing come in through `Walker` | `crates/navmesh/src/ground/mod.rs` |
| The wreck bakes from what the grid reads, the lane, the ledges' ramps and the run's walls and cover, so both read one wreck | `crates/mission/src/foes/mesh.rs` |
| The navmesh is part of what the mission is built from, so a change to it moves the protocol's version | `crates/xtask/src/protocol_version.rs` |

Links: [[The Navmesh]], [[What No Shores Already Has Comes Over Whole, Without Asking]]
