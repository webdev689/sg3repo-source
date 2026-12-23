---
type: system
status: planned
code:
  - client/src/mission/operations
  - client/src/mission/render/fieldShadows.ts
  - crates/mission/src/destruction/field.rs
  - crates/mission-wasm/src/field.rs
  - tools/survey
---
# Operations

Whole regions made from a seed: land, roads, towns, a city and the weather over them, for squads to come back to under
different orders. It is a place to look at and walk through so far. It has no enemies, objectives or driving, and the
live game holds none of it ([[Larger Cities and a Detailed Pass Come Before Operations' Gameplay]]).

## See it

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
across, on a 4 m grid. Six worlds can each take all eight formations.

| World | Its own formation | What is only here |
| --- | --- | --- |
| Briar | Timberline | Old growth, farms, muddy ruts, spore rain |
| Tern | Switchbacks | A snow line, bare rock, a covered pass, whiteouts |
| Mire | Archipelago | Salt margins, reeds, an offshore rig, wet causeways |
| Bastion | Impact basin | Crater rings, banded rock, windblown grit |
| Rusk | Lava branches | Basalt shelves, wandering lava, ash |
| Suture | Fallen city | A walled city, crystal scars, shards on the wind |

Rift canyon and Sea cliffs are no world's own.

It is made in one order, each step reading the last: the formation's scaffold (`geography.ts`), roads graded both ways
(`alignments.ts`), sites and landmarks beside them (`regions.ts`), then the ground cut to meet them all
(`earthworks` in `layout.ts`). The city is cut first, since its slopes run out under everything round it.

What a region always holds to, checked by `checkRegion` in `tools/survey/regionCheck.ts`: no road steeper than 19%, no
road under its own ground, level sites, dry footpaths, and a way round every crossing. `node tools/survey/sweep.ts 15`
checks 720 regions.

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

## What breaks

The mission's own rules decide it, in Rust, built with the `operations` feature (`destruction/field.rs`). Each wall bay
goes on its own and takes its fittings with it; gates and towers stand. The nearest solid face stops a shot. A blast on
open ground leaves a crater up to 0.36 m deep, 24 at most, and never in a road, a yard, water or a footing. New orders
on the same region keep the damage.

The survey's damage is its own. In a room the server would hold it, and send it to who joins late.

## Orders

`deploy(region, mode, missionSeed)` lays a mission's places and route over a region without changing the region. It
picks an anchor, an area, the weather's seed and sometimes a closed road. A squad is to land with set jobs
([[Open Areas Have Set Jobs, Like Helldivers]]); what the modes are to be is open
([[Operations' Names and Mission Types]]).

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
- Nothing walks or drives here but the survey's own eye. Enemies' paths, vehicles and climbing need the same plan the
  painters read.

## Where the city's ideas come from

- Kevin Lynch's paths, edges, districts, nodes and landmarks, as open world design uses them: the wards, the wall and
  the one thing each ward is known by.
- Vanegas and others, "Procedural Generation of Parcels in Urban Modeling" (2012): halving a block and keeping each
  lot's way out.
- Epic's City Sample: main and local streets, and a skyline that falls from its centre.
- The Division 2's open avenues with covered ways beside them, and Helldivers 2's cities that break.
