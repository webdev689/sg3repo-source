---
type: system
status: live
code:
  - crates/mission/src/navigation.rs
  - crates/mission/src/navigation/bake.rs
  - crates/mission/src/navigation/triangles.rs
  - crates/mission/src/navigation/tiles.rs
  - crates/mission/src/navigation/stream.rs
  - crates/mission/src/navigation/flow.rs
  - crates/mission/src/navigation/planning.rs
  - crates/mission/src/foes/mesh.rs
  - crates/mission/src/foes/routing.rs
  - crates/mission/src/traversal/grip.rs
  - crates/mission/examples/navigation.rs
---
# Adaptive Navigation

Stargrim builds a walkable surface inside the mission rules. It uses the same tick on the page and in the room
([[The Rules]]). The earlier port stays removed ([[The Navmesh Port Is Taken Out]]).

## A new environment

1. Give `TileMap::new` a world rectangle, a body and a tile side in cells. Points are metres in the order east,
   south, up. Mission coordinates enter as `[x, z, height]`. The same body dimensions apply at every seam.
2. Feed the collision geometry. `Terrain` samples a floor and can exclude voids and fence off narrow edges.
   `Triangles::new` takes indexed collision faces with upward winding for walkable surfaces. It omits the ground
   plane, so a cave can have several floors and a bridge can span a void. A mixed world supplies chunks touching
   `TrianglePatch::bounds`, including the margin around the tile, through `Terrain::triangles`.
3. Give `Stream::sync` the complete current set of blocks, ramps and solids without walkable tops. Mark both the
   old and the new area of edited terrain or triangles with `dirty`. `focus` retains the active rectangle and
   its margin. `advance` builds a fixed number of tiles. Changed tiles close immediately. Failed tiles stay shut.
4. Resolve a foot position with `cell`. A column can hold many floors. Its layer index is local to that column.
   Use `neighbour` to cross an edge. Each direction must agree on the other end and fit under both ceilings.
   Clearance rounds the radius out to whole cells. Reduce cell size for narrow passages.
   `NavMesh::new` merges adjacent level cells into convex faces with reciprocal neighbours. Its islands answer
   geometric connectivity questions. The Mesh overlay shows these faces and the rebuilt tiles.
5. Share a `Flow` per destination and travel policy. The reverse search in `begin` publishes settled costs as
   `advance` works. `from` prices destinations from a single start. A diagonal needs both ways around the corner.
   `Travel::zone` excludes a height band or raises its cost. `connect` accepts directed crossings that the caller
   has verified. Recheck crossings and start a new search when the movement rules or travel policy change.
6. After loading the relevant tiles, use `planning::validate` on the spawns, ordered goals and extraction, or
   `check_stage` on each state of a gate. Both return specific missing, blocked or disconnected endpoints.
   `survey` and `position` use the caller's sight test and squad reservations to score reachable cover and flanks.

## The Hollow Orbit

- The wreck reads the lane, incline, traversable sills, live doors and intact panels. The yard tracks barricades
  and crater footprints. The Keel supplies its own hull and fixtures for clearance tests. Visual scenery without
  collision has no standing surface. Sol Court keeps its client guide.
- Husks and skitterlings share gallery detours. Riflemen use the yard field on obstructed rally approaches.
  Last sightings, suppression, strafing, attack patterns, cover smashing and final body collisions remain local.
  The Bulwark and its brood keep their arena movement. The Panther profile only measures upright hull clearance.
- A run works on one 32 by 32 tile and at most 512 search entries per tick, with quarter-metre samples. A moving
  chase can keep a completed approach while the next search advances. A geometry edit invalidates both. Until
  a direction is ready or beyond the active window, gallery pursuit can use the metre grid. A completed search
  with no route to a mapped body means hold. Restarting a checkpoint drops the working set.
- The player uses continuous collision, independently of enemy routes. Jump checks movement and facing. Keep
  pressing toward an edge during a jump, fall or boost to catch it. A second jump can still ignite the pack.
  The landing needs shoulder clearance, supporting ground, overhead space and permission to enter that part of
  the mission. A broken support releases the grip. The existing motion record drives both poses and prompts.

## Inspection

Run `cargo run --release -p mission --example navigation -- ../Stargrim-Navigation.html` at the project root.
The standalone survey replays the Rust fields for four areas and six profiles. Set `STARGRIM_REFERENCE` to the
staged art root for the approved fonts and logo. The probes follow independent routes. They do not simulate combat.
The fire and lockdown zones are test inputs. The breach, bridge and orbital strike use mission geometry.
