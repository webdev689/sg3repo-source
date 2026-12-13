---
type: system
status: live
code:
  - client/src/testground/firstPerson.ts
  - client/src/testground/fpMotion.ts
  - client/src/testground/testground.ts
  - client/src/forge/cardDraw.ts
---
# First-Person View

In first person the view is the figure's eye, and the hands and what they hold are the forge's first-person pictures
laid over it, moving as No Shores' do
([[The Testground Brings the Forge Over for One Human in Outfits, in Grim Sci-Fi]]). This is the page's half; the
forge draws the pictures ([[First Person]]).

## How it works

- **Where it is seen from**: the eye over the feet the walker gives, crouched or standing, looking along the look, 65
  degrees tall. V or the back side button switches to it from third person ([[Testground]]).
- **The pictures** come from the forge's first-person index (`/forge/fp/looks.json`), one picture a move, each placed
  on a design screen 320 by 200 that is scaled to the canvas. Each stacks the bare arm, the outfit's sleeve and glove
  where the outfit is worn, and the weapon, by the same card shader as the figure's, its skin swapped to the figure's
  tone.
- **What shows**:
  - Empty hands show only at a run: both arms swinging with the stride, the left the right's mirror, half a stride
    behind.
  - The blade rests low and right of the crosshair, 60 design pixels down and 40 right of its own place. A swing
    shows the strike in its way, from its own place, frame by frame with the swing.
  - The rifle shows its shot's frames as it fires, its reload's as the cell changes, and at a run, loaded, its carry,
    which dips out of sight and back as the hold changes.
  - A weapon drawn rises into sight as its draw plays, in the first layer the first person draws for it (the folded
    blade), and sinks out of sight as it is put away: a smooth step over the screen's height.
- **How it moves**: each picture bobs with each step, deeper at a run; sways behind the look as it turns and aside
  with the stride, never so far that an edge cut at the screen's side or foot comes into sight; and the rifle kicks
  with each shot, on a spring. The running arms bob but do not sway.

## Limits

- The forge's first-person moves are read by the names the page asks for: `run`, `blade_idle`, a strike for each way
  (`blade_down`, `blade_up`, `blade_left`, `blade_right`, `blade_down_left`, `blade_down_right`), `rifle_shot`,
  `rifle_reload` and `rifle_run`. A move the index lacks shows nothing.
