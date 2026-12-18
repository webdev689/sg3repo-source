---
type: pick
status: ported
area: architecture
from:
  - client/src/main.ts
  - client/src/gameWorker.ts
  - client/src/thread/pageOps.ts
  - client/src/thread/pageHost.ts
  - client/src/thread/pageAway.ts
  - client/src/thread/pointerLock.ts
  - client/src/thread/audioAway.ts
  - client/src/thread/audioHost.ts
  - client/src/takeLock.ts
  - client/src/canvasSize.ts
  - client/src/frameGuard.ts
  - client/src/gpu.ts
  - client/src/gpuTimer.ts
  - client/src/perfMeter.ts
  - client/src/game/gameFrame.ts
  - client/src/ui/canvasEvents.ts
  - client/src/ui/page.ts
commit: 21f3122779106dd68a779512b04fe3e5fbfbebb3
---
# The Game Thread and GPU Drawing

No Shores' split of the game into a worker that draws with WebGPU and a page that hears the player and plays sound
([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]). How it works now: [[The Game Thread]],
[[GPU Drawing]].

## What comes over

- The game in a module worker, drawing into the page's canvas handed over as an `OffscreenCanvas`, its frames on the
  worker's own `requestAnimationFrame`.
- The messages each way as two unions.
- Input heard on the page and sent once a page frame, with what the game does not use left to the browser.
- The pointer's lock with the mouse's own moves and its fallback, and Escape held back from it.
- The canvas's size in device pixels, with its fallback and the pixel ratio heard, fitted to the device.
- The page's `AudioContext` woken by a gesture, and the game's sounds set a little ahead on its clock.
- The device asked for while the game's code loads, one frame waiting on the GPU at most, `FrameGuard`, the GPU timer
  ring, the frame meter and the `?perf` readout, and a reload, limited, when the device is lost.

## What is better

- A message that wants an answer is numbered, and fails once the game thread stops or faults, never left waiting.
  The start answers with the line to show, not a sentence of its own.
- The game reads the page through one interface, `Platform`, that a test can stand in for.
- Every switch over the messages covers each kind, or does not compile.
- Saving lives in the game thread, in IndexedDB: the page's storage is not copied into the start, nor each write sent
  back to it.
- Every fault reaches the page and the player: an error or a refused promise in either thread, a message that
  cannot be read either way, and an uncaught WebGPU error. A refused wait on the GPU ends quietly; the device's loss
  says why.
- Every loss of the device is told, whatever reason the browser gives, as the game never ends its own device.
- Every line the player reads is in one file, shown in one region a screen reader hears.
- The GPU timer is handed to the pass it times, not wrapped around every pass the encoder begins.
- Each thread's code, and its tests, are typed with that thread's globals alone.
- Measured in headless Chromium on this machine, asking for the device while the code loads makes both ready about
  2 to 5 milliseconds sooner, the device's time.

## What stays behind

- The ticks sent from the page for a worker without `requestAnimationFrame`: every browser that runs WebGPU in a
  worker has it.
- Touch, the phone's controls, the desktop app's shell, the test hooks for taking pictures, sign-in kept on the page,
  the mouse's side buttons as keys, the cursor and typing kept in step, pictures drawn on the page for the game, the
  address and media queries sent to the game, and the splash: each comes with a part that needs it.
- The render scale and its automatic setting: the mission draws its world at the reference's 432 lines, so the GPU's
  work hardly grows with the screen and there is nothing to scale down ([[Performance]]).
- Frame pacing, the phone's 30 frames a second to save its battery: it comes with a setting for it in the mission's
  menus, which are ChatGPT's.
- The sound engine's operations sent to the page: they come with the game's own sounds, where the mission's score
  plays on the page.
- No Shores' game itself: the game page draws each body as a placeholder disc until the owner sets what is in the
  world.
