---
type: system
status: live
code:
  - client/src/page/main.ts
  - client/src/page/play.ts#play
  - client/src/page/host.ts
  - client/src/page/input.ts
  - client/src/page/pointerLock.ts
  - client/src/page/canvasView.ts
  - client/src/page/sound.ts
  - client/src/page/reload.ts
  - client/src/page/notice.ts
  - client/src/page/perfReadout.ts
  - client/src/platform/messages.ts#ToGame
  - client/src/platform/messages.ts#ToPage
  - client/src/platform/call.ts#Caller
  - client/src/platform/input.ts
  - client/src/platform/platform.ts#Platform
  - client/src/platform/words.ts#WORDS
  - client/src/game/gameWorker.ts
  - client/src/game/thread.ts#serveThread
  - client/src/game/pageLink.ts#PageLink
  - client/src/game/soundOut.ts
  - client/src/game/store.ts
  - client/src/game/frames.ts#startFrames
  - client/src/game/perfMeter.ts
  - client/src/game/game.ts#runGame
---
# The Game Thread

The game runs in a worker of its own, so a long frame never holds up the page. The page only hears the player, plays
sound and shows the canvas the game draws into. [[GPU Drawing]] says how the game draws.

## How it works

- **Start.** `page/main.ts` checks for WebGPU and `OffscreenCanvas` and starts the worker `game/gameWorker.ts`;
  `page/play.ts`, once the canvas has a size, hands it over in one `start` call, with the address's query, which says
  where the game plays ([[The Connection]]). The worker asks for the graphics device and loads the game's code at the
  same moment, so neither waits on the other; the game then loads the rules and joins its room. The call answers
  `started`, or `refused` with the line that tells the player why. Without WebGPU, the line waits until the page has
  drawn its empty region once, so a screen reader hears it.
- **Messages.** `platform/messages.ts` holds every message each way, as two unions, `ToGame` and `ToPage`; a switch
  that misses one does not compile. A message that wants an answer goes through `Caller` (`platform/call.ts`): each
  is numbered, and every one still waiting fails once the game thread stops or faults.
- **The game's view of the page.** The game reads the page only through `Platform` (`platform/platform.ts`): the
  canvas's size, the input of a frame, the pad, the pointer's lock, sound, saving and faults. `PageLink`
  (`game/pageLink.ts`) is the one place the game thread hears the page.
- **Input.** The page hears keys, buttons, moves and the wheel, keeps from the browser only what the game uses, and
  queues each as a plain event (`platform/input.ts`). Moves and wheel turns between two page frames add up to one. The
  queue goes to the game once a page frame, with the pad read once a frame; any other message sends it first, so the
  order holds. Once the game has stopped, the queue keeps nothing. A key is held until it comes up, the page loses the
  keyboard, or Meta comes up: macOS sends no keyup for a key let go while Cmd is down. The canvas, marked as an
  application, takes the focus as the game starts, so a screen reader passes the player's keys to the game; it draws
  no focus ring, since it fills the page and is the only thing the focus can be on.
- **The pointer's lock.** It asks for the mouse's own moves where the browser gives them, else the plain lock. It is
  never taken while Escape is down, so the Escape that shuts a screen does not let the lock go at once. A lock the
  player lets go of is not asked for again until the game asks.
- **The canvas's size.** A `ResizeObserver` reads the canvas in device pixels where the browser tells them, else its
  CSS size times the pixel ratio; a change of the ratio alone is heard too. The game thread fits the size to the
  largest the device draws ([[GPU Drawing]]).
- **The page on a phone.** A finger neither scrolls, zooms, refreshes nor selects the page, which follows a phone
  browser's bars as they come and go; the words it shows stay clear of a notch and a home bar
  ([[Every Screen Size and Mobile From the Start]]).
- **Sound.** The page holds the `AudioContext`, woken by the player's first key or click, and tells the game thread
  its clock every 60 frames. The game thread sets each sound at a time on that clock, a little ahead so none comes
  late, and sends a frame's sounds in one message before it draws. No sound is loaded yet.
- **Saving.** The game thread keeps what it saves in IndexedDB itself (`game/store.ts`), with no trip through the
  page: for now, the player's session ([[The Connection]]). Where the browser refuses storage, a tab of an older
  build holds the database open, or the database does not open or answer a read within 3 seconds, saves last the visit
  only, and the console says so once. A read that fails or comes late is not taken for nothing saved: the database is
  let go for the visit, so nothing kept is written over. A tab lets the database go as a newer build asks to change
  it.
- **Frames.** The game thread runs its frames on its own `requestAnimationFrame` (`game/frames.ts`). Each frame sizes
  the canvas to the page's latest view, steps the game, sends what goes before the drawing, then draws. The next frame
  is asked for only once the GPU has done the one before, so at most one waits on it. A part that throws is reported,
  and the other parts and the frames go on.
- **Faults.** An error nothing caught in either thread (the page hears its own on its window), a message that cannot
  be read, and a WebGPU error no one caught each reach the page; the game thread sends each different one once, up to
  32. The page logs the fault and counts it in the readout; a fault before the game has started stops it, and one
  after shows the player a plain line, once.
- **Words.** Every line the player reads is in `platform/words.ts`, shown in the one `role="status"` region
  `page/notice.ts` builds. The game says a line about its room with `say`, and takes it back once there is nothing to
  say, leaving any other line shown. Once a fault's line is shown, the room's lines are not. `outdated` asks the page
  to reload for a new build ([[The Connection]]).
- **The readout.** `?perf` in the address shows each frame's time, its worst, the processor's and the GPU's share,
  the room's lag and loss ([[Prediction]]), and the faults, top left (`page/perfReadout.ts`, `game/perfMeter.ts`).

## Limits

- A browser without WebGPU in a worker, or without `OffscreenCanvas`, is told so and plays nothing.
- No touch and no phone: keys, mouse and pad.
- Nothing plays a sound or asks for the lock yet; the parts that need them use what is here.
