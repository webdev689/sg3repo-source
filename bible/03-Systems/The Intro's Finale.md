---
type: system
status: live
code:
  - crates/mission/src/finale.rs
  - crates/mission/src/finale_tests.rs
  - crates/mission/src/pursuit/crossings.rs
  - crates/mission/src/pursuit/kovac.rs
  - client/src/mission/scene/yard.ts
  - client/src/mission/scene/rideHud.ts
  - client/src/mission/scene/departClock.ts
  - client/src/mission/scene/departFilm.ts
  - client/src/mission/scene/axisClock.ts
  - client/src/mission/scene/axisShock.ts
  - client/src/mission/scene/axisStage.ts
  - client/src/mission/scene/axisShots.ts
  - client/src/mission/scene/axisFilm.ts
  - client/src/mission/scene/axisWave.ts
  - client/src/mission/scene/axisChange.ts
  - client/src/mission/scene/vesselClock.ts
  - client/src/mission/scene/vesselFilm.ts
  - client/src/mission/scene/marks.ts
  - client/src/mission/scene/filmSound.ts
  - client/src/mission/crew/meet.ts
  - tools/stargrim/derive_finale.py
  - client/src/mission/field/axis.ts
  - client/src/mission/vehicles/roadLand.ts
  - client/src/mission/vehicles/roadTiles.ts
  - client/src/mission/vehicles/turnedLand.ts
  - client/src/mission/vehicles/roadBreaks.ts
  - client/src/mission/vehicles/roadTracks.ts
  - client/src/mission/vehicles/wash.ts
  - client/src/game/pursuitTrack.ts
---
# The Intro's Finale

The end of the first drop, from the relay fight's last shot to the pledge aboard the vessel
([[The Intro Ends With a Panther Chase and the Coming of the Axis]],
[[The Finale Is Filmed From the Yard to the Pledge, With Its Own Music]]). It runs on [[Vehicles]], and only its
script, its road and its films belong to the intro.

## How it works

| Step | What happens | Ends when |
| --- | --- | --- |
| Repair | The Repair Tool comes through the cut ring. The player takes it out and mends the Panther, three recruits come down, and Dorset's rifles try the fence. With the engine running and the fence clear, the recruits board | The player takes the gun |
| Depart | The film of the drive out, 13 s: up into the turret, out through the yard's fence, and on to the road | It ends, or is skipped |
| Chase | Kovac takes the Panther off the broken road, over two crests and through three fords, at up to 22.8 m/s. Dorset's Panthers come in eight packs of one or two | All eight packs are wrecks and the ride is 2.3 km along |
| Tank | The engine's patch slips and the ride slows. A Meerkat comes down on the ridge to the right, and two Panthers join it at 66% | The Meerkat is a wreck |
| Axis | The film, 56 s. The ring takes the player at 34 s | It ends, or is skipped |
| Boarding | The vessel over Raum, 42 s: the commander names the dead, the recruit reports, and the commander comes into the light | It ends, or is skipped |
| Create, History, Commission | The commander's look, their background, and the vessel's name and paint | Each form is confirmed |
| Foundries | The two of them talk the four Foundries over, 30 s | It ends, or is skipped |
| Pledge | The player picks one | It is signed |
| Meeting | The order to go on, 8.5 s | The player takes the deck |

- **Repair, Chase, Tank, Axis, Boarding, Create, History and Foundries are checkpoints**, and each starts whole on its
  own: a death on the road starts that step again. A file saved at the old ending, `extract`, starts at Repair, and one
  saved at the registry, once the first form aboard, starts at Boarding.
- **The drive out** (`departClock.ts`) has the Panther go through one bay of the north fence at 6.6 s. The rules put it
  on the road at 7.6 s, where the chase's first seconds are already laid, so the film's last picture is the gunner's
  own. Before the first pursuers arrive, the gunner's field plate shows how to fire, steady the gun and
  change the camera with V, D-pad right or View.
- **The road is its own ground**, 80 m over the yard's and 1.3 km from it, so nothing of the yard is in sight. It is
  built in tiles of 40 m as it comes into range, one a frame of those behind the camera, and each tile's memory is used
  again. The ride and the road leave the run as the film of the Axis ends.
- **The film has one clock** (`axisClock.ts`), which its picture, its sound and the music all keep to. It plays wherever
  the ride came to its end: `axisStage.ts` lays the ring about 55 m ahead of it on the same road.
- **The Axis's wave** crosses the land at 70 m/s from 290 m out. `axisStage.ts` says when it passes a place, and the
  land, the growth, the crew and the sound all ask it. The land behind it is `turnedLand.ts`. Only the strips of
  ground the front is crossing are laid afresh on each frame (`roadTiles.ts`), as a phone cannot lay all of it.
- **The chase goes by the road, not by a clock** (`finale.rs`). `CONTACTS` says how far along each pack joins and from
  which side, and `ROAD_CALLS` says where each of the crew speaks. A pack waits while more than one car is still
  chasing, up to 48 s. Cars from the side come up a feeder road of the ground's own (`road.rs`).
- **Kovac drives by what is ahead** (`kovac.rs`): he picks his line before a corner, brakes with the weight on the
  outside tyres, and swings away from a car that warns or rams. Those who chase drive on their own wheels. A hit on a
  front wheel spoils its steering.
- **Seven places on the road can be shot** (`crossings.rs`): fuel tanks with an orange X, which burn at once, and
  cracked bridge supports, whose span has to fall before it stops a car. Until it is down, its panels stop rounds.
- **The Axis is heard before it is seen.** The rules send `omen`, from 0 to 1, as the Meerkat is worn down. The air of
  the road and a low resonance in the hull both follow it into the film. There the wind goes at the flash, the strike
  comes after it, and the wave last (`AXIS`, `STRIKE` and `HEARD` in `introStage.ts`). When the player skips the film,
  its sounds stop.
- **Dust, tyre marks and sparks are the missions' own** (`roadTracks.ts`, `ruts.ts`). The intro's renderer makes the
  layer of cards that draws them the first time the chase asks for it (`g.cards()` in `renderer.ts`), without the ground
  that a strike burns. The film has no marks: its Panther raises the plain dust of `vehicle.ts`.
- **The road burns.** `roadTiles.ts` gives the wrecked haulers and far plumes along it, the same ones each time, and
  the chase and the film both draw them until the wave puts them out.
- **What becomes of the three** is `axisChange.ts`: the wave holds each where they stood, the change climbs them in
  three surges, and what is left turns and walks to the Axis.
- **The films aboard** share one clock (`vesselClock.ts`) and one file of shots and moves (`vesselFilm.ts`). Each form
  opens on the picture that the film before it ended on. A file without `intro` sees Boarding and Meeting only.
- **Every film's sounds** are in one table on its own clock (`filmSound.ts`), which `game/heldTrack.ts` follows.
- **The music** comes from the seven finished recordings in `score-r5/finale`. The original arrangements remain
  playable through `tools/stargrim/derive_finale.py`. The Axis strike reaches the listener at the speed of sound.
  Its second impact lands when the wave hits the ring. Both follow the film clock even when the music is off.
  On the sound sheet, `starts` selects a beat, a bar or the film's first frame. A late cue joins the picture in
  progress. `AudioBank` readies the pieces that come next, and lets go of the ones behind. The Axis's has no tune and
  no beat, and the dead's is men humming and one cello ([[The Axis Is Cold, and the Dead Are Mourned by Voices]]).
  The Panther's drive and chase share the same horn and cello phrase across the cut at 13 seconds. A shot waits for
  the incoming music to finish rising before it lifts the drums. The music of the Foundries starts with the picture.
  The brass, horn, piano and voices enter with the four marks above the table. It plays on through the pledge.
  The deck keeps the Foundries ready during creation and the pledge keeps the deck theme for the next orders.
- **What the page asks of the ring** is the stage's `transmat`: `cut` in the yard, where it brings things and takes
  nobody.
- **The rules speak every line** from the cut ring on, so a caption and its beat cannot part.

## Limits

- The game says nothing of what the Axis is, or of what becomes of the three it takes. The author's notes in the
  [[Game Design]] stay out of the player's sight, this film included.
- The crew are drawn from the soldier's own clips, which have none for the change: each is part soldier and part Husk,
  divided along the edge as it climbs.
- The hull reads Iron Vow, the name the registry offers, until the player names the vessel.
- The scripted pilot plays it to the flight home, and the game's own code drew its every beat on a software GPU. Nobody
  is known to have played the longer chase, so how hard it is for a person is not known.
- The owner has heard its music on a listening page, and had the Axis's and the dead's made again. No one has said how
  it and the films' sounds are in play. The commander's shadow on a tall screen, as the two talk the Foundries over,
  was seen in a browser alone.
