---
type: question
status: open
---
# What the Artillery Strike Still Needs Settled

**Does the Artillery Strike take the Kinetic strike's place, and what may it not kill?**

The owner settled what brings it and that every detail goes into the game
([[The Artillery Strike Is the Fletcher's, and Goes Into the Game in Full Detail]], which lists each). These wait until
the ordnance is developed, when the owner talks integration through
([[Each Ordnance Is Developed Before Any Is Integrated]]):

- **The Kinetic strike**: whether the Artillery Strike takes its place or both stay. It has 8 metres, two charges and a
  20 second wait.
- **How many times it can be called** in a mission, and the wait between. The page has no limit and waits 6 seconds.
- **The Bulwark and a Flicker that has slipped away**: the Kinetic strike hurts neither. The page has only Husks and
  Skitterlings.
- **Squadmates**: whether it hurts them as it hurts the player.
- **Roads and yards**: the game digs no crater in one. The page's road craters.

## What the game already has

| Part | Where |
| --- | --- |
| Somewhere to call it | The hold's ground, where a strike already lands and digs (`crates/mission/tests/land.rs`), and the relay yard. See [[Operations]] |
| The beacon, the throw, the wrist's menu and the lock at 1.39 seconds | `crates/mission/src/support.rs`, `client/src/mission/scene/support.ts` |
| The Fletcher, its engines and its flyby | `client/src/mission/field/strike.ts`, `client/src/page/fletcherSound.ts`. The page's jet was made from this code |
| The Husks and Skitterlings, and how they die | `client/src/mission/hostiles/`. The page's were made from this code |
| The page's blast, soil and debris recordings | The game's own, by the sound sheet ([[Changing a Sound]]) |
| Craters the walk, shots and creatures know | `crates/mission/src/destruction.rs`: 24 at most |

## What has to be built

- **The harm and its area, in the rules**: 12 metres, falling off past 6, 3.4 seconds after the throw. The page and the
  room must agree to the bit ([[The Rules Agree to the Bit]]).
- **The crater**: today's goes 0.56 metres down over 4 metres and only ever down. It needs nearly three times the
  depth, the raised lip, and creatures, bodies and pieces that sit right on both.
- **The Fletcher on any line over any ground.** Today it flies one fixed pass over the relay yard, firing its guns. Its
  bomb, its shadow and the dust under it are new to the game.
- **The fire, dust and smoke.** The game draws smoke as cut-out puffs, and glows. The page's soft fire, its dust wall
  and its 17 second column need a pass that lays soft layers over the scene without hiding what is behind them. The
  only see-through drawing today is for leaf edges on a mission's ground, and it does hide it (`FOLIAGE` in
  `client/src/mission/render/renderer.ts`).
- **Burnt ground**: rays and cooling embers in the soil's own shading, in place of the flat scorch.
- **Creatures thrown by the blast.** The rules kill one where it stands.
- **Broken pieces.** The game's walls and panels break as whole bays with small chips that touch nothing. The page's
  pieces are cut from the thing itself, fall, hit and stay.
- **The ring**: two rings that follow the ground, the closing hoop, and the warning's arrow.
- **The sounds made on the page**: the low boom, distance delaying the blast, and dulled hearing up close, in the game's
  mixer.
- **Its cost on a phone**, measured with `?perf` on a real one ([[Performance]]). The page has not been timed on one.
