---
type: system
status: live
code:
  - client/src/game/layers.ts#Layers
  - client/src/gpu/gpuTimer.ts#GpuTimer
  - client/src/game/perfMeter.ts#PerfMeter
  - client/src/game/warmUp.ts#warmUp
  - client/src/mission/arms/sheets.ts#page
  - client/src/mission/render/repainted.ts#sent
  - client/src/gpu/mipmaps.ts#shrunk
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
- **A horde costs the GPU no extra passes.** Each Husk and Skitterling has a picture of its own, painted anew as its
  pose changes, on about three frames in four. The page makes its smaller copies itself and sends them all from memory
  (`sent`). Copied from a canvas and shrunk by the GPU, each took seven passes, some 400 a frame for a full horde.
- **A soldier's new pose is sent as little as it can be.** Fletcher's pass over the yard fells some eighty riflemen in
  three seconds, each with a new picture twenty times a second. The pixels go to the texture as they are painted, never
  read back from the canvas (`fill`), only the part of the picture the body is in is sent (`inked`), and the smaller
  copies stop where one still shows a body.
- **Of a horde, only the bodies in view are posed.** On a mission a body casts no shadow but the one at its feet, so
  one out of view changes nothing the player sees. A soldier in the yard is drawn as far out of view as Raum's low sun
  can throw his shadow into it.
- **What stands still is built once.** On a mission the gates, the machine, the way out, the camps' growth, an open
  breach, the supply cases, the command posts and rubble that has come to rest are kept with `g.cache`, each built
  again only when it changes; so are the panels that still stand in the wreck and the yard, by stretches of 9 m. Drawn
  anew each frame, broken cover slowed a mission more the longer it was fought over.
- **A mission's rules are built for speed.** A page plays the ticks the room has yet to answer again each time word
  comes from it, so its share of the work grows with the horde and with the player's delay ([[The Shared Mission]]).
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

A mission recorded with three players, drawn again on the same machine with nothing sent to its software GPU:

| | Before | After |
|---|---|---|
| Holding a place with 75 enemies: the drawing's work a frame, the middle one | 14 ms | 8 ms |
| The same: passes of the GPU a frame, and pictures copied from a canvas | 401 and 57 | 2 and none |
| Open country with 40 enemies: the drawing's work a frame, the middle one | 13 ms | 4 ms |
| The same: passes of the GPU a frame, and pictures copied from a canvas | 240 and 34 | 1 and none |
| A page's tick of the rules, with 48 enemies or more, at 133 ms of delay | 0.9 ms | 0.4 to 0.6 ms |

The rules' WebAssembly by itself, four commanders on one mission with a scripted player each, 133 ms from the room,
on the same kind of machine with all of its cores busy with other work. The time of a tick or a state is the middle one
of 1,350, after 450 to warm up; in the crowded row it is the middle one of 3,912 with 48 enemies or more:

| | Before | After |
|---|---|---|
| A Conquest: the room's tick | 0.25 ms | 0.19 ms |
| The same: a page's tick | 2.2 ms | 1.3 ms |
| The same: the state the page reads after it ([[The Rules]]) | 0.55 ms | 0.36 ms |
| The same: all four pages joining | 0.77 s | 0.46 s |
| Open country: a page's tick | 1.8 ms | 1.4 ms |
| The same: the state the page reads after it | 0.84 ms | 0.53 ms |
| Open country with 48 to 116 enemies and three commanders: a page's tick | 1.6 ms | 1.0 ms |

Every fingerprint came out the same before and after, and so did all that a page reads of the states compared.

Fletcher's pass over the yard, played the same way on a 4-core machine with nothing sent to its software GPU, 60
frames a second with about 110 riflemen:

| The drawing's work a frame, while the guns fire | Before | After |
|---|---|---|
| On average | 16 ms | 9 ms |
| Nineteen frames in twenty are under | 20 ms | 14 ms |
| The worst | 50 ms | 17 ms |

Three moments of it were drawn whole before and after, and no pixel moved. The GPU's own work is no greater in the pass
than before it.

Ten moments of the missions, four from beside the horde, were drawn whole before and after. No channel of any pixel
moved by more than 5/255, and most pictures not at all. As many enemies come as before.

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
- Speed has a price in size: each module of the rules is some 260 KB larger, about 50 KB as it is downloaded.
- No full horde has yet been timed on a real GPU, a phone or the live game: `?perf` shows it there.
