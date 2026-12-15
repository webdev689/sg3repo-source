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
  - client/src/net/roomLink.ts#openShipLink
  - client/src/testspace/link.ts
  - client/src/testspace/controls.ts
  - client/src/testspace/chase.ts
  - client/src/testspace/between.ts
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

A page of its own where the starship the forge drew is flown in open space and fights practice drones, seen from behind
and a little above, and painted and its camera moved from a panel
([[Starships Are Forged Like the Figure and Flown Freely, Arcade Style, Seen From Behind]],
[[The Ship Locks On and Homes, Its Jets Only Strafe and Lift, and It Lands on One Belly Gear]],
[[The Testspace Camera Moves on Sliders]],
[[The Ship Lands on Three Smaller Gears, and Its Boost Is Faster With Camera Effects]], [[A Boost Has More Oomph]],
[[The Strafe Boosters Follow the Engine Colour, and Their Flares Are Animated]]). It is to starships what the
[[Testground]] is to the figure. It draws with WebGPU only, in the palette's colours only. It is live on Cloudflare
Pages ([[The Testspace Goes Live on Cloudflare Pages]]). It plays through a room, as the testground does: the room flies
the ship, its drones and its shots ([[The Room]]), and the page predicts them.

## How it works

### The page

- `npm run dev` serves it at `/testspace/`, with the forge's renders at `/forge/` as for the testground. Without the
  ships' index (`/forge/ships/ships.json`) the page says so in one line, with the command that renders it, and flies
  in space with no ship drawn.
- Its page and its worker are those of [[The Game Thread]], with the testspace in place of the game: the page hears
  the player and hands the canvas over; the worker asks for the device, loads [[Flight]], and draws. The panel's asks
  and the ship's paints go between them as the testspace's own messages. The page tells the worker whether the
  player asked for reduced motion.
- **Its room.** Alone, the worker starts a room on a thread of its own, as the game's does; with
  `?rooms=…&accounts=…` it joins the rooms online, signed in, as the [[Testground]] does, in the same room. Its hello
  says it flies ([[Messages]]). Each tick it plays sends the controls held and predicts the world they step to
  ([[Prediction]]); the shots, hits and sounds of a tick show once, as it plays, never again when the room's word steps
  it anew. Until the room first says where the craft is, it stands parked where it starts.
- The panel, at the top left, chooses a colour for each of the ship's paint channels (primary, secondary, trim,
  engine), each starting as the forge drew it, and lists the controls, read from the bindings, under a heading that
  folds them away. The colours are White, Cream, Grey, Black, Red, Orange, Gold, Green, Blue, Cyan, Tan and Brown:
  each a step of one of the palette's ramps (`paint.ts`). Under them two sliders move the camera: Distance, 10 to 60 m
  behind, and Height, the degrees it looks down, 12° either way of the forge's; each asks the worker as it moves.

### The site

- `npm run build:site` builds the page and the [[Testground]] into `target/site/`, with the forge's renders under
  `/forge/` and a `_redirects` that sends the site's root to `/testspace/`. Without the ship's renders or the figure's
  it refuses to build, so a site never flies an empty sky or walks an empty field.
- `.github/workflows/testspace.yml` builds it on each pull request and, on each push to main, publishes it to the
  Cloudflare Pages project `stargrim`, making the project on the first publish. It draws the forge's renders itself
  with Blender: the ship's, kept until the forge or the palette changes, and the figure's, each run starting from the
  last one's, drawing only what changed and keeping what it drew even when it is stopped or runs out of time
  ([[The Testground Goes Live Beside the Testspace]]).
- Publishing needs two of the repository's secrets: `CLOUDFLARE_API_TOKEN`, a token allowed to edit Cloudflare
  Pages and to write the R2 bucket `overlook-forge`, and `CLOUDFLARE_ACCOUNT_ID`. Without them a push to main fails at
  the publish, saying so. Without the bucket's rights only the figure's publish to R2 fails, and the site reads the
  figure from its own copies.

### The view

- Drawn small, about 270 pixels tall, and laid on the canvas in whole pixels, so the ship's pixels stay the forge's.
- **Between ticks** each frame draws the craft predicted, the bolts and the missiles as far on as they are flying, their
  speed and their turn carried a share of a tick past the last (`between.ts`). So the ship moves smoothly at any frame
  rate, and the frame never waits a tick to show where it is. A correction from the room is eased, as a walker's is:
  the craft is drawn off its place by what is left of it ([[Prediction]]).
- **The chase camera** stands 30 m behind the craft and looks down at it at the forge's 12°, so the ship shows at the
  forge's scale, until the panel's sliders move it. Nearer or farther, the ship is drawn bigger or smaller, smoothly, as
  the world around it shows; higher or lower, it shows the view the forge's camera would have drawn from there. It eases
  to the craft's turn quickly, so a turn shows the ship turned a little before the camera follows (the fastest pitch
  lags 8°), and lets a strafe or a lift carry the craft up to 3 m across the view before it catches up. A move along the
  craft's nose never shows, even in a turn, so at any speed the ship holds still on the view. The ship's middle sits 62%
  down the view. Under reduced motion the camera stays square behind the craft.
- **A boost**, as the speed climbs past the cruise's cap, widens the view, up to a third at the boost's cap, while the
  camera nears the ship as much, so the ship keeps its size and its place while the space ahead deepens. As a boost
  kicks in the camera falls back by how fast the speed climbs, about 4.5 m on a full boost, and the view widens a
  moment past the boost's, up to about a tenth more, so the ship pulls away smaller with a punch, then both settle in
  about half a second. Speed lines, 48 grey streaks, rush out over the view's edges from the point the ship flies
  toward, more and longer the nearer the speed is to the cap (`speedLines.ts`). Under reduced motion none of them
  show.
- **The ship** is the forge's view nearest the craft's turn off the camera's, held until another is nearer by 1.5°,
  so a turn near the middle of two views never flickers between them. Its layers are stacked: the hull; the gear by
  how far it is down; the missile doors by how far they are open; the engines' low or high plume, flickering 12 times
  a second; each jet firing, a burst as it lights, then flickering as the plumes do, and the burst again as it stops;
  a muzzle's flash as its gun fires; the phaser's lens while the beam burns. Every layer is laid off the frame's
  middle, put on a whole pixel, and takes its texels off one grid at any scale, so as a boost's fall-back draws the
  ship smaller no door, gear or plume slips a pixel against the hull. Each pixel sits at its own depth, and its paint
  is moved step for step to the colour chosen: the jets' flares and the plumes take the engine colour.
- **The others' ships** in its room are drawn as their snapshots show them, a little behind, gliding between the
  room's places ([[Prediction]]), each at the forge's view of its own turn, held as the player's own; their gear,
  doors, plumes, jets and beam as their craft has them, with no gun's flash. Their drones and their shots are not
  drawn: each player fights their own.
- **The sky**: stars in the palette's colours, far beyond reach, and motes of dust about the craft that streak as it
  moves, so speed shows in empty space.
- **What flies**: bolts as short lines of ember; the beam as a band of photon light from the lens; a missile as the
  forge's flare, flickering as the plumes do, with a trail of smoke behind it; the drones as the forge's, blinking;
  and each hit as the forge's spark, blast or burn where it struck.
- **The readout**, on the view: a ring 200 m ahead where the blasters' bolts meet; a bracket about each drone up,
  the one aimed at starting three times as wide and closing in as the lock comes, the locked one and any a missile
  homes on in the lock's colour with a cross at its middle, and under a damaged drone a bar of its strength; and at
  the bottom left a mark for each missile in the rack, a mark for the gear lit while it is down, the phaser's heat
  (in the lock's colour while it is overheated) and the craft's speed, full at the boost's cap.

### The controls

| Keys | Do |
|---|---|
| A click on the view | Locks the pointer, so the mouse steers |
| The mouse | Nose left, right, up and down, as a stick that recentres quickly when the mouse rests |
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

- One ship design, painted alike for everyone; no collision, so the craft flies through a drone or another ship.
- Nothing lands on anything yet: the gear only slows the craft and turns it slower.
- The blasters and missiles need the pointer locked, so a headless browser cannot fire them; their tests are the
  rules'.
- The testspace is not linked to the testground, though online both play in the same room.
- Its controls, camera, readout and colours are Claude's calls until the owner sets them.
