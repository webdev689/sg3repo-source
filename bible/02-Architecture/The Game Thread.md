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
  - client/src/page/promotionWatch.ts
  - client/src/page/promotionRecord.ts
  - client/src/page/promotionView.ts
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
  - client/src/game/bootParts.ts
  - client/src/game/shell.ts#Shell
  - client/src/game/controls.ts#controls
  - client/src/game/menuState.ts#menuOf
  - client/src/game/sparks.ts#sparked
  - client/src/page/film.ts#Film
  - client/src/page/besideFilm.ts#besideFilm
  - client/src/platform/fonts.ts#faces
---
# The Game Thread

The game runs in a worker of its own, so a long frame never holds up the page. The page hears the player, plays sound,
shows the menus and the title film, and shows the canvas the game draws into. [[GPU Drawing]] says how the game draws.

## How it works

- **Start.** `page/main.ts` checks for WebGPU and `OffscreenCanvas` and starts the worker `game/gameWorker.ts`, which
  loads the game's code, as the page loads; `page/play.ts`, once the canvas has a size, hands it over in one `start`
  call, with the 2D layer's canvas the stage holds over it, the foreground canvas over that, and the address's query,
  which says where the game plays ([[The Connection]]). `play.ts`, with every menu of the page, is a file of its own,
  so the opening's Begin does not wait for it; where it fails to load, the title's start asks for it once more. The
  game boots The Hollow Orbit as ChatGPT's `boot()` does: the renderer, the rules, the title's poster, the Keel, the
  crew, Raum, the arms, the hostiles and the fonts together, under the loading cover, then joins the room through the
  mission's link. The call answers `started`, or `refused` with the line that tells the player why. Without WebGPU,
  the line waits until the page has drawn its empty region once, so a screen reader hears it. The opening's title start
  hands the game `begun`, which begins the crossing.
- **Beside the opening.** The game boots with some 88 MB of art, on the link the opening's film comes by. While the film
  plays, `page/besideFilm.ts` tells the thread when it can spare the link: once the browser rests the film's download,
  with all it wants of it in hand, and until that download has gone on for three seconds. Then the thread begins the
  parts `game/bootParts.ts` names, two files at a time and last in line, and while the film cannot spare the link it
  cuts their files off, for the browser to take up where they were. The start has the rest of them at once, and only
  then asks for the Keel and the falls, which want the device and the player's blood setting. A part that fails before
  the start is no fault: the start asks for it again.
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
  keyboard, or Meta comes up: macOS sends no keyup for a key let go while Cmd is down. A menu, a desk, the galaxy map
  or the Codex lets go of every key as it opens, and as it closes the walk has back the walking keys still down
  (`game/walkingKeys.ts`). One pressed under a menu or a desk is the page's, and walks once it is pressed again or the
  keyboard repeats it. No other key comes back, and none is carried through a film or a scan. On foot, each key becomes
  its command as it goes down, by the player's own layout (`platform/keyBindings.ts`), and stays that command until it
  comes up. The canvas, marked as an application, takes the focus as the game starts, so a screen reader passes the
  player's keys to the game; it draws no focus ring, since it fills the page. A menu takes the focus as it opens and
  gives it back to the canvas as it closes, and the canvas takes it again as play goes on.
- **The pointer's lock.** It asks for the mouse's own moves where the browser gives them, else the plain lock. It is
  never taken while Escape is down, so the Escape that shuts a screen does not let the lock go at once. A lock the
  player lets go of is not asked for again until the game asks. The game asks at a press in play and, for a player on
  the mouse and keys, as any screen shuts over play ([[Closing Any Screen Gives the Pointer Back to the View]]):
  `Shell.handBack` is the one way, for the menus, the wrist, the galaxy map, the counters and the city directory, for
  play that follows a film or a screen, and for a landing in Sol Court and the way back aboard. The chat gives it back
  as it closes. A lock the browser refuses is asked for again four times a second for two seconds, and at the next key.
  Only the page's own loss of the keyboard ends the wait for Escape: a button of a screen that shuts loses it too.
- **The canvas's size.** A `ResizeObserver` reads the canvas in device pixels where the browser tells them, else its
  CSS size times the pixel ratio; a change of the ratio alone is heard too, and a phone turned end for end, which
  moves its notch and not its size. The game thread fits the size to the largest the device draws ([[GPU Drawing]]).
- **The page on a phone.** A finger neither scrolls, zooms, refreshes nor selects the page, which follows a phone
  browser's bars as they come and go; the words it shows stay clear of a notch and a home bar
  ([[Every Screen Size and Mobile From the Start]]).
- **Sound.** The page holds the `AudioContext` and the mission's score, woken by the player's first key or press, or a
  finger lifted, where a browser lets a touch start sound; the score's banks are fetched at that first wake, but the
  first few, which download as the page opens. The game thread sends a frame's sounds in one message as it begins to
  draw (`game/soundOut.ts`), and the page plays each as it arrives.
- **Saving.** The game thread keeps what it saves in IndexedDB itself (`game/store.ts`), with no trip through the page:
  the player's session, and alone the mission's file ([[The Connection]]). Where the browser refuses storage, or a tab
  of an older build holds the database open, saves last the visit only: the console says so once, and with no accounts
  the callsign's form says it in place of its promise to save (`page/menuAccount.ts`). A read that
  fails or does not answer within 3 seconds is asked three times, on the database opened afresh. One that never comes
  back is not taken for nothing saved: the database is let go for the visit, so nothing kept is written over, and the
  commander screen, whose slots look empty then, says the saves did not load. A write is waited for 3 seconds at most,
  so one that hangs holds up no sign-in. A tab lets the database go as a newer build asks to
  change it. One the browser closes under the page is opened afresh at the next save; where the browser does not say
  so, the save that finds it closed lasts the visit only.
- **The loop** (`game/shell.ts`, ChatGPT's `game.js`): keys, the mouse, a pad and fingers made into the run's acts;
  the menus' routing; the run's hooks to the score and the menus. Beside it are `game/controls.ts` (the input, with
  ChatGPT's fingers among it), `game/menuState.ts`, `game/sparks.ts` (the particles) and `game/layers.ts` (the stacked
  canvases, [[GPU Drawing]]). `page/film.ts` plays the title film and posts its frames to the game. Each player's run
  is stepped by [[The Room]] too, and the page's is held to it ([[Prediction]]).
- **Frames.** The game thread runs its frames on its own `requestAnimationFrame` (`game/frames.ts`). Each frame sizes
  the canvas to the page's latest view; the shell hears the frame's input, the
  run plays the ticks the frame's time adds up to at 60 a second, each tick's input going to the room's link with the
  run's fingerprint ([[Prediction]]), and the run is painted as the mission paints it, not while paused. A paused or
  fallen run plays its ticks too, standing still in them. The game sends what goes before the drawing, then draws. The
  next frame is asked for only once the GPU has done the one before, so at most one waits on it. With the battery saver
  on, at most 30 frames a second are drawn, those between skipped whole ([[Touch Screens Get a Battery Saver]]). A part
  that throws is reported, and the other parts and the frames go on.
- **Faults.** An error nothing caught in either thread (the page hears its own on its window), a message that cannot
  be read, and a WebGPU error no one caught each reach the page; the game thread sends each different one once, up to
  32. The page logs the fault and counts it in the readout; a fault before the game has started stops it, and one
  after shows the player a plain line, once.
- **Words.** Every line the player reads is in `platform/words.ts`, shown in the one `role="status"` region
  `page/notice.ts` builds. The game says a line about its room with `say`, and takes it back once there is nothing to
  say, leaving any other line shown. Once a fault's line is shown, the room's lines are not. `outdated` asks the page
  to reload for a new build ([[The Connection]]).
- **Cards of what went up.** The same region shows a card for a Starfarer's new rank, a Commander level, an equipped
  weapon with enough XP for an upgrade, and an upgrade or overcharge done. `page/promotionWatch.ts` holds the crew as
  it was last kept and compares it with the next one kept, so a card never tells of pay that did not arrive
  (`page/promotionRecord.ts`). Alone that is each write to this browser. Online it is each answer of the accounts, which
  the game asks for as the room says a mission is paid. The first read of a commander shows none, and picking another
  commander clears the cards waiting. One card shows at a time, for 5.4 seconds, and no click lands on it. A hidden tab
  holds its time, and a line about the room goes first.
- **The readout.** `?perf` in the address shows each frame's time, its worst, the game thread's work and the GPU's,
  every pass of it ([[Performance]]), the room's lag ([[Prediction]]), and the faults, top left
  (`page/perfReadout.ts`, `game/perfMeter.ts`).

## Limits

- A browser without WebGPU in a worker, or without `OffscreenCanvas`, is told so and plays nothing.
- Keys, the mouse and the form's buttons reach the run as acts on the next tick, where ChatGPT's page changed the run
  at once: up to a tick later. A tick takes acts up to the 256 bytes of JSON the room takes ([[Messages]]); the rest
  wait for the ticks after, in order.
- The title film's frames reach the game from the page, one frame late.
