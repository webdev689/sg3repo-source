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
- **The pictures** come from the forge's first-person index (`/forge/fp/looks.json`), which holds one figure's
  moves, read as a body named `fp` whose strips lie in `/forge/fp/`. A move's cell lies with its root on the top left
  corner of a design screen 320 by 200, which is scaled to the canvas. Each picture stacks the bare arms, the outfit's
  sleeve and glove where the outfit is worn, and the weapon, by the same card shader as the figure's, its skin swapped
  to the figure's tone.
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

- The forge's first-person moves are read by name: `blade_idle`; a strike for each way, No Shores' six strike
  pictures in their order (down `blade_over`, down-left `blade_over_left`, left `blade_side`, right
  `blade_side_back`, down-right `blade_over_right`, up `blade_thrust`); `rifle_shot`, whose first frame is the rifle
  at rest; `rifle_reload`; `rifle_run`; and `run` for the empty hands. A move or a layer the index lacks shows
  nothing: the forge draws no empty-handed run.
