---
type: system
status: live
code:
  - client/src/music
  - client/src/music/theme.ts#themeOf
  - client/src/music/compose.ts#phraseOf
  - client/src/music/arrange.ts#part
  - client/src/music/render.ts#Renderer
  - client/src/music/stings.ts#STINGS
  - client/src/platform/planetMusic.ts
  - client/src/page/soundThread.ts#soundThread
  - client/src/page/planetScore.ts#PlanetScore
  - client/src/game/missionMood.ts#MissionMood
  - client/src/game/threatMusic.ts#ThreatMusic
  - client/src/game/airTrack.ts#AirTrack
  - client/src/game/jobTrack.ts#JobTrack
  - client/src/mission/operations/front.ts
---
# The Planets' Music and Air

What a mission sounds like, apart from its fighting: music each planet has to itself and that never comes round again,
the planet's own weather and wildlife, and a sound for every moment of the mission's work. The owner asked for it in
[[Each Planet Has Its Own Music and Air, and a Mission's Moments Are Heard]].

## The music

It is composed and played by code as the mission goes, on a thread of its own, from the same instruments the first album
is made with (`tools/stargrim/scoreKit.cjs.in`).

- **A planet's theme** (`theme.ts`) is the same on every visit. Its ground gives it a scale, a pace, the chords it moves
  by and who may play it: frost has the piano, bells and a choir, and cinder low horns, a gong and war drums. Its name
  picks, from there, a key, a tune, a rhythm and a band that no other planet has. Every tune is a way of saying the
  album's own notes, up a fifth and down by step.
- **It goes on without repeating** (`compose.ts`). It is written eight bars at a time, and each eight takes other
  chords, another player for the tune or none at all, and other notes under it. A visit has its own seed, so a second
  mission on a planet has its theme and not its piece.
- **It is arranged as the soundtrack is** (`arrange.ts`), which the owner asked for in
  [[The Planets' Music Is as Full as the Soundtrack]]: a figure turns through every chord, a second voice sings under
  every tune, and each phrase grows to its sixth bar and lets go. It is heard in the soundtrack's hall and has its
  finish (`render.ts`). The composer places the chord's four notes together and chooses octaves for both halves
  of the tune and its answer. The answer stays below the tune even when the lead changes hands.
- **It is made in layers** which fit one another: the bed, the tune, the pulse, the fight, and what the way out adds.
  The game moves the layers and never the music (`planetScore.ts`), so nothing starts over when a fight does. A layer
  comes in on the half beat, rises within a bar and dies away over a second or two.

| Mood | When | Heard |
|---|---|---|
| Quiet | Nobody is about | The bed and the tune |
| Near | Within 40 m of a place the enemy holds, or 32 m of a job that is not done. While a place to hold is set up, and between assaults where its field is contested | The pulse comes in under them |
| Fight | Something is after the player, and for 5 seconds more. While a place is held. Where the field is contested, only in an assault, within 32 m of a fight for a site, or within 19 m of an enemy, 36 m when hunted | The drums, the brass and the strings, and no tune |
| Last | From the call for the way out until the mission is over | The fight, and more drums, bells and voices over it |

The thread starts with the first mission and makes two parts of about ten seconds ahead. Every part carries the
extraction layer, silent until the call. That lets the voices and drums enter on the next half beat even if the player
calls halfway through a part. Until the first part arrives, only the planet's air is heard. If the music fails, the
album's *Last open ground* and *Run in low* stand in for it, as they played before. An alarm and a chime stand in for
the call of enemies and a job done if the recordings of SFX 01 are missing too.

## The moments

Each is said twice: by the thing itself, a recording from where it stands, and by a short piece on the beat of the
planet's music. That piece is a recording of SFX 01, the same on every planet. Until its bank is in hand
([[The Score and the Sounds]]), the planet's own music says it in its key (`stings.ts`), as the table has it. Everybody
on the mission hears them, whoever does the work (`jobTrack.ts`).
Somebody who comes back to a mission hears nothing of what they missed.

| Moment | The thing | The music |
|---|---|---|
| A machine is started | It starts up, then runs for as long as its work takes, and idles with nobody by it | The tune's first leap, over a drum |
| A third of its run, a nest of a camp, a cell lifted | The cell's own weight | Two small notes |
| A job done | The machine winds down, or the cell locks in its cradle | The tune's leap, answered at the top |
| The last job done | The same | The whole tune, by everybody |
| In [[Conquest]], a post taken by our side, or the field won | The supplies that come down | As for a job done, or the last one |
| Enemies called to the player; in Conquest, a post lost, or a Meerkat or a Mastiff sent to the enemy | | Low brass on a sour chord, and drums running up |
| The way out called | A siren there | Three low blasts and a bell |
| The way out open | | A run upward, and a choir |
| Won, or lost | | The tune in full, or the tune walking down |

## The air

The game makes it up as the player walks (`airTrack.ts`), on the Ambience slider.

- **Ground recordings.** Only the current terrain's recording is kept decoded: its take in SFX 01, or until that is in
  hand the twenty-second one from `score-r5/planets`, whose extra 120 ms overlaps the next pass. A quiet bed of
  SFX 01, the same on every planet, lies under it (the sheet's room `planet`). Cover and the passing weather change
  how much carries to the player.
- **Weather and wildlife.** Wind, rain, surf, lava, cinders and insects follow
  the weather that is drawn, to the metre: rain is heard as its front comes over, and the insects stop under it. The
  wind comes in gusts with quiet between them, and from its own side as the player turns. None of them hisses like
  static ([[A Planet's Air Has No Static]]), so the rain is muffled.
- **What is heard now and then:** creatures, ice, falling rock, eruptions, and crystals that ring, in the key of the
  planet's music until SFX 01 is in hand. Thunder follows its lightning, later the farther off it is.
- **Each planet is its own.** Its name sets how loud and how fast each of its beds is, and how large its creatures are,
  so two planets of one ground differ.

A planet's sounds are fetched only as a mission there begins: the sheet's `on` says which ground has each
(`client/src/platform/sounds.json`).

## Checked

`client/src/music/*.test.ts` hold the music to its rules: every note in the key, no chord on a false fifth, no part said
twice, no held notes that rub, a quiet as full as the soundtrack's, and each layer as loud as it is meant to be. The
sound bench plays a whole mission on one planet of each ground ([[Changing a Sound]]).

## Limits

- [[Each Planet Has Its Own Music and Air, and a Mission's Moments Are Heard]] has the moments told in the planet's own
  music. SFX 01 plays one recording for each on every planet, the one the owner picked in its review (`Decisions.csv`
  in the pack).
- The owner has heard the air, and had its static taken out ([[A Planet's Air Has No Static]]). No one has said how the
  softer rain, the fuller music and a mission's own sounds are in play: they are measured, and were played by the game
  in a local browser.
