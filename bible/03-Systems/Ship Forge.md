---
type: system
status: live
code:
  - tools/forge/vesper.py
  - tools/forge/meshspec.py
  - tools/forge/shipstage.py
  - tools/forge/shipdraw.py
  - tools/forge/shipfx.py
  - tools/forge/sheets.py
  - tools/forge/shiprender.py
  - tools/forge/specs/vesper-mesh.json
  - tools/forge/test_ships.py
---
# Ship Forge

The forge draws the [[Testspace]]'s starship ahead of time, as it draws the figure ([[Sprite Forge]]): the owner's
model of Vesper 07 and what the forge adds to fly and fight it, with the light baked in and every pixel one of the
palette's colours, at every turn the chasing camera sees it at
([[Starships Are Forged Like the Figure and Flown Freely, Arcade Style, Seen From Behind]],
[[The Ship Locks On and Homes, Its Jets Only Strafe and Lift, and It Lands on One Belly Gear]],
[[The Ship Lands on Three Smaller Gears, and Its Boost Is Faster With Camera Effects]], [[A Boost Has More Oomph]],
[[The Strafe Boosters Follow the Engine Colour, and Their Flares Are Animated]]).
[[Rendering the Forge]] says how to draw it.

## How it works

- **The model.** The owner's model comes as a `.glb`, which the repository does not hold: `meshspec.py` turns it into a
  text spec, `specs/vesper-mesh.json` (its points welded to the millimetre, a material a triangle, its nose turned along
  +Y), and builds it in Blender again from the spec. `vesper.py` puts each of the model's 14 materials on the palette
  and adds what the model lacks: a blaster on each nacelle's flank, a missile launcher under a door on each shoulder, a
  phaser under the chin, jet blocks with their nozzles at the nose and the tail, and the gear: three small legs, one
  under the front and one under each wing's root, each in a bay behind two doors
  ([[The Ship Lands on Three Smaller Gears, and Its Boost Is Faster With Camera Effects]]). The doors swing open first,
  then each leg telescopes down onto its foot, all three to the one ground, standing the ship level; stowed, nothing of
  them shows outside the hull.
- **The views.** `shipstage.py` sets the figure's stage with its camera behind the ship and 12° above it, 10 pixels a
  metre, the figure's lights pitched with it. The ship is drawn at each view of a grid, turned off the camera's way:
  yaw -30° to 30° by 10° (nose right positive), pitch -20° to 20° by 5° (nose up positive), roll -45° to 45° by 15°
  (right wing down positive), 441 views numbered with the rolls fastest.
- **The layers.** A view is drawn as layers the page stacks by depth: the hull; the gear at seven frames from stowed to
  down; each launcher's door at three from shut to open; the plumes at low and at high power, a boost's over three
  times the low's length and a step hotter, three frames of flicker each; each of the ten jets' flares, a burst then
  three frames of the plumes' flicker; each muzzle's flash, two; the phaser's lens alight, two. Light of its own (a
  plume, a flare, a flash, the lens) is laid pixel by pixel, not rendered: each piece its palette step, the hottest
  over the rest.
- **The world's effects** face the camera and are drawn once, for the page to lay anywhere at any size: a missile's
  blast (eight frames), a spark (four), the phaser's burn where it strikes (three), a missile's motor (two) and the
  practice drone (two, its lamp blinking).
- **The paint.** Each pixel's paint channel is in the depth image's blue (1 the primary, on sand 13; 2 the secondary,
  ember 8; 3 the trim, hazard 11; 4 the engines' light, photon 11, the plumes and the jets' flares; 0 none). The ship
  has one pattern, the one it is drawn with. The page paints a channel another colour, step for step.
- **The sheets.** `sheets.py` packs every frame, cut to its box, onto pages 2048 pixels wide: `ships_<n>.png` the
  colour; `ships_<n>_z.png` the depth along the camera from the ship's middle in R and G (16 bits, half millimetres
  from 16 m before it) and the paint in B; and `ships.json`, the index of every frame's cell.

## Limits

- The forge draws no bolts, beam or trails: the page draws them in palette colours.
- One ship, Vesper 07.
- The ship's sheets are not in the forge's cache: each run draws them all again.
