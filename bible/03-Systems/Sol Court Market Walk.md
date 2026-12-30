---
type: system
status: live
code:
  - client/src/game/homecoming.ts
  - client/src/game/homeRoute.ts
  - client/src/game/firstWatch.ts
  - client/src/game/watchTracker.ts
  - client/src/game/watchDeck.ts
  - client/src/game/watchChart.ts
  - client/src/page/operationsDesk.ts
  - client/src/page/welcome.ts
  - client/src/game/vesselHud.ts
  - client/src/gpu/marketStalls.ts
  - client/src/gpu/raumDraw.ts
  - client/src/gpu/courtLamps.ts#courtLights
  - shared/crew/marketDesk.ts
  - shared/crew/marketStock.ts
  - client/src/gpu/marketFixtures.ts
  - client/src/gpu/marketPlan.ts
  - client/src/gpu/marketRoofs.ts
  - client/src/gpu/marketService.ts
  - client/src/gpu/pawnWorks.ts
---
# Sol Court Market Walk

The end of the mission ([[The Hollow Orbit's Parts]]) hands the ship to Homecoming. The arrival flight, transfer and
walkable Sol Court share the same game worker (`game/homecoming.ts`, `game/homeRoute.ts`, `game/homeInput.ts`). Use it,
with the same arrival clock, camera, crew, navigation, occlusion and WebGPU renderer, for a walk after deploying or in a
local review.

## First Watch

**First Watch** is the optional tour from the first landing in Sol Court to scouting a mission planet.

The meeting saves the orbit checkpoint before the flight. Wait until the commander can walk in the
Court to show the welcome letter. Skipping the flight still leads to the letter. A reload into orbit
points back to Sol Court. Escape or B focuses Skip tutorial for confirmation.

1. Open the directory and track the marked Market, or walk straight to the seller.
2. Speak to the Market seller. The compass then points to the pledged faction's hall.
3. Meet that faction's envoy. A commander without a pledge can meet any envoy.
4. Hold the boarding control and wait until the command deck is live.
5. Open Crew at the passage screen to review Starfarers and their equipment.
6. Open Operations beside the hangar. This visit starts on Ordnance with a carried item selected.
7. Open the bridge map all the way from the passage side of the table.
8. Select a planet with a ground site and open Intel. Raum and gas planets do not qualify.

The compass uses the same reach and facing checks as the desks. It points through the doors and
around the bridge table. The readout gives the distance to the station. The map guide follows the
selected planet and the current input method. Intel is safe to open in a Company. Opening a briefing
can send a proposal to the room, so the tour stops at Intel. Purchases, hiring, travel orders and
launches stay in the player's hands. A locked mission takes priority over the guide.

In the city or on the vessel, open Pause, then Settings, then Gameplay to start, pause, resume or
replay First Watch. Pausing releases an automatic destination and preserves a manual pin. Boarding
early points back to the Court. Landing again leaves the saved deck task intact. If the vessel is
elsewhere, the player needs to return to Raum or ask the Company leader to return.

The device store keeps the pending letter, task, paused task, skip or completion under the commander's
slot, alias and intro seed. Earlier saves keep their progress and skip unavailable stations. A commander
with no record may opt in. Practice and drills stay quiet. The tour changes no account saves or rewards.

## Finding a destination

Select the location in the upper left, press Tab or use View. Select a destination with the arrows and
Enter, the D-pad and A, or a tap. Select the marked row again to clear the route. Escape or B closes
the directory without changing the route. Opening the directory interrupts a transfer hold.

The guide and the walk use the same 34 cm shoulder radius around each object. A glancing step
slides along a turned wall or around a counter corner. Camera bob and footsteps follow the distance
walked, so pushing straight into a wall is silent. If the half-metre route grid misses a narrow aisle, the
guide searches in quarter-metre steps nearby to join it. The same shoulder must fit at every step.

The walking HUD in `game/courtHud.ts` shares the combat nameplate, Signal letters, slim compass, orbital tab and action
strip. The location takes the place of the soldier. The upper right tab returns to the vessel. The lower right strip
changes the view and opens the directory and pause menu. Reuse the shop signs and ID card insignia. The directory lists
three sellers, four faction halls, the square, the north lookout, the Watch Mess, East Gallery, departures board and
memorial. `game/courtGuide.ts` reads the sellers after their shops are in place. On a short landscape screen, the
directory groups destinations into three columns. The arrow keys and D-pad move between the visible columns. A single
pin points to the next clear turn. The guide reuses each unobstructed straight stretch and checks the route again at a
corner or after a detour. The distance follows the walk around obstructions. At a desk the pin helps the player face the
speaker, then gives way to the regular interaction prompt. Range, aim and line of sight still determine who can answer.

Online, up to 16 players share the city and see each other walk it ([[The Shared City]]).
The other commanders in the city stand and walk in it on the crew rig, each under a plate with their name, level and
title (`game/commanderPlates.ts`, `game/courtActors.ts`, `gpu/courtFigures.ts`, `gpu/courtSight.ts`), as the room says.

Use P, Escape, Start or Pause to open the Commander tab. Social has the current instance roster and the player's
friends ([[Friends and Companies]]). A first visit retains the completed meeting behind the menu. A later visit
retains the vessel checkpoint. Follow [[Stargrim UI Consistency Law]] for tab availability. Hold N, Y or Vessel to
leave. Returning to Sol Court starts a fresh walk with no marked destination.

## Arriving and boarding

The first flight shows the commissioned vessel's name, colors, pattern and confirmed insignia on the
orbital carrier. The separate Kestrel shuttle takes the commander down to Arrivals automatically.
Hold N for 1.25 seconds anywhere in Sol Court to board the named vessel. Hold N again on the deck to transmat back
to Arrivals. On a pad, hold Y. On touch, hold the destination button. Each trip requires a fresh hold
(`game/travelHold.ts` and `game/boardHold.ts`). Releasing early cancels it.

On first boarding the client sends one `boardVessel` act. The room mounts the orbit checkpoint only for a living,
debriefed commander on a paused, cleared run saved at orbit outside practice. A refusal releases the scan.
Repeat trips in the same visit keep the commander's place on the deck. See [[Location Skies]] for
the position of the moon, and [[Checking the Stargrim Builds]].

## Aboard the vessel

The deck reuses the Court nameplate, compass, transfer tab and control strip. The plate
shows the vessel name and highlights the current section. Follow the compass to the galaxy
table. The distance gives way to Open when the table is within reach and in view.
The lower strip changes the view and opens Pause. Hold N, Y or Sol Court to return to Raum.
A Company walks its leader's deck together, under that vessel's name and colours ([[The Shared Vessel]]).
The other players around the planet show in the bridge's windows, each in their own vessel ([[The Shared Orbit]]).

Street conversations share the field caption panel. Use E, A or a tap to advance or close.
At a desk the dialogue button shows the line number and total. Both use Large Captions.

## Walk the city

Keep the memorial in sight from Arrivals. High Market's two rows face each other across it.

| Row | Seller | Goods |
| --- | --- | --- |
| West, north shop | Ada Pell, Black Market | Daily weapons and attachments, occasional weapon skins |
| West, south shop | Jun Heron, Market | Utilities, throwables, a daily outfit and a banner glyph |
| East, south shop | Noa Rae, Pawn | Upgrade materials, trades and salvage sales |

## A visit during the war

The Court remains optional. The Company can assemble here but still chooses its deployment from the vessel.
Face either side of the Departures board just east of the central walk, or open Social. A solo player or
a leader with open seats can publish a mode and unlocked difficulty for ten minutes. Volunteering asks for an
invitation. The Company still chooses whom to invite. The guide stops on the side you approach. A commander
you can see under the reticle takes priority over the board behind them. Aim at one to inspect the public service
record and selected field kit. See [[Friends and Companies]] and [[The Shared City]].

Walk to the central plinth. The three bronze strips show names from this commander's memorial when available.
Interact to read the full memorial and recovered crew rolls and replay recovered recordings. Only exact matches
to an authored recording can play. The gallery is read only, scoped to the active commander and storage service.
Closing the reader, leaving the page or losing the selected recording stops playback. Records stay private.
Tab changes collection, arrows turn pages, E pays respects or controls playback and Escape
leaves. The controls also accept a gamepad and touch. When the crew has at least five wins or three rescues,
guards can recognize the commander during their salute.

On the street G salutes and H waves. Use the D-pad or the two touch controls on other devices. Walk up to an
empty bench and face it to sit. Move or interact to stand. Four places are on the promenades and eight on the
two elevated wings off the north lookout. The west ramp leads to the sheltered Watch Mess, the east ramp to
the open gallery. Ground, camera, seating, peer presentation, walking directions and sight checks use the same
2.45 m rise. Keep the crossing between the lookout and the wings clear.

A daylight cycle lasts 24 minutes. The shared clock interpolates weather every four minutes. During rain,
watch the lamp highlights, runoff and surface ripples in the open and compare the pavement under a roof.
Reflections approximate sky and lamp light. The scenery uses a static overhead depth map for shelter.
Reduced motion suppresses the moving rain and extra flights.

Dispatch uses the field radio caption for a war report. The name, channel and message share the field
fonts. A report keeps its wording through a feed change. Opening a directory or a record cuts the voice
and text together. An interrupted item can air again after the usual 39 second gap. Bystanders wait for
the radio, and player nameplates stay outside the caption. A salute or wave has its own short prompt.

The public address and district signals use the existing war service. A missing or stale report leaves the
Court in ordinary operation. The latest report for each location takes precedence. A live alert postpones
celebrations. News from the last twelve hours and open front pressure influence local banners,
lights and workers. A Lattice takeover brings evacuees. Fleet damage, contested fronts and displaced people
can bring casualties. An active Axis event lights the shoreline and calls up the watch. A recent rescue or
repulse can prompt a flypast. These are local interpretations of campaign data. They award no influence or
casualties and do not create participants in the room.

## From the square to each faction

Four faction districts open off the court, each built in `gpu/districts.ts` and the `gpu/district*.ts` beside it.
The four workshops face their gates. Open promenades with benches and planting take their former places beside the
square.

From Arrivals, face the memorial. Follow the painted line through each covered gate. You can see the faction
hall down the street. The original counter and the named envoy are inside, about 40 metres past the gate.

| Gate | Walk past | Counter |
| --- | --- | --- |
| Far left, Cinder Ward | Casting crane, billet racks and presses | Irena Kade at Crimson Foundry |
| Far right, Slip Exchange | Pump rows, the weigh house and return manifold | Ren Ishii at Jovian Syndicate |
| Near left, The Terraces | Seed trays, cisterns and the aqueduct | Mara Solis at Saturnian Collective |
| Near right, Bastion Row | Watch towers, gallery and drill ground | Orin Vale at Dorset Consortium |

Only these seven staffed counters and the commander's own gathering take an interaction (`game/courtResidents.ts`).

The workshop is the original part from the published `raum/scene` asset. `gpu/districtAlley.ts` gives the hall
a quarter turn into its street and moves the envoy, workshop mechanisms, lights, collision boxes and plant
cards with it. The baked desk, signs and machinery keep their authored mesh, UVs and materials. The shopfront
begins 36 metres into the street. The guide's goal is the public side of the desk. The walk relies on
the physical signs and deck markings. The optional city directory uses those same approaches.

`gpu/raumShaders.ts` samples the original contact shadows in the rotated building coordinates and leaves
the vacated ground clean. Its light projection includes the four halls within the existing shadow map.
`gpu/courtPromenade.ts` keeps the replacement seating, planting and lamps out at the waterfront. Walk
along either side of the benches. Look for a public pump on the Jovian side and a telescope near Bastion.

The plants sway together as a gust rolls along a row, and reduced motion holds them. Hanging ones stay on their rails,
fallen leaves lie flat on the pavement, and none changes brightness as the view turns (`gpu/raumCards.ts`).

At most sixteen lamps light the court at a time, the nearest in view (`gpu/raumDraw.ts`). One behind the eye gives its
place to one ahead, unless the walker stands well inside its light, and the furthest of them fade, so none comes on or
goes off at once in front of the walker.

Three walk-in shops replace the kiosks. `gpu/courtArcades.ts` removes the old footprints,
retains the service piers and moves the lights with the overhead cables. `gpu/marketPlan.ts` anchors
the sellers, thresholds and collision boxes to the same coordinates. Each shop is 6.61 m deep with a
3.7 m customer aisle in front of the counter. `gpu/marketFronts.ts` builds the entrances, wall lights
and loading doors. `gpu/marketRoofs.ts` gives each trade a distinct skyline. The front, outer wall and
rear use the same shop sign from `gpu/marketSigns.ts` so a player approaching from Arrivals can read it.

`gpu/marketFixtures.ts` supplies six wall displays. The examples on the walls identify the trade.
Check the current offers at the staffed desk. `gpu/marketStalls.ts` still draws the counter merchandise.

- At Black Market, follow the amber freight markings past the weapon racks and optics to the secure
  counter. Steam rises behind the lockbox sign.
- Market has a lit cross, a dispensary wall and equipment lockers. The counter holds capped Frags and
  daily outfit and glyph samples. Three nozzles mist the rooftop planters.
- Pawn has a copper gable and a balance sign. Sorted salvage and a reclamation press flank the scales
  and stacks of ingots at the back. The north wing shares Pawn’s roof. Its salvage press
  (`gpu/pawnWorks.ts`) cycles behind a guardrail along the street and the passage. It has no seller,
  directory pin or trade action. Noa keeps the original vendor-3 record. The old vendor-2 record is removed
  when the city loads.

Walk from Arrivals and the service lane into each shop. Check the seller's prompt at the counter and from
both sides of the aisle. The door posts, cabinets and worktop should stop movement. Check that the central
passage remains open and that no shop prompt appears through a side wall or a closed loading door.

`gpu/courtLife.ts` runs the original local cast across the plaza and four avenues, and assigns each original local
once. Check the cargo returns empty, the pairs take turns speaking, the gate centres stay open and the four pad
centres are free. At each hall, check for an active worker in the outer gallery. Check that the old booth locations
have no prompt.

## Staffing and the north lookout

Walk around the memorial and continue straight between Cinder Ward and Slip Exchange. Pass the two radio
sets at the former north rail. The path runs under the tram to a wide viewing deck beyond the faction halls.
The original rail now borders the outer edge. The optical viewer stands on the left wing. Keep both ends of
the deck accessible and preserve the long view across the viaduct from the centre. The lookout uses the
existing district arrival title, walk controls and hold to board. There is no separate travel prompt.

| Area | Who works there | What to look for |
| --- | --- | --- |
| Each of four districts | Four workers, a gate guard, a patrol, an officer, a runner and the envoy | A salute on approach, rounds in the workshop and a report to the officer at the counter |
| Square and promenades | Sixteen civilians and three market sellers | Repairs, deliveries, garden work, supply pickups and a pair watching incoming ships |
| North span and deck | A lamplighter, a porter and two observers | Lamp inspections, replacement parts and an exchange at the east rail |
| Benches | Three garden visitors, two workers on the promenades and one in the Terraces | Sit down, check a wrist display, watch the crowd, stand and stretch or walk |

The six on the benches rest on the original garden benches, promenade seats and orchard rim.
The 65 permanent actors exclude players and their party. Additional workers, shift relief, meal breaks,
evacuees and casualty teams are scheduled in `game/courtWatches.ts`. Ordinary passersby remain anonymous. The
original 24 civilians keep their identities and work
clothes. `gpu/courtSquare.ts` reuses the civilian wardrobe for additional jobs. `gpu/courtDetail.ts` selects
the original envoy's faction index within each uniform set in the city actor atlas. Keep one sentry at each
gate and a second permanent post by the envoy. Each faction controls its own rounds and shift dialogue.
`gpu/courtShift.ts` uses the existing six samples per second and the atlas clip periods for every job.
Paired tracks share a clock through travel, speech and the return journey.

`game/courtCrowd.ts` samples each track once per frame for the actor, contact shadow and incidental speech.
It also handles local reactions. A gate guard needs an unobstructed front view and greets a
visitor once until they leave and reapproach. Independent walkers pause for the commander, keep their load
and resume their stride when the lane clears. A conversation partner stays on the shared clock. These
reactions are local presentation and have no effect on room state, spending or assignment of soldiers.

Two residents near the player can talk about the war (`game/courtTalk.ts`, `game/courtReports.ts`): the squad's last
mission first, then a front open now that their faction is in. They name only the planet and the place. Each is told
once, and only once the answer is heard: walking off, a menu or a wall in between leaves it for later. How the voices
sound and show is in [[The Score and the Sounds]].

## Seating and civilian faces

`gpu/courtBenches.ts` keeps the six break schedules independent of the trading counters. Approach the two
people on the southwest planter, then walk around a promenade bench to check the back slats. The animation
uses the original eight facings and gestures. Each seat supplies the height of its actual top face. The track
point is the planted boot position. `gpu/courtSeat.ts` places the hips 43 cm behind it when sitting. The
eight poses play at the resident rate of six frames per second. Hold the entire pose for each tick, including
the shoulder lean and knee bend. Play the sequence in reverse to stand. Reading and glancing use their own clips.
The knee is solved between the hip socket and the fixed boot, with the same leg lengths at every seat height.
Keep the original trouser strip attached to the jacket through the first lean. Both thighs must overlap the
shared waist before that strip follows the knee. Check the reverse transition as the resident gets up.

`gpu/raumCards.ts` gives the sun's shadow map the pieces the body is drawn with, each turned about its
own middle. Take the folded cloth from the opaque interiors of the front and side idle trousers. Run
`gpu/courtSeat.test.ts` with the staged actor atlas when changing a wardrobe. It checks every sampled
texel across all six outfits. Walk around the promenade bench during the lean and watch for daylight at
the belt, sliding boots or a detached knee.

Only the civilian and market head strips select material 35. The actor atlas reserves RGB (56, 37, 39)
for the civilian eye marks. `gpu/raumShaders.ts` uses the skin colour one texel above those marks. Check
all directions and gestures when replacing the sheet. Keep goggles, helmets, face shields, envoys, uniformed
staff and the Commander and Starfarer rigs separate. A recruit's full figure in the menus wears the head they have on a
mission (`platform/portrait/fieldHead.ts`), over their faction's uniform from this sheet (`page/starfarerArt.ts`).

## Inspection across the city and field

Use the Starfarer weapon inspector at the Black Market. Keep its art, stats, intrinsic, XP track and perk rows.
The receipt identifies the purchased serial. Without a receipt, only a single matching owned copy can supply progress. A
fresh issue shows starting stats. Unlinked copies show no invented XP. Field ammunition and temporary effects stay in
the deployment view.

Use the shared item inspector for supplies. Register new supplies in `platform/itemFacts.ts` with the
correct artwork, stats and field notes for each simulation. Keep buying separate from inspection.
Show the shop price at a vendor. Show actual carried counts in the field, including
the grade breakdown when a slot combines several stacks. Keep unknown slots free of guessed effects.

## Stock and authority

Counter displays crop the daily gear, materials, banner and uniform from the existing game art. After a
confirmed order, watch the clerk prepare the goods when the panel closes. Cancelled and denied orders
do not trigger a handoff. The press uses the same receipt when processing salvage.


Approach a seller and interact to enter the same conversation view, with the same inspection controls, used at the
faction desks. The camera stays at the counter. Tap a product to select it. Select it again or use Inspect to inspect
it. Buying opens a separate confirmation showing what it brings, its cost and what is left. Leaving the desk returns
control at the original position. The sale never changes the active loadout or the commander's appearance.

`shared/crew/market.ts` binds the seller to the shop. `shared/crew/marketStock.ts` supplies the scene, the page
and the local order check. Daily stock and trade limits reset at midnight UTC. A change updates the
greeting, closes any stale confirmation and refreshes the shelf, once no card is open over it. The starter
uniform, starter glyph, duplicate Envoy slot and support weapon stay out of the daily selection.

Only Market, Black Market and Pawn accept orders. Old pledge-counter orders must fail without debiting
a crew. Purchased guns retain their serials and progress.

The Black Market offers two weapons from the pledged foundry, one copy of each per crew. Inspect shows
the same archetype, rarity and traits the buyer receives. Four graded attachments rotate daily, even
without a pledge. A fifth spare is sold at 20% off, one per crew per UTC day. Every third day one single-use
weapon skin joins the rack. Every other skin shipment is 20% off with its own one-per-crew limit.

The Market sells permanent crew supplies. Utilities include two Medpatch grades and the Medpatch case.
Throwables include the Frag pouch and sling, and the Inferno and the Vortex in three grades. The Cosmetics tab
pairs one outfit with a daily banner glyph.

Pawn sells limited stock of each material grade. Trade exchanges lower grades for higher ones. Sell loot
shows salvage in vessel storage and pays for the selected stack in full. Items in recruits' packs stay
with them. The purchase and trade limits are separate and persist across visits.

`game/courtSamples.ts` supplies the Market's public samples. Stage the four original homecoming images
and scene, Commander v5 rig and skins, the R5 catalog and Pause v2 unframed glyph sheet from
[[Checking the Stargrim Builds]]. The Commander rig draws the outfit sample. The Black Market
loads the catalog when a pledged commander opens the counter.

`shared/crew/marketDesk.ts` uses the same crew, balances and save validation as recruitment. Cosmetics cost
Shards. Other purchases cost Credits at the prices in [[The Economy]]. Inspection creates no record.
Confirming rechecks the commander, stock, pledge, balances, ownership and any daily limits. Submitting
the same receipt twice cannot charge the crew or sell the same salvage twice.

The crew's armory takes every frame of the pledged foundry, its handguns among them. Those purchases become unassigned
guns with serials, and a handgun bought before the armory took them becomes one at the crew's next purchase or change.
Older purchases from other foundries stay on their receipts. Legacy purchases from the former public rack stay readable.
Purchased glyphs join the Commander picker alongside existing awards. A commander has the outfit they start with
([[A Commander Starts With One Outfit, and No Other Is Unlocked]]), no headwear
([[Headwear Is N-A Until Some Is Purchased]]), and what their saved file's `wardrobe` says they bought. The rules refuse
any other piece. The accounts add the outfits a crew bought as they load its commander's save (`dressed`, `crews.ts`),
so one can be worn the next time the player joins. Playing alone leaves a bought outfit locked. The Market
excludes the two issued uniforms and headwear. `page/commanderWardrobe.ts` draws the Commander ID's
racks. A locked piece can be tried on, never worn.

Online the counters work as they do alone, on the crew the accounts keep ([[Accounts]]). `shared/crew/crewOrder.ts`
holds what a counter may be asked; the page sends it, and the accounts do it at their own clock and prices, for a
commander whom the city's room says is there. `page/crewBook.ts` is where the counters and the Commander ID read the
crew, from this browser for a commander who plays alone and from the accounts online. Each answer of the accounts has
their time with it, by which the page tells the day of the stock and the applicants, and who is back on duty, however
far off the device's own clock is. A desk does one order at a time. What came of it, or why it was refused, is read in
whatever the player has open by then. That stays open, and the desk behind it is drawn anew once it closes.

If an order is still processing, press Back once to leave after the reply. A second press leaves immediately.
Leaving does not cancel a submitted order. The next stock refresh uses the account clock even when the
crew itself has not changed.

## Recruit at a faction counter

Approach any of the four envoys and use the city interact control. The camera stays in the hall. Tap the
dialogue for the next line. Select a portrait with the pointer or arrow keys, then select it again or use
View ID (I on keyboard, X on gamepad). Escape or B closes the current card or confirmation before it exits
the conversation. LB and RB scroll an open card. The keys are the desk's while it is open, wherever the last
click fell. The hall returns to the same position and facing.

[[Foundry Pledges Belong to Commander Creation]]. Sol Court reads the existing assignment.
All four lists can be inspected. The assigned envoy welcomes the commander and handles recruiting.
Other envoys point the commander to their own recruiting hall. Without an assigned crew, the counter
allows inspection only. Looking through applications, including on a later day, leaves the save unchanged.

The first berth shows the returning Starfarer from Search Four. Open their ID to check the field portrait,
traits, completed mission and personal kills. Their first assignment aboard gives them standard issue
and a squad place at no charge. Changing the selected applicant leaves that berth alone.
Older campaigns without a returning soldier retain their original pledge. Existing rosters keep their crew.

Use Recruit to spend 100 Credits or redeem an existing offer or replacement. A new crew starts with no Credits
([[A New Commander Starts With No Credits]]) and eight berths. Each new Starfarer receives field equipment and
fills an open squad slot, or joins the reserve when four are assigned.
The portraits, traits, service record and birthplace use the same projections and ID as the mission menu.
Each new arrival rolls one to four traits, at most one of each kind ([[A Starfarer Rolls One to Four Traits]]).

Sol Court uses the Studio Recruits v2 generator and the commander's portable crew save. Each list starts
with six applicants. At midnight UTC the two longest-waiting unpinned applicants leave and new arrivals
fill the vacancies. One pin survives across days. Reopening the desk on the same day keeps the current list.
Existing undated rosters keep all their applicants on first visit. A changed list invalidates pending orders.

What a commander's missions pay joins the crew's Credits, once (`shared/crew/commanderCrew.ts`). A commander who plays
alone keeps the crew in their browser, and online the accounts keep it ([[Accounts]]). A crew from one never moves to
the other.

## Checks

Run the First Watch, watchDeck, watchChart and galaxyRoute tests. On a first landing, pause at the
envoy, reload in orbit, resume and follow the return prompt. Try the wrong seller and hall. Board
and approach the table from the windows. Close the map early, reopen it, inspect Raum, then open
Intel on Tern. Check that only the last action completes the tour and that no order was issued.

Run the court, homecoming, market, district and Raum tests with STARGRIM_REFERENCE pointing to staged assets, as
GitHub does on each pull request that changes the client ([[Running the Checks]]).
The staged tests read the real city, compare the walkable floor, follow a path from Arrivals to every counter
and district and test sight against the complete geometry. Recheck the roster's authored clips and the
daily display art, then walk the city in landscape on desktop and touch. Check every actor against the
published atlas and every phase of the other paths. Test the gate salute from behind a wall, pause an
approaching porter, and follow the north span all the way to both ends of the rail. Look down and to the
sides as well as ahead to catch breaks between the near waterfront and the distant city.

Try interacting at Arrivals, the north lookout and both market pads. No local travel prompt should appear,
and clicks, taps and interaction keys should leave the commander in place. Check that the
conversations at the counters still work. Hold N from a district to return to the vessel.
Keep holding through arrival, then release and hold again. Only the fresh hold should return you to Sol Court.

## Limits

- Recruiting and buying online were tried on one machine: a Starfarer hired in a local browser on a software GPU, with
  local rooms and accounts, and the Frag pouch and a Medpatch grade bought at the counters' own screens in a page
  outside the game. The updated stalls still need live checks with a gamepad, touch controls and Safari.
