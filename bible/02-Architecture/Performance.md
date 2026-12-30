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
  - client/src/mission/render/corners.ts#shared
  - client/src/mission/operations/dugGround.ts#dugSquares
---
# Performance

How the game keeps its frames cheap on phones and desktops: the work it spreads across threads, what it never does
in a frame, and how a frame's cost is measured. The owner requires a multi-threaded game that leans on the GPU, not
the CPU ([[Stargrim Is a Shared Space Action RPG, Built Architecture First]]).

## How it works

- **Threads.** The page hears the player, plays sound and shows the menus; the game runs in a worker of its own
  ([[The Game Thread]]); a room played alone runs in a third ([[The Room]]), and the voices of the lines and the
  planets' music are each made in one more ([[Architecture]]). The browser does the rest off all of them: it draws the
  2D layer's canvas and stacks it, and the foreground's, over the game's, and plays sound on its audio thread.
- **The world is small.** The mission draws its world and the Keel at the reference's 768×432, or 432 lines on a
  wider screen, and the GPU scales them up with square pixels ([[GPU Drawing]]). The GPU's work hardly grows with the
  screen, so there is no render scale to turn down. Every scene's edges take four samples a pixel at that size, and
  its colour is still worked out once a pixel.
- **Nothing the size of the screen is copied in a frame.** The 2D layer, twice the world's size, is a canvas of its
  own over the game's, as ChatGPT's page had it, and never passes through the game's canvas. The foreground, which
  only the hull crossing and the transfer scan draw into above the HUD, is a single pixel the rest of the time. The one
  picture that size the 2D layer draws is its darkened corners, kept in its own pixels (`still` in `scene/draw.ts`):
  filling the screen with their gradient takes a machine without a graphics card several times as long.
- **No read back waits on the GPU.** A canvas the mission reads back with `getImageData` is drawn by the GPU unless
  it is made `willReadFrequently`, and its read waits for every frame the GPU still has to draw. A surface only copied
  into is made that way, as ChatGPT's `arms.js` makes them (`page(w, h, true)`): the held weapon's cel, read each time
  it changes, the blood drawn on a wounded body, the hands painted at boot, and the sheets read whole there. A surface
  drawn turned stays on the GPU, where it draws as the reference does.
- **A horde costs the GPU no extra passes.** Each Husk and Skitterling has a picture of its own, painted anew as its
  pose changes, on about three frames in four. The page makes its smaller copies itself and sends them all from memory
  (`sent`). Copied from a canvas and shrunk by the GPU, each took seven passes, some 400 a frame for a full horde.
- **A soldier's new pose is sent as little as it can be.** Fletcher's pass over the yard fells some eighty riflemen in
  three seconds, each with a new picture twenty times a second. The pixels go to the texture as they are painted, never
  read back from the canvas (`fill`), only the part of the picture the body is in is sent (`inked`), and the smaller
  copies stop where one still shows a body. The Husks, the Skitterlings, the Flickers and the crew go the same way,
  but for what is drawn over a painted body, as a blade's sparks, and one of the crew who throws, reaches, kneels or
  has no gun, whose picture is twice the size.
- **Of a horde, only the bodies in view are posed.** On a mission a body casts no shadow but the one at its feet, so
  one out of view changes nothing the player sees. A soldier in the yard is drawn as far out of view as Raum's low sun
  can throw his shadow into it. A camp's nest beats, so its skin is made anew in each frame, and only while the nest is
  in view.
- **What stands still is built once.** On a mission the gates, the machine, the way out, the camps' growth, an open
  breach, the supply cases, the command posts and rubble that has come to rest are kept with `g.cache`, each built
  again only when it changes; so are the panels that still stand in the wreck and the yard, by stretches of 9 m. Drawn
  anew each frame, broken cover slowed a mission more the longer it was fought over. A stain on uneven ground is up to
  324 small tiles, so it is kept too once it stops spreading (`settledStains.ts`), and laid again only when it dries or
  a pit is dug under it.
- **A step makes no street again.** A city's block and a town are kept too, apart from the rooms in them. The rooms of
  the buildings round the eye are dressed one building at a time, a home in some 2 ms and a city's building in 8, 20 at
  the most, and stay so until the eye is well past (`operations/nearRooms.ts`).
- **A mission's land is made ahead of the eye.** Its roads are painted while its map is read, one surface at a time
  (`roadWear.ts`), and the squares of ground behind the commander are made one a frame, nearest first
  (`operations/scene.ts`), so neither the landing nor the first look round waits for them all at once.
- **What is kept is drawn only where it may be seen** (`render/pieces.ts`). Each batch that is kept, as
  a cell of the land is, knows the box it fills: a frame leaves out those outside its view, and the sun's map those
  outside its window. One wider than 512 m, as a region's roads and the mountains past it are, is cut by squares of
  that size, each drawn or left out by itself. Over open country the nearest are drawn first, so that less of the land
  is shaded only to be hidden.
- **A crater is asked for by where it is.** A long battle keeps 96, and every look, step, wheel, shard and shadow asks
  how deep the ground is. The rules (`destruction/pits.rs`) and the page (`scene/fragments.ts`) both know which craters
  reach into each square of 16 m, and ask only those. Every one was asked before, so a battle slowed as it was shelled.
- **A shell makes its own hole again, not the land's.** A crater's cells are ten times finer than the land's, so they
  are kept apart from their tile of 128 m, by squares of 32 (`operations/dugGround.ts`). A stream is made again only
  for a hole within 12 m of its water (`streamKey`).
- **A corner that triangles share is kept once.** What stands still is drawn by an index (`render/corners.ts`), which
  halves what a battle's ground takes on the graphics card. The box, the rod and the tile, which make nearly all of a
  battle, write their corners straight into the frame's numbers.
- **A soldier's picture is made once a pose.** The page keeps 1,024 of them, enough for two armies, and paints a
  blast's clouds in its own memory, not on a canvas it then copies.
- **A mission's rules are built for speed.** A page plays the ticks the room has yet to answer again each time word
  comes from it, so its share of the work grows with the horde and with the player's delay ([[The Shared Mission]]).
- **A battery saver on a touch screen.** On, the game draws at most 30 frames a second
  ([[Touch Screens Get a Battery Saver]]).
- **The first scenes are built behind the title.** A still scene is built once, on the frame that first draws it.
  While the title shows, `warmUp` builds what the story shows first, in its order and each in a frame of its own:
  Raum's outside, the wreck the descent comes down through, and the intake where the first weapon is taken. Each is
  timed from the end of the last, so on a slow machine what the player asked for meanwhile, as the commanders at the
  title, is answered between two builds. For a commander past the intro nothing is built. The commander asked about is
  the one chosen on the commander screen, so a new or unfinished one has the story built from the moment their slot is
  chosen, some three seconds in all. What is not done as they start waits for the account form; where that is passed
  by, it is built as it is first seen.
- **Measured on the device.** `?perf` in the address shows each frame's time and its worst, the game thread's own
  work, and the GPU's time for every pass in the frame: the world, with its maps of shadows and a scope's view, the
  Keel's five or Sol Court's three, and the stack.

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

The Axis outside the bridge's windows, drawn the same way at 768×432 and from beside the glass: with no war to show, a
frame took what it had taken, 0.44 to 0.45 s against 0.42 to 0.46. During a strike it took 0.46 to 0.53 s, and with the
land held 0.45 to 0.53. No real graphics card has timed it.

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

With crews who drive, observers and larger armies, a [[Conquest]] with nobody playing takes 0.24 ms a tick on average on
Grim, where it took 0.05 ms, and 0.16 ms on Hard. Ninety-nine ticks in a hundred are under 0.6 ms, and the worst took
9 ms.

A [[Conquest]] of Total War on Grim, nobody playing, on a 4-core machine with a software GPU. The rules alone, over
eight minutes; then the page, four minutes in, over 18 s of play, once before and twice after:

| | Before | After |
|---|---|---|
| The room's tick, on average | 0.58 ms | 0.29 ms |
| A page's tick, on average | 1.15 ms | 0.58 ms |
| The same in the seventh minute: on average, and 99 in 100 under | 1.74 and 5.2 ms | 0.62 and 1.6 ms |
| Frames drawn in the 18 s | 511 | 767 and 798 |
| The rules' work a frame, on average, at one pace of the machine | 16.3 ms | 8.0 ms |
| The drawing's work a frame, the same | 29.2 ms | 16.7 and 17.8 ms |
| Frames that kept the game's thread 25 ms or more, and all their time | 193 and 8.4 s | 42 and 1.4 s |
| The longest of them | 171 ms | 66 and 128 ms |
| Corners the ground keeps on the graphics card | 2.9 million | 1.4 million |

Every word the room sent, and every fingerprint, was the same before and after in each of the eight minutes. Four views
of a shelled field were drawn whole both ways, and no pixel differed.

The survey of the peaks around a mission, which the Fletcher flies by ([[Ordnance]]), makes a place's ground take 0.15
to 0.25 s longer the first time, where it took 0.6 to 1.2 s, and up to 9 ms longer after that. Measured on seven places
on a 4-core machine, each three times. What the rules read of the ground is 16 to 26 KB larger for it.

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

- Measured only with a software GPU, which draws on the CPU: a fight there takes about 0.4 s a frame on the GPU. It
  works out every branch of a shader for every pixel, so its time follows a shader's length, not what a real card
  does. A real phone's numbers wait on `?perf` played on one.
- A headless Chromium whose compositor is put on Vulkan keeps a picture of the page for each frame, and its graphics
  process fills the machine in about a minute. A bare page with text and a WebGPU canvas does the same, so it is not
  the game. A late battle is timed by playing its rules ahead before the page draws.
- The state the page reads keeps every digit of a number. Nine places would save a tenth of a millisecond a tick, but
  a gun's kick changes its picture where the shot's age and the gun's interval meet, so neither can be rounded.
- A landing still holds the game's thread while the ground is made, some 3 to 4 s with the software GPU.
- The Keel's and the crew's painting at boot, about 1 s of the 1.8 s, runs on the game thread: the crew's while the
  opening plays, where the film can spare the link for its files, and the Keel's after the title's start.
- The wreck's two hangars are built as the player comes to them, one frame each, since the rules first tell their
  walls and ramps in the run.
- A new picture is copied to the GPU as it is first drawn: a few a second in a fight.
- The crew's portraits read back each new pose for their big pixels, from a canvas marked for reading, which the
  processor draws. They are painted in whole-pixel rectangles alone, so marking it moved none.
- Speed has a price in size: each module of the rules is some 280 KB larger, about 50 KB as it is downloaded.
- No full horde has yet been timed on a real GPU, on a phone, with three players or in the live game: `?perf` shows it
  there. Neither has Fletcher's pass over the intro's yard, nor the low plants of a planet's ground ([[Operations]]).
