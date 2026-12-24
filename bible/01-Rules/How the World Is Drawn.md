---
type: rule
status: in force
---
# How the World Is Drawn

ChatGPT's rule, which came with its build ([[ChatGPT Builds, and Claude Integrates Its Pull Requests]]).

Choose how to draw **each part** by what the player sees it do. Keep the approved art, scale, materials and
animation. The same rules hold in a mission, on the vessel, in the city and in a film.

## Choose in order

Split the object first. A supply pod has a solid carrier, a floating weapon icon and a light. Apply the first
matching rule to each part. A named exception covers only that use.

1. **Only the viewer sees it.** Use the first-person artwork or the interface.
2. **It belongs to the sky.** Use the location's sky and its separate celestial bodies.
3. **It is a character, creature or something worn or held by one.** Use the actor's sprite rig at every scale.
4. **Its shape matters in the world.** Model it in low-poly 3D if it blocks a path or shot, carries weight, has
   moving parts, breaks apart or needs to show different surfaces as the camera moves.
5. **It lies on a surface.** Put lasting detail in the material and local marks on decals fixed to that surface.
6. **It only needs a silhouette or light.** Use a cutout, particle or glow for the cases below. Anything else
   with volume defaults to a model.

## People and equipment

- **World actors.** Commanders, soldiers, residents, distant infantry and the Lattice, including the Bulwark,
  use their own animated sheets. A billboard faces the camera. The actor's heading selects the facing on the
  sheet. Keep the foot pivot, pose clock and contacts through turns, reactions, death and transfer. Use the
  Commander rig for creation, meetings and arrivals. Procedural faces belong only in portraits and speech.
- **Scale.** Follow the Art Bible for standing human masters. Use a 96 × 80 cell, 60 pixels tall from rows
  12 through 71, pivot (48, 72), facings S, SE, E, NE, N, NW, W, SW. S faces the viewer. Keep left and right
  markings on the wearer. Crops retain the pivot. Residents and creatures keep their own atlas metadata.
- **On the body.** Weapons, packs, holsters and the wrist follow the rig's sockets and draw order. In first
  person use the registered pixel layers for hands, weapon, wheel grip and wrist. The gesture and item state
  agree in both views. For new long-gun Ready poses follow Ready Standard v1, Sanguine C, at 192 × 108 with
  both long edges converging on (96, 54). Keep approved poses, aimed sights and the reticle independent.
  [[Weapon Perspective]] says how a held weapon and its shot line up in both views, and
  [[How a Gun Is Drawn in Code]] how one made in code gets its detail.
- **Off the body.** Model a thrown grenade, deployed beacon, mounted gun or physical weapon lying on a rack
  or on the ground. The floating pickup symbol above a carrier may use a billboard. The inventory uses its
  own side view. Each representation comes from the same item.

## Places and effects

| Part | Draw it this way |
|---|---|
| Terrain, buildings, corridors, cover, wrecks | Model the walkable and blocking shape. Model ledges, rails, door openings, breakable sections and large fragments. Put seams, wear and shallow cracks in the material. |
| Consoles, doors, crates, transfer pads | Model the housing and moving parts. Fix the display, labels and markings to their surfaces. A prompt can be an overlay. |
| Vessels, shuttles and aircraft | Use hull models for flight, warp, orbit and docking. Model interiors and working controls. |
| Vehicles | Use hull models. Model the wheels or tracks, the turret and its guns, hatches and lamps, and no interior: a vehicle is [[Vehicles Are Only Seen From Outside\|only seen from outside]]. Only a distant, unreachable background convoy may use matched directional views such as the Panther's 24 angles. |
| Trees, vegetation, crystal and flesh | Model substantial trunks, branches, pods, spikes and any cover. Use fixed crossed cutouts for dense leaves and upright billboards for small, nonblocking growth. Anchor them at their roots. |
| Impacts and damage | Use surface decals for scorch, stains, blood pools and tracks. Move or remove them with their surface. Give real holes, craters and broken cover a changed shape. |
| Smoke, spray, sparks and fire | Use depth-tested cards or particles. Anchor flashes and exhaust to their emitters. Beams join their world endpoints. Additive light never writes depth. |
| Shadows and warnings | Put shadows at actual contacts on the receiving surface. Keep them out of actor sheets. Put attack footprints on the affected ground and time them to the attack. |
| HUD, maps, inventory and dialogue | Draw icons, text, portraits and reticles in the interface. A symbol on a chart never stands in for its subject in flight. |

## Sky and location

Keep the skybox for the sky, stars and weather. Place the sun, moons and other visible worlds separately by
system, parent body and observer location. Use the same relationships for every site, flight and orbit. The
horizon, local time, clouds and terrain can hide a body. Never paint a second copy into the skybox.

Raum has one rocky moon and no neighbouring planet disc in its surface sky. From orbit, draw Raum itself.
Other placements remain proposals until confirmed. A missing location never borrows Raum's moon. Use the
same 2:1 surface map for a world's chart, orbit and approach, with light and weather applied separately.

## Why

The player must be able to trust a ledge, a shot, a silhouette and the sky above the same place on every visit.
The rules of play own collision, hit shapes and timing. A change in drawing detail cannot change any of them.

## How it is checked

- Review close up, from the side, behind cover and at distance. World cutouts test depth. Use the overlay
  batch in [[GPU Drawing]] only for layers that need no world depth. Match weak points to the active pose.
- Reduce detail by projected size. Keep the silhouette, pivot, facing, motion and shadow through each switch.
  Check both directions of travel for popping or flicker. Never simplify away an interaction or warning.
- Compare native pixels with [[The Art]] and the approved sheets. Check the same location from the ground,
  approach and orbit. Review on phone, tablet, desktop and wide screens under
  [[Every Screen Size and Mobile From the Start]]. Identify any exception and show where it applies.
