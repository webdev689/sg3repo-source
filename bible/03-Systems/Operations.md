---
type: system
status: planned
code:
  - client/src/mission/operations
  - client/src/mission/render/fieldShadows.ts
  - crates/mission/src/destruction/field.rs
  - crates/mission/src/land.rs
  - crates/mission/src/land/way.rs
  - crates/mission/src/hold.rs
  - crates/mission/src/extraction.rs
  - crates/mission/src/foes/siege.rs
  - crates/mission-wasm/src/field.rs
  - client/src/game/deployment.ts
  - client/src/mission/scene/holdHud.ts
  - client/src/mission/scene/holdWorld.ts
  - client/src/page/menuOutcome.ts
  - tools/survey
---
# Operations

Whole regions made from a seed: land, roads, towns, a city and the weather over them, for squads to come back to under
different orders. The game plays one mission on them, to hold a place ([[Operations Are Built in the Game Itself Now]]).
A commander warps to a planet, sets a landing site on the galaxy map and goes down from a transmat pad
([[The Vessel's Stations]]). The rest is a place to look at and walk through.

## See it

`npm run dev`, then the game's address with `?operation=hold&at=cairn/stone-choir`, plays the hold at once, at that
place of the galaxy map (`planet/region`, as `tools/stargrim/conquest-regions.tsv` lists them). `&seed=3` is another
place for any whole number; with neither, the address picks one at random.

`npm run survey` builds `target/survey.html`, one file that opens in a browser with WebGPU and no server. It draws with
the mission's own renderer ([[GPU Drawing]]). The art comes from the staged builds, in `../sg3-reference` or where
`STARGRIM_REFERENCE` points ([[Checking the Stargrim Builds]]).

- **Look**: drag, or walk with WASD. The arrows step through the named views; a slider travels along each road.
- **Map** (M): the world, formation, size, seed and orders, with the route, its climb and every place on it. A click on
  a ward or a yard goes there.
- **Test breach**: shots and blasts on the city's wall, a shutter, the cover and open ground. Walk through the gap.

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

It is made in one order, each step reading the last: the formation's scaffold (`geography.ts`), roads graded both ways
(`alignments.ts`), sites and landmarks beside them (`regions.ts`), then the ground cut to meet them all
(`earthworks` in `layout.ts`). The city is cut first, since its slopes run out under everything round it.

What a region always holds to, checked by `checkRegion` in `tools/survey/regionCheck.ts`: no road steeper than 19%, no
road under its own ground, level sites, dry footpaths, and a way round every crossing. `node tools/survey/sweep.ts 15`
checks 840 regions, one planet of each terrain in every formation. All 164 places of the galaxy map passed as well, and
the rules took the place to hold in each.

## A city

`planCity(seed, scale)` returns the whole city as data (`cityPlan.ts`). The painters, the contacts, the roads, the map
and the survey's cameras all read that one plan, so a wall that is drawn is a wall that stops a shot.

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

A town has the same split (`townPlan.ts`, drawn by `hamlets.ts` and `homes.ts`): lanes, a square, a hall, a water tower,
and homes with gardens. An overrun one is broken towards its heart.

## Where a soldier can walk

`footing(region)` (`footing.ts`) says whether a point is a mountainside, in 2 m squares: steeper than 0.85 rise over run
and taller than a 3 m bank. Mountains are shut to whoever is on foot, and no squad lands on one; roads and footpaths go
through ([[Mountains Cannot Be Climbed or Landed On]]). The survey's walk and the mission prototype both keep to it, and
the land turns to bare rock at about the same slope.

## What breaks

The mission's own rules decide it, in Rust, built with the `operations` feature (`destruction/field.rs`). Each wall bay
goes on its own and takes its fittings with it; gates and towers stand. The nearest solid face stops a shot. A blast on
open ground leaves a crater up to 0.36 m deep, 24 at most, and never in a road, a yard, water or a footing. New orders
on the same region keep the damage.

The survey's damage is its own. In a room the server would hold it, and send it to who joins late.

## Orders

`deploy(region, mode, missionSeed)` lays a mission's places and route over a region without changing the region. It
picks an anchor, an area, the weather's seed and sometimes a closed road. A squad is to land with set jobs
([[Open Areas Have Set Jobs, Like Helldivers]]), at a spot chosen against the enemies already there
([[Drop Points and Enemy Spawns Follow Helldivers 2]]); what the modes are to be is open
([[Operations' Names and Mission Types]]).

## The mission prototypes

The survey's page plays two, and nothing of either ships: three jobs in the open, 800 m across
([[A Mission Is 800 m Across]]), and a walled place about 200 m across to hold
([[The First Smaller Mission Is to Hold a Place]]).

- `Deployment` (`tools/survey/deployment.ts`) is what comes before the ground: the planet, the briefing and the squad
  ([[Readying for a Mission Follows Helldivers 2, in Stargrim's Style]]). Its look is the pause menu's and the
  commander screen's own styles, with only the layout added (`deployStyle.ts`, `deployViews.ts`). `Globe` (`globe.ts`)
  is the live galaxy map's planet, `drawHolo` (`holo.ts`) draws the mission's own ground, and `Squad` (`squad.ts`)
  holds who stands on which pad and the count.
- The names of the regions and the one line of orders are the Conquest build's (`landings.ts`, and
  `tools/stargrim/conquest-regions.tsv`); what is played is the prototype's own.
- `Transmat` (`transmat.ts`) takes the soldier down ([[Soldiers Go Down by the Vessel's Transmat Pads]]): the game's own
  scan (`client/src/gpu/passage.ts`), drawn over the whole page by `scan.ts`, waits at full cover until the ground has
  been drawn. The vessel and its pads are not in the page.
- `planSortie(ground, seed)` (`tools/survey/sortiePlan.ts`) picks a circle with at least five places in it, all
  of them on ground a soldier can reach from the landing: three jobs, up to two extras and the way out. A landing asked
  for on a mountain moves to the nearest level ground off it.
- `planHold(seed)` (`holdPlan.ts`) plans the walled place as a small city with a second wall, its `keep`, round the
  middle, so the city's own painters, walls, contacts and map read it. `generateRegion` takes it as its `town`.
  `planStand` puts the machine, the eight gates, two supplies and the way out in it.
- `Skirmish` (`skirmish.ts`) is the rules both share, for one soldier. Pace, stamina, the Claret, the creatures' health
  and strikes and the way out's seconds are the game's and [[Game Design]]'s own figures. `Sortie`
  (`sortie.ts`) adds the jobs. `Hold` (`hold.ts`) adds the gates, the machine and the waves.
- `SortieView` (`sortieView.ts`) draws either with the game's own creatures, hands, vitals, compass and prompts;
  `jobsView.ts` and `holdView.ts` draw what is each one's alone.
- `fly` and `keep` (`sortiePilot.ts`) play the two by themselves, for the tests.

**The hold** gives a minute to set up, then sends waves at one outer gate, and later two, each called five seconds
ahead. They make for a machine in the middle that must stand for five minutes; then the way out opens. Any of the
eight gates can be shut: its bars stop bodies, not shots, until creatures break them. The machine's end is the
mission's.

**Stand-ins**, each the owner's to decide: the three jobs, the machine, the gates that shut, every length and strength
in the hold, how many creatures come, and supplies. The creatures move at twice their pace in the opening, since in
the open a walking soldier leaves them behind. A difficulty only changes how long the way out takes to arrive. The
prototype's soldier gets up four seconds after going down, which [[Game Design]] rules out: a soldier alone who goes
down has failed. The game's own hold keeps to the design.

**Being moved into the game** ([[Operations Are Built in the Game Itself Now]]). `Land` (`crates/mission/src/land.rs`)
is a mission's own ground for the shared rules: its heights in centimetres, where no one can stand, where a blast digs,
the mission's edge and its solids, read from one run of whole numbers so that the page and the room stand on the same
ground to the bit. `Run::stand_on` puts a run on it. Movement, climbing, rounds, blasts, craters, frags, loot, orbital
support, and the husks' and skitterlings' pathing then ask it instead of the opening's map, and none of the opening's
walls, panels or stores is there. `crates/mission/tests/land.rs` holds each to it, and the opening's own agreement is
unchanged. The riflemen, the Flicker and the Bulwark still keep to the opening's rooms.

`Hold` (`crates/mission/src/hold.rs`) is the hold on those rules, with every number above as its stand-in. The run is at
a step of its own, `operation`, which the opening never comes to.

- **Orders** come as whole numbers, like the land: the seed, the landing, the machine, the way out and each gate.
  `Run::deploy` puts the player down with the kit their file gives them. Nothing is written to the file yet.
- **A gate** is a solid of the land whose bars stop bodies and not rounds. E, held, opens or shuts it, never on anyone.
- **Husks and skitterlings** have something to go for besides the player (`foes/siege.rs`): the machine, by a way
  worked out once from everywhere on the ground (`land/way.rs`), and the shut gate they meet. One turns on a soldier it
  sees within 20 m or is shot by.
- **The way out** (`extraction.rs`) is the design's transmitter sequence: locked until the machine has finished, called
  by whoever stands by it, an arrival by difficulty, then 15 seconds, and whoever is in the circle gets out. The
  circle's 8 m is a stand-in.

**On the page**, `Deployment` (`client/src/game/deployment.ts`) plans the ground from the seed (`holdGround.ts`), lands
the player on it as a run of its own beside the campaign's, and steps it. The campaign's run waits, and only it writes
the file, so what a soldier picks up on a mission is not kept yet. The run is drawn and heard by the game's own scene,
arms, HUD, wrist, sound and controller. What is the hold's alone:

- `HoldField` (`holdField.ts`) draws the region round the soldier and follows the walls and ground the rules broke.
- `holdWorld.ts` draws the machine, the gates' bars and the way out; `holdHud.ts` the two strips under the compass, the
  pins, the prompts and the wrist's tasks; `fieldPlan.ts` the wrist's map.
- `menuOutcome.ts` is the card at the end: held, left behind, machine destroyed or soldier down, then go again or
  leave. Its words are stand-ins.

`crates/mission/tests/hold.rs` plays it. With 34 creatures alive a tick costs 0.04 ms, and 1.2 ms at worst, measured
natively.

**Known limits.** A wall broken later opens no new way for the creatures (`land/way.rs`). A soldier's support
(`crew/fieldPlayer.ts`), the camera's clearance and the Bulwark's effects still take the ground for level, as the
opening's is. A program that plays alone, with no orbital support or frags, kept the machine to the end in 6 of 21
full missions, and lost every one before three creatures at most could bite at once ([[The Enemies]]). How hard it is
needs a person to say.

**The survey's page is still on small rules of its own**, `Skirmish`, though the game has each system and it carries
over ([[The Intro Stays Contained, and Its Systems Carry Over]], [[Stargrim Reuse Law]]). So it lacks the wrist's
orbital support, frags, the Armory's weapons and the Honorblade, jump, slide, climb and the boost pack, loot, revives,
the Flicker and the riflemen, their pathing ([[Adaptive Navigation]]), sound and a controller. The squad screen reads
neither the player's roster nor their Company.

A soldier played by the program, who never stops to look round, takes about 7 minutes in the open, and 5 to 12 over 29
regions. A person takes longer. Running straight across takes about 2.6 minutes with the opening's stamina. The hold
takes about 7.4 minutes: over four regions a program with a steady aim kept 99% of the machine or more and ran short
of Medpatches, and one with a poor aim got out with 43 to 67% of it left.

## How it is drawn

- **The land** is lit and sloped at each corner of the grid, and triangles blend it, so no tile shows an edge. A road's
  shoulder and the land past the region both end in those same corners.
- **Water and lava** know how near the shore is: shallows, surf and wet banks; crust, glow and scorched rock.
- **Cities** are drawn a block at a time, at three levels of detail by distance. At most two batches change level in a
  frame, and a batch keeps its level until the eye is a tenth past the line.
- **Shadows** come from one 2,048 square map over 320 m round the eye, moved in whole texels. Other scenes do not pay
  for it.
- **Weather** crosses the region as a front, by the mission's clock and the orders' seed.

## Limits

- Timed on a software GPU only, where a city street at 540 by 338 takes about 4 s to draw and the wall 6 s. The page's
  own work is about 3 ms of a frame. A real graphics card is not yet tried ([[Performance]]).
- Buildings have no insides, but for the receiving bay.
- Only the mission prototypes' soldier and creatures walk here, over a 2 m grid from the same parts the painters read.
  Vehicles need that plan too.

## Where the city's ideas come from

- Kevin Lynch's paths, edges, districts, nodes and landmarks, as open world design uses them: the wards, the wall and
  the one thing each ward is known by.
- Vanegas and others, "Procedural Generation of Parcels in Urban Modeling" (2012): halving a block and keeping each
  lot's way out.
- Epic's City Sample: main and local streets, and a skyline that falls from its centre.
- The Division 2's open avenues with covered ways beside them, and Helldivers 2's cities that break.
