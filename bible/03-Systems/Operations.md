---
type: system
status: live
code:
  - client/src/mission/operations
  - client/src/mission/render/fieldShadows.ts
  - crates/mission/src/destruction/field.rs
  - crates/mission/src/destruction/field/building.rs
  - crates/mission/src/destruction/collapse.rs
  - crates/mission/src/land.rs
  - crates/mission/src/land/way.rs
  - crates/mission/src/land/decks.rs
  - crates/mission/src/operation.rs
  - crates/mission/src/hold.rs
  - crates/mission/src/sortie.rs
  - crates/mission/src/sortie
  - crates/mission/src/extraction.rs
  - crates/mission/src/front.rs
  - crates/mission/src/front
  - crates/mission/src/conquest/armour/relief.rs
  - crates/mission/src/foes/bulwark/field.rs
  - shared/war/cause.ts
  - client/src/mission/scene/lineHud.ts
  - client/src/mission/scene/lineWorld.ts
  - crates/mission/src/foes/siege.rs
  - crates/mission-wasm/src/field.rs
  - client/src/game/deployment.ts
  - client/src/game/briefing.ts
  - client/src/game/departure.ts
  - client/src/game/missionResult.ts
  - client/src/page/briefingScreen.ts
  - client/src/mission/scene/holdHud.ts
  - client/src/mission/scene/settled.ts
  - client/src/mission/scene/holdWorld.ts
  - client/src/mission/scene/sortieHud.ts
  - client/src/mission/scene/sortieWorld.ts
  - client/src/page/menuOutcome.ts
  - tools/survey
  - client/src/mission/scene/machinePanels.ts
  - client/src/mission/scene/landing.ts
  - client/src/mission/scene/stores.ts
  - client/src/mission/scene/fieldLabels.ts
  - client/src/mission/scene/deckContact.ts
  - crates/mission/src/destruction/field/snapshot.rs
  - crates/mission/src/destruction/field/stair.rs
  - crates/mission/src/spoils/cargo.rs
  - client/src/rules/missionOf.ts
---
# Operations

Whole regions made from a seed: land, roads, towns, a city and the weather over them, for squads to come back to under
different orders. The game plays three missions on them ([[Operations Are Built in the Game Itself Now]]): Operation,
jobs in open country 800 m across; Defense, a walled place about 200 m across to hold; and [[Conquest]], a battle for
command posts between two factions. Players read Extraction for what these notes call the way out
([[The Galaxy's Text Says What Is There, With One Name for Each Thing]]). Which of the three a place has is
decided by the war there ([[The War]]). A commander warps to a planet, picks a region on the galaxy
map, plans the mission and locks it in there, and goes down by a transmat pad ([[The Vessel's Stations]]).

## See it

`npm run dev`, then the game's address with `?operation=open&at=cairn/stone-choir&level=2`, plays a mission at once, at
that place of the galaxy map (`planet/region`, as `tools/stargrim/conquest-regions.tsv` lists them). `operation=hold`
is the walled place and `operation=conquest` the battle, `level` runs from 0, Easy, to 4, Grim, and `&seed=3` is
another place for any whole number; with neither a place nor a seed, the address picks one at random.

`npm run survey` builds `target/survey.html`, one file that opens in a browser with WebGPU and no server. It draws with
the mission's own renderer ([[GPU Drawing]]). The art comes from the staged builds, in `../sg3-reference` or where
`STARGRIM_REFERENCE` points ([[Checking the Stargrim Builds]]).

The survey opens at Iron Walk on Spar, on foot beside the highway. Drag to turn and use WASD or the stick to move.
Eight ground views cover the highway, junction, trail, village approach, high ground, basin, riverbed and natural
landmark. A dry catchment can have only gravel in the bed. A distant ridge stands in for a missing offshore formation.
The four natural views compare the foreground of candidate stops with the seeded vegetation and rocks. The coastal
view favours the side of a gate that looks through the opening. Moving a viewpoint leaves the forest intact.

- **Walk** starts at standing height, 1.61 m above the ground. Shift sprints. Space jumps and can take a ledge.
  C slides or lowers the soldier. The mission's Rust rules run against a moving local window of ground and structures.
- **Sentry** uses the issued sight and firing poses. Tap or click to shoot. Hold the right button or use Aim to sight.
  K holsters it. Test damage adds aimed taps, blasts and a reset. The survey has no enemies or inventory progression.
- **Call Panther** brings the buggy to clear ground. F calls, enters or exits according to position. WASD drives,
  Space brakes, V changes between the cabin and chase cameras, and R recovers the vehicle. Stop on clear ground to exit.
- **Map** (M) selects a planet and landing. Walk from map places the eye near a point. Show route draws the itinerary.
  Ride highway follows a fixed camera at 16 m/s, including through junctions. The slider follows distance.
- **FPS** (P) shows completed frames, worker time including GPU completion, and render scale. Benchmark allows
  12 warmup pictures and measures the next 180. A change of view cancels the sample. Full holds the survey's normal
  resolution. Auto can lower it to 65% during slow runs. The sun selector offers fixed hours and an accelerated day.
- **Switching planets** cancels stale work. A generation worker sends the finished terrain, roads and drainage to
  the map. The drawing worker restores the same samples and city queries. The two most recent regions stay on the
  page. The worker restores local impacts when a district returns.

The survey is a tool, and its page never ships with the game.

## A region

`generateRegion(province, seed, shape, radius)` gives the same region for the same four values: 2,048 m or 2,944 m
across, on a 4 m grid. A province is a planet: the 31 of the galaxy map that have ground
([[Every Planet With Ground Can Be Landed On]]), in `provinces.ts`. The map gives each planet a terrain, and the terrain
decides its landforms, weather, plants and buildings. The planet's own are its colours: five of land, its water, haze
and sky. `cast` moves what a terrain's planets share, such as worn earth and the storm's haze, to each one's colours.

| Terrain | Planets | Its first formation | What is only here |
| --- | --- | --- | --- |
| Spore | Briar, Juniper, Sylva, Marl, Lark | Timberline | Old growth, farms, muddy ruts, spore rain |
| Frost | Tern, Flint, Orra, Cairn, Farwatch | Switchbacks | A snow line, bare rock, a covered pass, whiteouts |
| Ocean | Mire, Nacre, Cress, Calyx | Archipelago | Salt margins, reeds, an offshore rig, wet causeways |
| Desert | Bastion, Parch, Brindle, Moth, Fallow | Impact basin | Crater rings, banded rock, windblown grit |
| Cinder | Rusk, Anvil, Spar, Ember | Lava branches | Basalt shelves, wandering lava, ash |
| Crystal | Suture, Thorn, Vitria, Eidolon, Chime | Fallen city | A walled city, crystal scars, shards on the wind |
| Storm | Kestrel, Castor, Vigil | Sea cliffs | Rock cut along the wind, lightning, glass where it struck |

`landing('cairn/stone-choir')` (`landings.ts`) is the ground of a region of the map: its name gives the seed and one of
its terrain's landforms, so a region is the same place on every visit. There are 164. Raum's one region is the
campaign's own, and the four gas giants have no ground.

The same planet exposes the same rock in each of its regions. Its bed spacing, strike, uplift, rain and weathering
belong to the planet (`geology.ts`). The landing seed turns the local ridges and sets the breaks in them. A tilted
ledge of basalt, a chalk shelf and a granite spur have different profiles even on the same formation and seed.
`bedrock.ts` shapes the land out past the playable edge. It makes the islands before there are roads connecting them.
It leaves stretches of meadow, basin floor and ice trough open. High peaks round off below the room's 327.67 m limit.

Before siting anything, `watershed.ts` floods inward from the sea and the edges to find where the hollows drain.
It shares runoff between the neighbours bounding the steepest descent, wears the channels and deposits sediment as
the current slows. A deep hollow holds its own water. The root moisture at each sample also guides field colour,
forest belts and undergrowth. No water simulation runs during play. A 64 m margin joins the drainage to the backdrop.

The riverbed follows the saved flow direction and sediment at each grid point. On humid worlds the drawing widens
the shallow streams in two stages as a front arrives. Separate thresholds on the way out keep the bank from flickering.
A dry climate leaves sediment fans, and a frozen channel keeps its ice. The stream surfaces, foam and culvert mouths
are visual. Their carved banks are part of the ground. A storm does not carry a soldier away.

The near ground adds a centre sample to selected four-metre cells. Each centre meets the original corners in four
triangles, without moving a shared edge. The same signed centimetres feed the two-metre contact grid.
New detail appears inside 164 m of a tile centre and stays until 205 m. Roots, fallen timber and scree use a separate
seed stream so removing small growth cannot move a tree or an existing solid. The large coastal gate is offshore
scenery. The outer mountain skyline belongs to both the rendered backdrop and its flight survey.

`geography.ts` surveys the site for a walled city. `network.ts` scores benches for access, relief and wet ground.
It compares whole networks and tests each public connection with one road shut. A headland without enough good
junctions gets a surveyed route around its slopes. Six parcels are reserved before the final alignments. The roads
seek passes across and along the slope, then take a grade from each end (`alignments.ts`). The alignment
budget samples the full corridor and foundation footprint before the final grading. It compares the deepest cut,
the amount of material moved and the area of severe changes. Hard sites can try five alternate districts, using
the same watershed. A predicted extreme above 80 m after those trials allows up to five further alternatives.
The roads can bridge dry ground. The open bank continues under the span. A closed spur stays off the route graph.
Orders can now use the dry yard for insertion and put the relay on higher ground without moving the landscape.

`regions.ts` fits the other settlements and the covered pass. Foundations follow the buildings' orientation.
Deep earthworks have a bench in the bank. Where a detached house has room to step down to the street, its floor,
contacts, contents and rubble all use the same half-metre step (`foundation.ts`, `townPlan.ts`). The walled city,
its streets and gate yards retain their level surfaces. The drive into a village or mine is 20 m wide, leaving
some 12 m to walk under a steep bank. Orders, footpaths and mission bounds use the graded ground.

One connected sequence of major roads becomes the highway. Long reaches with shallower grades and gentler
turns score well. Orders and direction of travel do not change it. Open highway is 12.5 m wide. The surface
narrows at bridges and gates, and road markings end before a junction. The arms share a paved centre. The
survey, landing map and wrist show the same through route. See `highways.ts`, `lanes.ts` and `junctions.ts`.

### From the roadside in R4

Every planet has three local habitat profiles. Drainage, exposure, slope and the sediment left underfoot
choose the blend at a point. The signed sediment grid in the region copy keeps that decision the same in
the field and on the map. Keep talus off the protected cells. Rock shelters and covered passes add walls
and ceilings to the walking surface. The heightfield still records the lower floor. Separate deep cuts can
keep separate roofs. The primary pass remains the survey viewpoint. Additional passes share a budget of
64 road stations and leave gaps at junctions, bridges and the ways into settlements. The survey reconstructs
a city's street and lower freight bed separately, as the mission does.

On suitable crossings a single elevated lane branches from the highway and returns to it. Its deck has
contacts. The through route still uses the same graph. A low crossing that floods can divert the survey
itinerary. A soldier or a Panther already inside gets room to leave before the patch closes.

The survey opens at Iron Walk. The crossing menu uses the tested approaches in `drives.ts`. The route
follower requests movement and brakes every 50 ms. The mission integrates the controls at 60 Hz. Only the
visible pose is interpolated. Boarding uses the local Panther call. Take control releases the guide without
resetting the actor. Append `#manual` to open the ordinary survey. After a mission build, run
`node --test tools/survey/crossing.check.ts` to exercise the route list against the current mission.

On a fallback GPU or after a retry, Auto starts at 72% resolution and can recover with faster frames.
The renderer checks the size of static vertex buffers after submission. The target is 96 MiB in low power
and 224 MiB otherwise. The visible frame can exceed that amount. On a change of world, the first new
frame keeps pictures and models it used and releases the rest.

The browser keeps up to 512 impact commands per district when storage is available. Restore clears the
current district. This history stays on the device. Physics inputs for slippery surfaces, local flood closure
and automatic driving apply to this survey. They do not grant a client authority over shared missions.

A seed still selects the same named region. This revision changes the actual coordinates, terrain, routes and
fixtures. The room and page must run the same generation and ground protocol revision.

Nothing flat is laid over the ground for a footpath or a field: the ground's own colour is worn along the one and
striped over the other (`ecology.ts`), and posts mark a footpath.

What a region always holds to, checked by `checkRegion` in `tools/survey/regionCheck.ts`: no road steeper than 19%, no
road under its own ground, level sites, dry footpaths, and a way round every crossing. `node tools/survey/sweep.ts 15`
checks 840 regions, one planet of each terrain in every formation. A separate sweep covers named landings.

### What grows

Trees, reeds, bracken and sedge stand in belts (`ecology.ts`), and among them, within 80 m of the eye, low plants and
loose stones (`groundCover.ts`). They are only seen: nothing of them stops a step or a shot, and no message names them.

- **Each planet's own.** Its terrain chooses among 32 low plants, living, dry, of the Axis or frosted, and how much is
  stone. The planet's colours tint them and set how thick, tall and spread they grow, so two planets of one terrain
  differ.
- **Rooted.** A plant leans with the ground it stands on, and none grows where that is too steep. It keeps its place,
  its shape and its shade as the eye turns.
- **Kept clear** (`clearance.ts`): the footpaths, the roads, 12 m round where a squad lands, and what a mission places,
  as its jobs, camps, caches, finds, command posts, the armies' lane, gates and the way out.
- **A blast** takes the plants in its crater and on the lip, and no other changes, since each is placed by its own spot
  on the ground.
- **Reduced motion** holds them still. The weather over them goes on.

`npm run survey -- --flora` opens the survey at ground level, with a guide to all 44 plants, and
`node tools/survey/flora.check.ts` checks what is planted on all 31 planets.

## A city

`planCity(seed, scale)` returns the whole city as data (`cityPlan.ts`). The painters, the contacts, the roads, the map
and the survey's cameras all read that one plan, so a wall that is drawn is a wall that stops a shot. So does what
stands on a lot beside its rooms: a column, a stall, a parked car, a hoarding, a chimney, a park's pool. The painter
and the rules read the place of each from one list, `cityCover.ts` for a city and `townCover.ts` for a town.

| | Smaller region | Larger region |
| --- | --- | --- |
| Walls | 472 by 408 m | 576 by 498 m |
| Blocks | 33 to 37 | 57 to 73 |
| Buildings | about 90 to 110 | about 165 to 195 |
| Streets | 5.2 km | 8.4 km |

- **Streets**: four avenues run from four gates to a plaza, ringed by collectors; lanes halve each ward until every
  block is a short walk round. A road from outside becomes its avenue.
- **Lots**: a block is halved until each lot fits a building, and every lot keeps a door on a street or an alley.
- **Height** climbs towards the plaza, where the tallest tower stands. It can be seen from the approach road.
- **Five wards**, each known by one thing: the spire, the market hall, the settlers' park, the cooling towers and the
  freight yard. A crane stands over one unfinished tower.
- **Three levels**: the streets, a freight cutting 7.5 m below them with ramps and bridges, and an elevated line 9.6 m
  above, one span of it down.
- **The scar**: a crystal has torn one housing block open. Buildings are fallen, torn or scorched by how near they
  stand.
- **Outside**: a patrol track and lamps by the wall, and up to eight yards by the gates.
- **Left on its streets**: cars, vans, trucks and buses, each with two bodies and its own damage (`parked.ts`), and two
  guard booths at every gate that face the road in and serve the lane (`gatehouse.ts`).

A town has the same split (`townPlan.ts`, drawn by `hamlets.ts` and `homes.ts`): lanes, a square, a hall, a water tower,
and homes with gardens. An overrun one is broken towards its heart.

## Where a soldier can walk

`footing(region)` (`footing.ts`) says whether a point is a mountainside, in 2 m squares: steeper than 0.85 rise over run
and taller than a 3 m bank. Landing and route planning keep clear of those squares
([[Mountains Cannot Be Climbed or Landed On]]). A soldier on foot can cross a flat shoulder inside one, descend
or scramble up a rise of up to 1.15 m per metre travelled. The room checks the actual ground underfoot and any
solid above it. A square marked as deep water or outside the map offers no footing of its own.
The room also checks the depth between samples. A soldier can wade half a metre below the surface and walk back out.

The rocks and the pieces of a yard are solid as they are drawn: `structures.ts` runs the same makers and keeps the
boxes. So detail added to a piece stays inside its outer box, and a rock's finer sides (`rocks.ts`) inside the outline
it was laid out by. Both are drawn by the finish in [[GPU Drawing]].

A road can span water, lava or a dry hollow. `decks.ts` makes the solid deck of
flat boxes as wide as the road, which begin 2 m in from each end, where the ground is level with them, so nobody trips
on one. `land/decks.rs` finds them again, and gives one point two floors: the deck for whoever is on it or over it,
and the ground for whoever is under it. Creatures, soldiers, drivers and players all cross, and a mission is planned
over its bridges. A city's freight cutting is made the same way (`cityCutting.ts`): the samples have its bed, and its
bridges, its ramps and the street along its edge are decks, for samples 2 m apart would make a slope of a wall. So it
is walked over and beneath its bridges, and what stands in it is solid. A player on foot can jump or walk off onto a
connected bank and take the landing ([[The Soldier's Body and Moves]]), or into a cutting, whose ramps lead out. A
high drop over a trapped bank still has a guard, as do deep water and the survey edge. Vehicles and planned routes
keep to the bridge. Crossed amber bars and red lamps on short posts mark the survey edge on land.

## What breaks

The mission's own rules decide it, in Rust, built with the `operations` feature (`destruction/field.rs`). Each wall bay
goes on its own and takes its fittings with it; gates and towers stand. The nearest solid face stops a shot. New orders
on the same region keep the damage.

**Buildings and parked cars** break in stages, and never wholly ([[Buildings and Ground Break, but Never Wholly]]). Each
is whole, then torn open, then a ruin, and its pieces say at which of the three each stands
(`destruction/field/building.rs`). `destruction/collapse.rs` has how hard each weapon hits one, and what a fall does to
whoever is under it. The page gives the rules both the strengths and the shapes (`operations/breakable.ts`,
`ruin.ts`), so what is drawn is what stops a round. Soldiers' ways are opened again through a ruin. The picture is
`cityRuins.ts` and `homeRuins.ts`, sinking by `comingDown.ts`, in the dust of `mission/ordnance/dustfall.ts`.

**The ground** takes a crater from any blast on open ground, and never in a road, a yard, water or a footing: a
grenade's is up to 0.36 m deep, a strike's 1.5 m. It keeps 24 small ones and 96 in all; past that a strike's takes the
place of the smallest. Sight follows the dug ground (`land/trail.rs`), for the enemy, the squad and the player's aim
alike, so whoever is down in a crater is hidden by its edge.

The survey's damage is its own. In a room the server would hold it, and send it to who joins late.

## Storeys and salvage

- Each standing storey of a mission building has a walkable surface and at least one place to search. The street
  door stays usable beside a closed receiving shutter. A rooftop counts where it is a working deck, including
  parking and construction. Equipment caps, chimneys, spires above the occupied floors and rubble are scenery.
- A single plan supplies walls, deck openings, stair flights, landings, rails, furniture and floor numbers to the
  painter and the rules. The outside silhouette sets the size of each storey. A tower can narrow towards its top.
  The flight lies within the narrowest tier. A clear return aisle links the landings without crossing the opening.
- Tearing a city building opens a breach at a window and takes out the street corner of its roof. A row or
  shed keeps its storeys. An office loses one, a slab or tower two. A shutter can be shot out separately.
  A torn home keeps its ground floor open to the sky. Falling debris starts where the pieces gave way.
- The treads have a continuous inclined collision surface with a thin underside. Rounds, thrown grenades, the
  soldier's boots and the shoulder camera use that incline. High surfaces do not block the street below.
- A route to someone upstairs leads to their building, then climbs its standing flights. Squadmates, pursuers and
  Conquest soldiers use those landings in either direction. A collapse invalidates the route. A surviving top floor
  gets a guard where the next flight used to start. A lost deck gives no support or access to its former inventory.
- The room keeps the solid and floor of every searchable fitting. It checks reach, height, line of sight and support
  again when the contents change. Desks directly above one another have independent stock. The wrist map and the
  prompt use the soldier's elevation. Search positions on occupied floors are reserved before loose outdoor supplies.
  A house that stands where nobody can walk to, across a canyon or up a cliff, holds nothing to search and no nest.
  Only nearby sources are sent to the view. A surviving fitting keeps its original identity through a breach,
  search and reconnect.
- A building can have many walkable levels above the same patch of soil. A crater beneath a deck does not lower the
  deck or the people on it.

## Orders

`deploy(region, mode, missionSeed)` lays a mission's places and route over a region without changing the region. It
picks an anchor, an area, the weather's seed and sometimes a closed road. A squad is to land with set jobs
([[Open Areas Have Set Jobs, Like Helldivers]]), at a spot chosen against the enemies already there
([[Drop Points and Enemy Spawns Follow Helldivers 2]]); what the modes are to be is open
([[Operations' Names and Mission Types]]).

## Before a mission

Plan mission, over a region on the galaxy map, opens the planning screen at the console
([[Readying for a Mission Follows Helldivers 2, in Stargrim's Style]],
[[A Mission Is Planned at the Galaxy Console, and the Pads Open Once It Is Locked In]]).
`Briefing` (`client/src/game/briefing.ts`) makes the ground, answers the page and keeps what is locked in
(`missionPlan.ts`); `briefingScreen.ts` is the screen, `briefingPanel.ts` its words and `briefingMap.ts` its map.

- **Mission** has the mission's own ground from above, the missions its front has, the five difficulties, the jobs
  and the map's key. A press on the map, WASD, a stick or a job's row moves the landing. What the map cannot take,
  water or a mountainside, moves it to the nearest ground that can, and says why and how far. In a Company, one who
  does not lead marks where they would land the same way ([[The Shared Mission]]).
- **Hard, Brutal and Grim open at commander levels 5, 9 and 12**
  ([[Harder Missions Open With the Commander's Level]]). `difficultyLevels` in `shared/crew/commanderCareer.ts` has the
  levels. In a Company the leader's counts: the page shows what is locked (`briefingPanel.ts`), and the room plans
  nothing harder (`hardestFor` in `server/rooms/mission.ts`).
- **The briefing marks the camps and posts.** A camp glows and has a spike for each nest, a guard post is a small
  ring, and a job with guards on it glows under its own mark. Under it stands what the landing means, by the very ranges
  the rules use: guards see you land within 30 m of a place's edge, hear your shots within 48 m, or none is near.
  `briefingPanel.test.ts` reads those two from the rules.
- **Each job and post says how far it is from the landing**, and the map lights the one that is pointed at. A landing
  only looked at reads Preview, and is let go when the page loses the keyboard or the controller. The keys shown are
  those of whatever was used last, the keyboard or a controller.
- **Squad** has the four pads, filled from the crew's own squad (`shared/crew/muster.ts`, `briefingSquad.ts`). The
  player goes down as whoever is on the first, and an empty pad there keeps Lock in shut. A press on a pad chooses it,
  and one on somebody in the row beneath puts them on it, or swaps the two. Whoever recovers or has no weapon stays
  aboard. A commander with no crew goes down as the soldier of their file, alone.
- **Lock in** closes the screen and the map, and opens the pads. Any change after it closes them until it is locked in
  again. Another landing site only looked at is locked in for nobody, and the one that was is again once the map is
  left. Ready on a pad counts three, which can be called off, and a hidden page calls it off too (`departure.ts`) and
  tells the room so before it stops drawing. Who goes is read from the crew as it is then, so one hurt or unarmed since
  stays aboard.
- A site's mission is the same all day, for anyone, until it is won (`missionSeed`).

## The local garrison

Operation and Defense freeze the region and the defending Foundry when the mission is planned. A late arrival
gets that same order. The page and the room survey the same crossings, reserving space for troops, vehicle
departures, cover and insignia. An optional FRNT trailer follows the last container in the ground order.
Old orders without that trailer still play. [[Conquest]] retains its own command posts and two armies.

| Region at launch | What changes in open country |
| --- | --- |
| Held | Larger patrols, with a second pair available to cover the roads. |
| Contested | Three soldiers at a full post. A wing can answer a neighbouring patrol's sighting. |
| Recently lost | Fewer defenders. The forward crew starts stranded. |
| Overrun | Isolated soldiers, two potential vehicle recoveries and more frequent attacks. |
| Axis | The Mastiff leads. On Hard or above a Bulwark can guard an extra nest with enough clear ground. |

Every quarter second the garrison reviews casualties, reports, surviving nests and the ground around each section.
A scout can set out before the squad reaches the next job. Its last sighting is a position that ages out. A gun
needs a clear shot when it fires. Friendly fire on the Lattice gives the squad no credit and never reveals a hidden
commander. Distant troops move in longer steps and retain their wounds, rounds and orders. Autonomous vehicles
keep the same damage and ammunition when the player boards and when the crew takes over again.

- **At a post**, stay within 14 m and keep enemies outside 10 m for eight seconds. A patrol can lose the post
  if all its soldiers die. A fallen patrol can leave a report to collect at the body.
- **At a wounded survivor**, hold the interaction for two seconds, release, then give the escort order. The rest of
  the patrol waits for that order with them, and then goes along at their pace. Their 115 seconds run from when a
  soldier is within 80 m, or enemies reach them. They wait for the squad if it pulls too far ahead. Reach the
  transmitter together. A casualty can still leave intelligence.
- **At a disabled vehicle**, cover the crew on foot within 7 m for eight seconds, or use the repair tool. A wreck
  stays a wreck. The Panther screens a moving section, the Meerkat covers approaches and the Mastiff intercepts.
- **At an extra nest**, clear its camp to cut off a source of patrols. It is separate from the required nest job.
- **At Extraction**, surviving relief moves toward the transmitter. Successes reduce the incoming pack and losses
  increase it. The adjustment is capped at three either way. The jobs, call, boarding window and personal outcome
  still belong to the squad. The debrief reports the fate of the line separately from field cargo.

Quiet travel pauses new patrols aimed at the squad. A distant fight can continue, guards retain sight and hearing,
and local shots, moving vehicles or a strike can break the lull. Machine work, carrying a cell, breaches, announced
waves and the extraction call retain their own pressure. The music follows threats near the squad. During Defense,
one part of a wave screens the garrison while the rest tries to get through to the machine. Gate warnings precede
the attack, including a second approach chosen from the weaker entrances.

## The two missions

Both are one `Operation` (`crates/mission/src/operation.rs`) on the shared rules, at a step of its own that the opening
never comes to. The ground and the orders reach the rules as whole numbers, which the page and a room each make for
themselves; a page whose ground comes out otherwise takes the room's ([[The Shared Mission]]). `Land` (`land.rs`) is
that ground: heights in centimetres, where no one can stand, where a blast digs, the edge and the solids. Movement,
rounds, blasts, frags, loot, orbital support and the creatures' pathing ask it instead of the opening's map. What one
pays, and what lies on its ground to take home, is in [[The Economy]]; what becomes of who went, in
[[The Crew Between Missions]]; what it does for the war, in [[The War]]. [[Conquest]] is the third of them, with its own
note; the squad, the way out and what both share below are its as well.

**In the open** (`sortie.rs`, planned by `sortiePlan.ts`). Three jobs in any order, then the way out: start a machine
and stay by it for a minute, break the nests of one camp, and carry a cell to its cradle.

- **The circle** is one of the most open the region has, with the widest part a soldier can reach in it as the
  mission's. Machines, wrecks and huts there are solid where they are drawn (`structures.ts`). The ground is known
  every 2 m, and a hull plate is thinner than that: whatever asks where one can walk, the plan, the wrist's route or a
  creature's way, asks what stands between two samples as well.
- **Guards hold the machine, the cell and its cradle** from the start, and few posts stand between
  ([[Enemies Hold the Jobs, and Few Walk Between Them]]). Such a post stands on the job's own place in the orders, and
  the rules know it by that (`Camp::holds`).
- **Camps and posts** are placed as Helldivers 2 places its own
  ([[Drop Points and Enemy Spawns Follow Helldivers 2]]), and who guards them is there once a soldier comes near
  (`sortie/camps.rs`). A nest is destroyed by a frag, a strike or rounds, hatches more only while its camp hunts, and a
  camp with none left leaves supplies.
- **Buildings can be occupied.** Passing patrols can break off to search a furnished room. They follow its
  door and standing flights. In the open mission some rooms also hold a nest and a guard. The guard walks the
  stairwell, investigates the last sound and returns when the hunt dies down. Shots carry their elevation.
  A footstep behind cover gives the band a last known position. A silent soldier behind cover can break contact.
  The wrist shows local threats on your floor. The briefing leaves these rooms for the squad to discover.
- **Room nests** (`sortie/dens.rs`) have their own seed and a limit by difficulty. They keep clear of the drop
  and transmitter. Their bands share the mission's population limit. A live nest can hatch help while its
  band hunts. A smashed cabinet loses its contents. Breaking the floor beneath the nest destroys it, and
  leaving and returning cannot restore its health. Sleeping guards keep their kind and wounds. A dead guard
  stays dead. A hatch needs a live alarm, a clear landing and space in the band when the creature emerges.
  Only the marked camp counts toward the nest job.
- **Reading a building.** The enlarged wrist map follows the standing floor and stairs underfoot. Other buildings
  stay on their own ground floors. The highest surviving landing shows a way down. A partly searched fitting has
  a raised latch, a split amber light and a Reopen prompt for the soldier who checked it. An empty fitting goes
  dark. Each commander sees the stock remaining in their own search.
- **Everyone walks in bands** (`sortie/bands.rs`). A guard sees 30 m, half that for a soldier lying low, and hears a
  shot from 48 m, a frag from 65 and a strike from 95. A called vehicle is heard from 34 m while it drives, its roof gun
  from 48 and its other guns from 70. A band finds its way round what stands between (`land/trail.rs`), spreads out at a
  run (`foes/throng.rs`), and closes from every side. One that has lost its soldier looks round, then goes home; one of
  it left behind takes up with another band.
- **Patrols** set out 100 to 150 m off, from a camp that still stands, and come sooner near a camp or a job that is
  held, and at the way out once every job is done. A **pack** knows where the squad is: they come while a machine runs,
  while a cell is carried, and once the way out is called.
- **A call for help** opens the ground (`sortie/breach.rs`): one of a hunting band calls for 2.8 seconds, and 8 seconds
  later the first of four surges climbs out beside the squad. Whoever kills or staggers the caller first stops it, and a
  patrol takes longer to call than guards do. The ground shows how near it is: `scene/breach.ts` draws it in layers,
  each of which is built again only when it has grown a step, and leaves what it was as a scar
  ([[The Lattice Field, the Models and the Vessel Get a Richer Design]]).
- **The horde's numbers**, and why each is what it is, are in
  [[Missions Are a Horde, Met as Helldivers 2 Meets Its Enemies]]. `sortie/level.rs` holds them for both missions.
- **On the page**, `sortieHud.ts` has the compass's pins, the strips under it and the prompts, `sortieTasks.ts` the
  wrist's tasks, `fieldPlan.ts` its map, and `sortieWorld.ts` and `nests.ts` draw the jobs and the nests. Nests,
  camps and breaches are all made of the same growth (`growth.ts`): hooked crystal, roots, split soil and the plates
  it lifts. The wrist's map marks every camp, and who walks only within 60 m.
- **A job shows its own state.** Each of a machine's four faces says whether it waits, runs, has stopped with nobody
  inside its ring, or is done (`machinePanels.ts`). The cell is one model on the ground, in the hand and in its cradle,
  whose clamps close over it. A nest's seams open as it takes damage.
- **The way out**, in both missions, has eight guides round it. As it closes, five lights on each go out, one every
  three seconds.

**The hold** (`hold.rs`, planned by `holdPlan.ts`). A minute to set up, then waves at one outer gate, and later two,
each called five seconds ahead. They make for a machine that must stand for five minutes; then the way out opens.

- **A gate** is a solid of the land whose bars stop bodies and not rounds. E, held, opens or shuts it, never on anyone.
- **Husks and skitterlings** go for the machine by a way worked out once from everywhere on the ground (`land/way.rs`),
  and for the shut gate they meet (`foes/siege.rs`). One turns on a soldier it sees within 20 m or is shot by.
- **A squadmate opens a shut gate** only to reach somebody who is down, on Regroup, or as the way out closes. Told to
  follow, they wait on the player's side of it.
- `holdWorld.ts` draws the machine, the bars and the way out; `holdHud.ts` has its strips, pins and prompts. The
  machine's faces show its health, and a gate's lamps turn red whenever the compass marks that gate.

**The squad** (`squad.rs`), by the [[Game Design]]'s sections 3 and 4.

- **Everyone goes down as who they are**: their traits, drills, bionic limbs and effects, and the perks their weapon has
  woken ([[Starfarers in the Field]]). `muster.ts` reads them from the crew, and `Kits` or a room's `Manifest` hands
  them to the rules, which keep one `Soldier` to each body.
- **Up to three of the player's own crew** come down beside them, each with the weapon they hold aboard. They fire,
  reload, heal themselves, give ground and keep out of each other's line (`squad/arms.rs`, `squad/mind.rs`). Two walk
  ahead, one on either side, where the player sees them and does not shoot past them, and the third behind. The
  enemy goes for whoever of the four it has reason to. An enemy still knows one soldier, `run.player`, so a squadmate it
  is after stands in the player's place for its tick, and every rule of the opening holds for them unchanged.
- **Four orders**, Follow, Hold Position, Regroup and Revive, to all of them or to the one the player looks at: T held
  and a number, D-pad down held and a face button, or the Squad tab by touch. A tap of either refills from the
  Ordnance Pack instead (`holdSeconds` in `squadCall.ts`), and so does a hold when there is nobody to order.
- **Whoever falls** is revived in the shared recovery's time (`rules::recovery`) for one of the mission's shared
  revives, by the player or a squadmate, or carried when none is left (`squad/aid.rs`). A carrier walks, fires nothing
  and calls nothing in; firing sets the other down. Who is carried into the way out's circle is brought back.
  Squadmates cannot climb: they reach whoever went down on top of something from beside it, and where no way leads
  near, from further and further off (`Squad::stretch`). A floor that stairs lead to they go up to.
- **Last Stand**: with the player down and no revive left, the player goes on as a squadmate still standing, with that
  soldier's weapon and the same support. Whoever carried the cell lets it go where they fell. With nobody standing the
  mission has failed.
- **On the page**, `squadHud.ts` has the squad's rows, orders, names, marks and the choice in Last Stand, `squadCall.ts`
  the keys, and `squadWorld.ts` draws them. The compass and the wrist's map show whoever is down with nobody on them.
- Nothing grows where the squad lands (`scene.ts`).

**Shared by both**

- **The way out** (`extraction.rs`) is the design's transmitter sequence: locked until the work is done, called by
  whoever stands by it, 30 to 120 seconds to arrive by difficulty, then 15 seconds, and whoever is in its 8 m circle
  gets out.
- **A soldier alone who goes down has failed**, as the [[Game Design]] says.
- **The results** follow every mission. `missionResult.ts` works out how it ended for everyone who went, and
  `menuOutcome.ts` is the screen that shows it: how it ended with its facts, the objectives, the pay and the front, and
  each soldier with what became of them. It shares the planning screen's plates (`missionPlates.ts`).
- **Two grenades of one kind and three Medpatches** are issued to each soldier, more or better if their commander
  bought them ([[The Economy]]) and one more of each from a planet their faction controls ([[The War]]). A soldier
  with a Repair Tool has no Medpatches ([[The Repair Tool Is a Utility a Starfarer Equips]]). Supplies fill them
  again. A new crate can be called while an old one lies out of reach.
- **The dead** lie 45 seconds, 40 at most, then sink into the ground (`operation.rs`).
- **Everyone's vessel** in the planet's orbit hangs in the sky, the squad's own the largest, and the one looked at shows
  its commander's name ([[Everyone's Vessel Shows in the Sky Over a Mission]], [[The Shared Orbit]]). Storms thin them,
  and buildings and hills hide them.
- `MissionField` (`missionField.ts`) draws the region round the soldier and follows what the rules broke.

**Stand-ins, each the owner's to change**: the jobs, the machine, the gates that shut, who the enemies are, and every
number: `sortie/level.rs` and `LEVELS` in `hold.rs` hold what a difficulty changes, and `squad/arms.rs` how well a
squadmate shoots.

A plain program played missions in open country with a squad of four before the enemy was moved to the jobs and after:
16 on Easy and Normal, and 20 on each of the others. It throws frags, calls three strikes and uses no cover. Below is
how many enemies it killed a minute in each part, before and after, which is how thick they are there.

| Killed a minute | Easy | Normal | Hard | Brutal | Grim |
|---|---|---|---|---|---|
| Between the jobs | 7, now 4 | 11, now 8 | 16, now 14 | 18, now 16 | 24, now 22 |
| At the machine | 14, now 25 | 27, now 20 | 43, now 27 | 45, now 44 | 45, now 46 |
| At the nests | 27, now 13 | 30, now 39 | 44, now 38 | 38, now 40 | 45, now 46 |
| With the cell | 1, now 13 | 3, now 12 | 6, now 22 | 14, now 27 | 4, now 34 |
| At the way out | 25, now 19 | 36, now 33 | 53, now 48 | 53, now 43 | 80, now 46 |
| Missions won | 15, now 13 | 14, now 14 | 19, now 15 | 2, now 3 | None, now 1 |

Clearing the guards first makes a stay at a job longer, which thins its count: at the machine on Hard it killed 58
before and 69 after. It gets lost now and then, and that counts as not won: 2 of the 3 on Easy, and 4 of the 5 on Hard.
It plays worse than people do, so the table is for comparing and not for what a squad will win. A mission takes it 10 to
15 minutes. Alone it won 10 of 14 on Easy, 5 on Normal and none on Hard, about as before. Nobody has played these
numbers yet.

An earlier program played 15 to 75 holds at each difficulty. These figures describe the old waves before the local
garrison joined the defense. They are retained as a baseline.

| | Easy | Normal | Hard | Brutal | Grim |
|---|---|---|---|---|---|
| The hold, alone | All, 172 | All, 301 | 83%, 454 | None, 449 | None, 424 |
| The hold, a squad of two | All, 172 | All, 305 | 93%, 445 | 27%, 517 | 7%, 444 |
| The hold, a squad of four | All, 174 | All, 307 | All, 443 | 83%, 563 | 40%, 650 |

**Online, a room runs every mission**: a Company's in its own, and a player's in one of theirs
([[The Shared Mission]]).

**Known limits.** A squadmate never throws a frag, and one nobody plays spends no stamina, so those traits do nothing
for them. A job at a nest has no name of its own.

## How it is drawn

- **The land** is lit and sloped at each corner of the grid, and triangles blend it, so no tile shows an edge. A road's
  shoulder and the land past the region both end in those same corners.
- **Feet and the ground.** The land is drawn as two triangles a square, and `Land::height` reads those same triangles,
  so what stands somewhere stands on what is seen there, to half a centimetre. A picture of somebody is upright on any
  slope, so what the ground uphill of their feet would hide is drawn over it (`footed` in `level.ts`), and whoever lies
  down is laid along the slope (`laid`). Shadows, blood and nests climb with it.
- **What is set down** on a slope (`settled.ts`): a machine, a cradle, a post or a pad stands level on the highest
  ground under it, with a footing down to the lowest, and the rules' solid is as tall. A supply case or a cell leans
  with the ground.
- **Water and lava** know how near the shore is: shallows, surf and wet banks; crust, glow and scorched rock.
- **Cities** are drawn a block at a time, at three levels of detail by distance. At most two batches change level in a
  frame, and a batch keeps its level until the eye is a tenth past the line.
- **Rooms** are drawn apart from the walls round them, in a city and in a town (`cityScene.ts`, `townScene.ts`). From
  the street their stairs, inner walls and furniture show as plain shapes, so what stops a round can be seen. The
  building at hand is dressed in a batch of its own, which is kept until the eye is well past (`nearRooms.ts`).
- **A building's outside** keeps its own colours however near the eye is: the lining is for its rooms alone
  (`outerWalls.ts`). `carving.ts` cuts only the doors and the windows out of what the painter laid, so nothing of a
  building hangs in the air.
- **Shadows** come from one 2,048 square map over 320 m round the eye, moved in whole texels. Other scenes do not pay
  for it.
- **Weather** crosses the region as a front, by the mission's clock and the orders' seed. What the player hears of it,
  and of the planet, is [[The Planets' Music and Air]].

## Limits

- The earlier software GPU measurements at 540 by 338 predate these landings. Use the survey's benchmark to compare
  the same stop, weather and resolution on a target machine ([[Performance]]).
- Searchable interiors use the surveyed floors, stairs and fittings. Other scenery can still be a sealed shell.
- Some of what is drawn in a city or a town stops nothing: a pitched roof over the slab of a top floor, the market
  hall's vault, balconies, fire stairs, what stands on a roof, benches, planters, growths of crystal, thin posts, and
  the elevated line's station stairs and fallen span. A round does stop at the ring of legs under a cooling tower,
  which one sees through about half the time.
- Creatures and the armies keep to a bridge's deck and never go under it, so they cannot walk to a player on a dry
  bank beneath one. The previous layouts had 234 bridge crossings tested on foot, driving and with a creature in
  pursuit. Two cities also had tests of the freight cutting's bridges, street edges, ramps and jumps over the sides.
  The new road network needs a separate playtest with a pursuing creature.
- The town at Cairn's Stone Choir stands on a plateau with no way down to where the mission is. Neither the squad nor
  creatures walk from one to the other.
- The owner has played missions with a Company, one of them on Grim. How hard a mission is for people where the enemy
  holds the jobs from the start, no one has said ([[Enemies Hold the Jobs, and Few Walk Between Them]]).
- Alone, a script has played a mission's planning in the whole game, from the console to the ground and back. A
  Company's is held by the room's tests, and its screens were looked at on seven sizes, the difficulties' padlocks on
  five. The results screen was seen on its own, not at the end of a mission played.
- How the planning, the field display, the pause guide and the results go with a controller or a phone in the hand is
  not known.
- Breaking buildings and fighting from craters were tried by a script, which called real strikes on a home and a tower
  in a mission, looked at frame by frame. How a collapse sounds is measured, and no one has said how it is in play. How
  strong each building is, and how often breaking one makes a fight better, only play will tell.

## Where the city's ideas come from

- Kevin Lynch's paths, edges, districts, nodes and landmarks, as open world design uses them: the wards, the wall and
  the one thing each ward is known by.
- Vanegas and others, "Procedural Generation of Parcels in Urban Modeling" (2012): halving a block and keeping each
  lot's way out.
- Epic's City Sample: main and local streets, and a skyline that falls from its centre.
- The Division 2's open avenues with covered ways beside them, and Helldivers 2's cities that break.
