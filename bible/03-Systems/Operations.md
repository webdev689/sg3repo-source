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
  - crates/mission/src/land/gallery.rs
  - crates/mission/src/land/hoist.rs
  - crates/mission/src/foes/spoor.rs
  - crates/mission/src/faction/straggler.rs
  - crates/mission/src/foes/bulwark/pressure.rs
  - client/src/page/evidenceBook.ts
  - client/src/mission/operations/shiftTraces.ts
  - crates/mission/src/land/decks.rs
  - crates/mission/src/operation.rs
  - crates/mission/src/expedition.rs
  - crates/mission/src/expedition
  - crates/mission/src/hold.rs
  - crates/mission/src/hold
  - crates/mission/src/aftermath.rs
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
  - tools/company/crossingSurvey.ts
  - tools/company/fieldDirector.test.ts
  - crates/company/src/link_tests/field_tests.rs
  - crates/mission/tests/field_cost.rs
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
different orders. Surface missions follow this plan ([[Operations Are Built in the Game Itself Now]]): Operation,
jobs in open country 800 m across; Defense, a walled place about 200 m across to hold; and [[Conquest]], a battle for
command posts between two factions. Players read Extraction for what these notes call the way out
([[The Galaxy's Text Says What Is There, With One Name for Each Thing]]). Which missions a place offers is
decided by the war there ([[The War]]). A commander warps to a planet, picks a region on the galaxy
map, plans the mission and locks it in there, and goes down by a transmat pad ([[The Vessel's Stations]]).

## The return line

When both the relay and the crew roll are live, the return circuit begins to fail. The first growth
breaks through around the roll. The lowest available side room follows after twelve seconds, freight
at 29 seconds, the relay at 49 and the landing at 82. Calling the transmat gives any remaining growth
a live path to the landing. The center lanes through the growth remain clear for rescues.

Closing the breaker before the failure protects the intake and the work lights. It does not stop the
growth. After fulfilling the order, a soldier can hold Use at freight or the relay to cut the return
line. Open freight first if the switch still controls its door. Allow six seconds at the usual repair
speed. Two soldiers working opposite ends together can cut the time to a second and a half. The growth
and any water on the lower deck recede over six seconds. A blocked intake stays blocked. Cutting the
line also opens freight. Calling the transmat commits the crew to the exit.

A crouched soldier beside a ledge can help a teammate climb or move a casualty. A lone soldier can
still cross every required ledge. Keep the lip in reach and the approach clear.

The desk and the locker each release one seal on a crew vault. Either soldier can search them in
either order. The seals are shared. The contents belong to each soldier who looks. A marked
screen can also conceal a cache. Its contents only become available when the screen breaks.

For a repeatable survey, run `node tools/company/shiftSurvey.ts 10000` after preparing the game.
The next argument sets the first seed. This checks routes and placements on generated plans. Use
the walking and room tests below to check the actual soldiers, cargo, clock and rejoining players.

## Expedition playtest

[[Expeditions Send Four Soldiers Inside]] adds a fourth mission to test on either kind of Lattice front. The other
factions still meet each other in Conquest. A Company uses the same pads and shared room as for any mission.
The seed picks a workplace and a floor plan. The entry and extraction pad are fixed on that plan. The region's day
and wins advance the plan. Difficulty sets the encounters, revives, finds and wait.

For The Last Shift, try `?operation=expedition&seed=1&level=1&crew=4` at the local game address. The drill uses
one player with three companions. Seeds 1, 2 and 3 are Mercy of Kestrel, Nine Bell Mine and The Ice House.
Add three for a new plan at the same workplace. The survey shows the district and floor count. Read the Codex
for the current floor and the amber sign above each incline for the next one. The two to four floors connect
by ramps. One loading court also has three levels over the same ground. Arm selection in the drill is fixed.

### New assignments

Use the same expedition address with one of these seeds. The room assigns the work, checks the
deck and line of sight, and tells each soldier which control is in reach. Hold Use at a station.
The wrist can track a second point when the crew splits up. One soldier can finish every job.

| First survey | Assignment | Work on site |
| --- | --- | --- |
| 109 | Dead Freight | Start the winch, release the load and stay close as it crosses the rails. Secure it at freight. |
| 110 | The Hollow | Sound the cavern, cut through the roots and bring back a core. Watch the intake as the ceiling gives way. |
| 111 | Silent Orbit | Send power to the armory or the pad. Close the hull and restore air. A broken pressure pane draws air, and you, toward it for 20 seconds. Close the valves to stop it sooner. |
| 112 | Blackwater | Drain through one of two outlets. Reach the other side, reverse the pumps and close the sump. |
| 115 | Buried Signal | Tune three aerials in any order. The last bearing leads to the source. |
| 117 | Last Contact | Read the patrol log, recover a tag and match the names. A soldier at the register can still get out. |
| 119 | Deep Descent | Take a first sample and leave, or search two more sites for salvage. The pad stays available. |
| 120 | Quarantine | Close three openings before the growth spreads. Start quarantine at the relay. Higher difficulties shorten the time between outbreaks. |

Every 18 surveys from 109, the pattern repeats with another floor plan. The last three in each set
use the original orders. Surveys 1 through 108 retain their layouts. An older custom chart with no
reachable circuit box also keeps the original orders. A new operation never changes an active chart.

Rescuing a survivor shortens the wait for a transmat. At a live power choice the armory supplies the
squad and puts salvage in the operator's pack. Power to the pad protects the intake and shortens the
wait instead. A full pack leaves the crew eligible for a supply drop if a slot is free. The recorder
and its guardian remain a separate risk on either route.

Run `node tools/company/contractSurvey.ts 100000 1` from the project root to check the five
difficulties, sealed and open routes, containers and returns after a shutter failure. The movement
tests use actual stick inputs in the built mission. The survey only checks the generated plans.

### Original orders on arrival

Read the tasks before leaving the pad. Each group of nine seeds covers the three workplaces.
The order changes again after seed 36. A drill without a service point keeps its usual relay task.

| Seeds | Work before calling the transmat |
| --- | --- |
| 1 to 9 | Start the relay and copy the roll. |
| 10 to 18 | Power freight at the junction. Take the rear way in, copy the roll and start the relay on the way out. |
| 19 to 27 | Start the relay and close the breaker in either order. A second pair can take the other task. Copy the roll. |
| 28 to 36 | Start the relay and copy the roll. Send the names at the relay or at freight. |

On the first and fourth orders, try making a copy with the circuit still live. Look for a flood on a wreck,
falling shoring in a mine or a rush of air in orbit. The centre of the flooded register stays dry.
At twelve seconds freight opens. The intake shutter can close only if the threshold is clear and
every room still has a way to the pad. Stand in the opening for the full eight seconds after the
warning to keep both ways open. Check again with the circuit isolated before copying the roll.

### Moving between levels

Check the two ends of an incline. The jamb chevrons show whether the passage ahead rises or falls. On the
Codex, the arrow points uphill, including in a mine where the squad usually goes down first. Compare the floor
by each task with a distant squadmate's floor. Step through a fork, then reopen the map. The route should
continue along the nearer open passage. Check the district on the sill beneath the observation window.

| Site | First three survey seeds and their surroundings |
| --- | --- |
| Mercy of Kestrel | On Tern, 1 Ice field, 4 White shelf, 7 Glacial cut |
| Nine Bell Mine | 2 Basalt flues, 5 Blue ice, 8 Root vault |
| The Ice House | 3 Low orbit, 6 Shatter belt, 9 Orbital yard |

Keep the same seed and change the landing. The rooms, locks and recordings stay in place. The name
above the glass follows the planet. To compare the same drill in two places, try
`?operation=expedition&seed=1&planet=tern` and replace `tern` with `mire`. A named landing supplied
through `at` takes precedence. On a wreck, compare Cold Harbor in daylight with South Cut at night.
The survey uses the named region's longitude and latitude from [[Location Skies]]. On the ground,
the sill, survey and Codex share a local name. Check Tern for snow, Bastion for windblown dust
and Mire for spray. The sun stays on the same bearing when a soldier steps sideways.
The ridges belong to the landing. Cold Harbor has a mast above the ice. At South Cut, two derricks
stand over the stores. Change difficulty and check that the same skyline comes back.
A mine looks into the next working through local rock.

Stand a few steps back from the glass. On a sunny landing the shadows of the uprights fall away
from the sun. The light should meet the deck on either side of a climb. Look along an enclosed
service recess to check for stray light from a window in the next room.

In orbit the bridge and the observation panes draw the same planet from the Conquest atlas. Each room
and passage sees its own part of one orbital view. Follow the limb through a corner or a zoomed sight.
The first door leads farther inside. The truss above it carries pipes, even on a ship in orbit.

Beyond isolation, look for a second passage around the changing rooms or an approach from the far side of
the register. An observation window is sealed. The scenery outside it never supplies a route through a wall.
Move sideways by the sill. The grit should follow the glass, the fittings should cross the distant landmarks
and the horizon should stay level. Try the same check on an upper landing and at both edges of the glass.

On later surveys, follow a second approach to the relay or take the other arm of a divided archive.
Both arms meet before the recorder. Look for a narrow arcade, parallel service lanes, a hard corner,
a high court, staggered banks of cover and a loading bay with a pipe bridge. The center of each room
stays open to a soldier carrying a casualty. The outer lanes let a second pair move out of sight.

Find the court with two flights on opposite sides of the aisle. Cross the bridge and check the locker
on the upper walk. Return by the far stairs. The freight lift takes sixteen seconds to make a round trip.
A soldier can board at either end. A pursuer uses the stairs. Pass under the bridge and look up to check
the floor above. Take the outside walk along the rail. The gap above the flooded cut in the mine has a
different view in each district. In orbit compare the light on the deck with the shadow on the planet.

Each survey has one optional platform climb. Look for two amber arrows beside the first
numbered platform. Climb up, sprint toward the next platform and jump just before the edge. Stop on
the turns to line up the next jump. The arrows stop at a satchel. A fall leaves the soldier on the same
floor as the squad. Follow the gap between the platforms back to the aisle. The squad can finish every
task without making the climb.

Stand on either side of a sealed passage as another soldier restores power, takes the roll or operates the
release. Both leaves should retract into the frame with the next chamber already visible through the gap.
The room permits passage at the instant of release. Step forward during the stroke to check clearance.
Rejoining an open passage or using steady mode shows the final position immediately. At a bend, cross
the threshold beside each rail and watch the far wall through the opening.
On Easy through Grim a normal room can stir with probability 30%, 42%, 52%, 60% or 68%. After a warning ends,
ordinary room probes wait 18, 15, 12, 10 or 8 seconds. Objective waves can still follow one another.

### The recorder and its guard

The case is a deliberate risk. A breach at the recorder names one guardian. Stay inside the marked circle
with a clear line to the crack until it closes to cut off the escort. Listen for a second roar and move
to the new circle. That seal turns the guardian away too. If the first opening goes unchallenged, the
guardian enters with its escort. A held second opening ends the encounter without a kill. Neither path
locks the exit.

| First seed | Guardian | What to watch for |
| --- | --- | --- |
| 1 | Bulwark | Keep clear of the first strike. Its next charge stops at cover. Jump the low wave. |
| 2 | Ravager | It closes quickly and cuts sideways with a hooked blade. Step across the charge and watch the return cut. |
| 3 | Amalgamation | It erupts under separated targets and reaches around them. Leave space to step outside each marked patch. |
| 4 | Tyrant | It can pick the far soldier. Cross between the arms of the trident and leave the centre of the crown. |

The four repeat in seed order across all nine districts. The crew sees the same choice on every difficulty.
Break the two glowing shoulders before firing into the core. The surviving organs resist three quarters of
incoming damage for 1.2 seconds after a break. A new pattern cannot move a warning that has already locked.
The smaller strip shows the next target. A lane near your feet adds a timed move or jump cue below it.

Watch the guardian turn before it commits. Once the warning locks, the shoulders hold that direction
through the strike. A soldier drawing its attention can bring the exposed side into a teammate's sight.
Each crew member sees the same wound. A broken arm braces while the other drives its hooks into the deck.

The room sends the recorder guardian's bearing, stride and direction of travel in the ordinary enemy
snapshot. Travel along the deck advances the walk. A blocked step spends no stride. The rig and the room
sample the same shoulder and core tracks, including the damaged poses. The hooks land on attack frame
nine. The vault and surface nests keep their original Bulwark presentation.

Read the body as well as the lanes. Bulwark sets its knuckles and locks its shield plates.
Ravager coils its hind legs and folds the sickles while keeping its eyes on the target.
Amalgamation drags the weight of the graft, then the smaller hands reach in sequence.
Tyrant steps from heel to foreleg and raises the crown before bringing the arms down.
The warning on the floor still marks the danger. A trailing hand or a dying swipe deals no extra hit.

Watch the feet on a charge. They leave the deck while the body travels. A shoulder wound
changes which arm can strike. On Sickle the hook follows the locked lane, even if a wall
clips its first segment. A flinch or roar can play while the legs keep walking.

The room's damage flag gates claw contact. Keep the shoulder and core samples on the room's
clock when the body anticipates a strike. Turning and settling affect only the local limbs.

On a wreck, move quietly past a sleeping pack. Compare a shot from behind cover with a clean sighting.
The pack can investigate the last sound after a soldier leaves the room. A mine breach needs space above
the floor for a Skitterling to drop. Watch for the entry mark under low bridges.

Put breakable cover between Bulwark and the squad. It shields a soldier on the impact that breaks it.
Ravager can move around an obstacle. With Amalgamation, remember the first rupture and check the line
back to it. Break a plate on Tyrant and watch which escorts follow the next order.

### How many arrive

Only standing soldiers in sight within 18 metres of the job increase a wave. A nearby fight reduces the
next group. An announced count can shrink when soldiers leave or fall. The wave cannot grow after the alarm.
An open recorder room with no other fight uses these escort counts in addition to its guardian.

| Difficulty | One soldier | Two | Three | Four |
| --- | ---: | ---: | ---: | ---: |
| Easy | 1 | 2 | 3 | 4 |
| Normal | 2 | 3 | 4 | 5 |
| Hard | 3 | 4 | 5 | 6 |
| Brutal | 4 | 5 | 6 | 7 |
| Grim | 5 | 6 | 7 | 8 |

Wrecks favour Husks, mine relays draw Skitterlings and the derelict can cover the roll with a Flicker.
Delayed enemies reserve their places. The full squad shares an indoor ceiling, including when two pairs split up.
Until the transmat is called, every pack but a lone guardian leaves the places of the difficulty's closing group
free, so a pack left behind never keeps the enemy from the pad. The extraction pulses come closer together as the
transmat prepares to leave.

### What the squad reads and hears

Each of the three sites tells one story, the same on every visit ([[Every Expedition Tells the Last Shift]]).
Finish the work on the briefing to unlock the entry pad. The recorder is optional.
Playing it unlocks a weapon case and can draw a guardian. Freight gives a shortcut and supplies.

### Searching the decks

A satchel sits just outside the boarding ring. Look for lights on lockers, desks, cabinets, safes
and crates along the route. The number of search points grows from six on Easy to ten on Grim.
The room chooses what is inside. Closed containers never show their contents on the map.

Hold Use beside a lit container to open the field inventory. Drag an item into the pack or select
it and choose To pack. Leave a space for the weapon at the recorder. A partially searched container
keeps its remaining items. Each commander can search it once, including after reconnecting.
A squadmate can empty their copy without taking yours. Opening a container pays nothing.
Bring the pack back to keep the items under the same rules as other missions.

The terrain builder appends fittings after the court solids. Each search point names its host
solid and floor when fixed. Deposits, satchels and the sealed weapon case keep their original order.
The active search grid, item rolls, transfers and extraction all belong to the mission room.

### The Last Shift

A run tells its story in five steps, in this order, on every seed and at every difficulty:

| Step | What sets it off | What the squad gets |
| --- | --- | --- |
| Entry | The landing | Dispatch says what the place was and who never came home. |
| Log | The relay comes on | One silent line: what happened at 04:10, when the wave came. |
| Roll | The names are copied | One silent line and every name. One person's place on it is odd. |
| Recording | The recorder plays | Six voiced lines. The person who could have left says why they stay. |
| Leaving | The transmat is called | Dispatch says the crew was what the squad fought, then does one thing for the one who stayed. |

The leaving call plays with or without the recorder, so nobody goes home without the end of the story. The rooms
show the same story: every clock stopped at 04:10, the names hang in the roll room, and each site keeps the one who
stayed's own things. The words are in `client/src/platform/lastShiftCalls.ts` and `lastShiftRecords.ts`.

At the vessel, Pause, Commander and Archive keeps the log, the roll and the recording of each site: nine pages, in
story order, found once each. The memorial in Sol Court shows the names from the rolls and plays each recording
whole. Pages stay in this browser under the commander slot, callsign and play mode, and drills leave them alone.
Pages from the story before this one stay in the browser, unshown.

On Split feed the route follows the nearer unfinished circuit by walking distance. A soldier can
track the other task from the Codex. Once the relay starts, one standing soldier must stay in range.
On Second copy a squad can use either transmitter while the intake is open. Look for the lit panel
at freight if the intake closes.

The Codex uses the same floor numbers as the briefing and the signs at the ramps. The warning on its map
and the field prompt use the guard named by the room. A soldier can block the escort at the first breach
and the guardian at the second. The boarding count includes anyone down inside the ring. The room settles
who got out. The result shows optional work separately from the work on the briefing.

The Expeditions section of the text board lists each spoken line with its speaker and seconds, and each log, roll
and name. The local shift log feeds the same timed words to the captions and the squad's blurbs. Opening the Codex
silences them. A recording still in progress resumes where it would be by then.

### Checks on the route

- Hold Use at the relay and keep a soldier within six metres for twelve seconds. A soldier standing within
  4.5 metres of a warned breach when the three seconds run out blocks it. They need a clear line to the
  opening. A broken red ring becomes a double blue ring when someone is in position. Try stepping back
  behind a bulkhead at the last second. A fallen soldier cannot hold a breach. If a casualty leaves no
  safe spawn point, a new approach must give the squad another full warning.
- Copy the crew roll and finish the work on the briefing. Play the optional recording and check the
  weapon case separately. Open the freight door to find a supply crate and a way past the changing rooms.
- At the bilge pumps, watch the brass blade on each fan as another soldier brings the relay online.
  The fans turn in opposite directions. The blades should hold still with steady motion selected.
- Look for two red bars beside a sealed passage. After copying the roll, follow the paired chevrons
  back to the boat bay or the freight switch. Check both sides when a teammate opens the door.
  The chevrons mark the route from the middle of the room. The wrist can still lead to a tracked find.
- Seeds 4, 5 and 6 open a second intake, a mine crosscut and a cold-chain dispatch lane respectively.
  Each has an Alloy deposit from the existing budget. The next three seeds
  vary those passages. This three-survey rotation repeats on each site.
- The prompt before the call counts bodies in the eight-metre ring. A soldier two metres or more above the pad is
  outside it, on the screen as at the boarding (`Player::in_ring`). During the call, a marked breach takes
  priority over that count. A soldier at the latch can still open it. Watch the countdown while the team moves.
- Call the transmat at entry. There is no orbital fire through the roof. The usual extraction, casualties,
  shared revives, salvage and war rules apply.
- After the ordinary schema and WebAssembly builds, run the Expedition and art tests under
  `client/src/mission/operations`, `client/src/game/lastShift.test.ts` and `tools/company/expedition.test.ts`.
  They cover generated plans, blocked doors, twelve walks and a four-page mission with a reconnect.
  Try seed 12 to climb all four decks, 14 to descend four floors or 17 to reach the tally through the fan house.
  At the boot wash on 17, split the squad. Have one pair take the dry change room and the other follow the fans.
  Before shipping, check real four-device play, readability in combat and low-end frame times.

## See it

`npm run dev`, then the game's address with `?operation=open&at=cairn/stone-choir&level=2`, plays a mission at once, at
that place of the galaxy map (`planet/region`, as `tools/stargrim/conquest-regions.tsv` lists them). `operation=hold`
is the walled place and `operation=conquest` the battle, `level` runs from 0, Easy, to 4, Grim, and `&seed=3` is
another place for any whole number; with neither a place nor a seed, the address picks one at random.

`npm run survey` builds `target/survey.html`, one file that opens in a browser with WebGPU and no server. It draws with
the mission's own renderer ([[GPU Drawing]]). The art comes from the staged builds, in `../sg3-reference` or where
`STARGRIM_REFERENCE` points ([[Checking the Stargrim Builds]]).

The survey opens on a deck of views. Its World map button starts the crossing at Iron Walk on Spar, beside the
highway. Drag to turn and use WASD or the stick to move.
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

Dirt roads, and the tracks from a road into a mine, a power station or a village, are painted once for each planet:
ruts with what the wheels threw up beside them, stones and tyre tread, and by the climate standing water, mud that
dried in plates, or packed snow (`dirtPaint.ts`). The sheet carries the relief of all that beside its colour, so the
sun lights each rut from where it stands in the sky and water shows the sky (`render/dirtLight.ts`). Their edges break
up over the land. It is only paint: boots and wheels stand on the ground the rules keep, as on any road.

### From the roadside in R4

Every planet has three local habitat profiles. Drainage, exposure, slope and the sediment left underfoot
choose the blend at a point. The signed sediment grid in the region copy keeps that decision the same in
the field and on the map. Keep talus off the protected cells. Rock shelters and covered passes add walls
and ceilings to the walking surface. The heightfield still records the lower floor. Separate deep cuts can
keep separate roofs. The primary pass remains the survey viewpoint. Additional passes share a budget of
64 road stations and leave gaps at junctions, bridges and the ways into settlements. The survey reconstructs
a city's street and lower freight bed separately, as the mission does.

On suitable crossings a single elevated lane branches from the highway and returns to it. Its deck has
contacts. Where it has room for a hull beneath, 3.2 m, the rules take it as an overpass: routes, creatures and
armies go on the ground beneath it, and whoever is up on it stands on it (`Overpass` in `destruction/field.rs`,
`overhead` in `interchange.ts`). The through route still uses the same graph. A low crossing that floods can
divert the survey itinerary. A soldier or a Panther already inside gets room to leave before the patch closes.

The crossing menu uses the tested approaches in `drives.ts`. The route follower requests movement and brakes every 50
ms. The mission integrates the controls at 60 Hz. Only the visible pose is interpolated. Boarding uses the local
Panther call. Take control releases the guide without resetting the actor. Append `#manual` to open the ordinary
survey. After a mission build, run `node --test tools/survey/crossing.check.ts` to exercise the route list against the
current mission.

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
  Decorative Lattice crystals yield along their entire length and width, including tilted growths on
  buildings. A command post protects the full 12 m capture circle, even across a terrain tile boundary.
- **A blast** takes the plants in its crater and on the lip, and no other changes, since each is placed by its own spot
  on the ground.
- **Reduced motion** holds them still. The weather over them goes on.

`npm run survey -- --flora` opens the survey at ground level, with a guide to all 53 plants, and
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
boxes. A rock is cut level at chest height, and higher up course by course, and each cut is filled with a few boxes
(`rockContacts.ts`, `contactStrips.ts`), so whoever walks up to a leaning rock stops at its foot. Leaning pipes, drums
and panels take the outline of what is drawn (`propHull.ts`). So detail added to a piece stays inside its outer box,
and a rock's finer sides (`rocks.ts`) inside the outline it was laid out by. Both are drawn by the finish in
[[GPU Drawing]].

A body is round: it clears the corner of a wall, a rail or a panel by its own radius and no more (`disc_meets` in
`maths.rs`). What stops a hull is the ground under each of its corners, not the nearest sample: a slope too steep to
drive, or water over half a metre (`Land::drivable`). The flags of a sample say which of the two it is, and a closed
sample that is neither stays shut. Planned routes still keep off every closed sample. A crew steps out where routes
go, and where there is no such place beside its hull, on any ground a soldier can walk (`Land::stands_by_door`).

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

A blast on a wall section at least 4.8 m wide and 3 m high cuts a hole where it lands, and the sides and the top stay
up (`destruction/opening.rs`, `field/breach.rs`). Bodies, shots, looks and routes go through that hole and nowhere
else. The place of the blast travels with the room's state, so every player has the same hole (`mission/fracture.ts`
draws it). One wall takes one hole. A squad's, an enemy's or a vehicle's shots, a blade and burning fuel wear cover
down too, and what stands on a rail falls with it. A shot leaves a mark that fits the surface, 160 at most, on this
player's screen only (`scene/shotMarks.ts`).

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

The room draws one roster from the order seed. On Normal the rates below are chances before terrain
checks. A working vehicle is a subset of the staffed missions. Empty positions stay off the task list
and never count as a loss. A poor roll cannot remove the Panther in Broken column, the wounded soldier
in Last shuttle or the post for Sky battery. The alternate reports remain available on impassable ground.

| Region at launch | Staffed | Working vehicle | Local strength in open country |
| --- | --- | --- | --- |
| Held | 90% | 70% | Up to two posts with four soldiers each |
| Contested | 70% | 50% | One post with three soldiers |
| Recently lost | 42% | 0% | Two at the post and a disabled Panther |
| Overrun | 16% | 0% | One sentry and a disabled Panther |
| Axis | 36% | 20% | Two soldiers. A working crew has a Mastiff. A Bulwark can still guard a nest from Hard up. |

Every quarter second the garrison assigns each surviving patrol member a duty. Securing a post sends
the flanks and rear guard out to the perimeter. The sentry stays within five metres, scans the approach,
calls visible contacts and defends the post. One pair can answer a nearby alarm, then search for ten
seconds after contact ends. If the sentry falls, a survivor takes that sector. A lone sentry watches
every direction and cannot leave on another alarm.

A stabilized soldier watches and reports while waiting for the escort order. The whole section goes
to the transmitter together and regroups if separated. At the pad they take observation positions.
Unless the rescue earned cover and its timer is running, they report threats without firing.
One who holds fire on the way there keeps walking.
A patrol that loses its survivor falls back to a held post or the pad. The zoomed wrist map shows
each assignment, destination and current facing. A gold arc means a recent sighting. Nearby duties
appear below urgent calls and objectives on the field display.

Parked armed crews sweep the road with their turret. A supply Panther can issue its remaining stock.
A Panther covers a column to one checkpoint. A Meerkat takes a firing lane and can change it once.
A Mastiff intercepts a reported approach within 50 m of home. After five seconds without an update,
crews leave the contact and return. A player can take the same hull with the damage and ammunition it
has. Crew orders yield to all riders. The wrist shows the current order, its destination and reported
approaches. A driver that fails two replans parks and reports the obstruction for a minute. A crew whose
vehicle is repaired more than 25 m from its post drives back there.

- **At a post**, stay within 14 m and keep enemies outside 10 m for eight seconds. Securing a post
  preserves its report. Losing all the soldiers can leave a report at the last body.
- **At a wounded survivor**, hold for two seconds, release and give the escort order. Their 115 seconds
  run from when a soldier is within 80 m or enemies reach them. Stay with them to the transmitter.
- **At a disabled vehicle**, cover repairs within 7 m on foot for eight seconds, or use the repair tool.
  A regional engineering team cuts the time under cover to 5.2 seconds. A wreck stays a wreck.
- **One intervention** goes to the first completed rescue or available repair. A survivor who reaches
  the pad covers the first 25 seconds of extraction. A repaired crew covers one approach. Sky battery
  reserves this intervention for one observed strike. Further successes still count toward the campaign.
- **At an extra nest**, clear the camp to cut off its local threat. It is separate from the required nest job.
- **At extraction**, losses can add up to three enemies to a pack. A secured site grants no automatic
  discount on patrols or waves. The debrief reports the line separately from field cargo.

On quiet roads a passing band is less likely. A distant fight can continue, guards retain sight and hearing,
and local shots, moving vehicles or a strike can break the lull. Machine work, carrying a cell, breaches,
announced waves and the extraction call retain their own pressure. During Defense only the live post guards
draw extra screening troops. The warning freezes each wave's strength, including any second approach.

## Open Operations and Defense

Both are one `Operation` (`crates/mission/src/operation.rs`) on the shared rules, at a step of its own that the opening
never comes to. The ground and the orders reach the rules as whole numbers, which the page and a room each make for
themselves; a page whose ground comes out otherwise takes the room's ([[The Shared Mission]]). `Land` (`land.rs`) is
that ground: heights in centimetres, where no one can stand, where a blast digs, the edge and the solids. Movement,
rounds, blasts, frags, loot, orbital support and the creatures' pathing ask it instead of the opening's map. What one
pays, and what lies on its ground to take home, is in [[The Economy]]; what becomes of who went, in
[[The Crew Between Missions]]; what it does for the war, in [[The War]]. [[Conquest]] is the third of them, with its own
note; the squad, the way out and what both share below are its as well.

### Open orders

The classic sweep has three jobs in any order. Start the machine and stay by it for a minute, break
the nests of one camp and carry a cell to its cradle. A daily survey can instead offer one of seven
assignments. Finish both leads before the last step. Extraction, crew risk and credit follow the usual
rules. The chart, wrist and results take the order from the same plan as the room.

| Drill | Assignment | How to finish |
| --- | --- | --- |
| brood | Breeding ground | Destroy two colonies and keep the burn pump clear. |
| convoy | Broken column | Recover the Panther or recover its log, carry a cell and run the winch. |
| battery | Sky battery | Power the battery, align radar and cover it as it charges for the observer. |
| garrison | Missing garrison | Read the watch log, play the tape and transmit. Playing it first raises the alarm. |
| roots | Deep roots | Clear both colonies, one below ground, then come back up to seal the feed. |
| evac | Last shuttle | Escort the survivor or recover the roll. Open a corridor and hold the landing. |
| hunt | Blood trail | Set two probes and a lure. Only the marked creature counts. |

Try `?operation=open&seed=101&order=roots` in the local drill. Substitute a drill above or `classic`.
The room chooses from the site, the day, the prior wins and the region's recorder. A missing second
camp, safe radio position or clear path into a shelter leaves the classic sweep available.

An underground pump room uses the Expedition fittings, lights and records. The ramp is part of the
same land as the approach. A soldier can walk down and back up with the same squad, damage and clock.
Restoring the grid changes the room and shortens powered jobs. A garrison report or rescue can reveal
a clutch in a building. An infestation can wake one by proximity. Destroying it delays patrols.

### Garrison calls and engineering

The local troops can call for help at a contested post, a wounded patrol or a stranded vehicle. One
timed appeal is active at once. A downed Fletcher can leave flight data at a contested position for
90 seconds. An answered call provides approach intel in open country or a repair kit in Defense.
Intel marks the next real crossing or gate approach for 16 seconds. Missing a call costs the bonus.
The primary order stays available.

Defense begins with three repair kits. A rescued engineering crew adds two and braces the inner gates.
Share the backup supply between the core and the gates. A working regional grid feeds both. A breach
can trip the power. Resetting the breaker costs no kit. Clearing an outbreak takes a successful defense.
See [[The War]] for what the next squad inherits.

### Open ground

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
  camp with none left leaves supplies. A full field delays the post until space opens. When a camp goes
  dormant, its surviving guards keep their kind, rank, weapon and remaining health. Returning cannot
  reroll the guards or replace a fallen leader. Guards that could not enter keep their place in the roster.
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
- **Field Director** (`sortie/bands/director.rs`) runs only on open operations. Six seconds after landing,
  then once per second, it considers one formation for the quietest eligible part of the squad. Nearby
  commanders within 75 m share the wait, including on rejoin. Split parties share two live
  patrols and the existing enemy limits. The Director
  leaves room for a full objective pack, waits through calls, carries and fights, and gives priority to
  crossings. Difficulty, nearby threats, contested sites, mission progress and the transmitter affect the wait.
  A cleared nest removes its local source. An exhausted sector stays exhausted.
- **Regional forces** are assigned when the orders load. A colony sets aside
  `14 + 4 × difficulty index + 10 × live nests` creatures beyond its initial garrison.
  Marching columns have already been paid for. Crossings that need new actors, ambient groups,
  assaults on friendly outposts, a surface guardian and successful camp hatches draw on the
  remaining stock. Reusing a group costs nothing. An operation with only posts has three crossings'
  worth of guards per post. Objective waves, breaches and room nests have their own rules.
- **Losing a nest** removes its share of uncommitted stock and of a migration that hasn't left yet.
  Clearing the colony cancels the remaining departure. Troops already marching survive the loss.
  A post with guards awaiting safe ground or a free slot still counts as occupied. It retries
  once per second in range. Late arrivals give an audible warning and emerge in sequence.
  Destroying the last nest still clears its camp. Successful hatches stop at the garrison limit.
  No survey replenishes the colony. An operation ends this history when the squad returns to orbit.
- **Territory** follows camps, caches, staffed outposts and separate job sites. Within 135 m, the nearest
  region changes how quickly quiet time accrues. A real sighting or sound can raise an alert. A report
  keeps the area on alert for 38 seconds after its last active search. The strongest state wins in
  this order. Cleared sites stay cleared even when an existing patrol crosses them.

  | State | Condition | Rate |
  | --- | --- | --- |
  | Cleared | A marked camp or guard post has fallen | 0.45 |
  | Alerted | A local band has a recent contact report | 1.32 |
  | Infested | At least two live nests or twelve assigned enemies | 1.18 |
  | Occupied | Enemies, a live nest or a lost friendly installation | 1.00 |
  | Quiet | None of the above | 0.85 |

- **Movement across the map** uses up to 32 columns on routes derived from the deployment navigation
  field, shared by the room's prediction copies. Far away, a group's place follows from its route and
  the mission clock. Distant groups can take a concealed approach, with one formation attempt per survey.
  Nearby members become regular enemies with individual sight, damage and movement. One band at a time
  can replan a trail per tick. Heavy fighting, a job in progress and the raid reserve take precedence.
- **Migrations** move 10, 14, 20, 24 or 30 Skitterlings from a large colony, when a route is available.
  A staffed post is the first choice. The group sets out after 36–78 seconds. A smaller file can turn
  toward a cache or ruined post. The migration can enter in two groups, each up to 9, 12 or 15 with
  one, two or at least three local soldiers. An isolated post admits up to eight per file. Visibility,
  the terrain, available room and danger can all reduce the force. The rear may follow an unengaged
  vanguard for twelve seconds. Every enemy within 65 m still contributes to local pressure.
- **Patrol intelligence** samples active mobile groups twice a second. A confirmed loss can send
  another group to the last report. A direct hit identifies the shooter only with a clear view.
  An explosion can prompt a search without identifying a nearby soldier. Reports rotate between
  groups so an isolated messenger cannot stall a separate contact.
  A wounded survivor must reach shouting distance to pass on a warning.
  Two unambiguous sightings of the same fleeing soldier can send a flanking band toward an estimated
  crossing. Losing sight leaves the search at that point. No order grants a target through cover.
- **The friendly line** sends an available pair along a surveyed route while a sentry remains at the
  post. Spot a real incoming assault within 95 m to warn the defenders automatically. A visible
  approach turns the guards toward the reported position. Withdrawing raiders end the warning.
  When one member is wounded, another healthy pair can patrol. A lost post can increase the extraction
  force. Hard and higher can roll a single roaming Bulwark on a suitable satellite in hostile territory.
  It replaces the optional sentry. Hunt reserves its own boss.
- **Local diagnostics** require a separate developer WebAssembly module. Build with
  `cargo build --locked --release --target wasm32-unknown-unknown -p mission-wasm --features director`
  and copy `target/wasm32-unknown-unknown/release/mission_wasm.wasm` to `generated/wasm/director.wasm`.
  Start the development client on loopback and include `director=1` in the query string.
  For Company, both services must also be local. A Company deployment compiles one module and
  gives each prediction copy independent memory. A missing or unusable diagnostic module falls
  back to the normal mission. The overlay reads the predicted simulation twice
  a second. It draws each group's position, order and destination, region strength and reserves,
  per-seat waits and use of the active budget. Release modules omit both inspection exports.
- **Small roaming groups** of two to five use the regular band navigator. Husks investigate unopened supplies
  and posts. Skitterling packs can approach from the direction of a living nest. Each member needs a
  walkable route and cover from the whole squad. A passing group sees and hears each soldier separately.
  A nearby soldier behind a wall cannot hide a visible teammate or inherit that teammate’s pursuit.
  When extraction starts, an idle patrol nearby can turn toward the transmitter without seeing its defenders.
- **Distant patrols** can leave simulation once the whole surviving band is hidden, over 160 m from
  everyone and free of combat and building searches. Up to 24 routes retain the survivors, their wounds
  and the calls already spent. A sleeping patrol advances along a short clear leg using mission time.
  It returns together when a concealed approach opens. The room and each page replay the same decisions
  from the same orders and turns. The agreement check includes the hidden state. The wrist does not.
- **Raids** favour a split party working a job or defending extraction. On exposed ground the alarm and
  staggered emergence warn the squad. Invalid placements are skipped. Use `survey_field_replays` with the
  map packets below to check the room and returning pages, and `field_cost` for local timing samples.
- **Crossings** in open country use new ground shared by every commander (`sortie/bands/travel.rs`). The first
  opportunity comes after 65–97 m, then every 300, 245, 225, 210 or 200 m from Easy to Grim. Quiet routes can
  still have traffic. The band crosses a reachable lane ahead, preferably from an existing group. A new group
  needs cover from every soldier and at least 45 m of separation for every member. Walk round it or let it pass.
  A destroyed nest cuts off its nearby source. Waiting, retracing the route or sending a teammate down it cannot
  refill it. Two groups can be crossing the map at once, one per party. A call, breach, carry, running machine or
  extraction stops new crossings. Leave twenty seconds after a hard fight. Indoor travel, an active pause
  and ground already driven over cannot build up a new encounter for the first step outside. Each crossing
  reserves space until the group reaches the far side, engages or loses its order. A split raid keeps room
  for its second group.
  Run `node tools/company/crossingSurvey.ts` to write 30 maps for the ignored Rust test
  `survey_crossings`. The command at the top of the script counts possible concealed approaches on the first
  200 m of long paths to jobs. A dispatch alone cannot tell us whether a human actually saw a threat.
- **Lattice numbers** depend on who reaches a site together. On Normal a job starts with eight guards and adds
  one for each nearby squadmate on first approach. Three or four soldiers face a Flicker beside a regular caller.
  A nest adds another guard for that larger party. A crossing can have eight enemies on Normal, seven against a
  lone soldier. A **pack** still knows where the squad is and comes during a carry, a machine job or extraction.
  Against three or four nearby soldiers the usual nine on Normal come as six and three, four seconds apart.
  A breach can cancel the second group. Expedition keeps its own indoor encounter budget. Defense uses gate
  waves and Conquest uses its armies' objectives.
- **Stragglers** (`faction/straggler.rs`) are lone human scavengers without a faction. Open missions, Defense,
  Expedition and Conquest orders can place one before landing. The chances from Easy to Grim are 0%, 30%, 38%,
  45% and 50%, subject to finding a place to stand. The scavenger must see a loose find 3–8 m away, stay at
  least 35 m from the drop and 15 m from extraction, and have a walkable approach. They can shoot the squad
  or a nearer visible Lattice creature. They have no reinforcement call and cost neither army a ticket.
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
  follow, they wait on the player's side of it. As the way out closes, whoever still walks opens it: a crowd slides
  about at a gate and never stands still.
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
- **AI commanders' soldiers** do the mission themselves
  ([[AI Commanders Play for Real Whenever a Player Is With Them]]). They fight, use their training and help casualties
  first, each other too. A separation drill ends after one manoeuvre. Then they work, each at something else, with a
  player's own reach, time and checks (`squad/mind/duty.rs`), at what the mission lists for them (`chores.rs`):
  - Every station, machine, switch, cell, case and survivor of a Hunt or an Expedition, and the army's own errands
    within 80 m. One stays by a machine that needs a guard. An enemy within 9 m, or 3.5 m in Defense, takes their hands
    off it, and a cell goes down where they stand.
  - In Defense a broken or worn gate, the circuit and the core, all while nothing is near. They choose the shield in the
    last 20 seconds of the set-up if no player chose, and never open or shut a gate.
  - In Conquest they take the posts the order wants, hold the one where it wants the squad, then take any other.
  - They search crates and what enemies drop into their own packs, within 10 m of their way while there is work,
    further from where they stand guard the bolder their training, and up to 60 m about them for 75 seconds once it is
    done.
  - They call the way out once every player is within 25 m of it and nobody lies who could still be helped. After 90
    seconds they call it if every player can still be there in time.
  They take no orders, and never drive or board a player's vehicle. A player's own recruits, and the soldier of one who
  lost their link, work nothing by themselves.
- **Squad orders** use the Squad tab, T and a number, or D-pad down and a face button. Tap T or D-pad down
  to refill from the Ordnance Pack. A commander orders only their own recruits. The first four commands keep
  their original shortcuts. On a controller, hold D-pad down and then RB for the next four: RB on its own throws a
  grenade.
  - 1 Follow, 2 Hold position and 3 Regroup go to the recruit in view or the whole team. Aim at a parked
    vehicle and Regroup to assign a driver. Follow, Hold position and Regroup call helpers back and set patients down.
  - 4 Revive sends a helper. When the pool runs out, the same button sends them to carry the casualty. With charges
    left, 8 Carry orders a lift without spending a charge. The commander can switch their own approaching helper to
    Carry before treatment starts. Once hands are on a patient, a second helper cannot take over. If the commander
    goes down with a revive left and no recruit is free, one who was sent to carry sets the casualty down and comes to
    them. Follow, Hold position and Regroup interrupt a lift. A carrier follows the commander until extraction starts,
    then takes the patient to the ring.
  - 5 Move and hold assigns separate positions around the patch of ground under the crosshair, within 40 m.
    6 Focus fire marks the enemy in sight for up to 12 seconds. Both go to all available recruits in the
    commander's crew and leave active rescues alone, even when a recruit stands under the crosshair.
  - 7 Support asks a recruit for a safe strike on a visible target or a supply drop. See [[Ordnance]].
- **In combat**, recruits cover a rescuer and respond to immediate threats before returning to a marked target.
  They spread fire across lesser threats, move out of an obstructed firing lane, look for cover to reload or heal,
  and stagger early reloads. A guard can dodge a telegraphed attack and return to their post.
- **Whoever falls** keeps their field appearance. The rescue rig samples the deployed head and uniform separately
  for the casualty and carrier. The authored rescue in the opening keeps its story characters.
  Hold Use by a patient to spend a shared revive on completion. To lift with charges left, aim and press Use
  (right mouse and E or LT and A), or tap Carry on touch. With no charges, Use alone lifts. Use sets the patient
  down. Neither lifting nor setting down spends a charge. A carrier walks and cannot call in ordnance. Firing
  releases the casualty. A soldier carried into the extraction circle can get out with the carrier.
  A wall, barrier or vehicle blocks contact. Soldiers keep walking around it even at arm's length.
  Recruits take the stairs between floors, from the foot and never over the side. They can still reach up from beside
  a prop they cannot climb.
  A quick tap to set someone down survives between ticks. Holding Use after the tap cannot spend a revive.
- **Last Stand** becomes available when no active commander remains standing and no revives remain.
  Until then a fallen commander can still see who is carrying them. The player takes over a standing recruit with that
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
- Breaking a wall in the largest city, `thorn/needle-field`, took one long frame of about a tenth of a second on a
  loaded machine. A Panther that rams a wall well off its middle breaks it and stops on the side left standing.
- Creatures and the armies keep to a bridge's deck and never go under it, so they cannot walk to a player on a dry
  bank beneath one. About 5 in 131 open missions have such a bridge near where one fights. A raised lane is not a
  bridge: everyone goes beneath it and up on it. The previous layouts had 234 bridge crossings tested on foot, driving
  and with a creature in pursuit. Two cities also had tests of the freight cutting's bridges, street edges, ramps and
  jumps over the sides. The new road network needs a separate playtest with a pursuing creature.
- Flood water that lies over a road, in some 5 of 164 regions, is drawn alone: it slows nobody.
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
