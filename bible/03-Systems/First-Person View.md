---
type: system
status: live
code:
  - client/src/testground/firstPerson.ts
  - client/src/testground/fpMotion.ts
  - client/src/testground/aim.ts
  - client/src/testground/shotKick.ts
  - client/src/testground/testground.ts
  - client/src/forge/cardDraw.ts
  - client/src/forge/cardLight.ts
  - client/src/forge/stackShader.ts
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
  to the figure's tone. The same shader can swap the four colour channels ([[Sprite Forge]]): a card may carry a
  ramp for each, and a texel marked with that channel keeps its step on the new ramp (`stack.dyesOf`); no card
  carries one until the owner names a colourway.
- **What shows**:
  - Empty hands show only at a run: both arms swinging with the stride, the left the right's mirror, half a stride
    behind.
  - The blade rests low and right of the crosshair, 60 design pixels down and 40 right of its own place. A swing
    shows the strike in its way, from its own place, frame by frame with the swing.
  - The rifle shows its shot's frames as it fires, its reload's as the cell changes, and at a run, loaded, its carry,
    which dips out of sight and back as the hold changes. At rest it stands upright, its sights vertical on the
    screen.
  - In the air (a jump or a fall) or with a wall or block within 0.8 m along the look, the rifle tips its muzzle
    down through the forge's four lowering frames, a fifth of a second down and back, and leaves the sights. Lowered,
    it lies along the bottom of the screen, its underside a little past the edge, not up in the air. A shot
    brings it back up while it fires; a reload or a run carry shows over it.
  - A weapon drawn rises into sight as its draw plays, in the first layer the first person draws for it (the folded
    blade), and sinks out of sight as it is put away: a smooth step over the screen's height.
- **Aiming down the sights**, as the owner asked
  ([[First Person Aims Down the Sights, as Starfield Does, With Optics on an Integrated Rail]]): with the rifle out,
  the right button held raises it through the forge's raise for the sight fitted, four frames at the rifle's 12 a
  second, and the view zooms with it: 1.3 times with the iron sights, 1.5 with the red dot, 3 with the optic. At the
  sights it holds there, and a shot plays the aimed shot's three frames. Let go, it lowers through the raise
  backwards. A reload, a run, a lowering or a change of weapon leaves the sights at once, and while the button is
  held the rifle comes back up after them.
- **Through the sights**: inside the optic's lens only the view shows, never the rail or a hand, with the reticle
  across it; the red dot shows in its frame's window ([[Weapon Feel]]).
- **How it moves**: each picture bobs with each step, deeper at a run; sways behind the look as it turns and aside
  with the stride, never so far that an edge cut at the screen's side or foot comes into sight. At the sights the
  rifle keeps a quarter of its sway and bob. Each shot lifts the rifle 4 design pixels on a spring and punches it 3
  back along the line from the view's middle through its muzzle, and its flash lights the hands and the rifle for two
  frames ([[Weapon Feel]]). The running arms bob but do not sway.

## Limits

- The forge's first-person moves are read by name: `blade_idle`; a strike for each way, No Shores' six strike
  pictures in their order (down `blade_over`, down-left `blade_over_left`, left `blade_side`, right
  `blade_side_back`, down-right `blade_over_right`, up `blade_thrust`); `rifle_shot`, whose first frame is the rifle
  at rest; `rifle_reload`; `rifle_run`; `rifle_lower`, its 4 frames from just off the rest to tipped down; for each
  sight its raise `rifle_aim_in_<sight>`, its hold `rifle_aim_<sight>` and its shot `rifle_aim_shot_<sight>`; and
  `run` for the empty hands, its 8 frames the right arm through a stride.
  A move or a layer the index lacks shows nothing.
- The rifle's shot runs as many frames as the index gives `rifle_shot`: at rest, the shot, its flicker, then the
  settle. Clicks kept coming run the shot and its flicker round; the aimed shot's frames follow the hip's.
- A shot's lift never shows a picture's cut foot: it rises only within the room the forge draws below the screen,
  and with none it is held back.
