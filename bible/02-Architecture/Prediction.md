---
type: system
status: live
code:
  - client/src/rules/combat.ts#combatFrom
  - client/src/rules/combat.ts#loadCombat
  - client/src/game/fixedStep.ts#FixedStep
  - client/src/game/controls.ts#PLACEHOLDER_BINDINGS
  - client/src/game/controls.ts#HeldControls
  - client/src/game/camera.ts#Camera
  - client/src/game/game.ts#runGame
  - client/src/net/roomLink.ts#openRoomLink
  - client/src/net/roomLink.ts#openShipLink
  - client/src/net/prediction.ts#Prediction
  - client/src/net/snapshots.ts#SnapshotKeeper
  - client/src/net/smoothing.ts#PLACEHOLDER_SMOOTHING
  - client/src/net/interpolation.ts#DrawClock
  - client/src/net/interpolation.ts#bodiesAt
  - client/src/net/linkMeasure.ts#LinkMeasure
---
# Prediction

The player's own body moves the moment they press, though the room ([[The Room]]) is the only authority: the game
runs the same walker the room does, on the same course ([[The Walker]]), and the room's word corrects it only where
they part. Everyone
else is drawn a little behind, between places the room truly showed. [[The Connection]] says how the game reaches the
room.

## How it works

- **Ticks.** The game plays the rules' ticks, 60 a second, whatever the frame rate (`game/fixedStep.ts`): a frame plays
  the whole ticks its time adds up to and carries the rest to the next. A long frame (a stall, a tab come back) plays
  at most 18 ticks, the 24 a room waits on late inputs less the 6 it lets them run ahead, and lets the rest of its
  time go.
- **Controls.** Each tick reads the controls held (`game/controls.ts`): keys by where they sit on the keyboard, so any
  layout moves the same way, and the standard pad's left stick past a dead zone. Losing the keyboard lets every key
  go. The game page is seen from above, north up, so a push up walks the body forward with the look held north, and a
  push right sideways. The bindings are placeholders, `PLACEHOLDER_BINDINGS`, until the owner sets how a body is moved
  ([[How the Probe Is Moved]]). The testground's own controls move it there ([[Testground]]).
- **Combat in the browser** (`rules/combat.ts`) is the same walker and combat the room steps fighters with, built as
  `combat.wasm` and loaded through its door ([[Combat]]): its exports are checked by name and kind, and its layout
  against the one this build was made with, before a step is taken. The room's link sets its course to the room's. A
  module that does not download or compile stops the start with "The game failed to load: check your connection, then
  reload."; one that fails those checks, with "The game failed to start: reload the page to try again."
- **Each tick** (`net/prediction.ts`): the input is stepped at once, then numbered, from 1 for each join, so a step
  that throws makes no input and leaves no gap the room refuses; kept until the room takes it; and sent with up to 7
  kept before it, so a message lost costs nothing ([[Messages]]). No input is made, and nothing predicted, while 120
  wait, two seconds of them, as an input let go would leave a gap the room refuses. That is as many messages as the
  room takes from a socket at once (`WAITING_MOST` is `MESSAGES_BURST`), so all a network held back goes through when
  it lets them go at once; a test holds back four seconds of them.
- **The room's word.** Each snapshot says how many of the player's inputs the room has taken, stepped or let go as
  taken, and where their fighter stands, its body and its arms: after the last input it stepped, and after any tick
  since that stepped them holding no control. Combat fills in what each fighter the room sends reads as. Where the
  fighter is, to the bit in
  its state, what was predicted at the last input taken, the prediction from there on is already right and nothing is
  stepped again, as it is while the room agrees; a word at the input it took last time is checked against its last
  word. Else the inputs not yet taken are stepped again on the room's word.
- **A ship** is predicted the same way (`openShipLink`), its whole world stepped by the page's flight ([[Flight]]):
  the craft, its bolts and missiles, and its own drones. The room sends that world each snapshot, but for its hits,
  whole or as the numbers that changed laid over the one the page holds, and it agrees where every number is, to the
  bit, what was predicted; others' crafts are laid over theirs alike. A world depends only on its own
  player's inputs, so the room parts from it only when it stepped them holding nothing through a stall. Others' ships
  are drawn between snapshots as others' bodies are, a craft's place standing where a body's does.
- **A correction eased** (`net/smoothing.ts`, as No Shores' `settle`). The walker's body stands at the room's place at
  once; only the drawing glides there, closing all but about a third of the gap in 0.07 seconds, the camera with it.
  A correction that moves the last tick otherwise than the one before moves the one before with it until the next
  tick, so the body drawn between them never jumps at any share of a tick. A correction farther than 2 metres is
  drawn at once. A ship's eases alike: the [[Testspace]] draws its craft carried on from the last tick and off it by
  what is left of the correction (`settle`). Both numbers are placeholders, `PLACEHOLDER_SMOOTHING`.
- **Snapshots made whole** (`net/snapshots.ts`). Each snapshot holds only what changed since one it names; it is laid
  over that one, and two seconds of them are held. A snapshot older than the newest, or built on one not held, is
  passed over, and the next is built on one the page surely holds.
- **Others** (`net/interpolation.ts`) are drawn two snapshots behind the newest, about 67 milliseconds, between the two
  snapshots either side of that moment, so the one after it has nearly always come. The moment drawn runs on at the
  frames' pace, eased onto the snapshots', and jumps after a pause. It never passes the newest snapshot: a body waiting
  on a late one stands, never guessed ahead. Within a join it never goes back. Each is drawn as the later snapshot has
  it, its feet between where the two put them.
- **Drawing** (`net/roomLink.ts`). Each frame the room's link gives the player's own body between its last two
  predicted ticks, by the share of a tick the frame is past, with the correction's offset, and everyone else's as
  above. A tick that plays no input, unheard or with 120 waiting, leaves it standing where it is. The game page draws
  each from above, the view following the player's own by the placeholder framing ([[GPU Drawing]]). The testground
  draws its figure, and stands its camera, where the link draws the player's own body, while its moves read the body
  predicted after each tick; it draws everyone else as the link gives them, each in their dress ([[Testground]]).
- **The link's measure** (`net/linkMeasure.ts`). With `?perf`, the readout shows the lag, from an input sent to the
  first snapshot that took it, smoothed as TCP smooths its round trip, with how far it strays; and the share of
  snapshots passed over.

## Limits

- The game page's controls, the smoothing and the view's framing are placeholders until the owner sets them.
- The game predicts only its own fighter, or ship; nothing that others do touches it, as no one meets yet.
