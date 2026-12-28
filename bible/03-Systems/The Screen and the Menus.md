---
type: system
status: live
code:
  - client/src/mission/scene/paint.ts
  - client/src/mission/scene/frame.ts
  - client/src/mission/scene/wayHud.ts
  - client/src/mission/scene/screen.ts
  - client/src/mission/captions.ts
  - client/src/page/menu.ts
---
# The Screen and the Menus

What the player sees on the screen: the picture and the HUD over it, the prompts and the compass, the menus, and how
all of it fits a screen of any shape.

## How it works

- **The scenes, effects and HUD** (`mission/scene/`), `paint.js` and its companions line for line: the cameras, the
  world through `G` ([[GPU Drawing]]), and the 2D layer over it. `frame.ts` holds what the reference's globals held;
  `paint(frame)` returns what the page shows. Held call for call on 6,194 run states, and pixel for pixel on the same
  kind of canvas.
- **Pack and vessel storage** keep the lock and count clear of the picture. In the smallest cells, counts of a
  thousand or more show whole thousands. Inspection and the accessible label give the exact number. Rotation
  changes both the space taken and the picture under the pointer.
- **Field prompts** (`scene/prompt.ts`) share one plate, the command strip's bevel with a raised key. A line is written
  as the wrist writes it, `E   Resupply · Health + grenades`; `hud.ts#hint` places it between the loadout and the right
  thumb's controls. The rescue, the deck's first tips and the city directory draw theirs with the same plate
  ([[Help Prompts and Waypoints Match the Interface]]).
- **The compass's waypoints** (`scene/compassPin.ts`) differ by shape as well as color: solid for the nearest station,
  hollow for the other, framed when tracked, an exclamation mark for a threat, a target for a place with no number.
  On open ground, the compass points toward the next turn on the wrist map and shows the remaining walking
  distance. Threats and downed squadmates keep their direct bearings and ranges.
- **The menus** (`page/menu*.ts`): the reference's markup and style kept whole, on a stage over the game's canvas.
  On a screen wider than tall the stage fills it, each length ChatGPT measured by its 16∶9 stage's width measured by
  the 16∶9 picture that fits the screen, and what sits by an edge stays inside the safe area; on one taller than wide
  the stage is ChatGPT's 16∶9 box. The game opens each menu with what it shows; the page sends back each choice and
  the settings, which stay in the browser. The account screen registers, or signs a returning player in, through
  [[Accounts]] ([[The Account Screen Speaks of Real Accounts]], [[A Returning Player Signs In on Any Device]]): its
  button says so while they answer and takes no second press, and a refusal gives it back with the callsign kept.
- **The layout** (`scene/screen.ts`, [[The Mission Fills Every Screen]]): on a screen wider than tall the mission takes
  its shape and holds the reference's whole 768×432 logical pixels: 432 high on a screen wider than 16∶9, 768 wide on a
  narrower one, so at 16∶9 each frame is ChatGPT's. The world, the Keel and Raum's sky see more at the sides of a wider
  screen than 16∶9 and more above and below a narrower one, such as a tablet's 4∶3 (`zoom`); the films' bars, fades,
  vignette and eyelids cover the screen, and the title's poster and film cover it as the opening's film does, a soft,
  dim copy of them filling what they leave (`draw.ts` `titleBox`, `surround`). Each piece of the HUD, the hands and the
  touch controls keeps its size and moves by an offset (`edge`) to the edge or corner of the safe area it sits by in the
  reference; the hands and the reticle by the screen's middle and foot. A finger is placed by the same offsets, and the
  left thumb steers on the reference's share of the width. The menus' style gives the safe area to the game as the
  canvas's scroll margins. A screen taller than wide shows the 16∶9 picture across its width, with bars.

## Limits

- The captions and the deck's HUD were tried in a local browser on a software GPU. The field prompts, the compass's
  waypoints and the commander screen were drawn in one outside the game.
- Past their tests and a local browser, no one has said how these go: a controller at the opening, on Play and out of
  the pause menu; the commander screen with a real pad or finger; two pads at once; a phone turned end for end; the
  prompts and the healing slot in a fight; and the pointer handed back as a screen shuts, after an Escape above all.
- ChatGPT's unused pieces stay on purpose until the owner says otherwise: Starfarer's relay form with its weapon
  inspection, the pause menu's readings of a gun, the beacon and the vessel that only the tests ask for, and the files
  of the art that nothing shows ([[The Art]]).
