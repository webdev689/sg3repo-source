---
type: system
status: live
code:
  - client/testground/index.html
  - client/src/page/testground/main.ts
  - client/src/page/testground/panel.ts
  - client/src/page/testground/panelAsks.ts
  - client/src/page/play.ts
  - client/src/platform/testground.ts
  - client/src/testground/testgroundWorker.ts
  - client/src/testground/testground.ts
  - client/src/testground/link.ts
  - client/src/testground/course.ts
  - client/src/testground/controls.ts
  - client/src/testground/camera.ts
  - client/src/testground/scene.ts
  - client/src/testground/sceneShader.ts
  - client/src/testground/player.ts
  - client/src/testground/others.ts
  - client/src/testground/worn.ts
  - client/src/testground/moves.ts
  - client/src/testground/arms.ts
  - client/src/testground/blade.ts
  - client/src/testground/rifle.ts
  - client/src/testground/figureCard.ts
  - client/src/testground/aim.ts
  - client/src/testground/crosshair.ts
  - client/src/forge/
  - vite.config.ts#forgeRenders
  - .github/workflows/testspace.yml
---
# Testground

A page of its own where a figure the forge drew is played on an open field beside a course of blocks: walked, run,
crouched, jumped, mantled and vaulted by [[The Walker]] in a room, dressed and armed from a panel, and seen in third
person or first ([[The Testground Brings the Forge Over for One Human in Outfits, in Grim Sci-Fi]]). It draws with
WebGPU only, in the palette's colours only.

## How it works

### The page

- `npm run dev` serves it at `/testground/`. The dev server serves the forge's renders at `/forge/`: the repository's
  `forge-out/`, or the folder `FORGE_OUT` names; only `.png` and `.json` files inside it. Without the forge's index
  (`/forge/looks.json`) the page says so in one line, with the command that renders it, and draws the course alone.
- On the web it is at `/testground/`, on the testspace's site, published with it on each push to main
  ([[The Testground Goes Live Beside the Testspace]]). The workflow draws the figure itself, as `render.py --all`
  does, starting from what its last run drew and keeping what it draws even when it is stopped ([[Testspace]]).
  It publishes the strips to R2 and the site carries only their manifest, `/forge/renders.json`
  ([[Publishing and Fetching the Renders]]): the page reads each strip out of its pack a block at a time, and the
  browser keeps the blocks, so a second visit fetches only the manifest. Without a manifest each strip is its own file.
- Its page and its worker are those of [[The Game Thread]], with the testground in place of the game: the page hears
  the player and hands the canvas over; the worker asks for the device, loads the walker, and draws. The panel's asks
  and what the figure is go between them as the testground's own messages, beside the game's.
- **The room.** The testground plays in a room as the game does ([[The Connection]]): alone, in a room on a thread
  of its own, by default; online with `?rooms=…&accounts=…`. Each tick the room's link predicts the figure's body
  with the walker and sends the input; the figure's moves read the body predicted, so alone it moves the moment a key
  is pressed, as the room will step it ([[Prediction]]). The figure and the camera stand where the link draws the
  body: between its last two ticks, at any frame rate, and gliding over a correction from the room rather than
  jumping. The room's lines show as the game's do, in place of the testground's own while there is one, and `?perf`
  shows the room's lag and loss.
- **Dress** (`worn.ts`). The figure's dress and sight cross the room as text this page writes, sent once joined and
  whenever either changes ([[The Room]]). Another page's is read part by part, and a part this page does not know is
  the first figure's, so nothing another page sends draws what this page cannot.
- **Others** in the room are drawn as the room's link gives them, a little behind: each in the dress, skin and sight
  their page sent, the first figure's until it has sent one, its weapons stowed, posed by what its body reads as. A
  dress this page has not fetched yet loads as the figure is drawn, its last frame held meanwhile.
- The panel, at the top left, chooses the skin tone (fair, medium, deep), the outfit (USC patrol, Meridian, none),
  the helmet (on, off), the weapon (none, blade, rifle) and the view (first, third), and plays any move the forge drew
  for the body once, where the figure stands, a fifth of a second a frame. It shows the figure as it is,
  a key's change included, and lists the controls, read from the bindings, under a heading that folds them away.
  A choice asks for that one thing changed, so two made before the figure answers both hold.
- The panel also chooses the rifle's sight (iron sights, red dot, optic), and holds the feel's sliders and the
  third-person aim's under headings of their own ([[Weapon Feel]]).

### The course

North of where the figure starts: three steps up, a quarter of a metre each; a thin wall waist high to vault; a block
chest high to mantle onto; one too high to mantle; and a row of four crates a metre apart. It is the walker's own
course, the one the room steps every body on ([[The Walker]]). Its heights are set by the walker's reach, and a test
walks the walker over each. The field is slate with a line every metre and a stronger one every five; the blocks
gunmetal, each face lit by one light from in front and above; the sky indigo, darker overhead.

### The controls

| Keys | Do |
|---|---|
| A click on the view | Locks the pointer, so the mouse looks |
| W, A, S, D | Move, about where the view looks |
| The arrows; Insert and Delete | Turn and look up and down |
| Shift | Run |
| C | Crouch, while held |
| Space | Jump; held at a block, mantle or vault it as the walker decides |
| V or the back side button | First or third person |
| 1, 2 | Draw or put away the blade, the rifle |
| Z | Put away what is in hand, or draw the last one again |
| Right button | Swing the blade; held, swing again. With the rifle, aim while held |
| Left button | Fire the rifle, one shot a click |
| R | Reload |
| H | Helmet on or off |
| The wheel | The third-person camera nearer or farther |

No Shores' keys are kept where it has them: W, A, S, D, Shift and Space; the left and right arrows, Insert and Delete
to turn and look; Z to ready, 1 and 2 to choose; the right button to swing, the left to fire; the back side button for
the view. The up and down arrows, V, C, R and H are the testground's own.

### The figure

- **Composed**: its body, the head parts the forge draws, its short hair and brows unless a helmet is on, the outfit,
  the outfit's own helmet, then both weapons, each where it is: the blade folded on the hip, the rifle slung on the
  back, or in hand; through a draw or a holster the layer the move draws (the folded blade, then the lit one). Only
  the layers the forge drew in the move are stacked. A view drawn mirrored wears each side's twin where the forge drew
  one.
- **Seen**: the view is the turn between where the figure faces and where the eye stands, in eighths: five drawn, the
  other three their mirrors. It faces where it last moved, or the look's way while it swings or fires.
- **Its move**: a move the panel plays; over a lip the mantle or the vault by how far through; in the air the jump by
  how fast it rises, or the fall; the land; a draw or a holster; the blade's blow, or the rifle's reload or shot; then
  the walker's pose, in the weapon's own rest, walk and run where the forge drew them. On the move, a blow, a shot or a
  reload plays its walking twin. A rest and a walk loop at the pace the feet keep; the rest play by progress.
- **The blade** swings as No Shores' sword does: three quarters of a second, the frames fast before the blow and
  slower after, its ways chaining left, down, up and round again, from left once a second passes without a swing. The
  way picks the blow: down the overhead, up the thrust, left the side cut. A press swings once; held, it swings again.
- **The rifle** fires one shot a click: its shot's frames, its kick, and its reload. While clicks keep coming, the
  shot's first frames run round, as No Shores' chain gun's do. Aimed, the figure faces ahead holding its shot's aimed
  frame, and the camera stands over its right shoulder.
- **What a swing and a shot lay over the view** (arcs, shots, kicks, the crosshair): [[Weapon Feel]].
- **Drawn**: a card stands upright on the figure's feet, facing the eye. Its shader reads every layer's texel from its
  strip and keeps the one the forge's law shows: nearest first, a layer's order and cover where two meet on one part
  of the body, a worn layer under what hangs over it. Each texel sits at its own depth, so a block hides what is
  behind it. The forge draws the skin in the middle tone and marks its texels; a marked texel is swapped step for
  step to the tone chosen. Up to eight layers stack at once. Each dress, and each weapon made ready, fetches every
  move's strips ahead of need, six at a time, the weapon's own moves first, and first person's at the start; a strip's
  texture is made from its bytes as a move first needs it, and the card holds its last frame meanwhile.
- **Third person**: the camera stands 2 m behind the head and half a metre up, eases there, and comes in short of a
  block or the ground behind; the wheel sets it from 0.8 m to 10 m, a fifth of a metre a notch.
- **First person**: [[First-Person View]].

## Limits

- Placeholders until the owner says: how long a draw's or a holster's frame shows (a tenth of a second), and how many
  shots the rifle holds before it reloads (twelve).
- No foes and nothing to hit: a blow and a shot only play.
- Only the walk and the dress cross the room: the weapons and the look are the page's own, so others are drawn with
  their weapons stowed, facing where they move.
- Both weapons are always carried.
