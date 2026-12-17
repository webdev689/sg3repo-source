---
type: system
status: live
code:
  - client/src/gpu/start.ts#requestDevice
  - client/src/gpu/start.ts#watchDevice
  - client/src/gpu/renderer.ts#Renderer
  - client/src/gpu/frameGuard.ts#FrameGuard
  - client/src/gpu/gpuTimer.ts#GpuTimer
  - client/src/gpu/canvasSize.ts#fitted
  - client/src/gpu/usage.ts
  - client/src/gpu/spriteBatch.ts#SpriteBatch
  - client/src/gpu/spriteBatch.test.ts
  - client/src/game/look.ts#PLACEHOLDER_LOOK
  - client/src/game/look.ts#PLACEHOLDER_FRAMING
  - client/src/game/camera.ts#Camera
---
# GPU Drawing

The game draws with WebGPU only ([[No WebGL]]), from its own thread ([[The Game Thread]]). The GPU does the drawing's
work: the game thread hands it where the bodies are, and one draw.

## How it works

- **The device.** The game thread asks for a high-performance adapter, and a device with timestamp queries where the
  adapter has them, and nothing more. No WebGPU, or no adapter, refuses the start with the line that says which. The
  browser has 10 seconds to answer each ask; a GPU or driver that hangs never answers, so one that has not answered
  by then is refused as no adapter, and the page shows that line rather than staying blank.
- **The canvas.** The canvas the page hands over is set up once in the browser's preferred format, opaque. Its size is
  the page's in device pixels, shrunk in proportion where it is larger than the device's largest texture.
- **The drawing.** `Renderer` draws every body the game holds as a marker: one instance each, a square cut to a disc,
  all in one draw of one pass over a plain ground. The bodies' places go in a vertex buffer that grows with them; the
  view's size and the look go in one small uniform buffer, written only when the view changes. Its pipeline is made
  without blocking, before the first frame.
- **The bodies.** Each player's walker body is drawn from above as a disc where its feet stand, north up: a
  placeholder, so the drawing can be seen end to end. Every colour and size the drawing uses is in `PLACEHOLDER_LOOK`
  (`game/look.ts`), a placeholder look, not art direction: one metre is 32 CSS pixels.
- **The view** (`game/camera.ts`) follows the player's own body, falling behind it as it moves and catching it up, by
  `PLACEHOLDER_FRAMING`, so a body that moves is seen to move on a ground with nothing on it. Every body is drawn
  where it stands from the view's centre ([[Prediction]]).
- **One frame at a time.** A frame is drawn only once the GPU has done the frame before it ([[The Game Thread]]).
- **Errors.** `FrameGuard` catches a frame's part that throws and reports each distinct error once. A WebGPU
  validation error no one caught is reported once for each message, up to 20.
- **Loss.** A lost device is told to the page with its reason. The page reloads for a new one at most once a minute,
  kept in the tab's session storage, and only while it is shown; past that it shows the player the line.
- **GPU time.** With `?perf`, a ring of three query sets times each frame's pass on the GPU, read back without
  waiting on it, for the readout.

## Sprite layers

[[Playable ChatGPT Builds Target SG3 Directly]]. A feature can use `SpriteBatch` to draw a straight-alpha atlas
over a submitted, single-sample colour target. The caller owns the sheet and target. Create a batch once for its
sheet and output format. Submit the scene first, then call `draw` with that same target in the same frame.
Release the instance buffer with `destroy` when the layer leaves.

Each sprite gives a device-pixel anchor, a scale and an array of crops. Each crop gives its own pixel rectangle
and pivot. Shared edges round to the same pixel, including between two strips of one character. One instanced
draw per batch reads exact texels. Draw in back-to-front order. The layer has no world depth test.
The live walker view uses the marker path. The atlas draw is available to features that supply their own art.

## Limits

- One kind of body and one marker, on a flat view that only follows.
- A browser that times nothing on the GPU shows the readout without the GPU's share.
