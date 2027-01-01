---
type: system
status: live
code:
  - client/src/game/homecoming.ts
  - client/src/game/homeRoute.ts
  - client/src/game/firstWatch.ts
  - client/src/game/courtDirectory.ts
  - client/src/game/watchTracker.ts
  - client/src/game/watchDeck.ts
  - client/src/game/watchChart.ts
  - client/src/game/crewConsole.ts
  - client/src/mission/keel/rangeDoor.ts
  - client/src/page/consolePanel.ts
  - client/src/page/marketCounter.ts
  - client/src/page/operationsDesk.ts
  - client/src/page/welcome.ts
  - client/src/page/resourceGuide.ts
  - client/src/game/vesselHud.ts
  - client/src/gpu/courtMonument.ts
  - client/src/game/courtGuide.ts
  - client/src/game/courtUse.ts
  - client/src/game/relayOutfits.ts
  - client/src/game/relayStation.ts
  - client/src/page/solRelay.ts
  - client/src/page/mailbox.ts
  - client/src/gpu/raumDraw.ts
  - client/src/gpu/courtLamps.ts#courtLights
  - shared/crew/marketDesk.ts
  - shared/crew/marketStock.ts
  - client/src/gpu/courtArcades.ts
  - client/src/gpu/marketSigns.ts
  - shared/crew/factionDesk.ts
  - client/src/page/exchangePanel.ts
  - client/src/page/exchangeHolding.ts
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

1. Track Sol Memorial in the directory or walk straight to the monument from Arrivals.
2. Use any of the eight terminals. The Cosmetic Shop is in focus on this visit. The player can
   preview outfits or leave the terminal immediately. The relay points to the pledged faction's hall.
3. Meet that faction's envoy. A commander without a pledge can choose any hall. ID & gear shows a
   recruit's kit before hiring.
4. Choose Trade & requests. The guided visit opens Trade on an unlocked example if one is available.
   The other two tabs explain how to turn in a Daily request and claim Rewards. Speaking, an empty
   loading screen or leaving the desk early keeps the shop step open. Seeing stock is enough.
5. Hold the boarding control to leave from anywhere in the Court. Wait for the command deck.
6. Open Crew in the passage. The guided visit explains what a Starfarer can equip and the risk
   to worn gear and pack contents, including locked items. It distinguishes a loan from an
   empty roster. Commanders without a pledge skip this stop unless the foundry is still waiting
   for their answer. The guide waits for the confirmed pledge before deciding whether Crew is open.
7. Optionally face the firing range door opposite Crew and use it to enter. Entering counts even
   without finishing a round. Facing Operations shows the other option. Turning away restores
   the range bearing. Opening Operations directly also moves the tour forward.
8. Open Operations beside the hangar. This visit starts on Ordnance with a carried item selected.
   Read the controls for its slot. Modules points to the upgrade for that piece. A shortfall also
   shows how to find, mine and pack Alloy on the next online mission.
9. Open the bridge map all the way from the passage side of the table.
10. Select a planet with a ground site and open Intel. Raum and gas planets do not qualify. The
    report keeps the next step in view until it closes or the planet changes. This accounts for
    Company leadership, the leader's chosen site, faction access and the vessel's location.

Under Pause, open Commander and choose **Shops & resources** to look up the current faction hall,
wallet, controls, extraction rules and places to spend each currency. This works outside First Watch
as well as during the tour. The opening mission keeps its original settings-only menu.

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
slot, alias and intro seed. The meeting and the flight share a pending read for that commander.
Stops are stored by name. A save at the retired Departures board resumes at boarding, including
a paused visit. Saves
without the opening voyage skip the range waypoint and Operations. A commander with no record
may opt in. Practice and drills stay quiet. The tour changes no account saves or rewards.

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
changes the view and opens the directory and pause menu.
The directory has nine stops. Sol Memorial, the central square, the north lookout, Watch Mess,
East Gallery and the four faction halls share the location icons and the commander’s faction art.
A single pin serves the ring. The guide builds one route tree from every open approach and uses
the same screen planes as the interaction check, including the over-the-shoulder view.
On a short landscape screen, the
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

The first flight shows the commissioned Keel’s name, colors, pattern and confirmed insignia.
The Kestrel 07 shuttle takes the commander down to Arrivals. Later relief flights use an unmarked Keel.
High traffic uses the four [[Faction Fleets]] capital designs. Smaller routes use commander vessels.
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

From Arrivals, walk to the turning solar model in the square. The eight terminals around the
base share a single Sol Relay. Face a screen and use E, A or the touch prompt. A separate wall
station in the vessel passage opens the same four panels. Closing the interface leaves the
commander where they stood. The bridge table is for galactic navigation.

- **Group Finder** opens Company listings. A connection is needed to post or volunteer.
- **Cosmetic Shop** opens Shard Atelier. The daily outfit, banner glyph, field finish and animated
  finish cost Shards. Previewing an item leaves the balance alone.
- **Memorials** shows the commander's fallen, crew rolls and recordings from the field.
- **Mailbox** collects developer deliveries and Galactic Conquest dispatches. Open a message to
  read it. A delivery's reward is already in the balance, so there is nothing to claim.

Follow the four painted paths to the district halls for trade, supply requests and recruiting.

## A visit during the war

The Court remains optional. The Company can assemble here but still chooses its deployment from the vessel.
Open Group Finder on the relay. A solo player or
a leader with open seats can publish a mode and unlocked difficulty for ten minutes. Volunteering asks for an
invitation. The Company still chooses whom to invite. A visible commander under the reticle
takes priority over a terminal behind them. Aim at one to inspect the public service
record and selected field kit. See [[Friends and Companies]] and [[The Shared City]].

Each station has three bronze strips for names from the active commander’s memorial.
Interact to read the full memorial and recovered crew rolls and replay recovered recordings. Only exact matches
to an authored recording can play. The gallery is read only, scoped to the active commander and storage service.
Closing the reader, leaving the page or losing the selected recording stops playback. Records stay private.
When the crew has at least five wins or three rescues,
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

Galactic reports go to the commander’s private mailbox. Civilian conversations and local reactions
continue on the street. A salute or wave has its own short prompt.

District signals use the existing war service. A missing or stale report leaves the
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

These four envoys staff the remaining counters (`game/courtResidents.ts`). Check the illuminated
TRADE / RECRUITS plate below the faction name at each gate.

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

`gpu/courtArcades.ts` clears the four baked kiosks, their vendors, counter lights and spray.
All four bays and service passages are open to walkers. The standalone Atelier, its floating
Shard and the separate notice board have no scene instance, collider or prompt.

`gpu/courtMonument.ts` scales the solar model and its three moving rings by 46 percent,
including the culling bounds and attached lights. The new plinth has eight computer stations
with keyboards, inset displays and tribute panels. All eight monitors reuse one service decal,
one set of daily samples and the same three name rows in the original city atlas. The draw
updates those rows from the commander's archive and refreshes the stock when the day changes.
The freight route bends around the north side of the plinth. The fitter checks the south side.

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
| Square and promenades | Sixteen civilians | Repairs, deliveries, garden work, supply pickups and a pair watching incoming ships |
| North span and deck | A lamplighter, a porter and two observers | Lamp inspections, replacement parts and an exchange at the east rail |
| Benches | Three garden visitors, two workers on the promenades and one in the Terraces | Sit down, check a wrist display, watch the crowd, stand and stretch or walk |

The six on the benches rest on the original garden benches, promenade seats and orchard rim.
The 62 permanent actors exclude players and their party. Additional workers, shift relief, meal breaks,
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

Two residents can discuss the squad’s last mission (`game/courtTalk.ts`, `game/courtReports.ts`).
Walking off, a menu or a wall in between leaves the exchange for later. Galactic reports stay
in the mailbox. For voices, see [[The Score and the Sounds]].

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

Use the Starfarer weapon inspector at the pledged faction’s desk. Keep its art, stats, intrinsic, XP and perk rows.
The receipt identifies the purchased serial. Without a receipt, only a single matching owned copy can supply progress. A
fresh issue shows starting stats. Unlinked copies show no invented XP. Field ammunition and temporary effects stay in
the deployment view.

Use the shared item inspector for supplies. Register new supplies in `platform/itemFacts.ts` with the
correct artwork, stats and field notes for each simulation. Keep buying separate from inspection.
Show the shop price at a vendor. Show actual carried counts in the field, including
the grade breakdown when a slot combines several stacks. Keep unknown slots free of guessed effects.

## Stock and authority

`game/courtSamples.ts` shows the Atelier’s live public stock beside each screen. Stage the four original
homecoming images and scene, Commander v5 rig and skins, Pause v2 unframed glyph sheet and mission
item icons from [[Checking the Stargrim Builds]]. The Commander rig models the outfit. The glyph and finish
come from their original sheets. Balances and purchase history stay out of the display.

At a faction desk, switch between Recruits and Trade without leaving the conversation. The Trade panel
pairs the vendor’s grid with vessel storage. Inspect an offer for its price and stats, or select an
unlocked item in storage to sell. A separate confirmation shows the terms. Equipment assigned to recruits,
packed items and locked stacks stay with the crew. The pledged foundry sells its own weapon rolls.
All four districts trade blades, attachments, armor, headgear, crew supplies and upgrade materials.
Every district offers the four melee patterns across a five-day rotation. The Common Honorblade is
already free. Each paid blade can be bought once per shipment. The buyer needs standing one for Common
through five for Isotope. A purchase sends a single fixed-grade blade to vessel storage.
See [[The Crew Between Missions]] for equipping it and [[The Armory and the Honorblade]] for damage.
Selecting a locked or ineligible item replaces the previous bid with the reason the crew must keep it.
After a sale, the commander chooses the next item. Inspect the serial, reinforcement rank and grade
on the confirmation before selling a spare.

Each district has its own standing. Complete either of its two daily requests by handing in the specified
recovered item from vessel storage. Each delivery grants standing up to the cap and a sealed faction crate.
Higher levels open more offers. Rewards lets the commander open a crate and choose a permanent recruit
to receive a Badge of Honor for service XP. The crate also contains upgrade material and a part or protection.
Its contents survive a reload and a change of day (`shared/crew/factionDesk.ts`).

`shared/crew/market.ts` identifies the live counters. Former square orders fail without charging the crew.
`shared/crew/marketStock.ts` supplies the scene, page and order check. Daily stock, limits and requests
refresh at midnight UTC. Reopen a confirmation after a refresh. `shared/crew/marketDesk.ts` checks the crew,
day, pledge, standing, ownership, balances and remaining stock again at confirmation. A faction envoy
acknowledges a confirmed trade when the panel closes. Cancelling or being refused leaves the desk idle.

The crew's armory takes every frame of the pledged foundry, its handguns among them. Those purchases become unassigned
guns with serials, and a handgun bought before the armory took them becomes one at the crew's next purchase or change.
Older purchases from other foundries stay on their receipts. Legacy purchases from the former public rack stay readable.
Purchased glyphs join the Commander picker alongside existing awards. A commander has the outfit they start with
([[A Commander Starts With One Outfit, and No Other Is Unlocked]]), no headwear
([[Headwear Is N-A Until Some Is Purchased]]), and what their saved file's `wardrobe` says they bought. The rules refuse
any other piece. An outfit becomes wearable the next time the room loads the campaign. Online, the accounts
read the crew's purchases (`dressed`, `crews.ts`). In solo play the page checks the local crew in that
commander's slot and returns only its purchased outfit IDs (`savedOutfits`, `page/envoyPledge.ts`).
Both use `withOutfits` in `shared/crew/look.ts` to keep previous unlocks and the current look. The Atelier
excludes the two issued uniforms and headwear. `page/commanderWardrobe.ts` draws the Commander ID's
racks. A locked piece can be tried on, never worn.

Online the counters work as they do alone, on the crew the accounts keep ([[Accounts]]). `shared/crew/crewOrder.ts`
holds what a counter may be asked; the page sends it, and the accounts do it at their own clock and prices, for a
commander whose presence the room confirms. Cosmetics are also available aboard the vessel. `page/crewBook.ts`
is where the counters and the Commander ID read the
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

Run the First Watch, watchDeck, watchChart, galaxyRoute, envoyScreen and consolePanel tests.
On a first landing, pause at the envoy, reload in orbit, resume and follow the return prompt.
Approach the terminals from all four districts in both camera views. Verify all four panels
on the ground and aboard. Try an unmarked hall before the pledged one and open Trade & requests.
Board, check Crew, enter the firing range and return to Operations. Approach the table from the
windows. Close the map early, reopen it, inspect Raum, then open Intel on Tern. Check that only
the last action completes the tour and that no order was issued. Replay, then leave before viewing stock.
Check that the pin persists. Reopen the desk and browse without buying. Walk from Crew straight to
Operations to skip the range.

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
  outside the game. The new terminals still need live checks with a gamepad, touch controls and Safari.
