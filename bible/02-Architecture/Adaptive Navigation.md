---
type: system
status: live
code:
  - crates/mission/src/navigation.rs
  - crates/mission/src/navigation/bake.rs
  - crates/mission/src/navigation/bake/diagonals.rs
  - crates/mission/src/navigation/triangles.rs
  - crates/mission/src/navigation/tiles.rs
  - crates/mission/src/navigation/stream.rs
  - crates/mission/src/navigation/flow.rs
  - crates/mission/src/navigation/planning.rs
  - crates/mission/src/foes/mesh.rs
  - crates/mission/src/foes/routing.rs
  - crates/mission/src/land/way.rs
  - crates/mission/src/land/hull.rs
  - crates/mission/src/land/near.rs
  - crates/mission/src/land/trail.rs
  - crates/mission/src/land/vertical.rs
  - crates/mission/src/land/layers.rs
  - crates/mission/src/squad/mind/steer.rs
  - crates/mission/src/vehicle/round.rs
  - crates/mission/src/conquest/armour/route.rs
  - crates/mission/src/conquest/armour/route/wheels.rs
  - crates/mission/src/vehicle/leaves.rs
  - crates/mission/src/foes/climb.rs
  - crates/mission/src/traversal/grip.rs
  - client/src/mission/scene/passage.ts
  - client/src/mission/crew/fieldPose.ts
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
   `TrianglePatch::bounds`, including the margin around the tile, through `Terrain::triangles`. Sampled terrain
   uses the steeper adjacent rise on each axis. Supply an actual step as a solid with a level top. A block
   or ramp touching part of a cell can obstruct a body. To support feet, the top must cover the cell centre.
3. Give `Stream::sync` the complete current set of blocks, ramps and solids without walkable tops. Mark both the
   old and the new area of edited terrain or triangles with `dirty`. `focus` retains the active rectangle and
   its margin. `sync` sorts changed snapshots and removes duplicates before comparing and baking them. Only
   geometry intersecting the map contributes. `advance` builds a fixed number of tiles. Changed tiles close
   immediately. A failed tile remains closed until a change or an explicit `dirty` request queues a retry.
4. Resolve a foot position with `cell`. A column can hold many floors. Its layer index is local to that column.
   Use `neighbour` to cross an edge. Each direction must agree on the other end and fit under both ceilings.
   Clearance rounds the radius out to whole cells. Every square under that footprint needs connected support
   on the same layer, with enough headroom for the centre's full standing height. This can reject tight fits.
   Reduce cell size for narrow passages.
   `NavMesh::new` merges adjacent level cells into convex faces with reciprocal neighbours. Its islands answer
   geometric connectivity questions. The Mesh overlay shows these faces and the rebuilt tiles.
5. Share a `Flow` per destination and travel policy. The reverse search in `begin` publishes settled costs as
   `advance` works. `from` prices destinations from a single start. A diagonal needs both ways around the corner,
   a shared vertical opening and a rise within a single step.
   `Travel::zone` excludes a height band or raises its cost. `connect` accepts directed crossings that the caller
   has verified. Recheck crossings and start a new search when the movement rules or travel policy change.
6. After loading the relevant tiles, use `planning::validate` on the spawns, ordered goals and extraction, or
   `check_stage` on each state of a gate. Both return specific missing, blocked or disconnected endpoints.
   `survey` and `position` use the caller's sight test and squad reservations to score reachable cover and flanks.

## A mission's own ground

A run that stands on a `Land` ([[Operations]]) uses none of the above. The land keeps its own ways, over its samples:

- **To the mission's own place** (`land/way.rs`), from everywhere, worked out once at the landing: the machine of a
  hold, the landing in open country. It also says which steps can be taken from each sample, and which samples can be
  reached at all.
- **To each soldier** (`land/near.rs`), from within 60 m of them, worked out again as they move, one of them a tick.
  Whatever is after a soldier, and whichever squadmate goes to them, takes it. From further off it comes straight on.
- **Between any two places** (`land/trail.rs`), for a band that sets out for somewhere or a squadmate far from theirs.
  Each leg of it can be walked straight. Where the search gives up a band stays, and a squadmate goes by the ways to the
  mission's own place, from where the two of them meet (`Land::trek`).
- **To somebody on another storey** (`land/vertical.rs`, over the decks of `land/layers.rs`): to the foot of the stairs
  in their building, then up or down its standing flights, for squadmates, pursuers and Conquest's soldiers alike, and
  down for whatever goes for the machine of a hold. A fall takes the way away. A floor's stairs are those that the place
  on it sees, else the nearest from whose head the floor runs on to there. An upper floor's own walls are gone round in
  half-metre steps, however wide it is, and a way that was not there is looked for again after 1 s at the soonest.
  A squadmate who walks never steps up over the side of a flight from the ground beside it (`Land::steps`), but takes
  a raised lane or a bridge as any ground. They walk past a point of their trail that a barricade, a closed crossing or
  a wreck stands on.
- **For a crew's vehicle** (`land/hull.rs`, `conquest/armour/route.rs`): a road for feet leads through gaps no hull
  fits. So each place a crew can be sent to has two roads of its own, for the Panther's and the Mastiff's width and for
  the Meerkat's, worked out once at the landing. Ground a hull only just fits, or a steep bank, counts four times its
  length. The Meerkat and Mastiff search nearby samples and take a clear straight approach where the road adds
  at most a tenth. The Panther searches up to nine 3 m legs, with 160 queue removals per search. A state records
  position, heading and direction of travel. Its arcs use the wheelbase and steering lock at 5 m/s with some lock
  in reserve. Each leg checks the oriented hull every 0.75 m against terrain, solids and other hulls, once the search
  comes to it. The driver follows the rear axle along the chosen legs, looking ahead only to the next change of gear.
  It normally reviews the route twice a second and checks the braking distance every tenth of a second. It takes
  full lock at 5 m/s, and half lock at 8.5 m/s within 2.5 m of a wall. A leg at full lock costs what its slower pace
  does, or a crew weaves. A crew whose road leads off behind it turns round where there is room, and backs only a short
  way. None is left standing:
  - Hard beside a wall it sets off with the room that it has. On a bank that no hull fits on, any vehicle goes back to
    the nearest ground that one does.
  - A gear that it could not leave in is not the first of its next plan.
  - Where no whole leg fits, it plans legs of 1.5 m, then of 0.75 m, 8 cm from a wall. Held up for 4 seconds, it takes
    the best of those moves, though none brings it nearer.
  A road keeps one distance for each four samples: measured offline in the room's own WebAssembly, that takes a mission
  2 to 6 MB more of the 128 MB a server shares between its rooms, where one for each sample took up to 20.
- **Round a vehicle** (`vehicle/round.rs`): the ways above know none. Whoever of the squad or of the Lattice has one
  before them makes for the corners of the hulls about them, by the shortest walk round them that nothing shuts. A
  squadmate who has walked 25 m and is not round squeezes by, as anybody on foot can. A creature is held there.
- **A Bulwark** (`foes/bulwark/field.rs`) takes none of these ways. It walks straight at whoever it sees, or a step to
  either side of what is in front of it, and no further than 16 m from its nest.

By the first two a body heads for whichever sample makes the whole way from there the shortest, of the four about it and
the next three after each, as far as it can walk to them straight (`Land::steer`). So a sample in a wall or across one
never leads it, and it does not go to and fro at a corner. The last of the way is straight.

A wall that breaks opens the first three where it stood, and only that part is worked out again. Shut gates turn none of
them aside, since creatures break them; a nest does, and its ground opens as it falls. Whether a body can walk straight
from one place to another (`Land::straight`) holds its whole height against every solid beside the line, so a handrail
stops it as a wall does.

The searches above ran here too at first, over half-metre cells about the player, and took four fifths of a mission's
tick; bots get out as often without them (measured offline).

## Over what stands in the way

The first three ways are along the ground. Getting up on things and down again is `foes/climb.rs`, for creatures and
soldiers alike ([[Every Enemy Climbs as the Player Does]]):

- **The hold is the pilot's own** (`Run::lip` in `traversal/grip.rs`), and so is the pull (`haul`, `pull`). Each asks
  with its own reach: a creature needs no room for boots on the lip, and goes for the lip the pilot stands at first.
- **After somebody up on something** a creature takes the face it comes to, up to where they stand and one pull more.
  From under a canopy it first comes out beside it.
- **On its way** it goes over things only where every step up is one pull, and the way round is half as long again and
  6 m more, or it is within 3 m (`Course` in `foes/throng.rs`).
- **Held up** below somebody, or on its way over something, for three looks, it tries further along: to one side, then
  the other, further each time.
- **Up on something** it treads on tops, drops off an edge with the pilot's own gravity, and is not kept to the ground
  (`tread`, `scale`).

Measured offline with a pilot standing still on each of 1,877 tops in 15 generated missions, and one creature sent after
them from one side, then from another: both kinds got to 1,865. Of the other 12, five are inside sealed towers, two up a
cliff, and two had no open ground to start from. A crowd comes from every side.

## The Hollow Orbit

- The wreck reads the lane, incline, traversable sills, live doors and intact panels. The yard tracks barricades
  and crater footprints. The Keel supplies its own hull and fixtures for clearance tests. Visual scenery without
  collision has no standing surface. Sol Court keeps its client guide.
- Husks and skitterlings share gallery detours. Riflemen use the yard field on obstructed rally approaches.
  An obstructed rifleman requests the field for half a second at a time. Other orders use local steering.
  If the pilot climbs a panel, a shared search leads to the open faces at its base. Skitterlings climb it from
  there. Husks break it. The controller still checks the final body position.
  The opening's Bulwark and its brood keep their arena movement. The Panther profile only measures upright hull
  clearance.
- A run works on one 32 by 32 tile and at most 512 search entries per tick, with quarter-metre samples. A moving
  chase keeps its loaded area while the action stays within the margin on each side. A completed approach
  can guide distant enemies while the next search advances. A geometry edit invalidates both; a tile arriving
  keeps both, and a new search starts once the working set has loaded. A pilot standing against cover, on a cell
  the clearance closes, roots the search on the nearest open cell within a body radius and a cell.
- Measured offline: a wave strung along the whole band holds up to 2.8 MiB of tiles and searches per run. A room online
  has one run, a player's own or a mission's. Cloudflare can run several rooms in one 128 MB isolate. That wave's ticks
  cost about 2.5 times what they did before, at most 0.3 ms each, and the scripted campaign about 30% more.
  Gallery pursuit can use the metre grid while waiting for a direction or outside the active window. A search
  that finishes with no route to a mapped body means hold. Restarting a checkpoint drops the working set.
- The player uses continuous collision, independently of enemy routes. Jump checks movement and facing. Keep
  pressing toward an edge during a jump, fall or boost to catch it. A second jump can still ignite the pack.
  The landing needs shoulder clearance, supporting ground, overhead space and permission to enter that part of
  the mission. Moving away from a face rejects its grab and prompt even with light stick input. A broken
  support releases the grip. Reachable mission barriers and panels supply the grips. Importing a floor alone
  does not add player grip collision. During a grab the crew sprite faces the landing while the camera stays free.
- The wrist and compass keep their shared visibility graph. The first leg can leave the pilot's supporting panel.
  A blocked route suppresses its direction and distance until a usable route returns.

## Inspection

Run `cargo run --release -p mission --example navigation -- ../Stargrim-Navigation.html` at the project root.
The standalone survey replays the Rust fields for four areas and six profiles. Set `STARGRIM_REFERENCE` to the
staged art root for the approved fonts and logo. The probes follow independent routes. They do not simulate combat.
The fire and lockdown zones are test inputs. The breach, bridge and orbital strike use mission geometry.

## Limits

- `navigation/planning.rs` and `navigation/polygons.rs`, which ChatGPT made with the rest, serve only the survey and the
  tests. They stay on purpose.
