---
type: question
status: open
---
# What the Flamethrower Still Needs Settled

**What does it do to the tougher enemies, and is the Ordnance Pack worn with the Boost Pack?**

The owner settled what the two are ([[The Flamethrower Is an Ordnance Weapon, in Full Detail]], which lists every
detail, and [[Only the Ordnance Pack Refills Ordnance Weapons]]), and how often each can be called
([[Ordnance Takes Its Numbers From Helldivers 2]]). These wait until the ordnance is developed, when the
owner talks integration through ([[Each Ordnance Is Developed Before Any Is Integrated]]):

- **The tougher enemies**: whether a Bulwark, a soldier with a shield, a Flicker or the boss burns, and for how long.
  The page has only Husks and Skitterlings.
- **Lattice growth**: whether fire burns it away. The page's ground has none.
- **Squadmates**: whether it burns them as it burns the player.
- **The Ordnance Pack**: whether it is worn with the Boost Pack or in its place,
  whether a squadmate can take a refill from it, and what one refill gives the Gatling.
- **Guns that tilt**: whether every soldier's gun points up and down with their aim, as the Flamethrower's and the
  Lobber's now do on their pages. In the game every gun stays level ([[Weapon Perspective]]).

## What the game already has

| Part | Where |
| --- | --- |
| An ordnance weapon in its own slot, called down and taken | The Gatling: `crates/mission/src/tables.rs`, `crates/mission/src/support.rs`. The page's gun uses its hands, its clips and its reload's timing |
| The delivery link, and the supply crate | `client/src/mission/scene/transmat.ts`, `client/src/mission/scene/support.ts`: the page draws both with this code |
| A pack that is called down, taken and worn | The Boost Pack: `crates/mission/src/support.rs` |
| The soldier the others see | `tools/stargrim/derive_field.py` draws him with each gun, and `client/src/mission/crew/` shows him. The page's soldier comes from this same tool, with the Flamethrower as one gun more |
| Ammo that passes ordnance weapons by | `crates/mission/src/armory.rs`, `crates/mission/src/loot.rs` |

## What has to be built

- **Fuel that flies and sticks, in the rules.** Up to 68 pieces of it are in the air at once and up to 260 patches burn
  at once. The page and the room must agree to the bit ([[The Rules Agree to the Bit]]).
- **Burning.** Nothing in the game burns over time yet: a body alight, fire passing between bodies, ground that hurts to
  stand on, and the player alight.
- **Enemies that know fire**: the Husk that keeps coming, the Skitterling that runs wild, and whether any walk round it.
- **Fuel, tanks and refills**: the Gatling has one magazine and no spares, so the rules have nowhere to keep them.
- **The fire's look**: a jet whose pieces are merged into one body of heat before it is coloured, so no seams show,
  pixel fire that stands in the world, its light on everything near, the shimmer, the smoke, and the scorched ground
  ([[What the Artillery Strike Still Needs Settled]] needs the smoke and the scorch too).
- **The soldier with it**: the Flamethrower as a sixth gun in `tools/stargrim/derive_field.py`, from the page's drawings
  in `model/soldier/`: a steady burn in place of the Gatling's burst, and a tank change he can walk through, which the
  Gatling does not have. `tools/stargrim/derive_travel.py` still has to draw him jumping, sliding, and with it slung on
  his back: the page keeps the plain carry for those. The Ordnance Pack goes beside the Boost Pack in
  `client/src/mission/crew/rack.ts`. The side he is drawn from, the barrel's line and the tilt are in
  [[Weapon Perspective]].
- **The barrel's line on a squarer screen.** On a screen narrower than 16∶9 the game stands a gun at the hip on the
  bottom edge (`ironView` in `client/src/mission/arms/kick.ts`), so its barrel points below the reticle. A rifle's shot
  does not show it, but a jet of fire does: it leaves to the right of the barrel. The Flamethrower has to stand so that
  (96, 54) is the reticle.
- **Its two inventory pictures**, from `model/icon/`, in the armory's sheet with the other guns'.
- **Burnt enemies**: the blackening, the glowing cracks and the ash.
- **Its sounds**: sixteen, cut from CC0 Freesound recordings and the game's own. The roar and the fire on the ground are
  loops that follow what they belong to.
- **Its cost on a phone**, measured with `?perf` on a real one ([[Performance]]). The page has not been timed on one.
