---
type: system
status: live
code:
  - client/src/game/layers.ts#Layers
  - client/src/gpu/gpuTimer.ts#GpuTimer
  - client/src/game/perfMeter.ts#PerfMeter
  - client/src/game/warmUp.ts#warmUp
  - client/src/mission/arms/sheets.ts#page
---
# Performance

How the game keeps its frames cheap on phones and desktops: the work it spreads across threads, what it never does
in a frame, and how a frame's cost is measured. The owner requires a multi-threaded game that leans on the GPU, not
the CPU ([[Stargrim Is a Shared Space Action RPG, Built Architecture First]]).

## How it works

- **Threads.** The page hears the player, plays sound and shows the menus; the game runs in a worker of its own
  ([[The Game Thread]]); a room played alone runs in a third ([[The Room]]). The browser does the rest off all three: it
  draws the 2D layer's canvas and stacks it, and the foreground's, over the game's, and plays sound on its audio thread.
- **The world is small.** The mission draws its world and the Keel at the reference's 768×432, or 432 lines on a
  wider screen, and the GPU scales them up with square pixels ([[GPU Drawing]]). The GPU's work hardly grows with the
  screen, so there is no render scale to turn down. Every scene's edges take four samples a pixel at that size, and
  its colour is still worked out once a pixel.
- **Nothing the size of the screen is copied in a frame.** The 2D layer, twice the world's size, is a canvas of its
  own over the game's, as ChatGPT's page had it, and never passes through the game's canvas. The foreground, which
  only the hull crossing and the transfer scan draw into above the HUD, is a single pixel the rest of the time.
- **No read back waits on the GPU.** A canvas the mission reads back with `getImageData` is drawn by the GPU unless
  it is made `willReadFrequently`, and its read waits for every frame the GPU still has to draw. A surface only copied
  into is made that way, as ChatGPT's `arms.js` makes them (`page(w, h, true)`): the held weapon's cel, read each time
  it changes, and the hands painted at boot. A surface drawn turned stays on the GPU, where it draws as the reference
  does.
- **A battery saver on a touch screen.** On, the game draws at most 30 frames a second
  ([[Touch Screens Get a Battery Saver]]).
- **The first scenes are built behind the title.** A still scene is built once, on the frame that first draws it.
  While the title shows, `warmUp` builds what the story shows first, in its order and each in a frame of its own:
  Raum's outside, the wreck the descent comes down through, the intake where the first weapon is taken, and then the
  title's drills. Each is timed from the end of the last, so on a slow machine what the player asked for meanwhile,
  as the commanders at the title, is answered between two builds.
- **Measured on the device.** `?perf` in the address shows each frame's time and its worst, the game thread's own
  work, and the GPU's time for every pass in the frame: the world, the Keel's five or Sol Court's two, and the stack.

## Measured

On headless Chromium at 1280×720, with a software GPU, on a 4-core machine, playing alone:

| | Before | After |
|---|---|---|
| The game thread's work a frame, title and crossing | over 100 ms, nearly all copying the 2D layer | about 1 ms |
| A read back of the held weapon's cel, in a fight | about 120 ms, waiting on the GPU | under 1 ms |
| From the worker's start to the end of loading | 4.1 s | 1.8 s |

The deck with 49 other vessels around the planet, on the same machine: its frame took 1.37 s against 1.32 s with none,
which is within the spread between two runs, and the game thread's part 0.45 ms against 0.41. Drawing one vessel's
picture took the thread about 30 ms, once for each.

Every beat of the campaign and the drills drew the same within 2/255 a channel, the browser's smoothing of the 2D
layer, but for the rifle on the floor, which is drawn at random from run to run.

## Limits

- Measured only with a software GPU, which draws on the CPU: a fight there takes about 0.4 s a frame on the GPU. A
  real phone's numbers wait on `?perf` played on one.
- The Keel's and the crew's painting at boot, about 1 s of the 1.8 s, runs on the game thread while the opening
  plays.
- The wreck's two hangars are built as the player comes to them, one frame each, since the rules first tell their
  walls and ramps in the run.
- A new picture is copied to the GPU as it is first drawn: a few a second in a fight.
- The crew's portraits read back each new pose for their big pixels, from a canvas marked for reading, which the
  processor draws. They are painted in whole-pixel rectangles alone, so marking it moved none.
- The mission's WebAssembly is built for size, to stay in its budget, which makes a campaign run about 12% slower
  (measured offline).
