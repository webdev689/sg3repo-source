---
type: system
status: live
code:
  - client/testspace/index.html
  - client/src/page/testspace/main.ts
  - client/src/page/testspace/panel.ts
  - client/src/page/play.ts
  - client/src/platform/testspace.ts
  - client/src/testspace/testspaceWorker.ts
  - client/src/testspace/testspace.ts
  - client/src/testspace/link.ts
  - client/src/testspace/controls.ts
  - client/src/testspace/chase.ts
  - client/src/testspace/sky.ts
  - client/src/testspace/shipLayers.ts
  - client/src/testspace/shots.ts
  - client/src/testspace/readout.ts
  - client/src/testspace/paint.ts
  - client/src/testspace/flat.ts
  - client/src/testspace/spaceDraw.ts
  - client/src/testspace/spaceShader.ts
  - client/src/forge/ships.ts
  - client/src/forge/shipSheets.ts
  - vite.config.ts#forgeRenders
  - .github/workflows/testspace.yml
---
# Testspace

A page of its own where the starship the forge drew is flown in open space and fights practice drones, seen from
behind and a little above, and painted from a panel
([[Starships Are Forged Like the Figure and Flown Freely, Arcade Style, Seen From Behind]]). It is to starships what
the [[Testground]] is to the figure. It draws with WebGPU only, in the palette's colours only. It is live on
Cloudflare Pages ([[The Testspace Goes Live on Cloudflare Pages]]).

## How it works

### The page

- `npm run dev` serves it at `/testspace/`, with the forge's renders at `/forge/` as for the testground. Without the
  ships' index (`/forge/ships/ships.json`) the page says so in one line, with the command that renders it, and flies
  in space with no ship drawn.
- Its page and its worker are those of [[The Game Thread]], with the testspace in place of the game: the page hears
  the player and hands the canvas over; the worker asks for the device, loads [[Flight]], and draws. The panel's asks
  and the ship's paints go between them as the testspace's own messages. The page tells the worker whether the
  player asked for reduced motion.
- The panel, at the top left, chooses a palette ramp for each of the ship's paint channels (primary, secondary, trim,
  engine) and a pattern (none, stripes, chevrons, split, bands, camo), and lists the controls, read from the bindings,
  under a heading that folds them away.

### The site

- `npm run build:testspace` builds the page alone into `target/testspace/`, with the ship's renders under
  `/forge/ships/` and a `_redirects` that sends the site's root to `/testspace/`. Without the renders it refuses to
  build, so a site never flies an empty sky.
- `.github/workflows/testspace.yml` builds it on each pull request and, on each push to main, publishes it to the
  Cloudflare Pages project `stargrim`, making the project on the first publish. It draws the ship's renders itself
  with Blender and keeps them until the forge or the palette changes.
- Publishing needs two of the repository's secrets: `CLOUDFLARE_API_TOKEN`, a token allowed to edit Cloudflare
  Pages, and `CLOUDFLARE_ACCOUNT_ID`. Without them a push to main fails at the publish, saying so.

### The view

- Drawn small, about 270 pixels tall, and laid on the canvas in whole pixels, so the ship's pixels stay the forge's.
- **The chase camera** stands 30 m behind the craft and looks down at it at the forge's 12°, so the ship shows at the
  forge's scale. It eases to the craft's turn, so a turn shows the ship turned before the camera follows, and lets
  the craft run ahead or fall behind by up to 3 m as it speeds up or slows. The ship's middle sits 62% down the view.
  Under reduced motion the camera stays square behind the craft.
- **The ship** is the forge's view nearest the craft's turn off the camera's, its layers stacked: the hull; the legs
  by how far the gear is down; the missile doors by how far they are open; the engines' low or high plume, flickering;
  each jet firing; a muzzle's flash as its gun fires; the phaser's lens while the beam burns. Each pixel sits at its
  own depth, and its paint is swapped step for step to the ramp chosen, or to the other ramp where a pattern says.
- **The sky**: stars in the palette's colours, far beyond reach, and motes of dust about the craft that streak as it
  moves, so speed shows in empty space.
- **What flies**: bolts as short lines of ember; the beam as a band of photon light from the lens; a missile as the
  forge's flare with a trail of smoke behind it; the drones as the forge's, blinking; and each hit as the forge's
  spark, blast or burn where it struck.
- **The readout**, on the view: a ring 400 m ahead where the guns point; a bracket about each drone up, in the
  lock's colour about one a missile homes on; and at the bottom left a mark for each missile in the rack, the gear's
  three legs lit while down, the phaser's heat (in the lock's colour while it is locked) and the craft's speed.

### The controls

| Keys | Do |
|---|---|
| A click on the view | Locks the pointer, so the mouse steers |
| The mouse | Nose left, right, up and down, as a stick that recentres when the mouse rests |
| W, S | Thrust forward; the retro back |
| A, D | Strafe left, right |
| R, F | Up, down |
| Q, E | Roll left, right |
| The arrows | Turn and pitch, as the mouse does |
| Shift | Boost |
| G | Gear up or down |
| Left button | Blasters |
| Right button | Missiles, held: the doors open, then a launch each 0.35 s |
| Space or middle button | Phaser |

## Limits

- One ship, flown alone; no collision, so the craft flies through a drone.
- Nothing lands on anything yet: the gear only slows the craft and turns it slower.
- The testspace is not linked to the testground.
- Its controls, camera, readout and colours are Claude's calls until the owner sets them.
