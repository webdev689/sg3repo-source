---
type: system
status: live
code:
  - crates/navmesh/src/lib.rs#NavMesh
  - crates/navmesh/src/lib.rs#Walker
  - crates/navmesh/src/ground/mod.rs#Terrain
  - crates/mission/src/foes/mesh.rs#bake
  - crates/mission/src/foes/navigation.rs#footing
  - crates/mission/tests/mesh.rs
---
# The Navmesh

Where a foe can walk, and the way there: No Shores' navmesh as a crate of its own, `crates/navmesh`, baked from each
level's own geometry ([[The Navmesh Comes Over From No Shores, Built From Stargrim's Own Levels]]). The port's record
is [[The Navmesh and Its Bake]].

## How it works

- A bake voxelises a level's ground and blocks, keeps the floor a body fits on, erodes it by the body's radius and cuts
  it into convex polys. A path is an A* over the polys, pulled taut into its corners. Obstacles laid at run time block
  the polys they touch. Shooter spots, and links for climbs and drops, come with it.
- The crate knows no game. A level gives it a `Terrain`, the ground's height and where it holds ground, and its
  blocks. A game that wants climbs and drops linked gives it a `Walker`: its own rules for a body crossing.
- Like the mission, it builds without the standard library, takes its maths from `libm` and sums in a fixed order, so
  it bakes and paths the same to the bit in the room and in the page ([[The Rules]]). It is part of what the mission
  is built from, so a change to it moves the protocol's version ([[Messages]]).

## The Hollow Orbit's wreck

- `mission::foes::mesh::bake` bakes the galleries from what ChatGPT's grid, `foes/navigation.rs`, reads: the passages'
  lane is the floor, a ledge is a ramp a foe walks over (`footing`), and the run's hull walls, sealed doors and
  standing cover are blocks. An anchor in the lane every ten metres keeps each part of the galleries a foe can be in.
- A bake is the run as it stands: the demolition plate, the turbine's well, the pressure shutter, the fallen cargo
  rack and each cover panel are in it as the run has them.
- Its tests hold the same bake twice, a chase between the galleries through the central doorways, the ledges walked
  over where the ribs leave no way round, and the sealed doors parting the galleries until they open.
- Tested offline: a bake takes about 0.22 s natively and 0.24 s in WebAssembly, and both give the same paths to the bit.
- **Nothing in play paths on it yet.** The wreck's foes chase on ChatGPT's grid, and whether they move to the navmesh
  is the owner's to say. On four chases side by side, the two routes came within about 2.5 m of each other.

## Before it steers a foe in play

- A bake is far longer than a tick (16.7 ms). Bake each state of a level's walls once, or a slice a tick with
  `Baking::step`, and lay cover that breaks as obstacles rather than bake again.
