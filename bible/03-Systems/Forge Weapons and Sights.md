---
type: system
status: live
code:
  - tools/forge/weapons.py
  - tools/forge/weapon_moves.py
  - tools/forge/folding_blade.py
  - tools/forge/photon_rifle.py
  - tools/forge/sights.py
  - tools/forge/weaponkit.py
  - tools/forge/aim.py
  - tools/forge/fp_weapons.py
  - tools/forge/test_weapons.py
---
# Forge Weapons and Sights

The weapons the [[Sprite Forge]] draws: the folding blade and the photon rifle, in the hand, carried on the body and
as item pictures, in third person and first; the rifle's integrated rail and the three sights that fit it; and
aiming down the sights in first person
([[First Person Aims Down the Sights, as Starfield Does, With Optics on an Integrated Rail]]). Each is built in code
in Blender from shapes made of real parts (`weaponkit.py`), to its own design, lit as the figure is and graded on a
gun's curve (`palette.py` `CURVES`).

## How it works

- **The folding blade** (`folding_blade.py`): a long two-hand hilt wrapped in slate with gunmetal fittings, a finned
  pommel closed by a hex bolt, a squared guard bolted through and vented at its ends, an emitter collar lit ember with
  heat-sink fins, and a slightly curved single-edged blade of five segments that telescope into the hilt, a fuller down
  each flat; its edges rounded, its metal and its grip finished as the rifle's are. Drawn, its element is a thin line
  of crimson on the blade's own edge, down each flat and brighter on the keen edge, with no light round the blade;
  the page pulses it, two palette steps up and back each 1.6 seconds, and holds it still where the player asks for
  less motion (`client/src/testground/blade.ts` `PULSE`). Its state is how far it is unfolded and how far the element
  is lit from the guard; a draw unfolds it, then lights it.
- **The photon rifle** (`photon_rifle.py`): a chunky semi-automatic carbine, one shot a pull. A deep gunmetal receiver
  chamfered along its top and belly, with ceramic panels cut by seams and bolted at their corners, a wide hazard band
  low on each side, a raised side plate over the grip with a selector lever, its pins and a charging handle in a slot
  behind the counter; a stock stepped down to a slate cheek pad, a ribbed butt pad over its plate, a sling socket and a
  round sling loop; a raked grip with finger bands and ribs on its sides, and a guard bent up into the receiver. The
  barrel's shroud, which the left hand holds, carries on the receiver's lines in squared gunmetal: a ceramic panel cut
  by a seam, short horizontal vents louvred behind, the hazard band run on to its front, a slate guard under the hand
  and a finned slate heat sink before the photon emitter's three lit rings, wound with a coil and crowned with lugs at
  the muzzle. A counter is built into the receiver's top over the grip: its face cut down into the body and tilted back
  toward the eye, dark glass in a thin bezel between the receiver's sides standing just proud of it, no higher than the
  rail's teeth, and a lit strip down each side, so side on it reads as a lit spot. The glass stays dark: the page draws
  the count on it. A charge cell, grooved round, sits under the receiver. Its places (grip, forestock, butt, cell,
  muzzle) are the rifle moves' own (`rifle.py`), so the hands land on it by construction.
- **The rail and the sights** (`sights.py`): a toothed rail runs along the rifle's top from the counter over the shroud.
  One sight fits its back half at a time, each square over the rail's middle and looking along its own sight line:
  - `iron`: at the rear, a slim post on a squared slate block holds a diamond aperture with a small pronged insert
    pointing up inside it, two thin guard wings flare out at their tops, and a knurled knob with a hazard cap sits
    on the right; at the front, a slim post on its block with a lit photon dot on its tip. Aimed, the dot stands in
    the diamond between the prongs. It stands taller than the others, so aimed the receiver stays under the view;
  - `reddot`: open, with no glass and no box: two slim uprights rise from a sill and lean in toward their open tips,
    on a V of arms from a low slate mount with a knurled wheel on each side, and a small lit emitter on the sill;
  - `optic`: a short scope of about three times on two rings, its bells flared and ribbed, a knurled turret on its
    top and its right, a lens in each bell, on one mount clamped over the rail from its back to the front ring.

  The sights are slim seen aimed and deep along the rail, plates and fins, so they read side on too. Each names the
  point the page aims by: the front post's dot, the middle of the red dot's window, the eyepiece lens's middle. The
  optic's glass is tinted on the figure and the item pictures and a hole in first person, so the page draws the
  reticle and shows its scene through it. The page draws the red dot's dot, and no tint.
- **Where each is carried** (`weapon_moves.py`): the blade folded in a clamp on the left hip, the rifle slung across
  the back. The blade's draw: the right hand crosses to the hip, pulls the hilt from the
  clamp and brings it up, the segments unfolding one after another as it rises, then the element lighting to the
  point as it settles into the carry. The rifle's: the right hand reaches back to the grip, swings it round the right
  side and across the body, and the left takes the shroud at port arms. Each holster is its draw backward. A frame's
  gear says where each weapon is (`blade` at the hip, folded in the hand or drawn; `rifle` on the back or in hand).
- **Third person** (`weapons.py`): a layer a place, shown or hidden by the frame's gear.

  | Layer | Moves it is drawn in |
  |---|---|
  | `blade` | The blade's moves, and `run`, `crouch`, `crouch_walk`, `jump`, `fall`, `land`, `death`, `dead` |
  | `blade_folded` | `blade_draw`, `blade_holster` |
  | `blade_hip` | Every move but the blade's own, and the blade's draw and holster |
  | `rifle`, `sight_<s>` | The rifle's moves |
  | `rifle_back`, `sight_<s>_back` | Every move but the rifle's own, and the rifle's draw and holster |

  The page draws one sight's layers, the one fitted. The item pictures are `blade` and the rifle with each sight
  fitted (`rifle_iron`, `rifle_reddot`, `rifle_optic`).
- **First person** (`fp_weapons.py`): the layers `blade`, `rifle` and `sight_<s>`, each built once and read into
  arrays, a frame moving only its pieces (the blade's fold, the reload's cell, the flash). The blade's draw rises
  from below the screen's left, the rifle's from below its right; each holster is its draw backward. Every rifle move
  draws all three sight layers but the aim moves, which draw their own sight alone.
- **The blade's blows** (`specs/fp-holds.json`): No Shores' sword's poses, each frame where No Shores has it; the
  blows down, down-left and left are turned half a turn about the blade, so the single edge leads into the blow,
  as a test holds (`test_fp.py`). The thrust stabs, so it is No Shores' unturned.
- **The reload's grip** (`fpheld.py`): the left hand closes round the cell, the palm on its side, the fingers round
  its front, the thumb round its back to the far side, the hand on its lower half below the well's mouth, from the
  frame the cell is taken until it is seated again; the right hand and the rifle stay as they are.
- **Aiming down the sights** (`aim.py`): for each sight, `rifle_aim_in_<s>` (4 frames up from the ready, eased in and
  out), `rifle_aim_<s>` (1) and `rifle_aim_shot_<s>` (3: at the sights, the shot with its flash, settled). Aimed, the
  eye stands on the sight's line, the sight's own distance behind its rear, the rifle straight ahead, belly down, the
  receiver filling the screen's lower middle under the sight, and the aim point exactly at the screen's middle. The shot
  kicks the rifle back and turns its muzzle up about the eye. The aim moves are the rifle's hold, lit as the hip is,
  the hands where the hip holds them: on the grip and round the guard, under the receiver, only what really shows past
  it drawn.
- **Shape and shading**, every weapon and sight in every picture: a plate's edges where its faces meet at more than
  30 degrees are rounded in its mesh itself (`weaponkit.mesh`'s `bevel`, `BEVEL`; at most 1.5 mm on a solid a hand
  holds), and it is shaded smooth with its edges split where its faces meet at more than 40 degrees
  (`weaponkit.SHARP`; in first person `_hard` splits a piece's vertices there), so its faces stay flat, its edges crisp
  and lit along their rounds. A turned or swept body (`smooth`: the barrel, a collar, a coil, the sling) shades
  smooth whole, its ends rounding into its sides. A gun's look takes a finish (`materials.FINISH`): its metal the
  steel's, its matte parts the stock's, its vent a bore's; a finish rounds its edges in the shading, darkens its
  crevices and gives the eye alone a sky to see in it (`materials.dress`). A light and the counter's glass take none.
  The render, the depth and parts, first person and the hand check all read the same mesh. Detail is cut into the
  parts at their own size: seams as gaps between pieces, bolts, ribs, knurls, louvres, fins. Each hold keeps the light
  its kind of weapon is lit with ([[Sprite Forge]]).

### What the page reads

- **Third person**, in each body's moves that draw `rifle`: `muzzle`, `[[[x, y], ...frames], ...five views]`, the
  muzzle's middle in the move's cell's pixels from its top left, slung or in hand.
- **First person**, in every rifle move, a list a frame: `muzzle`, `[x, y]` on the 320x200 design screen; and
  `counter`, `[x0, y0, x1, y1, x2, y2, x3, y3]`, the counter glass's corners (top left, top right, bottom right,
  bottom left, its top the edge away from the stock), or null where it is behind the eye, turned from it, a corner
  hidden by the receiver's sides, or off the screen. In an aim
  move: `aim`, `[x, y]`, exactly `[160, 100]` at the sights and in the shot's first frame; the red dot's `window`, `[cx,
  cy, rx, ry]` (its middle, half the frame's inside at its narrow top, half its height); the optic's `lens`, `[cx, cy,
  r]`. The lens is the nearest
  thing to the eye: the page draws none of the forge's layers inside it, only its scene and the reticle, where the rifle
  and the hands behind it would otherwise show. Through the red dot's open window the rifle ahead shows as it would.

### Adding a weapon or a sight

- **A weapon**: a module that builds it in its held frame from `weaponkit.py`'s shapes and names its looks; its
  layers in `weapons.py`, one a place it can be, with `moves=` and the item flag; its draw and holster in
  `weapon_moves.py`, a gear state saying where it is each frame; its first-person layer, moves and marks in
  `fp_weapons.py`. A test checks its places meet its moves' hands (`test_weapons.py`).
- **A sight**: a builder in `sights.py` added to `BUILD` and `NAMES`, and its entry in `SIGHTS` (its line's height,
  its aim point along the rail, its rear and its eye relief). Its layers, items and aim moves follow from `NAMES`; a
  sight with glass of its own names its mark in `aim.sight_marks`.

## Tests

`test_weapons.py`, without Blender: where the blade is worn and how it leans; which layers each move draws and the item
flags; one shot a pull in both views; the aim moves' frames and flashes, the aim at the screen's middle, the window and
the lens; the aim in the rifle's hold; every first-person rifle move's muzzle and counter; the near clip; the split at
hard edges (a box's faces flat, a tube's sides round). Under Blender's Python it also builds the rifle (butt to muzzle)
and each sight on the rail (the optic's clamp down the teeth's sides), the iron sight's post dot on its line; the hold's
cell is the model's; the hip hold runs on into the room below the screen; and in every frame that names the counter, its
corners a pixel in lie on the glass. `test_fp.py` checks the reload's left hand: nothing of it in the cell, the index,
middle and ring fingertips and the thumb's on it, the little finger within 5 mm under its foot, and all of it below the
well's mouth.

## Limits

- The counter's null marks only what the rifle hides: a hand over the glass is not checked.
- In a reload the hand is broader than the cell below the well, so its little finger curls under the cell's foot.
- Which weapons take which sights is the owner's, weapon by weapon; the rifle is drawn with all three.
- The blade at the hip is rigid on its clamp: it does not swing with the stride.
- In first person the optic's lenses are holes: the page draws the reticle and any tint itself.
- First person has one aim for both bodies, as it has one arm shape.
