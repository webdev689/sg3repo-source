---
type: question
status: open
---
# What the Lobber Still Needs Settled

**What does a grenade do to the tougher enemies, and does it hurt squadmates?**

The owner settled what it is, both of its fuses included ([[The Lobber Is an Ordnance Weapon, in Full Detail]], which
lists every detail). These wait until the ordnance is developed, when the owner talks integration through
([[Each Ordnance Is Developed Before Any Is Integrated]]):

- **The tougher enemies**: what a grenade does to a Bulwark, a soldier with a shield, a Flicker or the boss. The page
  has only Husks and Skitterlings.
- **Squadmates**: whether it hurts them as it hurts the player.

How often it and the Ordnance Pack can be called is in [[Ordnance Takes Its Numbers From Helldivers 2]].

## What the game already has

| Part | Where |
| --- | --- |
| A grenade that flies, bounces and goes off, in the rules | The frag: `crates/mission/src/frag.rs`. The Lobber's keeps its 5 ms step, its fall and its fuse |
| A blast that walls stop, and that breaks what stands near | `crates/mission/src/frag.rs`, `crates/mission/src/destruction.rs`, and the craters the Artillery Strike uses ([[What the Artillery Strike Still Needs Settled]]) |
| An ordnance weapon in its own slot, called down and taken | The Gatling: `crates/mission/src/tables.rs`, `crates/mission/src/support.rs`. The page's gun uses its hands, its clips and its reload's timing |
| The delivery link | `client/src/mission/scene/transmat.ts`: the page draws it with this code |
| The soldier the others see | `tools/stargrim/derive_field.py` draws him with each gun, and `client/src/mission/crew/` shows him |

## What has to be built

- **A grenade from a gun.** The frag leaves the hand, one at a time. The Lobber can have two or three in the air, each
  with its own fuse, arming time and spin, and the page and the room must agree to the bit
  ([[The Rules Agree to the Bit]]).
- **Contact.** The frag never goes off on what it touches. The Lobber's needs the first thing in its way, a wall, the
  ground or a body, found within each step.
- **Drums and refills**: the Gatling has one magazine and no spares, so the rules have nowhere to keep them. The
  Flamethrower's tanks need the same.
- **The fuse key**, on the keyboard, the gamepad and the touch display.
- **The live drum**: which of the six rounds are left, how far the drum has turned, and the count on its hub.
- **The two screens**: the distance on top of the gun and the ladder sight with its bead. The bead runs the rules' own
  flight ahead, so it is always where the grenade will land.
- **The soldier with it**: one gun more in `tools/stargrim/derive_field.py`, from the page's drawings in
  `model/soldier/`: one kick in place of the Gatling's burst, and a drum change he can walk through.
  `tools/stargrim/derive_travel.py` still has to draw him jumping, sliding, and with it slung on his back. The side he
  is drawn from, the barrel's line and the tilt are in [[Weapon Perspective]].
- **The barrel's line on a squarer screen**, as the Flamethrower needs.
- **Its two inventory pictures**, from `model/icon/`, in the armory's sheet with the other guns'.
- **The spent cases**, as solid brass that rings and lies where it falls.
- **Its sounds**: seventeen, cut from CC0 Freesound recordings and the game's own frag.
- **Its cost on a phone**, measured with `?perf` on a real one ([[Performance]]). The page has not been timed on one.
