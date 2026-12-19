---
type: system
status: live
code:
  - crates/mission/src/passages.rs
  - client/src/mission/passages.ts
  - client/src/mission/passageDialogue.ts
  - client/src/mission/records.ts
  - crates/mission/src/contact.rs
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
  - client/src/page/contactSound.ts
---
# First Contact

The player has control when the two Skitterlings first move at the far end of the intake.
Give the crawl a clear sightline between the rifle and the pressure door. The room owns the
actors. They keep their IDs and damage through pickup, disappearance into the duct and re-entry.
Use the existing Lattice rigs and the same death, stagger and hit feedback as later combat.
Keep the door, ribs and vent grilles in world space under [[How the World Is Drawn]].

## From wake to the beacon

Keep the player in control as the space tightens, climbs and turns back on itself.
Moving past the last corner brings the objective into view. The wrist, compass and
briefings use the same approach markers. Waiting at the start cannot advance the encounter.

| Passage | Route toward decreasing Z | Landmark and reveal |
| --- | --- | --- |
| Triage | 426 to 302 | Climb from the berth past the treatment bays. First movement at Z 303. |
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
Keep a route back through the passage while the player can still recover tags.
Speaking stops inside five metres of a body. Tag recovery is silent. A collected tag
offers a separate playback prompt between five and twelve metres away. Return to the
body during playback to stop it. Pause → Squad keeps the text.

## The intake

| Clock | What the player can see or hear |
| --- | --- |
| Search | Two distant crawlers cross, separate, climb and go quiet inside opposite ducts. |
| Rifle pickup | Save Breach. Keep control of the player and hold the far lock shut. |
| 2.8 and 4.2 s | The grilles fail in sequence. Surviving scouts lead a second pair. Venn identifies the Skitterlings. |
| 5.55 to 8.63 s | Five irregular blows travel across the door. The player mistakes the noise for a survivor. |
| 9.2 s | The damaged lock gives. The first silhouettes become visible through the seam. |
| 9.62 s | The collision barrier releases. Five Husks converge and stumble through in ranks. |
| Beyond Pumps, Z 217 | Venn briefs the two breakers. Either side can go first. |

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
