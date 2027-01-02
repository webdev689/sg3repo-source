---
type: procedure
code:
  - tools/sound/bench.ts
  - tools/sound/figures.json
  - tools/sound/figures.test.ts
  - tools/sound/fingerprint.ts
  - tools/sound/heard.ts
  - tools/sound/measure.ts
  - tools/sound/moments.ts
---
# Changing a Sound

How a change to what the player hears ships
([[A Sound Change Is Heard Before It Ships, and Its Loudness Is Measured]]): measured, heard by the owner before and
after, and one change at a time. The owner sets sounds on [[Using the Sound Board|the sound board]]. Ported from No
Shores' measuring of its music.

## The measure

`STARGRIM_REFERENCE=<staged builds> node tools/sound/measure.ts [mp3 folder]` opens the sound bench
(`tools/sound/bench.ts`) in headless Chromium through the dev server, which serves the art from the staged builds. The
bench plays each moment of `tools/sound/moments.ts` with the game's own sound code on an offline clock, so a moment
sounds and measures the same on any machine, in about two minutes for all of them:

- **opening**: the film's score and then its title loop, as the film plays it, 168 s.
- **title**: the game's title theme, 40 s. **vessel**: the Iron Vow's full theme and its loop point, 120 s.
- **walk**: the wreck, walking, 20 s.
- **survey**, **gallery**, **vault**, **sky**: each place's room and music, past the music's end, 45 s; the
  survey with what the camera passes, as `game/surveyTrack.ts` follows it.
- **pumps** and **quarantine**: the pump gallery's and the quarantine's own music, 24 s each.
- **fight**: a fight in the wreck, running, the Crimson firing, its reload, and firing again, 20 s.
- **foes**: enemies near and far on each side, and a Flicker's charge as the player turns past it, 16 s.
- **guns**: a gun of each maker at its own rate and then its reload, over the wreck's fight, 40 s.
- **door**: the vents and the wreck's door giving way, at the breach's own times, 14 s.
- **siege**: the relays under fire, with soldiers falling near and far, and the armour and Fletcher coming in, 40 s.
- **voices**: Venn by radio over a fight, a teammate's recorder in the quiet, and Venn aboard, 34 s.
- **expedition**: a burst and a squad call in each of an Expedition's six rooms, 26 s.
- **homeward**: the flight, the vessel, Sol Court on foot and the deck again, 64 s.
- **yard**, **depart**, **chase**, **axis**: the intro's finale ([[The Intro's Finale]]): the Repair Tool and the
  Panther mended, 24 s; the film of the drive out, 14 s; the road with its motors, a burst traded, a wreck and the
  Meerkat, 46 s; and the whole film of the Axis, 57 s.
- **boarding**, **foundries**: the films aboard the vessel after it, 50 s, and 45 s with the last order.
- **finale**: the finale's music alone, each piece giving way to the next, 74 s.
- **brink**: close to death among the Lattice, with the steps, close rounds, heartbeat and fall the client hears from
  the run's own state (`game/momentTrack.ts`), 18 s.
- **lattice**: a Husk, a Skitterling and then a pack coming, calling, attacking, hurt and dying, 27 s.
- **flicker**: one Flicker listening, charging, firing, blinking away, hurt, stunned and shattering, 10 s.
- **ambush**, **passage**, **flats**: one music giving way to another, 34 to 52 s: a fight in the wreck and the quiet
  after it, the same from the pumps' own piece, and the sky and two skirmishes.
- **bulwark**: the boss from its waking to its death, with each of its own sounds at the rules' own times, 46 s.
- **outside**, **boost**: walking, running and shooting on the flats, 20 s; and three boost jumps, 14 s.
- **planet.spore**, **planet.frost**, **planet.cinder**, **planet.ocean**, **planet.desert**, **planet.crystal**,
  **planet.storm**: a mission on a planet of each kind, its own music and air from the quiet to a fight and the way
  out ([[The Planets' Music and Air]]), 62 s each.
- **airstrikes**, **orbital**: the Fletcher's two strikes, 20 s, and the vessel's four, 60 s, called as the rules time
  them ([[Ordnance]]).
- **flamethrower**, **lobber**: each ordnance weapon taken, fired and filled again, as a mission has it, 22 s each.
- **rescue**: the casualty in the opening bay found, lifted, carried and set down, the breach, and the aid after it,
  29 s.
- **effects**: each effect the rules send and each of the client's own moments, alone, 6 s each: but
  Fletcher's pass, which `siege` plays, and the menus' own (`page/panelSound.ts`). Of the blade, one
  maker's. A sound of several takes is measured once for each, and one with an `sfx` level as its take in SFX 01. Each
  starts a second in: before that the mixer is still rising to the player's levels, and a sound measures up to 5 dB low.

It writes `tools/sound/figures.json`: each one's peak, its loudness and its loudness each second, and each effect's
peak and loudest 50 ms, all in dBFS; and, given a folder, an MP3 of each. Of each effect it also writes what the ear
hears (`heard.ts`), with the pitches weighted as broadcasters weight them: `heard`, the loudest 0.4 s in LUFS; `hits`,
the seconds until it is within 6 dB of its loudest; and `lasts`, until it stays 30 dB under. Two runs write the same
figures.

It needs Chromium with Playwright and `ffmpeg` on the machine, and the staged builds
([[Checking the Stargrim Builds]]), SFX 01's bank among them (`derived/sfx/bank.bin`). The owner's Freesound picks are
not in the builds: they are fetched from the art's Worker into the staged builds' `freesound/` folder, each checked
against its hash in `art.ts`.

## The check

`tools/sound/figures.test.ts`, in `npm test`, fails when:

- **the sound changed and was not measured again.** The figures carry a fingerprint of the bench's code and each file
  it imports in turn, their comments left out, and of the art table's line for each file it loaded.
- **anything measured reaches full scale**, or an effect is silent.
- **a sound does not fit its line on the sheet** (`client/src/platform/sounds.json`): it hits later than its `hits`, or
  0.15 s where it has none; it runs past its `lasts`; or it is heard more than 1.5 dB from its `heard`. One marked
  `waits` misses today and waits for the owner's pick, and fails once it fits, so the mark comes off.

CI has no art, so it cannot measure: a change that fails the check is measured on a machine with the staged builds.

## A change

1. Change only the sounds the owner named.
2. Measure `main` into a folder `before`, and the change into `after`. The figures' diff shows what moved.
3. The owner hears it on the sound board, as the game is and with the change. What the board does not hold, such as a
   new scene's timing, goes on a listening page on claude.ai, before and after.
4. The change ships only once the owner picks it, with its figures.

A pull request from ChatGPT or another session that changes the sound fails the check until it is measured, and then
is heard by the owner the same way.
