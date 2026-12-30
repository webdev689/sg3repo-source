---
type: system
status: live
code:
  - client/src/gpu/start.ts#requestDevice
  - client/src/gpu/start.ts#watchDevice
  - client/src/gpu/frameGuard.ts#FrameGuard
  - client/src/gpu/gpuTimer.ts#GpuTimer
  - client/src/platform/canvasSize.ts#fitted
  - client/src/platform/crisp.ts#CRISP
  - client/src/platform/gpuAnswer.ts#inTime
  - client/src/page/evenPixels.ts#showEven
  - client/src/gpu/usage.ts
  - client/src/game/layers.ts#Layers
  - client/src/mission/render/renderer.ts#renderer
  - client/src/mission/render/focus.ts#focuser
  - client/src/gpu/mipmaps.ts#mipmapper
  - client/src/gpu/surface.ts#SURFACE
  - client/src/mission/crew/even.ts#even
  - client/src/gpu/raumDraw.ts#raumDraw
  - client/src/gpu/actorShadow.ts#ACTOR_SHADOW
  - client/src/gpu/missionShadow.ts#castPipeline
  - client/src/mission/render/g.ts
  - client/src/mission/render/shader.ts
---
# GPU Drawing

The game draws with WebGPU only ([[No WebGL]]), from its own thread ([[The Game Thread]]). It draws The Hollow Orbit as
ChatGPT built it ([[The Hollow Orbit's Parts]]). [[How the World Is Drawn]] sets which parts use models,
world sprites, surface detail and overlays.

## How it works

- **The device.** The game thread asks for a high-performance adapter, and a device with timestamp queries where the
  adapter has them, and nothing more. No WebGPU, or no adapter, refuses the start with the line that says which. The
  browser has 10 seconds to answer each ask; a GPU or driver that hangs never answers, so one that has not answered
  by then is refused as no adapter, and the page shows that line rather than staying blank. The opening's own asks
  have the same 10 seconds; past them the opening ends, and the game's ask comes.
- **The canvas.** The canvas the page hands over is set up once in the browser's preferred format, opaque. Its size is
  the page's in device pixels, shrunk in proportion where it is larger than the device's largest texture.
- **The layers.** The mission's three canvases are stacked as its page stacked them (`game/layers.ts`): in the game's
  canvas the stage's colour, then the world (its pixels kept square) and the Keel's picture (the same size); over it the
  2D layer, twice the size, a canvas of its own that the browser draws ([[Performance]]). In play its pixels stay
  square, so that the edges of the weapon stay clear; behind a menu the browser smooths it.
  Each takes the shape of a screen wider than tall and holds the reference's whole 768×432: 432 pixels high on a screen
  wider than 16∶9, 768 wide on a narrower one, so 768×432 and 1536×864 at 16∶9. It is sized again as the screen changes
  ([[The Mission Fills Every Screen]]); a screen taller than wide has the 16∶9 picture. The world and the Keel draw into
  textures of their own. Every frame redraws the stack, so a resized canvas is filled, and a paused run, or Sol Court
  behind a menu, is painted again once its layers are sized anew.
- **One way to draw** (`mission/render/`). Every part draws through `G`, the reference's own calls (`tri`, `quad`,
  `box`, `rod`, `tile`, `sprite`, `glow`, `model`), over WebGPU in place of its WebGL 2: the same 32-byte vertex, the
  same lighting on the CPU, six modes, and cached and streamed batches. All that is solid is drawn first, then the sky
  where nothing solid stands, then what blends with what is behind it, as a leaf's edge does, and last glow, added
  without depth writes. A picture's texture is let go once the picture goes 600 frames undrawn, and made again if it
  is drawn again; all that is kept of a mission goes at once as the player leaves it. Its shader, and the
  wreck's and Raum's light, are WGSL translations. The draws match the reference bit for bit; a few pixels differ
  where an edge lies exactly on pixel centres, which the two APIs give to opposite triangles, and where grain rounds.
- **Nothing crawls.** A pixel crawls where it holds one point of the scene rather than the average of all it covers: as
  the eye moves by a hair, the point falls on the far side of an edge and the pixel changes all at once. So every
  edge is averaged, whatever makes it: a model's, a picture's, a cut-out's, a pattern's, the screen's own. The rules
  below are that one rule for each, and the crawl check holds every renderer to it ([[Running the Checks]]).
- **Smooth edges.** The world, the vessel, its bridge and Sol Court take four samples in each of their pixels, and a
  pixel an edge crosses is the average of the samples on either side of it. The colour is still worked out once a
  pixel, so a picture's own pixels look as they did. A cut-out, as a sprite's outline, a leaf or a sign's letter,
  covers as many of the four samples as the share of the pixel it fills.
- **Even pixels on any screen.** The world, the Keel's picture, the crossing and the opening's film are drawn across
  the screen at its own size, by a factor that is seldom whole (1.67 at 1280×720). Read at the nearest pixel, some of
  their pixels came out a screen pixel wider than others, and as the picture moved those widths moved across it, so
  it crawled. Each of their pixels is drawn flat, and only the one screen pixel its edge falls in blends it with the
  next (`platform/crisp.ts`), so every pixel is as wide as the next; at a whole factor, as 2 at 1536×864 or 5 for the
  film at 1080p, it is the nearest pixel exactly.
- **How a made thing is finished.** A plain box or drum of a mission tells each pixel, in its texture coordinates, where
  on its face it is and how long that face is (`WORKED` and `TURNED` in `render/geometry.ts`). From that alone the field
  shader (`workedAt`) eases its edges, lays plates with seams and bolts, chips the paint and lays dirt at its foot. Each
  part fades to its mean before a pixel outgrows it. A colour's top byte names any other finish (`FINISH`): glass, a
  light, crystal, stone, concrete, cloth or moulded polymer. Stone shows the cliffs’ own beds. The weave, exposed
  edges, joints and narrow veins fade with the size of the area each pixel covers (`render/materials.ts`).
- **Light on a planet.** Each place in `operations/provinces.ts` has two colours in `render/daylight.ts`. The sun
  lights open ground and the sky lights faces turned away from it. The same two colours travel with the weather
  and the moons. They use the third component of each seed vector. Each fits exactly in one float, leaving the
  first two components for the moon, its direction and the sun map unchanged.
- **Ground colour.** Runoff follows the surveyed heights after the roads are graded. A square shares its water
  between lower neighbours. The colour buffer holds the running totals until the paint goes on. The process
  changes no heights or collision. The 4 m and 16 m slopes give the deposits their edges. See
  `operations/groundPaint.ts` and `operations/drainage.ts`.
- **Rooms and the Keel.** Window openings and the surviving ceiling strips colour a room when its batch is made.
  The Keel takes a local reflection from its own lamp tiles when its mesh is loaded. No light map is streamed.
  The wreck’s sprites use the lamp positions of the passage they stand in, without the wall grain.
- **Firelight.** A frame still has one local light. Hits, shots and blasts offer their position, colour, power
  and reach. At the end of the frame `render/flash.ts` compares their coverage with the active fixture and keeps
  one source. The sky, light from ordnance on the ground and the colour of an indicator remain independent.
  The ordnance painter uses the incident colour at the camera on steel, brass and rubber.
- **How much is drawn.** `mission/fieldPace.ts` watches the frames as they arrive and keeps one of three levels of
  detail in a mission's scene. Two slow spells in a row drop a level, and a long clean run tries the next one up. Each
  try that fails makes the next wait twice as long. One slow frame, a hidden tab or a new region changes nothing.
- **What a fight leaves.** `operations/surfaceTraces.ts` keeps boot prints, tyre tracks, stains, scorch and rubble in
  squares of 16 m, with a limit to each. A new crater touches only the squares it cuts. A correction from the room takes
  back what fell from parts that still stand, and leaves the tracks and the stains.
- **Vehicles far off** use a rig with fewer triangles (`vehicles/vehicleLod.ts`). The size on the screen decides, so a
  sight brings the whole rig back. The vehicle the player is in always has it.
- **Plants** (`render/foliage.ts`) are sprites with no strike and no deck, so the fields for those carry what a plant
  needs: its tint, its cell of the sheet of low plants or of trees, and the slope it stands on. All the low plants of a
  square of ground are then one draw. They shrink into the ground between 38 and 62 m, and loose stones sink into it
  between 54 and 76, before the square is let go. Low plants cast a contact shadow alone, as the sun's map outlasts
  them.
- **Out of focus.** Down a sniper's scope the world is drawn into a picture of its own, with smaller ones made of it,
  and one pass (`render/focus.ts`) copies it to the screen: pixel for pixel through the glass, and outside it each pixel
  the average of a disc around it, where bright lights weigh more, as through a lens. Any other frame skips it.
- **The other players' vessels** ([[The Shared Orbit]]) are each drawn once into a picture of 512×256, with smaller ones
  made of it, and hung in the deck's sky behind all its walls. They are drawn one at a time, 50 ms apart, so a sky that
  fills at once stops no frame for long, and an occlusion query for each says which the windows show.
- **Pictures on surfaces.** Every picture on a surface is read one way (`gpu/surface.ts`), in the world, the vessel, Sol
  Court and the galaxy chart. Up close it shows its own pixels, as ChatGPT's does, each flat and square, and only the
  one screen pixel an edge between two of them falls in blends them. Where its pixels are smaller than the screen's,
  it shows their average, from smaller copies of the picture, read along the longer side of a surface seen edgewise, so
  a far floor keeps its lines. The GPU makes them as the picture is uploaded, or the page does where one is painted
  again and again, as each creature's is ([[Performance]]). A sheet of many tiles is read inside the tile's own
  slot, so no tile takes a neighbour's colour. Each of Sol Court's ten grain tiles is a layer of its own.
- **Lines a wall stands on.** The wreck's light changes from room to room at a line across the ship, and the wall
  between two rooms stands on that line. Asked of the wall itself, rounding put each of its pixels in one room or the
  other, and they changed places as the eye moved. So the light and the metal's grain are asked a little out from the
  surface, toward the eye: a wall takes the light of the room it is seen from.
- **Patterns finer than a pixel.** The patterns the shaders work out rather than read, the world's floor grain and
  the grit on Raum's rock, fade to their average where one screen pixel spans more than a cell of them; the rings on
  Sol Court's transfer pads widen and dim where they are thinner than a pixel, their light the same. Each flickered
  as the eye moved.
- **People drawn flat over the scene.** The 2D layer enlarges a figure to a whole multiple of its size and draws that
  down smoothly (`mission/crew/even.ts`), so its pixels stay even as it nears. The hands and guns, already at a whole
  multiple, sway by whole pixels of the layer.
- **The chart's shapes.** A straight edge of the galaxy chart falls on a whole screen pixel, and a circle's is a pixel
  soft.
- **One plane, two plates.** Many of Sol Court's plates lie in the same plane as the wall behind them, where the two
  took turns at each pixel. The brighter is drawn a hair nearer, so the same one always shows.
  The buildings of Operations have no such rule: their painters keep any two faces a centimetre or so apart, as a hair
  is too little across a street. A graphics card places a corner to a small part of a pixel, which by itself moves a
  face seen at a slant. `operations/level.test.ts` holds each form of building to it.
  The same test checks the caps of barricades and Expedition fittings, the edges of the gallery and lift,
  and the glints on crystals. Case straps stand clear of their lids, columns end under their metal rims,
  and inspection caps nest in the pipe ends. Each glint takes the place of a piece of the facet beneath it.
- **Depth far away.** The world's depth is reversed, near 1 and far 0, in floats, as Sol Court's is: a fixed-point
  depth kept too little of it far off, and a mark on the ground and the ground under it traded places frame by frame.
- **Even pixels in the menus.** The menu's portrait and the pause screen's figure are drawn at the whole multiple of
  their size just above the size they are shown at, and the page brings that down smoothly (`page/evenPixels.ts`).
- **People and enemies cast real shadows.** Each frame draws whoever is near into one 1,024 square depth map from the
  light's side, in the pose they hold, and the world's surfaces read it: Raum's low sun outdoors, a steady lamp from
  above in the wreck, the city's sun in Sol Court (`gpu/actorShadow.ts`). A face the light never reaches takes none.
  Under each boot lies a soft contact shadow, shaped by the soles that bear weight (`G.cast` and `G.contact`).
  Somebody lying down has both too: Hale in the wreck, and a squadmate who is down (`layDown` in
  `crew/rescueCarry.ts`), as the fallen of the enemy do (`hostiles/aftermath.ts`). The
  bridge's crew throw theirs from its ceiling light, on the 2D layer (`crew/meet.ts`). Operations' own sun map holds its
  ground and buildings, so there a body has the contact shadow alone ([[Operations]]).
- **One frame at a time.** A frame is drawn only once the GPU has done the frame before it ([[The Game Thread]]).
- **Errors.** `FrameGuard` catches a frame's part that throws and reports each distinct error once. After a drawing
  that threw, the 2D layer is cleared and set up anew before the next, as a half-done one leaves its transforms on it.
  A WebGPU validation error no one caught is reported once for each message, up to 20.
- **Loss.** A lost device is told to the page with its reason. The page reloads for a new one at most once a minute,
  kept in the tab's session storage, and only while it is shown; past that it shows the player the line.
- **GPU time.** With `?perf`, a ring of three query sets times every pass of each frame on the GPU (`Stamps`, which
  the world's renderer, the Keel's, Sol Court's and the stack's take), read back without waiting on it, for the readout.
  Not timed is what is drawn to be kept: a picture's smaller copies, a vessel drawn into a picture, and the chart on
  the bridge's table, which is drawn again about six times a second.

## Limits

- The screen-filling layout has been seen only on Chromium's software WebGPU, its safe area only as Chromium
  emulates one.
- A browser that times nothing on the GPU shows the readout without the GPU's share.
- What the four samples cost the vessel and its bridge on a real graphics card is not measured: only a software GPU has
  drawn them, which makes samples dearer than a card does.
- What the shadow map of people costs a real graphics card is not measured either. On the processor, a crowd of 88 costs
  no more than it did without.
- A body lying down throws its shadow as far as its picture is high, longer than a real one's.
- The galaxy chart's planets stay on whole pixels, so a slow pan moves them a pixel at a time.
- The crossing's passage reads one of its four depth samples. Sol Court's sun shadow covers about two thirds of Slip
  Exchange and The Terraces (unchecked in play).
- How the steady picture looks in motion on a real graphics card, and what Sol Court's smoothed edges and pictures cost
  there, is not known.
- Every shader passes the engine Firefox uses, for Windows, the Mac and Linux, and CI holds that. Whether Raum itself
  opens in Firefox, no one has said.

## Crossing and transfer

The transparent foreground above the browser-composited HUD carries the passing hull and the transfer.
They are drawn at the layers' size, then across the foreground at the screen's own, as the world is. It returns to
one pixel when idle. The world canvas remains opaque. The worker never needs to upload a screen-sized copy of the HUD
for these effects. See `game/layers.ts` and its regression test.
