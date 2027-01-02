---
type: system
status: live
code:
  - client/src/page/score.ts
  - client/src/page/scoreTables.ts
  - client/src/page/shotTiming.test.ts
  - client/src/page/scoreMixer.ts
  - client/src/page/audioBank.ts
  - client/src/page/sfx.ts
  - client/src/page/eventTake.ts
  - client/src/page/shapeTake.ts
  - client/src/page/passage.ts
  - client/src/page/musicChange.ts
  - client/src/page/soundMeasure.ts
  - client/src/page/sound.ts
  - client/src/page/panelSound.ts
  - client/src/page/placedSound.ts
  - client/src/page/contactSound.ts
  - client/src/page/rescueFoley.ts
  - client/src/page/surveySound.ts
  - client/src/page/homeScore.ts
  - client/src/platform/soundSheet.ts
  - client/src/platform/sounds.json
  - client/src/game/threatMusic.ts
  - client/src/game/momentTrack.ts
  - client/src/game/fallTrack.ts
  - client/src/game/reloadTrack.ts
  - client/src/game/earTrack.ts
  - client/src/game/surveyTrack.ts
  - client/src/game/speechTrack.ts
  - client/src/game/homeSpeech.ts
  - client/src/mission/fieldSpeech.ts
  - client/src/mission/fieldSpeechWords.ts
  - client/src/page/blurb.ts
  - client/src/page/shiftAcoustics.ts
  - client/src/page/voiceAcoustics.ts
  - client/src/platform/callPlan.ts
  - client/src/platform/deliveryStyle.ts
  - client/src/page/dialogueEffects.ts
  - client/src/platform/directions.ts
  - client/src/speech/delivery.ts
  - client/src/speech/nameVoice.ts
  - client/src/speech/speechWorker.ts
  - tools/stargrim/derive_vessel.py
  - tools/stargrim/derive_album.py
  - tools/stargrim/derive_sfx.py
---
# The Score and the Sounds

What the game sounds like: its music, its rooms, its effects and its voices. A mission's own music and air are in
[[The Planets' Music and Air]], and how to change a sound is in [[Changing a Sound]].

## Where the sounds come from

- **Most effects, the rooms and the ambience** play a take of ChatGPT's SFX 01, all in one file, `sfx-01/bank`
  (`tools/stargrim/derive_sfx.py`). A sound or a room has one where its line on the sheet has an `sfx` level. Guns,
  blades, reloads and the music have none. The page downloads the bank once, as it opens, for the game, the field
  tools and the menus (`page/sfx.ts`), and decodes a take as it is readied. `page/shapeTake.ts` cuts the quiet start
  of some and brings up the first moment of a warning, which keeps its full length.
- **Until that bank is in hand** a sound plays its recording from the sources below (`page/eventTake.ts`), and no sound
  waits for the download. A bank that failed is asked for again as sounds play: after five seconds, then after twice
  as long each time, up to five minutes. Only the Shrike's wings have no older recording, and wait for it.
- **The score** plays the takes of the owner's v3 mix where a sound has no Freesound pick
  ([[The Game Plays the Owner's 66 Picked Takes, the Audio v3 Mix]], back by
  [[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]) on the page's shared audio context, from
  `audio-v3/index` (`client/src/page/audioBank.ts`). The first gesture wakes the mixer.
- **The sounds the owner picked on Freesound** ([[Picking Sounds on Freesound]]) play in place of their takes, as
  `freesound/<cue>` from the art's table. The enemies, the kit and the recorders have the owner's second picks
  ([[The Enemies, the Guns, the Kit and the Recorders Play the Owner's Second Picks]]), and Hale breathes
  with one of them ([[Hale's Breathing Is the Recorded Breath, and Quieter]]).
- **The guns have recordings of their own** ([[Every Gun and Ordnance Weapon Has Recorded Sounds of Its Own]]), as
  `guns/<take>` from a table of their own (`platform/gunArt.ts`). A gun's shot and reload go by its model, its variant
  and its archetype: `gunSounds` (`shared/armory.ts`) names them for the page as the rules do. They are too many to
  fetch for everyone, so the game names the guns in play, the squad's and the ordnance weapons brought among them
  (`game/gunTrack.ts`), and the page readies those before the first is heard.
- **Each sound's recording, level, timing and what stops it**, each piece of music's and each room's are one line of
  `platform/sounds.json` ([[Using the Sound Board]]).
- **One ceiling** limits every mix together, the enemies' attacks among them
  ([[Every Sound Is Levelled by One Rule and Held Under One Ceiling, as No Shores']], `page/soundMeasure.ts`,
  `page/scoreMixer.ts`); the music and the loops keep their takes' levels. Mono takes play
  3 dB up, to make up for what the centred panner takes.

## The music

- **The music** is The Hollow Orbit's first album ([[The Game's Music Goes Back to the First Album]]):
  `tools/stargrim/derive_album.py` takes each place's loop from the mission pack, as `album/<cue>`, and the page cuts
  each to its whole bars and plays a fight's with its drums, a second file (`page/passage.ts`). Triage and Ossuary
  play their room bed alone. Pumps and Quarantine play their track once from its first bar, and it fades into the room
  after 19.2 seconds ([[The Pumps and the Deep Wreck Play The Unheard and Empty Chapel]]). A fight plays its own
  track, and the area's comes back after it. Losing the room or the music leaves the other playing.
- **In the wreck** a visible threat after the shutter opens is a fight, and plays the album's Search detail; with
  none, the cue follows the passage the player is in: Triage, Pumps, Quarantine or Ossuary. Walls, sealed plates and
  bends break the sightline. See `game/threatMusic.ts`.
- **At the relays** a fight brings in Siege's loop, and 6.4 s of quiet the sky's theme again, from its first bar
  ([[The Sky's Music Starts Over After Each Skirmish, as Before]]). The wreck holds its fight as long.
- **A fight and the quiet** crossfade over one bar (2.4 s). The fight rises from silence on the next beat, or
  straight away over a bare room. The quiet returns on the next bar line. If the fight returns during that change,
  its drums keep their place and the two copies trade level in phase. Gunfire and hits can lift the fight's music
  once the fade has finished (`page/musicChange.ts`, `page/scoreMixer.ts`,
  [[The Intro's Music and Its Fights Turn Into Each Other]]).
- **The opening's film** plays The Fifth Light, Take 2, from `opening-pixel`. One track carries the Vestige chime,
  the flight and the title. Only the music from 91.2 to 168 seconds repeats. The descent keeps its own picture clock.
- **The Iron Vow** plays *The Long Watch* (`music/vessel`), a 36-bar loop at 75 BPM. The bridge hum drops 5.5 dB
  during this cue. The return scan starts loading the theme, and so does the commander screen over the title, for a
  commander who goes straight aboard. A successful mission brings it in after 12 bars and a loss after 25. Boarding for
  the first time or leaving a mission without a result starts it at the beginning. The eight finished pieces come from
  the same pack ([[The Intro's Finale]]). The original arrangements remain available for comparison
  ([[Enemies Have Varied Sounds, and the Iron Vow's Music Is Made Again]]).
- **The flight over Raum** is the owner's pick of ChatGPT's change
  ([[The Flight Over Raum and a Landing Take ChatGPT's Change, the Rest Stays]]): its room is the open air the owner
  picked on Freesound, at the level and the 25.6-second loop of the studio's outdoor recording it takes the place of,
  through a 620 Hz low-pass filter. It falls back to the v3 wind while the pick fails, retrying on the next press. Its
  music is quieter. The camera's escort, convoy, firefight and hull arcs are heard as it passes them, on the Ambience
  slider, and stop at the cut to the wreck: the game sends their positions through `game/surveyTrack.ts`, and
  `page/surveySound.ts` plays them under the shared voice limit.
- **A cue comes in** where its `starts` on the sheet says; one without it keeps the place in the bar of the music
  before it.

## The sounds of play

- **What no rule sends a sound for** is heard from the run's own state in the client: enemies' steps, calls and cries,
  a round passing close, low health, the fall, a crouch, orbital calls and landing loot (`game/momentTrack.ts`). A
  Shrike's wings are heard on the beat they are drawn at (`shrikeBeats` in `mission/hostiles/shrikeFlight.ts`), while
  it flies unhurt. The menus' sounds play on a context of their own, as pause suspends the game's
  (`page/panelSound.ts`).
- **An enemy's sound** plays from where the enemy stands, and the ear follows the player's place and look while it
  does ([[Enemy Sounds Come From the Enemy, and Reloads Are Quieter]]): the rules say it `at` a point
  (`Run::enemy_sound`), `game/earTrack.ts` tells the ear and `page/placedSound.ts` places both. A soldier's fall plays
  from the body the same way (`game/fallTrack.ts`). Another commander's gun is heard whole as far off as any rifle, and
  their steps, boosts and blade from where they stand, by their own pose and in their own gun's make
  (`game/bodySound.ts`). What anyone else does stops no reload.
- **A fitted gun in the player's hands** sends each shot with its mission time. The page uses the gap between
  shots even when two reach it together. It delays the next attack at most 40 ms and recovers a quarter of
  that delay per round. Under the 26-voice limit the first 50 ms have priority over routine impacts, then
  the tail gives way normally. A take still loading can use another ready take of the same shot. Each squad
  slot has a separate clock, so two commanders firing the same model together are heard from both places.
  Pause drops scheduled attacks that have yet to start. Leaving the mission also clears pending downloads
  from the firing clock. A wrist handoff cancels an unheard reload even if its recording is still loading.
- **A shot in the player's hands** has a brief lift around 109 Hz and a sharper attack at 2.6 kHz. The attack
  settles by 18 ms and the bass by 56 ms. Both follow the scheduled start of each round. The same recording
  plays through the usual volume controls and costs one voice. Seven cues with an already strong low end
  get 4 dB of lift instead of 6.5 dB at the center of the filter. These include the handheld Gatling, the
  starter plasma rifle and five fitted variants listed in `page/scoreMixer.ts`. Positional fire, including
  another soldier firing the same gun, and reloads keep their existing sound.
- **A motor**, the ground under it and the Axis overhead are heard for as long as they last ([[Vehicles]]).
- **Seventeen contact sounds** follow the wreck, ducts and door. The v3 mix has no takes for them: fifteen are the
  owner's Freesound picks, and the wire's snap and the nest's rustle come from the v15 studio (`studio/index`).
  Walking alternates feet on each surface's take. A jump, ledge grab, slide, hard landing and boost have separate
  sounds. Aim and ready stay silent.
- The rules send **magazine removal** at reload start for the starters of Dorset and Jovian. The second sound plays when
  the magazine fills. A switch before that point cancels it. Crimson and Saturnian each sound once at the start, as
  do any fitted Armory weapon and the Gatling. Both practice and the room use these rules. A fitted weapon's reload is
  one recording, as long as the reload it was made for, and stops where the player breaks it off, as by a climb or a
  throw (`game/reloadTrack.ts`). A quicker reload cuts it where it is quietest and has each piece sooner, at its own
  pitch (`page/quickened.ts`).
- **An Expedition's rooms each have echoes of their own**: duct, steel room, hold, tunnel, stone room and chamber
  (`page/shiftAcoustics.ts`). The rules say which the player stands in (`acoustics` in
  `crates/mission/src/expedition.rs`) and `game/expeditionTrack.ts` tells the page as it changes. Only the tone and the
  strength of the mixer's four echoes move, never their delays, which would bend a sound's pitch. Leaving puts them
  back.
- **The handheld Gatling** fires 3 dB lower across its eight takes (a −22.4 LUFS target). Its reload,
  barrel spin-down and the Panther's separate roof gun keep their levels. The barrels spin down after the last
  shot unless the soldier starts a reload.

## The voices

- **The dialogue's sounds and the player's name**, ChatGPT's v21 (`page/dialogueEffects.ts`, `platform/directions.ts`,
  `speech/delivery.ts`, `game/speechTrack.ts`): each line of Search Four, the archive and the talk aboard goes to
  `Score.blurb` as one take with its transcript, so its caption, the mouth and its effects keep one clock through a
  pause, a seek or an interruption; the pause menu keeps the whole text. Its effects are the game's own sounds, cut
  short (`platform/sounds.json`): the v3 mix's, the owner's Freesound picks in their place, the radio static, the
  lattice and the two cries among them, and the wreck's door hit and breach. The speech volume sets the voices; the
  effects play under the sound effects volume.
- **A thread of its own** makes the voice (`speech/speechWorker.ts`), and the page plays it from as far in as the
  caption is by then (`page/blurb.ts`). The page makes it itself until that thread has answered once, and where it
  fails.
- **The commander says the recruit’s callsign** by radio and aboard ship, made with the line from English spelling
  (`speech/nameVoice.ts`); one with no Latin letter or digit is said as Four. New recruits draw from 245 callsigns,
  some from their former trade (`shared/crew/serviceCalls.ts`), each with its own reading.
  On deck the commander says their own name the same way. The captions, the wrist and the HUD call them Commander, and
  the voice stays Venn's.
- **How a line of the intro sounds** goes by who says it and the scene, never by the scene alone (`introDelivery` in
  `platform/introStage.ts`): after Hale's loss the player is worn out and the commander answers in the usual radio
  voice.
- **The squad speaks on a mission** (`mission/fieldSpeech.ts`, its words in `mission/fieldSpeechWords.ts`): of somebody
  down, carried or back up, a friendly blast, a Bulwark, low ammunition, and the quiet after a hard fight. One soldier
  who is there says it, by their character, and is louder beside gunfire. The player's own is heard near and the rest by
  radio. Dispatch, a recording and Conquest's command come first, and a line missed is not said later. A shout for
  somebody down ends as soon as somebody helps them.
- **A soldier's voice is their own** wherever they are heard, on a mission, in Sol Court and on watch aboard: it goes by
  the seed of their record (`soldier/<seed>`, `soldierVoice` in `game/courtResidents.ts`).
- **Talk near the player** in Sol Court and aboard (`game/homeSpeech.ts`) fades with distance and is dulled by a wall,
  and a shut door aboard mutes it. A line in Sol Court shows as **Nearby**, without a name, where the screen has room
  between the stick and the buttons (`game/courtCaption.ts`): on a phone held upright it is heard and not shown.

## Limits

- The owner has played with the levelled effects, the first recordings and the first album's music in
  ([[Enemy Sounds Come From the Enemy, and Reloads Are Quieter]],
  [[The Intro's Music and Its Fights Turn Into Each Other]]), and picked the later recordings by ear on the sound board.
- Measured and tested offline, with no word yet of how they are in play: the later recordings, the vessel's theme, the
  flight over Raum, the enemies' steps, the heartbeat, the close rounds, the Bulwark's roar from where it stands, and
  Sol Court's and the menus' sounds. Hale's breathing was heard as a clip.
- SFX 01 was measured in its pull request, with no word yet of how it is in play.
- The squad's lines and the Expedition's echoes shipped on the owner's word that they were good to go. They were played
  on the real rules in each kind of mission with a squad of four, but not yet by a Company of real players.
- The takes a Freesound pick replaces stay in the art's table on purpose, so that a dropped pick falls back.
