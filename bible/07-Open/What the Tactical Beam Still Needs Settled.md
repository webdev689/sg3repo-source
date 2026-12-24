---
type: question
status: open
---
# What the Tactical Beam Still Needs Settled

**What does the Tactical Beam do to the tougher enemies, and to squadmates?**

The owner settled where it comes from, what it does and how often it can be called
([[The Tactical Beam Comes From Your Own Vessel and Follows Enemies]], which lists every detail). These wait until the
ordnance is developed, when the owner talks integration through
([[Each Ordnance Is Developed Before Any Is Integrated]]):

- **The tougher enemies**: what it does to a Bulwark, a soldier behind a shield, a Flicker that slips away, or a boss,
  which would keep the beam on itself for all eight seconds.
- **Squadmates**: whether it goes round them and burns them as it does the player who called it.

## What the game already has

| Part | Where |
| --- | --- |
| The vessel's hull, its paints, its name and its modules, and vessels hung in the sky | `client/src/mission/keel/`, `client/src/platform/liveries.ts`, `client/src/mission/keel/neighbours.ts`. The page's vessel was drawn from these |
| Beams drawn as nested ribbons with threads round them, steady when flicker is turned down | `client/src/mission/scene/flicker.ts` |
| The beacon, the throw, the wrist's menu and the lock at 1.39 seconds | `crates/mission/src/support.rs`, `client/src/mission/scene/support.ts` |
| The Husks and Skitterlings, and how they die | `client/src/mission/hostiles/` |

## What has to be built

- **The vessel over a mission.** Today it is drawn at the dock and in space, not over the ground. The one who called the
  beam must be the one whose vessel is seen, by everyone in the squad.
- **The hunt, in the rules.** Which enemy it picks, how it moves and whom it goes round must agree to the bit on every
  screen and in the room ([[The Rules Agree to the Bit]]).
- **Harm that builds up.** The rules strike once per call today. The beam harms a little sixty times a second, to
  enemies, to players and to what stands in its way, and its heat on a wall has to be kept until the wall gives.
- **Its furrow.** The rules keep 24 craters at most, and one beam digs dozens of shallow ones. It needs to be kept as
  one line, as the Strafing Run's scars do ([[What the Strafing Run Still Needs Settled]]).
- **Molten ground that cools to glass**, over any ground: the page keeps it in the same map as its scorch marks.
- **Light from a line.** The beam lights the ground and the creatures along its whole length. The game's lamps are
  points.
- **Fire**: what the Flamethrower needs, for the small fires and the burning bodies
  ([[What the Flamethrower Still Needs Settled]]).
- **Its cost on a phone**, measured with `?perf` on a real one ([[Performance]]). The page has not been timed on one.
