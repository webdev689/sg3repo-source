---
type: system
status: live
code:
  - crates/mission/src/passages.rs
  - client/src/mission/passages.ts
  - client/src/mission/passageDialogue.ts
  - client/src/mission/dialogue.ts
  - client/src/mission/scene/dialogueHud.ts
  - client/src/mission/records.ts
  - crates/mission/src/contact.rs
  - crates/mission/src/armory/rack.rs
  - crates/mission/src/armory/rack_tests.rs
  - client/src/mission/scene/intake.ts
  - client/src/mission/scene/hud.ts
  - client/src/mission/scene/guidance.ts
  - client/src/mission/scene/fieldGuide.ts
  - client/src/mission/scene/fieldGuide.test.ts
  - client/src/mission/scene/roadBearing.test.ts
  - client/src/mission/scene/passage.ts
  - client/src/mission/wreck/bulkhead.ts
  - client/src/mission/wreck/locker.ts
  - client/src/mission/wreck/rackGate.ts
  - client/src/mission/wreck/rackPlates.ts
  - crates/mission/src/maze.rs
  - crates/mission/src/route.rs
  - client/src/mission/scene/recorder.ts
  - crates/mission/src/maze/grade.rs
  - crates/mission/tests/contact.rs
  - crates/mission/tests/grades.rs
  - client/src/mission/scene/scare.ts
  - client/src/mission/scene/scareDoor.ts
  - client/src/mission/scene/contactHud.ts
  - client/src/mission/wreck/incline.ts
  - client/src/mission/wreck/walk.ts
  - client/src/mission/wreck/walkTriage.ts
  - client/src/mission/wreck/walkPumps.ts
  - client/src/mission/wreck/walkQuarantine.ts
  - client/src/mission/wreck/walkOssuary.ts
  - client/src/mission/wreck/walkGrowth.ts
  - client/src/mission/wreck/walkMarks.ts
  - client/src/mission/wreck/walkShapes.ts
  - client/src/mission/wreck/walkStamps.ts
  - client/src/mission/wreck/ductMount.ts
  - client/src/mission/scene/echoes.ts
  - client/src/page/contactSound.ts
---
# First Contact

The player has control when the two Skitterlings first move at the far end of the intake.
Give the crawl a clear sightline between the mounts and the pressure door. The room owns the
actors. They keep their IDs and damage through pickup, disappearance into the duct and re-entry.
Use the existing Lattice rigs and the same death, stagger and hit feedback as later combat.
Keep the door, ribs and vent grilles in world space under [[How the World Is Drawn]].

## From wake to the beacon

Keep the player in control as the space tightens, climbs and turns back on itself.
Moving past the last corner brings the objective into view. The wrist, compass and
briefings use the same approach markers. Waiting at the start cannot advance the encounter.

| Passage | Route toward decreasing Z | Landmark and reveal |
| --- | --- | --- |
| Triage | 426 to 302 | Climb from the berth past the treatment bays. The last bend reveals the jammed hatch. |
| Pumps | 284 to 204 | Cross the broken shutter and climb to Iles. The last descent reveals the two breakers. |
| Quarantine | 189 to 77 | Cross the isolation ward and Okafor’s station. The last bends conceal the archive guards. |
| Ossuary | 62 to −48 | Leave both recorders behind. Climb to Reyes and descend toward the orbital tutorial. |

Each passage has its landmark: a surgical island in Triage, a pump well in Pumps, an occupied isolation tank in
Quarantine, and a torn freight deck in the Ossuary, where a cargo rack falls through the roof and the player passes on
either side. The room's ceiling is open under that torn roof, so a shot or frag goes up through the hole
([[Claude Settles Where ChatGPT's Work Disagrees With Itself]]). The first breaker reset builds the bridge across the
pump well, which joins the two wings. The west seal still takes a frag and the east rail still teaches the mantle. At
the archive, the west recorder is reached by the climb; the east recorder moves along a rail, and stops, keeping its
progress, while the player falls behind.

Use the centerline and half-width at the same Z for the visible hull, deck height,
line of sight and navigation. Check the slanted stretches at their narrowest point.
Keep a route back through the passage. Three fallen recruits lie along it, and nothing is taken from them
([[Every Inventory Item Is Drawn in Code, and the Team Tags Are Gone]]). Speaking stops inside five metres of a body.

## The long walk

Between the landmarks each passage has its own set pieces ([[The Intro Gets a Full Pass, as Claude's Own]]).

| Passage | What the player walks past |
| --- | --- |
| Triage | The ward as its last shift left it: a bed's curtain torn off its rings, a telephone off its hook, a rack one stretcher short, a tag board, drips, seats with a foil blanket, three X-rays of one chest that end full of growth, a cut stretcher on its hoist, a stripped dispensary, hands that climb to a vent, and two beds dragged off the hatch they had barred. |
| Pumps | Plant that still runs: gauges, valves, levers, a joint that vents, sight glasses that trade their water, a patched pipe that drips, a tool board with three tools back in place, the plant's diagram lighting the way to the power bay, a pool, a chained impeller, and the feeds. |
| Quarantine | A wash arch, a rack one suit short, a warning sign half scrubbed off with the bucket left under it, two cells welded shut and pushed at from inside, an isolator whose gloves breathe outward, torn sheeting, the first of the growth, and a rack of samples with one burst. |
| Ossuary | Lamps, burial drawers with one never pushed home, hanging cloths, a wall of names whose last column stops partway, and a wall of candles. Past the torn roof, helmets set down in a row with one lamp still lit; then the growth covers the walls, with a pulse that runs to the vault and a door torn open from inside. |

**Search Four's trail** runs through all four: the squad's number and an arrow on the wall, a light stick under each.
They stand at Z 416, 263, 84 and 40, and get worse the deeper they go: the third is wiped by a hand, and the last was
never finished. An arrow always points on toward the vault.

**Three glimpses** are tied to how far the pilot has come, so waiting never plays one and walking back never repeats
it: eyes behind the vent at Z 318, a hand on the inside of the cell window at Z 128, and a creature that crosses the
hole in the torn roof.

**The body on Triage's far table** lies whole and still along it, its head on the pillow and its blood flat on the top.
It is set in the room like the table, so it never turns with the pilot as a sprite would, and hangs over no edge.

**The mission's dialogue** is the owner's own and does not branch: every player hears the same lines in the same order.

**The lines** of `passageDialogue.ts` are each said once, on the way in, as the player passes what they are about. Each
is over before the next is due even at a sprint, so none covers a call about the hatch, the breakers or the recorders.

Rules for a new piece:

- Nothing is solid: the room owns collision. `wreck/duct.test.ts` keeps every piece, still or moving, out of the space
  the pilot's camera reaches. Only falling water and grit pass through it.
- It hangs on the frames of `wreck/ductMount.ts`, on one flat stretch between two ribs, never across a crease.
- What hangs, sags or bulges is a `loft` or a `dent` of `wreck/walkShapes.ts`, never a flat board.
- What moves takes its time from `walkLife`, which holds it at rest with reduced motion. No lamp flashes more than
  three times in a second (`wreck/walk.test.ts`).
- One point light shows at a time, so a piece's own light stays clear of the fault lights and the rooms'.

## The intake

[[Breakables Use Visual Cues]]. Two doors teach grenade use. At the intake, walk up to
the case and throw a frag grenade at the cracked weld. On the west ramp, stand on
the yellow line and aim at the orange X. The existing field prompt names G, RB or
Throw and brackets the grenade slot when ready. Turning away clears the throw cue.
While either seal is closed, the room supplies `canFrag` from the command check. This
keeps the prompt, gear and touch cues off during a support flight or a busy hand.
Even from a side aisle, a direct hit on the west seal calls for a grenade. A missed
throw returns the player to the case or the next grenade. The doors carry no text.

The west line and its route marker share a position seven metres east of the seal.
The mark fits inside the locker’s refill radius. Keep a standing, level throw clear
of the player at both ends of the mark. Stepping past it during a live throw toward
the seal calls for the recruit to back up. The room still computes ordinary splash
damage, including for a soldier who moves toward the blast.

Wrist instructions follow the pinned or closest reachable station. The rail belongs
to the east breaker. Once the west seal opens, the next step there is to enter the
ring and use the breaker. The recorder, relay and support drop each show the next
action as the room advances. An incoming patrol holds the exit closed.

The map, radio and wrist reveal the blocked route at Z 312. The emergency case at Z 304
supplies one frag. A missed throw can be replaced as soon as its fuse and blast finish.
Only a physical blast at the cracked weld opens the way. The training charge cannot hurt
the recruit. Bullets, a sprint jump and the old pickup position do not bypass the hatch.
The blast saves the open hatch immediately. Leaving before choosing a weapon returns the
recruit to the empty case with the passage open. The scouts wait for the next crossing.

The room reveals ten mounts after the breach. The two sides offer different foundries in
each of five classes, with one working weapon per firing variant. The room rolls the stock
from the saved campaign seed on a separate stream. The first shot in a fight still uses
combat randomness. The opened seal updates the navmesh and the wrist.
The room gives the blast 1.2 seconds to clear before accepting a weapon choice. Walking
during the blast is safe. Breaking the weld ends its spoken hint. The armory guide and
mount prompts take over once the dust clears.

Visor events stay out of speech, captions, announcements and pause history, including in
practice and drills. Keep pickup, objective and weak point feedback on the field HUD.
The commander uses a silhouette until creation. Combat calls sit below the compass to
leave the sights clear. Recordings show playback progress and a warning near the edge of
recorder range. The current voice and subtitle share one clock.

The field plate shares the Codex's briefing gates. It teaches movement after the rescue, aiming before
the pressure door opens, and pinning a route once the stations appear. The west relay and the Gatling
each use the first visible Orbital row. The room decides when that row is available. Outside either end
of the drop lane, return to the amber mark. Inside it, sheathe a drawn blade before calling the Gatling.
Once the beacon is away the pickup takes over.

Optional lessons last up to four seconds, with four seconds clear between them. They follow the current
input device and stay spent for the same commander between drops in one session. A required action,
a live grenade, a radio caption or the sights clears the lesson. No lesson changes a save or a spoken line.
On the surface the amber bracket lesson waits for a rifle actually lining up a burst.

Inspect either wall within 1.6 metres and use the displayed weapon to commit. Where
two mounts overlap, looking toward one favors that weapon. Turning away from the wall
clears the selection. The primary, sight and original empty mount persist through death
and reconnects. Later refits leave that mount empty. The power deck has its own demolition
locker, tougher seal and ordinary blast damage. Returning files without an expedition
keep their old floor pickup.

| Clock | What the player can see or hear |
| --- | --- |
| Cross the broken seal at Z 300 | Two distant crawlers cross, separate, climb and go quiet inside opposite ducts. |
| Weapon taken | Save Breach. Keep control of the player and hold the far lock shut. |
| 2.8 and 4.2 s | The grilles fail in sequence. Surviving scouts lead a second pair. The commander identifies the Skitterlings. |
| 5.55 to 8.63 s | Five irregular blows travel across the door. The player mistakes the noise for a survivor. |
| 9.2 s | The damaged lock gives. The first silhouettes become visible through the seam. |
| 9.62 s | The collision barrier releases. Five Husks converge and stumble through in ranks. |
| Beyond Pumps, Z 217 | The commander briefs the two breakers. Either side can go first. |

The same clock drives sound, steel deformation, entry poses and subtitles. Keep negative
enemy clocks out of the threat count and navigation. The brief view through the opening
only exposes the waiting rank visually. A retry restores a closed entrance and a full
ambush at the rack. Replaying a saved checkpoint starts a new encounter.

## Inside the wreck

The west power run rises 1.15 m and the east 0.38 m; the two archive routes rise 1.35 m. Each crosses a landing and
descends again, so the player can double back. Use the room's twelve floor faces for all four rises. Preserve clearance
at the cabinet lips, blast line, mantle, the west recorder's ring and the east recorder's rail. The wrist marks uphill
direction and the surviving walls. Gaps in the action carry the story through a ruptured cabinet, the last pulse trace
and the handprint on the isolation glass.

When changing a turn, walk both directions and check ground contacts, airborne hits, pursuit,
blast occlusion, wrist routes, saves and all four starter replays. Recheck the room and
WebAssembly campaign fingerprint before using [[The Hollow Orbit's Parts]] in a build.

## Limits

- A player spent about five minutes trying gunfire at a door before finding the grenade.
  Watch a new player find the case, open both seals and recover from a miss without coaching.
  Check the weapon wall and Flicker encounter on the same run.
- The long walks were looked at on a software GPU. How they are on a real graphics card or on a phone, no one has said.
  The body on Triage's table was drawn in a browser outside the game.
