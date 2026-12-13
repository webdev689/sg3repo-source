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
in Blender from plain shapes (`weaponkit.py`), to its own design, and lit and graded as the figure is.

## How it works

- **The folding blade** (`folding_blade.py`): a long two-hand hilt wrapped in slate with gunmetal fittings, a squared
  guard and an emitter collar lit ember, and a slightly curved single-edged blade of five segments that telescope
  into the hilt. Drawn, a crimson element of light wraps the whole blade, brightest on the edge and at the tip. Its
  state is how far it is unfolded and how far the element is lit from the guard; a draw unfolds it, then lights it.
- **The photon rifle** (`photon_rifle.py`): a chunky semi-automatic carbine, one shot a pull. A deep gunmetal receiver
  with ceramic panels and seams cut into them, a wide hazard band low on each side, a stock stepped down to a slate
  cheek pad and a butt plate with a sling loop under it, and a raked grip with finger bands. The barrel's shroud, which
  the left hand holds, carries on the receiver's lines in squared gunmetal: a ceramic panel cut by a seam, short
  horizontal vents, the hazard band run on to its front, a slate guard under the hand and a finned slate heat sink
  before the photon emitter's three lit rings at the muzzle. A screen over the grip shows the shots left, and a charge
  cell sits under the receiver. Its places (grip, forestock, butt, cell, muzzle) are the rifle moves' own (`rifle.py`),
  so the hands land on it by construction.
- **The rail and the sights** (`sights.py`): a toothed rail runs along the rifle's top from the screen over the shroud.
  One sight fits its back half at a time, each square over the rail's middle and looking along its own sight line:
  - `iron`: a rear aperture ring between two guarding ears and a front post between two more, a lit insert under
    the post's tip, standing taller than the others so the receiver stays under the view;
  - `reddot`: a compact squared housing on a low mount, open at both ends, a glass window across it;
  - `optic`: a short scope of about three times on two rings, its bells flared, a turret on its top and its right,
    a lens in each bell.

  Each names the point the page aims by: the front post's tip, the dot's place in its window, the eyepiece lens's
  middle. The glass is tinted on the figure and the item pictures and a hole in first person, so the page draws the
  dot and the reticle and shows its scene through it.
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
- **Aiming down the sights** (`aim.py`): for each sight, `rifle_aim_in_<s>` (4 frames up from the ready, eased in
  and out), `rifle_aim_<s>` (1) and `rifle_aim_shot_<s>` (3: at the sights, the shot with its flash, settled). Aimed,
  the eye stands on the sight's line, the sight's own distance behind its rear, the rifle straight ahead, belly down,
  the hands and the receiver filling the screen's lower middle under the sight, and the aim point exactly at the
  screen's middle. The shot kicks the rifle back and turns its muzzle up about the eye.

### What the page reads

- **Third person**, in each body's moves that draw `rifle`: `muzzle`, `[[[x, y], ...frames], ...five views]`, the
  muzzle's middle in the move's cell's pixels from its top left, slung or in hand.
- **First person**, in every rifle move, a list a frame: `muzzle`, `[x, y]` on the 320x200 design screen. In an aim
  move: `aim`, `[x, y]`, exactly `[160, 100]` at the sights and in the shot's first frame; the red dot's `window`, `[cx,
  cy, rx, ry]` (its middle, half its width, half its height); the optic's `lens`, `[cx, cy, r]`. The lens is the nearest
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

`test_weapons.py`, without Blender: where the blade is worn and how it leans; which layers each move draws and the
item flags; one shot a pull in both views; the aim moves' frames and flashes, the aim at the screen's middle, the
window and the lens; every first-person rifle move's muzzle; the near clip. Under Blender's Python it also builds the
rifle (butt to muzzle) and each sight on the rail, the iron sight's post tip on its line.

## Limits

- `PLACEHOLDER_SHOTS`: the rifle's screen shows 30 shots, not the owner's number, until they set one.
- Which weapons take which sights is the owner's, weapon by weapon; the rifle is drawn with all three.
- The blade at the hip is rigid on its clamp: it does not swing with the stride.
- In first person the red dot's window and the optic's lenses are holes: the page draws any tint itself.
- First person has one aim for both bodies, as it has one arm shape.
