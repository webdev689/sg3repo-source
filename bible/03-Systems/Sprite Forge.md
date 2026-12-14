---
type: system
status: live
code:
  - tools/forge/render.py
  - tools/forge/moves.py
  - tools/forge/layers.py
  - tools/forge/mannequin.py
  - tools/forge/anatomy.py
  - tools/forge/body.py
  - tools/forge/meshes.py
  - tools/forge/shape.py
  - tools/forge/rig.py
  - tools/forge/mathx.py
  - tools/forge/posing.py
  - tools/forge/keyed.py
  - tools/forge/agility.py
  - tools/forge/blade.py
  - tools/forge/rifle.py
  - tools/forge/hair.py
  - tools/forge/hairhang.py
  - tools/forge/patrol.py
  - tools/forge/patrolsuit.py
  - tools/forge/patrolgear.py
  - tools/forge/meridian.py
  - tools/forge/paint.py
  - tools/forge/suitmodel.py
  - tools/forge/modelcut.py
  - tools/forge/patrolfp.py
  - tools/forge/outfitkit.py
  - tools/forge/materials.py
  - tools/forge/palette.py
  - tools/forge/stage.py
  - tools/forge/drawing.py
  - tools/forge/raster.py
  - tools/forge/strips.py
  - tools/forge/cache.py
  - tools/forge/madeof.py
  - tools/forge/fphand.py
  - tools/forge/fparm.py
  - tools/forge/fpheld.py
  - tools/forge/fplayers.py
  - tools/forge/fpstage.py
  - tools/forge/fprender.py
  - tools/forge/items.py
  - tools/forge/handaudit.py
  - tools/forge/specs/
  - tools/forge/test_kinematics.py
  - tools/forge/test_output.py
  - tools/forge/test_fp.py
  - tools/forge/test_items.py
  - tools/forge/test_outfit.py
  - tools/forge/test_hands.py
  - tools/forge/test_cache.py
  - shared/palette.json
---
# Sprite Forge

The forge draws the testground's human figure ahead of time: Blender builds the body, what it wears and what
it holds, poses it in each move, and renders each as strips of pictures from eight sides with the light baked in and
every pixel one of the palette's colours. It also draws the first-person arms and what they hold, for the 320x200
screen, and each weapon large for the inventory's slots; the weapons themselves are
[[Forge Weapons and Sights]]. The page stacks a figure's strips into one by their depth
([[The Testground Brings the Forge Over for One Human in Outfits, in Grim Sci-Fi]]). [[Rendering the Forge]] says how to
run it.

## How it works

### The figure

- **The body.** One skeleton (`rig.py`) carries the body: rigid segments on a joint tree, posed by forward
  kinematics, the arms by two-bone reach. `anatomy.py` builds the bare skin from measured sections with the muscles
  laid on as swells, the head, hands and feet as blended blobs (`body.py`), skinned to the joints. There is one
  body, unisex, the man's figure softened toward the woman's; every hairstyle goes on it. `shape.py` lays its
  proportions (`specs/unisex-shape.json`) on every mesh once built.
- **The figure.** `mannequin.Figure` is a built body and what it wears and holds. A worn thing is a shell of the
  body's own skin, cut before the proportions are laid on, so it bends as the skin under it does. A held thing is laid
  each frame on the frame the move gives the hand. A hung thing rides one joint.
- **The moves.** A move is a function of the frame, the view and the body's turn that gives a pose and the gear: which
  fists are closed and where what each hand holds lies (`posing.py`). The moves are keyed joint by joint (`keyed.py`,
  `rifle.py`) or played from captured motion (`agility.py`, `blade.py`), the clips in `specs/moves.json` baked to the
  skeleton's joints. The stand and the walk are each one pose turned to every view; each view of the flinch and the
  blade's attack takes its own adjustment (`specs/view-adjustments.json`).
- **The stage.** An orthographic camera at 62 pixels a metre, 8 degrees down, eight views from the front round to the
  back and on round the other side, the body turned 45 degrees a view, so each side is drawn as it is: the weapon in
  hand stays in the right fist, the blade on its own hip. The lights ride the camera, so every view is lit alike
  (`stage.py`).
- **A frame.** For each layer in each frame (`drawing.py`): the figure is posed, the layer's objects alone rendered
  with Cycles, and the same meshes rastered without Blender for each pixel's depth, material and part (`raster.py`).
  The grade lays each pixel on its material's palette ramp by its light (`palette.py`), through its class's curve set
  by hand, darker in the middle and brighter at the top than a matte light gives (`CURVES`: the skin, the hair, what
  the figure wears, a gun's finishes); a glow or a glass keeps its light as rendered. A texel is graded by its face's
  tone, its texture laid back over that at its own contrast less the render's noise (`NOISE`), so no noise turns to
  speckle. Pixels are opaque or empty.
- **First person.** A perspective eye on a 320x200 screen, with room past its left, top and right where a raised hand
  goes off it, and below where the page's kick lifts the picture (`fpstage.py`); a mesh nearer the eye than 3 cm is cut
  there before it is drawn, so the render and the raster agree on what is left. The hand is a distance field of a palm,
  a thumb and four fingers, meshed once and bent by its joints (`fphand.py`); the bare arm is the hand's skin running on
  to the elbow, and an outfit's sleeve and glove are meshes of their own over it (`fparm.py`). A hold closes the fist on
  its grip by a search (a reload's left hand on the cell's pieces, finger by finger, so none catches on a corner), then
  lays the arms in the held part's space (`fpheld.py`); each frame places the part before the eye by its root's spot on
  the screen, its depth, where its far end points and its roll (`specs/fp-holds.json`). Each hold has its own light.
  A layer is rendered with the hold's other layers beside it unseen, so they shade it: a held part the arms, a sight
  the rifle too, the arms what they hold (one sight only where a move draws it alone) (`fprender.unseen`).
- **Item pictures.** Each held weapon is drawn once more for the inventory's slots, one picture for a slot's icon and
  an item's large drawing (`items.py`): the body's layer alone, made as its hand holds it, at four times its pixels a
  metre, laid level with its business end to the right and its edge or belly down, seen square from the front, lit by
  the stage's lights and laid on the palette as a frame is, cut to what it draws. A muzzle flash is left out. A
  weapon drawn with each of its fittings is a picture a fitting (`rifle_iron`, `rifle_reddot`, `rifle_optic`).

### Layers and moves

A strip shows one layer in one move. The layers now drawn are `body` (the bare skin, hands included), the hair
(below), `brows`, the two outfits, the watch suit `outfit_usc_patrol` and the Meridian set `outfit_meridian`, and their
helmets `helmet_usc_patrol` and `helmet_meridian` for the figure, and `body` (the bare arms) and each outfit's sleeve,
glove and plates for first person, under the outfit's name; the outfits are drawn in every move ([[Outfits]]). The
weapons' layers are [[Forge Weapons and Sights]]. The hair's ramp is `PLACEHOLDER_HAIR_RAMP` until the owner names
one; the page may recolour the skin, the hair and the blade's element (its emitter and the line on its edge, in the
figure's strips and first person's, not its item picture), whose colour the owner means to change: "for the sword I
plan on wanting to utilize different colors". The owner asked that weapons and armour be ready for colour swapping:
"Ensure weapons and armor are future proofed in mind for color swapping". So each painted part is marked with one of
four colour channels, `main`, `second`, `accent` and `light`, and a colourway names a ramp for any channel: the page
redraws a marked texel in the same step of the colourway's ramp, so its shading stays and only its colour changes. A
colourway's ramps are the owner's to name; none is chosen yet, so the page draws every part as painted.

| Painted parts | `main` | `second` | `accent` | `light` |
| --- | --- | --- | --- | --- |
| The watch suit | its white and grey plates | its navy | its orange | its screens |
| The Meridian set | its white and cream plates | its red cloth | its red straps and trim | its teal |
| The photon rifle | its navy | its white panels | its orange | its glow |
| The sights | their body | | their hazard marks | their lit dots |

The hair is No Shores' fourteen styles, each a layer `hair_<style>` drawn in every move: `crop`, `shoulder`, `tied`,
`topknot`, `warrior`, `crest`, `long`, `short`, `braid`, `tails`, `crown`, `bun`, `sidebraid` and `ponytail`.

- **The cap.** The head's own surface above the hairline, pushed out, fuller at the crown, shaved where the style
  shaves it and raised in its knots or its braided ring; cut on the body as built, so it moves with the head and the
  nape with the neck.
- **What hangs.** A style that falls loose or is gathered in tails is laid afresh each frame from the head as it
  stands (`hairhang.py`): down the world, clear of the body at each height, never drawn in under the row above faster
  than hair falls. It is carried through the move's keys, so its tip trails the head's way and blows back on a walk.
  Each such style is drawn again hung clear of both outfits at once (`hair_<style>_suited`).
- **Its key.** What is laid afresh each frame is drawn from its vertices as they stand and keyed by every joint, by
  the code that lays it and by what it clears, so the cache redraws it whenever the body under it moves.

| Moves | Frames a view | What plays them |
|---|---|---|
| `idle`, `walk`, `hurt` | 1, 4, 1 | Keyed, the hands open (`keyed.py`) |
| `run`, `jump`, `roll` | 4, 3, 6 | Captured: the clips `run`, `jump`, `roll` |
| `crouch`, `crouch_walk` | 1, 4 | Captured: the clips `crouch_idle`, `crouch_walk` |
| `fall`, `land` | 1, 1 | The jump coming down, and its first frame, held |
| `mantle`, `vault` | 4, 4 | Captured `climbup`; the mantle's first frame keyed, the hands on the lip |
| `death`, `dead` | 6, 1 | Captured `death`, its last frame held for `dead` |
| `blade_idle`, `blade_walk` | 1, 4 | Keyed, the blade carried level at the hip |
| `blade_run` | 4 | The run, the right fist closed |
| `blade_over`, `blade_side`, `blade_thrust` | 9 each | Captured `over1h`, `side1h`, `thrust1h`, landing on frame 4 |
| `blade_over_walk`, `blade_side_walk`, `blade_thrust_walk` | 9 each | The blow over the walk's legs |
| `blade_attack`, `blade_parry` | 6, 3 | Keyed; captured `parry` |
| `rifle_ready`, `rifle_walk`, `rifle_run` | 1, 4, 4 | Keyed at port arms (`rifle.py`) |
| `rifle_shot`, `rifle_reload` | 5, 6 | Keyed from the shoulder; one shot a pull, leaving on frame 2 |
| `rifle_shot_walk`, `rifle_reload_walk` | 5, 6 | The same over the walk's legs |
| `blade_draw`, `blade_holster` | 8, 8 | Keyed from the clamp on the left hip (`weapon_moves.py`) |
| `rifle_draw`, `rifle_holster` | 5, 5 | Keyed from the sling on the back |

First person has its own moves, each a row of frames: `blade_idle`, `blade_over`, `blade_over_left`,
`blade_over_right`, `blade_side`, `blade_side_back` and `blade_thrust` (1 and 5 frames), and `rifle_ready`,
`rifle_shot`, `rifle_run` and `rifle_reload` (1, 6, 6 and 10 frames). The weapons' module adds `blade_draw` and
`blade_holster` (7 each), `rifle_draw` and `rifle_holster` (5 each), and the aim down each sight. The empty hands'
`run` (8 frames) draws the bare right arm and its sleeve and glove alone, the fist closed as the blade's is round a
hilt that is not drawn and swung through a stride by a few numbers set by hand, in the blade's arm, eye and light
(`fpheld.py` `FISTS`).

### Adding a layer

Each of these registers when its module is imported; `render.py` imports `layers` and `moves`, so a new module is
imported from one of them, and its first-person half from `fplayers.py`.

- **A material**: `materials.add(name, Look(ramp, step, ...))`, a palette ramp and its base step.
- **A material**'s module may add its looks when it is imported: `materials` needs Blender only to make one.
- **A worn layer**: `layers.add(name, make, hides=parts)`, where `make(figure)` gives the layer's objects, made with
  `figure.wear(name, material, mask, push)` over the skin's vertices that `mask` picks (`figure.piece` names each
  vertex's part). `hides` names the body's parts the layer covers (`raster.PIECES`: `torso`, `arm_L`, `arm_R`,
  `leg_L`, `leg_R`, `skull`, `barefoot_L`, `barefoot_R`); the page leaves out the skin of those parts wherever the
  layer is worn, so no skin shows through it however the body bends. A layer built with `shaped=True` is made on the
  shaped body; a shell of it is `figure.skin.shell(...)` added to `figure.skins`, as the brows are. A piece made to
  sit over the body, a plate or a boot, is `figure.follow(name, mesh, materials, pieces)`: each vertex bent as the
  skin of `pieces` nearest it bends. A glove is `figure.cover(hand, object)`, the object made in that hand mesh's
  space (one of `figure.hands`' open or closed) and shown as that hand is. A garment that cuts the skin under it is
  built on a figure of its own: `layers.add_figure(name, make)`, `make(body)` giving `mannequin.Figure(body,
  cuts=...)`, and the layer names it.
- **A held or hung layer**: `figure.hold('right', objects)` (or `'left'`, `'flash'`), the objects made in the held
  thing's frame: its grip at the origin, its business end along +Z, its edge or belly along +X. `figure.hang(object,
  joint)` for a weapon worn on the body. `moves=` limits a layer to the moves it is drawn in.
- **A weapon**: a held layer, its moves named in `moves=`, registered with `item=True` so it is also drawn as an item
  picture; the same weapon hung on the body (holstered, slung) is a layer of its own without it. Its first-person
  half is a held layer of `fplayers.py` with the same name. It is built of `weaponkit.py`'s shapes, their hard
  edges rounded in the mesh and shaded smooth, split where faces meet sharply, a turned body smooth whole; a gun's
  looks take its finish, steel or stock (`materials.FINISH`). [[Forge Weapons and Sights]] says how
  a weapon and a sight are shaped and added.
- **A weapon's contacts**: its module names the solids a hand holds (`SOLIDS`: the objects whose names begin so),
  and each hold declares which part of which hand touches which of them (`contacts`: the palm, each finger, the
  thumb, or the thumb over the fingers; `held` as held, `load` in a reload), a first-person hold in
  `specs/fp-holds.json` and a figure's layer with `layers.add(..., contacts=...)`; a carry or a sight declares none.
  First person draws a weapon only once its hands pass: before it draws anything, the render measures every frame
  a hold is drawn in (`handaudit.py`), no hand vertex more than 0.5 mm inside a weapon and no declared contact more
  than 1 mm off (the bare hand that and the glove's thickness there), and stops with the findings if any stands,
  with no switch past it; a frame drawn but not measured fails `test_hands.py`. The figure's holds are not gated:
  `handaudit.py --body` measures them and reports.
- **A move**: `moves.add(name, play, frames)`.
- **First person, worn**: `fparm.add(name, cover, make, upper)` for a garment of its own, and
  `fplayers.wear(name, garments, holds, hides)` with `(garment, material)` pairs: `'sleeve'` and `'glove'` are made
  already; without `holds`, it is worn in every hold, and the bare arm's skin is left out under `hides`, as the
  figure's is. An outfit's first-person layer has the figure's layer's name and is worn in the holds the bare arms
  are drawn in.
- **First person, held**: `fplayers.hold(name, holds, make, moves)`, where `make(hold, move, frame, pose)` gives the
  part's meshes as `(vertices, triangles, material)` in the part's space for that frame, and `moves`, if given, the
  only moves of its holds it draws in. First person shades every mesh smooth: a hard part splits its vertices at its
  edges, as the weapons' plates do (`fp_weapons._hard`).

### Hooks

- **After a frame is placed**: `figure.on_place(lay)`, `lay(figure, pose, gear)` called once the figure is posed and
  its held things laid, so a layer can show, hide or move its pieces by the frame's gear (a weapon drawn, folded or
  slung, a cell carried in the other hand).
- **Marks**: `moves.MARKS`, each `mark(body, move, cell, root)`, and `fplayers.MARKS`, each `mark(move)`, give what
  a move's index entry carries beside its frames (a muzzle, a sight's aim). `raster.lay_out` lays world points into
  a cell's pixels as the raster does.
- **Looks of light and of nothing**: `Look(..., glow=True)` is light of its own, kept at its base step whichever way
  it faces (an emitter, the blade's element); `Look(..., hole=True)` draws nothing, and nothing behind it (a sight's
  glass in first person).

### What a weapon meets

- **The blade**: 1.045 m from the fist's middle to the point in the figure's moves, 1.09 m in first person, where the
  part's space has the fist's middle at the origin and the blade up +Z, the palm toward -Y.
- **The rifle**, in the figure's frame (the grip at the origin): the muzzle at (-0.088, 0, 0.69), the forestock where
  the left fist holds it at (-0.053, 0, 0.43), the butt plate's middle at (-0.019, 0, -0.33), and the cell's middle
  at (0.012, 0, 0.176), 0.055 round (`rifle.py`). First person's space is the same moved so the bore
  over the forestock is the origin: the grip at (0.088, 0, -0.43), the muzzle at (0, 0, 0.26), the left palm on the
  forestock at (0.06, 0.014, 0), and in a reload its knuckles by the cell at (0.16, 0, -0.27), moved out to the cell's
  side and closed on it, the cell's pieces in the hold's `cell` (`fpheld.py`). A reload frame's `load` moves the left
  hand, and the cell with it, by that much.

### Strips and the index

- **Files.** `<out>/<body>/<layer>_<move>.png` and `_z.png`, the body `unisex`; first person in
  `<out>/fp/`. The figure's strip has a row a view (0 the front to 4 the back), first person's a single row; a cell is
  a frame. An item picture is `<out>/items/<layer>.png`, colour alone.
- **Colour**: RGBA, every pixel a palette colour, alpha 0 or 255.
- **Depth and part** (`_z`): the depth along the camera's forward in red and green, 16 bits as
  `(depth + 3) * 10000`, nearer smaller (first person's: metres before the eye); the part in blue's low four bits
  (`raster.PIECE_OF`: 9 what a hand holds, 12 the hair; first person's right arm 3, left arm 2); what the page may
  recolour in blue's high four (1 the skin, 2 the hair, 3 the blade's element, 4 to 7 the colour channels `main`,
  `second`, `accent` and `light`, `strips.TONES`); alpha 255 where the layer draws.
- **The index**, `looks.json` (first person's in `fp/`), written whole under a lock: for each body each move's frames,
  cell and root, and each layer's moves; a layer reaching past its move's cell has its own (`cells`: frames, cell
  and root); each layer's `order`, `cover` and `under` for composing, and the parts each worn layer `hides` (by
  name); the depth's `base` and `scale`; the `tones`. The figure's root is where
  the ground under the body lies in a cell. First person's index lies at its top level with the `screen`, and its root
  is where the screen's top-left corner lies in a cell: a cell is laid with its root on that corner. A move nothing is
  drawn in has a cell of one pixel. A move's marks lie in its entry beside its frames: the muzzle, a sight's aim, its
  window and its lens ([[Forge Weapons and Sights]]).
- **The cache.** A strip is drawn again only when something it is made of changed (`cache.py`, `madeof.py`). A
  frame's key reads its layer as built (each object's mesh, modifiers, materials and place, a skin's joints and
  weights, what a held or hung part rides), where each of its pieces lies in the frame and the joints its skins
  follow; first person's, the meshes the eye draws and the hold's eye and light; an item's, its layer as built. A
  strip's key is its frames' keys with what every picture is drawn under: the grade (`palette.py` and the palette),
  the stage and its light, the samples and the drawing version. So a change to one weapon draws only the strips and
  the item that show it, a change to one move only that move, and a change to the grade, the stage or its light
  everything. The keys lie beside the strips (`keys-<body>.json`; the items' `keys-items.json`), each with the code
  it was last found under: while the forge's code, specs and palette stand as they were, a run builds nothing to key
  a strip. The code that turns what a key reads into pixels (`CORE` in `cache.py`) is not in a key: a change to it is
  recorded, or raises the drawing version (`specs/drawing.json`), and `test_output.py` fails until one is done.

## Tests

`python3 -I -m unittest discover -s tools/forge` runs without Blender: the skeleton and the moves' poses, the palette
grade, the raster, the strips and their index, the cache and its guard on the drawing version, the layers, the
first-person eye, holds and output, the item pictures' layout, the attire's looks, the parts it hides, the clamp's
tilt, its geometry and its first-person garments, and the weapons ([[Forge Weapons and Sights]]). Run under Blender's
Python, it also checks the hand and the fist's grip against known joint angles, the reload's hand on the cell, the
cache's keys on stand-in boxes (`test_cache.py`: what each change draws again, and that a run with nothing changed draws
nothing), and draws a stand-in rod as an item: its size, its tip on the right, every pixel the palette's. The
captured motion is CC0 1.0: Quaternius's Universal Animation Library and Universal Animation Library 2, each clip
naming its source in `specs/moves.json`.

## Limits

- Blender is needed to draw; a full render of both bodies, every layer and first person takes over an hour on two
  threads.
- First person has one arm shape for each hold.
- An item picture is the weapon as the body's hand holds it: one picture a weapon.
- The contrast is a curve a class set by hand to the owner's chosen shading, the skin's tuned by eye to the bare
  body's spread, not fitted to any picture. First person's arms take it over their hold's `figure`
  (`specs/fp-holds.json`): its light falls on them harder than on the square it is measured on.
- The bare skin, the hair, the brows and the two outfits are drawn here; the weapons are their own layers,
  [[Forge Weapons and Sights]].
- Hair hung over an outfit clears both outfits at once, so over the slimmer one it lies a little off the collar.
- A shaped layer's pieces are fitted to each body's own outline, so the attire fits whatever the body's shape, but
  a plate bent with the skin under it stretches as that skin does in a deep bend.
