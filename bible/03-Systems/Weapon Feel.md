---
type: system
status: live
code:
  - client/src/platform/testgroundFeel.ts
  - client/src/platform/testgroundAim.ts
  - client/src/page/testground/panel.ts
  - client/src/page/testground/feelKept.ts
  - client/src/testground/effects.ts
  - client/src/testground/effectsDraw.ts
  - client/src/testground/markKit.ts
  - client/src/testground/swingFeel.ts
  - client/src/testground/swingArc.ts
  - client/src/testground/swingArcs.ts
  - client/src/testground/shots.ts
  - client/src/testground/shotKick.ts
  - client/src/testground/muzzles.ts
  - client/src/testground/crosshair.ts
  - client/src/testground/counter.ts
  - client/src/testground/overlayDraw.ts
  - client/src/testground/aim.ts
  - client/src/forge/cardLight.ts
---
# Weapon Feel

What the testground lays over a swing and a shot so a held weapon feels right: No Shores' attack feel and its gun's
shot, with the owner's shooting feel over them
([[Shooting Kicks, Slick and Crunchy, and Stargrim Leans on Ranged Combat]]). Only the drawing moves: where the
figure stands, looks and aims stays the room's, as [[Combat]] steps it. It is seen in the [[Testground]], and through
the eyes as [[First-Person View]] says.

## How it works

### The panel

- **Attack feel**, a heading of the testground's panel, holds every effect below in two groups, Swings and Shots:
  each a switch over its sliders, all at 1 as made. Brightness runs from 0 to 2, a length from 0.25 to 2.5, a
  strength from 0 to 2.5. The browser keeps the feel; a line shows its numbers to copy, and a button sets it back as
  made.
- **Third-person aim** sets where the camera stands while aiming over the shoulder: right of the head, back, up, and
  the zoom. A box holds the aiming view while they are set by eye; a line shows them to copy, and a button sets them
  back as made.
- **Reduced motion**: when the player's system asks for reduced motion, the view stays still. No lean, kick or shake
  moves it, and a lunge does not carry the eye. Everything else still shows.

### A swing

- **The lean**: the view leans into the player's own swing as its blow lands, 0.35° along the stroke, 0.4° down for
  an overhead, 0.01 m in (0.03 m for a thrust), on a spring at 4.5 Hz damped 0.42. It moves the view but never turns
  where it looks.
- **The lunge**: the figure drives into its blow, 0.32 m for a thrust, 0.2 m for an overhead, 0.14 m for a side cut.
  It starts halfway to the blow, holds 0.05 s, settles over 0.7 of what follows, and dips 0.15 of its drive. In first
  person the eye goes half as far.
- **The arc**, in third person only: the streak of light the blade leaves along the blow, the way the figure is drawn
  swinging it, in the ember ramp. It has the band from hilt to tip, a strip across the tip's path, a thrust's streak
  and stab, and the head's glint, and trails 0.16 s.
- **The smear**: for the two frames as the strike is first drawn (1/30 s), the figure's shape above 0.95 m is drawn
  again 4 figure pixels behind its swing, flat in the arc's ember. It shows only when the blade crosses the view at
  least 0.35 of the way.

### A shot

- **Where it goes**: it leaves the muzzle where the frame drawn holds it (in first person 0.55 m out along the view's
  ray through it). It lands on what was under the crosshair as it left: the first block or the ground the view's
  middle meets, or 120 m out.
- **No Shores' gun**, in the photon rifle's own ramp: a tracer at 350 m/s with a 6 m streak, fading in four pieces
  over 0.32 s; the muzzle's flash (a 0.6 m star at most a quarter of the view, three tongues along the barrel, six
  sparks at 9 m/s, the ground lit under it); and where it stops a 0.3 m star, dust off the ground or chips off a
  block, and a hole kept 8 s, 24 at most.
- **The owner's energy shot** over it: a hard glow 0.45 m across at the muzzle, at most a fifth of the view, for two
  frames; a bolt racing out at 1500 m/s, 25 m long, with a white-hot core, held two frames as it arrives; and where
  it stops, 10 sparks at 6 m/s for 0.3 s and a scorch fading in four steps over 3 s, 24 at most. The shot strikes as
  the bolt arrives.
- **The view's kick**: 1.5° up at its peak, leaning 8° right, each shot straying up to 5° either way, on a critically
  damped spring that peaks at 40 ms and settles by 200 ms. Shots stack. **The shake**: 0.3°, gone in 80 ms. At the
  sights both are 0.6 as much, in third person a third.
- **The rifle's kick**, in first person: its picture rises 4 design pixels on No Shores' spring and punches 3 back
  along the line from the view's middle through its muzzle (straight down at the sights), home within 70 ms.
- **The bloom**: the crosshair spreads 3 CSS pixels a shot, 9 at most, and falls back to about a third in 0.12 s.
- **The flash's light**, for two frames, on what the eye holds (in third person, the figure): each texel climbs its
  ramp 2 steps, then 1; a quarter of them show the shot's ramp in the first; the rifle's own photon texels climb 8
  more.
- Under a sight's zoom the flash, the glint and the lines keep the size they have unzoomed.

### The crosshair

- The rifle's is a circle, No Shores' gun's. It shows while the rifle can shoot what the crosshair is on: out in first
  person, aimed in third. As a reload fills, a white ring fills round it and the circle dims. With the blade drawn, a
  small dot shows in either view. Each shape sits on a dark edge a pixel deep, so it reads on any ground.
- At the sights in first person none shows. The red dot is drawn in its frame's window, 2.5 design pixels across in
  the ember ramp's step 11, with a softer ring a pixel wide at step 8, and nothing over the window. The optic's
  reticle crosses its lens.

### The rifle's counter

In first person the glass at the back of the rifle's receiver shows the shots left in its cell, live: two seven-bar
digits in the photon ramp's step 11, a leading zero kept. The forge leaves the glass dark and marks its four corners
in each frame, as seen (`counter` in its first-person index); the page lays the digits on it, so they lean and narrow
with the glass and ride every kick and sway of the picture. A frame that hides the glass, or an index that marks
none, shows no digits. The count drops with each shot and fills again as a reload is done.

### Aiming

Aiming is held on the right button. In third person the camera eases, at 12 a second, to 0.8 m right of the head,
3 m back and 0.25 m up, zoomed 1.3 times, and the figure faces ahead holding its shot's aimed frame. In first person
it is down the sights ([[First-Person View]]).

### Drawing

The arcs and the shots are drawn after the figure and before the first person's hands, so a gun's fire comes out
from behind the gun. The crosshair, the counter's digits and the sights' marks go over everything. Every colour is
one of the palette's.

## Limits

- Waiting for combat: hit-stop, the kick and shake as a blow lands or is taken, an arc's flare as it meets, a
  riposte's gold, the hands' jolt on a landed or blocked blow, the melee brackets, red on a foe, hit marks and hit
  flashes.
- Waiting for sound: a shot's crack and its hit, the biggest missing part of the crunch, are their own piece of work.
- The light the brightest effects cast round them waits for the scene to have a light layer.
- The rifle's rise shows only within the room the forge draws below the screen's foot (No Shores' gun lies 5 pixels
  sunk below it); where it draws none, the rise is held back so the picture's cut edge never shows.
- The owner's shooting feel's numbers are calls made to read strongly, to be tuned in the panel.
- What the counter counts is the owner's question; until they answer, it counts the shots left. How many shots a
  cell holds is a placeholder (twelve).
