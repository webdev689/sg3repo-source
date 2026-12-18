---
type: system
status: live
code:
  - client/src/gpu/start.ts#requestDevice
  - client/src/gpu/start.ts#watchDevice
  - client/src/gpu/frameGuard.ts#FrameGuard
  - client/src/gpu/gpuTimer.ts#GpuTimer
  - client/src/gpu/canvasSize.ts#fitted
  - client/src/gpu/usage.ts
  - client/src/game/layers.ts#Layers
  - client/src/mission/render/renderer.ts#renderer
---
# GPU Drawing

The game draws with WebGPU only ([[No WebGL]]), from its own thread ([[The Game Thread]]). It draws The Hollow Orbit as
ChatGPT built it ([[The Hollow Orbit's Parts]]).

## How it works

- **The device.** The game thread asks for a high-performance adapter, and a device with timestamp queries where the
  adapter has them, and nothing more. No WebGPU, or no adapter, refuses the start with the line that says which. The
  browser has 10 seconds to answer each ask; a GPU or driver that hangs never answers, so one that has not answered
  by then is refused as no adapter, and the page shows that line rather than staying blank.
- **The canvas.** The canvas the page hands over is set up once in the browser's preferred format, opaque. Its size is
  the page's in device pixels, shrunk in proportion where it is larger than the device's largest texture.
- **The layers.** The mission's three canvases are stacked in the one canvas as its page stacked them
  (`game/layers.ts`): the stage's colour, then the world (768×432, its pixels kept square), the Keel's picture (the
  same size) and the 2D layer (1536×864, smoothed as a browser scales a canvas). The world and the Keel draw into
  textures of their own; the 2D layer is copied in after each paint. Every frame redraws the stack, so a resized
  canvas is filled.
- **One frame at a time.** A frame is drawn only once the GPU has done the frame before it ([[The Game Thread]]).
- **Errors.** `FrameGuard` catches a frame's part that throws and reports each distinct error once. A WebGPU
  validation error no one caught is reported once for each message, up to 20.
- **Loss.** A lost device is told to the page with its reason. The page reloads for a new one at most once a minute,
  kept in the tab's session storage, and only while it is shown; past that it shows the player the line.
- **GPU time.** With `?perf`, a ring of three query sets times each frame's pass on the GPU, read back without
  waiting on it, for the readout.

## Limits

- The stack keeps the mission's 16∶9 picture; the screen-filling layout is still to come
  ([[The Mission Fills Every Screen]]).
- A browser that times nothing on the GPU shows the readout without the GPU's share.
