---
type: system
status: proposal
code:
  - client/src/mission/operations/cityPlan.ts
  - client/src/mission/operations/cityScene.ts
  - client/src/mission/operations/cityParts.ts
  - client/src/mission/operations/ramparts.ts
  - client/src/mission/operations/fieldDamage.ts
  - crates/mission/src/destruction/field.rs
  - crates/mission-wasm/src/field.rs
  - client/src/mission/operations/regions.ts
  - client/src/mission/operations/geography.ts
  - client/src/mission/operations/alignments.ts
  - client/src/mission/operations/scene.ts
  - client/src/mission/operations/deployments.ts
  - client/src/mission/operations/gallery.ts
  - client/src/mission/operations/groundMark.ts
  - client/src/mission/render/fieldShadows.ts
---
# Operations

R4 is an environment study. A region should be recognizable when a squad comes back for different orders.
The standalone survey uses the mission renderer. First Contact and the live mission flow remain unchanged.

## Enter Suture

Choose Suture, Fallen city, 4.19 km², seed 7242. The freight road passes between the two gate towers.
The opening measures 12 m across and 8.2 m high. Beyond it, the street crosses worn tram rails and
passes shuttered shops, shelters and balcony fronts. A pair of utility bridges feeds the rear blocks.
Look across the roofs for the damaged upper floors, service fans and antenna arrays. Ten building plots
share a seed with their collision volumes. The wall follows the road orientation even on mirrored sites.

The four corner bastions, gatehouse, main building shells and loading bay jambs are structural. Each of
the 36 intervening sections owns its parapet, railings, signal fittings and markings. Removing one takes
its fittings with it and opens the map outline, the sightline and the walking route at the same location.
The shutter has its own damage state. Behind it is a recessed receiving room with clearance down the centre.

### Check the breach

1. Choose **Test breach**. Fire four individual shots into one bay or use **Blast**. The intact neighbouring
   section and gate support should remain. Choose **Walk** and enter the gap.
2. Aim at the shutter or switch to **Receiving bay**. A second blast opens the room. The back wall stops
   a shot. Check **Roadside cover** next. Remove one end post with four taps. The centre remains supported
   until the opposite post falls. A frontal blast can destroy the exposed row at once.
3. Switch to **Outer verge** and blast the dirt. Ground depressions are 2.6 m in radius and at most
   0.36 m deep. Overlapping cuts use the deeper surface. The region retains up to 24 cuts. Roads, deep
   water, the gate approach and building foundations are protected.
4. Switch orders on the same region. The holes, rubble and craters persist. **Restore** clears the damage.
   Loading a different region or reloading the survey also starts undamaged.

### Connect the field

Use one mission Wasm instance built with the optional `operations` feature per active region. Register
`fieldParts(region)` through `FieldDamage` once, then pass that object to each new `operationScene`.
The survey builds this variant in `target/operations`. The standard `cargo xtask wasm` build keeps its
original export list. Keep the survey module separate from the standard mission module.

The Rust field shares SG3's panel damage, blast falloff, support checks, ray intersections and excavation
rules. The nearest solid face stops a shot. Pressure checks exposure before changing the target and its
neighbours. A sparse snapshot supplies damage and the impact point. The client reuses the mission's debris,
sparks and smoke, updates only affected terrain tiles and changes the perimeter and cover cache keys.
The field clock can run while the weather is held. Reduced motion settles debris immediately.

## Return to Briar

Choose Briar, Timberline, 4.19 km², region seed 7314 and order seed 1. Follow the road from insertion to the
pressure works and relay, then to the transmat. Compare 4.08 km by road with 191 m of climb against 3.50 km on foot
with 246 m of climb. Blocking the road with the largest impact on the walking route adds 237 m. The measurements
describe the paths. Travel time depends on future movement and vehicle tests.

Select Defense. The pressure works and its entrance still meet the road where the first route left them.
Advance orders to 2 to survey the relay perimeter instead. Select Linear and compare the surface headframe
to the landing 105 m beneath it. The underground camera follows haulage tracks past the pump siding to the seam.

## Generate the region

Call `generateRegion(province, seed, shape, radius)`. A 1,024 m half-width produces a 2,048 m square with 513
samples per axis. A 1,472 m half-width produces a 2,944 m square with 737 samples per axis. Both grids have
four-metre spacing. Each formation supplies a road network and a terrain profile. Rotation, noise, bends, junctions,
road grades, building plots, trails and parcel dressing depend on the seed. The six worlds can each use all eight
formations. The original `generateOperation` entry point remains available for R1 regression tests.

| World | Starting formation | Local details |
| --- | --- | --- |
| Briar | Timberline | Logging cuts, old growth, company farms, muddy wheel ruts and spore rain |
| Tern | Switchbacks | Snow line, exposed rock, a covered mountain pass and whiteouts |
| Mire | Archipelago | Salt margins, reeds, offshore loading equipment and wet causeways |
| Bastion | Impact basin | Impact rings, exposed strata, windblown grit and broken gravel shoulders |
| Rusk | Lava branches | Black basalt shelves, several hot channels and wind-driven ash |
| Suture | Fallen city | Buckled towers, crystal seams, overrun housing and airborne shards |

Rift canyon cuts a winding ravine between shelves. Sea cliffs puts a freight road on the high shelf and the
loading platform out at sea. Timberline, Switchbacks, Impact basin and Fallen city support entirely dry routes.

### Land use and weather

Height, slope, moisture, climate, existing growth and the orientation of the farms determine local cover.
Keep planting and outcrops clear of yards and roads. The substation feeds the pressure works. Power lines
cross ridges on poles that clear the local terrain. The landing queue, abandoned checkpoint, ruptured
freighter and halted tanker with burnt Panther escorts give the old supply line a history. Lattice spreads
beyond the occupied plots into the surrounding terrain.

The mission clock and order seed move a front across the surface. Wind, fog, cloud shade, precipitation and
visibility vary with position. Rain brings sheet lightning and runoff. Snow lingers behind the front.
Accumulation, wetness and potholes are visual. Fixed weather settings allow the same road to be inspected
under different conditions. Moon bearings come from [[Location Skies]].

### Roads and paths

Sample the curves by distance. Grade the approaches in both directions, then shape the ground around the
carriageway. Keep the bridge bed separate from its deck and level the building footprints. Nominal widths are
10 m for main roads and 7 m for service lanes. Pin the width at bridge ends and junctions. Vary the surviving
width and edges between them. The rough surface must still meet the cut on the outside of a bend.

| Surface | What to look for |
| --- | --- |
| Freight | Worn lane paint, repairs, roadside markers and power poles |
| Broken asphalt | Missing edges, cracks, chipped aggregate, patches and potholes |
| Gravel | Loose shoulders, compressed wheel paths and scattered stones |
| Twin track | Uneven ruts, a raised centre and vegetation reclaiming the margins |
| Causeway | Deck sections, abutments, piers and guardrails over water or lava |

Pedestrian paths search for a dry line over the same triangular surface, including the diagonal in each cell.
Where no dry trail can be found the survey routes walkers along roads. The planner minimizes distance for
the issued sequence. A closure removes one main link and draws barriers at its approaches.

## Reuse across missions

Call `deploy(region, mode, missionSeed)`. Terrain, roads, road wear, landmarks and trails stay shared. Site
priorities and the itinerary belong to the deployment. Its brief supplies an anchor, survey extent, weather
seed and optional road closure. The renderer caches permanent scenery by region and temporary dressing by orders.
A survey circle describes the area to inspect. It does not constrain movement.

| Survey | Area | Focus |
| --- | --- | --- |
| Operations | Whole region | Insertion, two primaries, two optional stops and extraction |
| Defense | 162 m radius | Pressure works or relay approach |
| Linear | 95 m surface radius | Mine entrance and its lower gallery |
| Assault | 233 m radius | Collapsed district, checkpoint or siphon |
| Survival | 134 m radius | Company housing or the evacuation queue |
| Boss hunt | 184 m radius | Dry hollow away from roads and buildings, with enclosing terrain |

## R3 detail and motion checks

R3 keeps the R2 survey and order coordinates. In the settlement look for awnings, balcony rails, roof equipment,
fenced vegetable plots, small trailers and damage on the service vehicles. The rock faces now follow local
slope and strata. The same region supports comparisons from ground level, the high pass and the offshore deck.

### Stable surfaces

- Place repairs, road markings, rain-filled holes and expansion joints in the road material. An
  independent panel can cut through a bend even when its corners clear the road.
- Clip footpaths, tyre marks and furrows to the grid and the diagonal of every terrain triangle before
  applying their clearance. Build the tunnel stripe as a section of the wall. Give each bridge one fascia
  per side and bed its piers using the height below the deck.
- Preserve the candidate sequence in each terrain cell. Keep all trees, outcrop faces and crystals fixed
  when switching detail at 542 m. Shrink short plants at their roots between 265 and 365 m, before their
  cell can drop them. The water outside the region follows the same tile edges as the inside.
- At a leaf edge, keep depth on the covered samples and blend the fraction of colour that transmits
  through them. With four samples and a bright sky behind a tree, rounding coverage alone made each
  step change the resolved colour by a quarter of the contrast.
- Bound each tile by the neighbouring heights and the longest rock overhang. Cull using the actual
  viewport. A shadow caster may still matter after it leaves the view. Release the old terrain buffers
  when changing regions, retain them while surveying the gallery or switching orders.

### Lighting and camera

The survey opts into the WebGPU field shadow pass. Its 2,048-square depth texture covers a 320 m window.
The projection advances in 20 m steps, exactly 128 texels. Depth and colour use the same snapped origin.
Sunlight reuses cached solid faces, road panels and the alpha silhouettes of trees. The map changes with
the light window, orders and barricades. Small branch motion and moving weather use the main colour pass.
It costs 16 MiB for the shadow depth surface. Existing scenes keep the default rendering path.

The gallery uses its own work lamps, including a smooth colour change near the pumps. The weather front
still moves on the surface. Hold weather freezes the clock and suppresses lightning during inspection.
Use the road slider to check grades through a curve. The position, pitch and heading all interpolate
between stations. A slow frame cannot skip several seconds of the camera path.

## Verification and integration

The R2 survey sampled 15 seeds for each of 48 world and formation combinations across both sizes.
It checked 720 regions, 4,320 deployment briefs, 11,958 road links, 1,740 links with spans, 2,547 trails
and 6,030 landmarks. All sampled road centres and edges cleared the terrain. The highest sampled road
grade was 17.6%. Removing each crossing in turn left the primary route connected. The standalone
review contains that original sweep and its results. R3 adds regression tests for cell identity,
shoreline joins, draped tracks, tunnel panels, supports, lighting, camera bounds and cache replacement.

The browser comparison uses the same resolution, seed, pose, time and clear weather in both versions.
Four views move 20 mm across the tile threshold. Four others move 1 mm along world X. Count pixels where
any colour channel changes by more than 16 on an eight-bit scale, then return to the original pose and
check exact RGB equality. This measures sensitivity to small motion, including real parallax, and cannot
establish that every seed and every GPU is free of shimmer.

In a playable pass, replicate the generator revision, world, formation, radius, both seeds, mode, weather
epoch and closure state. Validate vehicle turning, suspension, deck collision, prop clearance, mantling,
AI navigation and late joins on the same coordinates. A live room must own field contacts, send the
changed parts and cuts to peers, and include them in its replay and late-join state. The survey's damage
is local to the loaded region. Combat, driving, mission triggers, rewards and network play remain separate.
