---
type: system
status: live
code:
  - crates/mission/src/finale.rs
  - crates/mission/src/finale_tests.rs
  - client/src/mission/scene/yard.ts
  - client/src/mission/scene/axisClock.ts
  - client/src/mission/scene/axisStage.ts
  - client/src/mission/scene/axisShots.ts
  - client/src/mission/scene/axisFilm.ts
  - client/src/mission/scene/axisWave.ts
  - client/src/mission/scene/axisSound.ts
  - client/src/mission/field/axis.ts
  - client/src/mission/vehicles/roadLand.ts
  - client/src/mission/vehicles/roadTiles.ts
  - client/src/mission/vehicles/turnedLand.ts
---
# The Intro's Finale

The end of the first drop, from the relay fight's last shot to the flight home
([[The Intro Ends With a Panther Chase and the Coming of the Axis]]). It runs on [[Vehicles]], and only its script,
its road and its film belong to the intro.

## How it works

| Step | What happens | Ends when |
| --- | --- | --- |
| Repair | The Repair Tool comes through the cut ring. The player mends the Panther, three recruits come down, and Dorset's rifles try the fence. With the engine running and the fence clear, the recruits board | The player takes the gun |
| Chase | The Panther runs for the second ring at 18.5 m/s. Dorset's Panthers come one, two, then three | The last is a wreck |
| Tank | The engine's patch blows and the ride drops to 9.2 m/s. A Meerkat lands behind it, and calls two Panthers in at 66% | The Meerkat is a wreck |
| Axis | The film, 52 s | It ends, or is skipped |

- **Each step is a checkpoint** and starts whole on its own: a death on the road starts that step again. A file saved at
  the old ending, `extract`, starts at Repair.
- **The road is its own ground**, 80 m over the yard's and 1.3 km from it, so nothing of the yard is in sight. It is
  built in tiles of 40 m as it comes into range, one a frame of those behind the camera, and each tile's memory is used
  again. The ring takes the player off it: the ride and the road leave the run as Transit ends.
- **The film has one clock** (`axisClock.ts`), which its picture, its sound and the music all keep to. It plays wherever
  the ride came to its end: `axisStage.ts` lays the ring about 55 m ahead of it on the same road.
- **The Axis's wave** crosses the land at 70 m/s from 290 m out. `axisStage.ts` says when it passes a place, and the
  land, the growth, the crew and the sound all ask it. The land behind it is `turnedLand.ts`. Only the strips of
  ground the front is crossing are laid afresh on each frame (`roadTiles.ts`), as a phone cannot lay all of it.
- **The road burns.** `roadTiles.ts` gives the wrecked haulers and far plumes along it, the same ones each time, and
  the chase and the film both draw them until the wave puts them out.
- **What the page asks of the ring** is the stage's `transmat`: `cut` in the yard, where it brings things and takes
  nobody.
- **The rules speak every line** from the cut ring on, so a caption and its beat cannot part.

## Limits

- The game says nothing of what the Axis is, or of what becomes of the three it takes. The author's notes in the
  [[Game Design]] stay out of the player's sight, this film included.
- The crew are drawn from the soldier's own clips, which have none for the wave: its front covers the change.
