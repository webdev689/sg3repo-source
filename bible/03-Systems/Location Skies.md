---
type: system
status: live
code:
  - client/src/platform/skyCatalog.ts
  - client/src/gpu/celestial.ts
  - client/src/gpu/raumSky.ts
  - client/src/mission/render/lighting.ts
  - client/src/gpu/bridge.ts
  - client/src/gpu/bridgeShader.ts
  - client/src/gpu/bridgeSky.ts
  - client/src/gpu/bridgeAxis.ts
  - client/src/mission/keel/axis.ts
  - client/src/game/warp.ts
  - client/src/game/homecoming.ts
  - client/src/mission/scene/fieldUnit.ts
  - client/src/mission/scene/hud.ts
  - tools/stargrim/conquest-board.tsv
  - tools/stargrim/conquest-regions.tsv
---
# Location Skies

Follow [[How the World Is Drawn]]. The skybox carries the backdrop. The system tells the player what else
can be there. A region faces a different part of the same sky. An art pass cannot add a planet as scenery.

## Raum

Keel contains Raum, Tern, Juniper and Aurum. Only Raum's one rocky moon resolves alongside the sun in the
surface sky. There is no neighbouring planet disc. The ringed world Aurum belongs elsewhere in Keel. Its
rings never belong to Raum's moon. In orbit the primary itself can fill the view.

The mission sky and the flight use the same seeded lunar shader and reference direction. The panorama's upper band
contains dusk and clouds. Its alpha stores transmission from 128 to 255. The star, terrain, storm and noise bands remain
independent. The field lays moving ash over the moon. The city uses the cloud mask and fades the sunset at night. The
Iron Vow's windows use the commander's camera and saved planet. The bridge draws the Conquest globe below the ship. The
same sky catalog supplies the moons and visible siblings beyond its limb. Other players' vessels hang in front of it
([[The Shared Orbit]]). The star field alone covers an unknown orbit. The lighting and cloud motion are visual effects.
The neighbouring bodies keep their catalog bearings.

## The Axis through the bridge windows

When [[The War]] places the Axis over the vessel's planet, the commander can watch it from the deck.
Guests see their host's orbit. The needle, blades, rings and beam come from [[The Intro's Finale]].
The first blast falls four seconds into the assault. Every sixteen seconds the rings fold, the needle
shifts to another bearing and a trace of light hangs over the old site. The shock opens the cloud cover
before the red crystal and flesh spread. The deck, crew and other vessels can obscure the view.

The deck follows the war clock through arrival and return visits. Joining an ongoing assault shows the
current strike. The latest marks cool as the ground rotates. The three visible strike sites are staged
for the windows. They do not select targets or decide ownership.

Lasting growth follows the chart's region sites. A Lattice advance past the opening line brings the
first veins. Held ground stays transformed after departure, even on a later visit. A successful defence
removes the incursion and taking a region back clears its growth. Watching does not advance the war.

The Axis waits without firing once the last assault closes, until it leaves. An expired report cannot
award ground. There are no live attacks during travel. Reduced motion holds a quiet pose. The scripted
burn on Raum remains part of the film.

## Chart and regions

The local Conquest board supplies world IDs and system membership. The catalog assigns an orbital radius,
reference phase and visual radius in common scene units. These are staging choices. The chart's political
boundaries, list order and screen coordinates have no physical meaning. Only Raum's satellite count and lack
of visible neighbouring planets are fixed by the owner. The other layouts are proposals for review.

For each observer, subtract the host's position from each other world around the same star. The angular
radius is the arcsine of the visual radius divided by the distance. At this reference epoch a full diameter
under 0.30 degrees has no disc. A body's limb can clear the horizon while its centre is still below it.
Moons carry parent-scoped IDs, bearings and angular radii. The reference sky uses east, up and south.
Longitude runs east and the chart's latitude runs south, both in radians. Rotate all bodies together into
that local frame. An unknown host gives no sky assignment. No neighbours come from another system.

Sol Court and the wreck share the landing reference frame pending a survey of their exact locations. The
atlas evaluates the 184 chart regions and the two Raum locations. The intro plays on Raum, and [[Operations]] on every
planet with ground.
The first Nacre region demonstrates two moons and distant Kestrel. A different region can have all three
below its horizon. A region never rerolls a sky.

## Extending the chart

1. Match each new world ID, star system and sector against the chart. Keep a single row per body. Supply
   the layout explicitly and run the catalog tests. Distinguish proposals from owner decisions.
2. Use the sky projection for the selected region. Render the actual host from orbit and omit it from
   surface views. A ring follows its parent. Resolve the same angular size at a given field of view on
   every display. Show only what is in front of the camera.
3. Reuse the approved planetary surface where available. Apply local lighting, weather and depth separately.
   Never bake a second moon into a panorama. A mission cannot load another world's sky as a fallback.
4. Check daylight, darkness, oblique approaches, cloud and terrain coverage, the horizon and orbit.
   Compare the same feature during a camera turn, on landing and on a return visit.
