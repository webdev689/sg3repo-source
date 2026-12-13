---
type: pick
status: ported
area: tools
from:
  - client/testground/index.html
  - client/src/testground/
  - client/src/player/playerMoves.ts
  - client/src/player/figures.ts
  - client/src/player/playerCamera.ts
  - client/src/player/boom.ts
  - client/src/player/binds.ts
  - client/src/player/crosshair.ts
  - client/src/combat/attackFeel.ts
  - client/src/combat/cameraKick.ts
  - client/src/combat/lunge.ts
  - client/src/combat/swingArcs.ts
  - client/src/combat/swingCourse.ts
  - client/src/combat/swingMesh.ts
  - client/src/combat/tracers.ts
  - client/src/combat/gunLooks.ts
  - client/src/combat/reticle.ts
  - client/src/game/figureView.ts
commit: 22d1dc55bfac06a3a84378ba83d5f8e4fb7b4dcd
---
# The Test Ground

No Shores' test ground: its own page, an open field and a course of blocks where a forge figure is played with every
move, dressed and armed ([[The Testground Brings the Forge Over for One Human in Outfits, in Grim Sci-Fi]]). How it
works now: [[Testground]], [[First-Person View]], [[Weapon Feel]].

## What comes over

- The page, the field and its blocks, the figure in both views, and a panel to dress, arm and play any move.
- The attack feel that needs no foe, with the panel that tries it: the view's lean into a swing, the lunge, the arcs in
  third person and the smear, the gun's tracer, flash and marks where a shot stops, the crosshair for each weapon and
  its reload ring, the aim over the shoulder with its own panel, and a still view for reduced motion.

## What is better

- The figure is stacked from its layers on the GPU, in one card whose texels each stand at their own depth, so a block
  hides the part of the figure behind it.
- The page is Stargrim's game thread with the testground in place of the game, so it shares the page's start, its
  device, its frames and its faults rather than keeping its own.
- The figure is moved by the walker itself, over a course whose heights are tested against the walker's reach.
- The panel's choices and the controls' list are read from one table each, so they never say other than the page does.

## What waits

- For combat: hit-stop, the kick and shake as a blow lands or is taken, an arc's flare as it meets, a riposte's gold,
  the melee brackets, red on a foe, hit marks, and hit flashes, knockback and dissolves.
- For the owner's word: the elements' embers, volts and stars and a weapon's element glow; a heavy blow's ground
  strike. For a system of its own: the light the brightest effects cast round them.

## What stays behind

- The foes and fighting, the life skills and their nodes, the arts, the stall and every panel for them.
- A gun's powder smoke: Stargrim's guns are energy weapons ([[Weapon Feel]]).
