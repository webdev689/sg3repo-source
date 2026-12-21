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
  - client/src/gpu/mipmaps.ts#mipmapper
  - client/src/gpu/raumDraw.ts#raumDraw
  - client/src/gpu/spriteBatch.ts#SpriteBatch
  - client/src/gpu/spriteBatch.test.ts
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
  2D layer, twice the size, a canvas of its own the browser draws and smooths, as it did ChatGPT's ([[Performance]]).
  Each takes the shape of a screen wider than tall and holds the reference's whole 768×432: 432 pixels high on a screen
  wider than 16∶9, 768 wide on a narrower one, so 768×432 and 1536×864 at 16∶9. It is sized again as the screen changes
  ([[The Mission Fills Every Screen]]); a screen taller than wide has the 16∶9 picture. The world and the Keel draw into
  textures of their own. Every frame redraws the stack, so a resized canvas is filled, and a paused run is painted again
  once its layers are sized anew.
- **Smooth edges.** The world and Sol Court take four samples in each of their pixels, and a pixel an edge crosses is
  the average of the samples on either side of it. Without them, an edge's steps moved a whole pixel at a time as
  the eye moved, and far edges crawled. The colour is still worked out once a pixel, so a picture's own pixels look
  as they did.
- **Even pixels on any screen.** The world, the Keel's picture, the crossing and the opening's film are drawn across
  the screen at its own size, by a factor that is seldom whole (1.67 at 1280×720). Read at the nearest pixel, some of
  their pixels came out a screen pixel wider than others, and as the picture moved those widths moved across it, so
  it crawled. Each of their pixels is drawn flat, and only the one screen pixel its edge falls in blends it with the
  next (`platform/crisp.ts`), so every pixel is as wide as the next; at a whole factor, as 2 at 1536×864 or 5 for the
  film at 1080p, it is the nearest pixel exactly.
- **Pictures from far away.** Each picture the world shows keeps smaller copies of itself, each half the size of the
  one before, made on the GPU each time it is uploaded. Up close a picture shows its own pixels, as ChatGPT's does;
  where its pixels are smaller than the screen's, the world shows their average, read along the longer side of a
  surface seen edgewise, so a far floor or wall keeps its lines and no longer shimmers as the eye moves. A picture's
  cut-out still follows its own pixels. Sol Court's surfaces read their grain the same way: each of its ten grain
  tiles, cut from the materials picture into a layer of its own with its smaller copies, so a far plaza shows the
  grain's average where it showed one grain of many.
- **Patterns finer than a pixel.** The patterns the shaders work out rather than read, the world's floor grain and
  the grit on Raum's rock, fade to their average where one screen pixel spans more than a cell of them; the rings on
  Sol Court's transfer pads widen and dim where they are thinner than a pixel, their light the same. Each flickered
  as the eye moved.
- **Depth far away.** The world's depth is reversed, near 1 and far 0, in floats, as Sol Court's is: a fixed-point
  depth kept too little of it far off, and a mark on the ground and the ground under it traded places frame by frame.
- **Even pixels in the menus.** The menu's portrait and the pause screen's figure are drawn at the whole multiple of
  their size just above the size they are shown at, and the page brings that down smoothly (`page/evenPixels.ts`).
- **One frame at a time.** A frame is drawn only once the GPU has done the frame before it ([[The Game Thread]]).
- **Errors.** `FrameGuard` catches a frame's part that throws and reports each distinct error once. A WebGPU
  validation error no one caught is reported once for each message, up to 20.
- **Loss.** A lost device is told to the page with its reason. The page reloads for a new one at most once a minute,
  kept in the tab's session storage, and only while it is shown; past that it shows the player the line.
- **GPU time.** With `?perf`, a ring of three query sets times every pass of each frame on the GPU (`Stamps`, which
  the world's renderer and the Keel's take), read back without waiting on it, for the readout.

## Sprite layers

[[Playable ChatGPT Builds Target SG3 Directly]]. A feature can use `SpriteBatch` to draw a straight-alpha atlas
over a submitted, single-sample colour target. The caller owns the sheet and target. Create a batch once for its
sheet and output format. Submit the scene first, then call `draw` with that same target in the same frame.
Release the instance buffer with `destroy` when the layer leaves.

Each sprite gives a device-pixel anchor, a scale and an array of crops. Each crop gives its own pixel rectangle
and pivot. Shared edges round to the same pixel, including between two strips of one character. One instanced
draw per batch reads exact texels. Draw in back-to-front order. The layer has no world depth test.
The mission draws its own sprites. The atlas draw is available to features that supply their own art.

## Limits

- The screen-filling layout has been seen only on Chromium's software WebGPU, its safe area only as Chromium
  emulates one.
- A browser that times nothing on the GPU shows the readout without the GPU's share.
- Sol Court's signs and people and the Keel read only their pictures' own pixels, with no smaller copies.
- A picture's cut-out edge, as a sprite's outline, is not smoothed: it is its own pixel, sampled once.
- The crossing's passage reads one of its four depth samples. Sol Court's sun shadow covers about two thirds of Slip
  Exchange and The Terraces (unchecked in play).

## Crossing and transfer

The transparent foreground above the browser-composited HUD carries the passing hull and the transfer.
They are drawn at the layers' size, then across the foreground at the screen's own, as the world is. It returns to
one pixel when idle. The world canvas remains opaque. The worker never needs to upload a screen-sized copy of the HUD
for these effects. See `game/layers.ts` and its regression test.
