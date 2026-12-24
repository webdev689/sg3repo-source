---
type: question
status: open
---
# What the Strafing Run Still Needs Settled

**How often can the Strafing Run be called, and what does it do to the tougher enemies?**

The owner settled what it is and its name ([[The Strafing Run Is the Second Airstrike, a Rapid Gun Run]], which lists
every detail). These wait until the ordnance is developed, when the owner talks integration through
([[Each Ordnance Is Developed Before Any Is Integrated]]):

- **How many times it can be called** in a mission, and the wait between. The page has no limit and waits 6 seconds.
- **The tougher enemies**: what a round does to a Bulwark, a soldier with a shield, or a Flicker that has slipped away.
  The page has only Husks and Skitterlings.
- **Squadmates**: whether it hurts them as it hurts the player.

## What the game already has

| Part | Where |
| --- | --- |
| The Fletcher firing its two guns, its tracers, its hot marks and its cases | `client/src/mission/field/strike.ts`, `crates/mission/src/faction/strafe.rs`: one fixed pass over the relay yard in the intro. The page's jet and guns were made from this code |
| The gun run's sound | `client/src/page/fletcherSound.ts`: the page builds its burst from the same three recordings |
| The beacon, the throw, the wrist's menu and the lock at 1.39 seconds | `crates/mission/src/support.rs`, `client/src/mission/scene/support.ts` |
| The Husks and Skitterlings, and how they die | `client/src/mission/hostiles/` |

## What has to be built

- **The gun run anywhere.** Today's pass is fixed: its line, its 60 impacts and its targets are written out ahead of
  time. The Strafing Run needs the Fletcher on any line over any ground, higher over a hill or a tower.
- **Rounds that fly, in the rules.** Up to 18 are in the air at once, and each stops at the first thing it meets. The
  page and the room must agree to the bit ([[The Rules Agree to the Bit]]).
- **Its scars.** The rules keep 24 craters at most, and one run digs over a hundred small holes. They need to be kept as
  one torn line, or fewer and wider.
- **Marks on the ground** that glow, cool and stay, over any ground: the page keeps them in one map of the whole place.
- **The lane**, laid over the ground's own shape, which fills and empties.
- **What the Artillery Strike needs too**: soft dust and smoke, broken pieces and creatures knocked back
  ([[What the Artillery Strike Still Needs Settled]]).
- **Its cost on a phone**, measured with `?perf` on a real one ([[Performance]]). The page has not been timed on one.
