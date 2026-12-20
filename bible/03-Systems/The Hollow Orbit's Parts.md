---
type: system
status: live
code:
  - crates/mission/src/lib.rs
  - crates/mission/agreed.txt
  - crates/mission-wasm/src/lib.rs
  - client/src/rules/mission.ts
  - client/src/mission/scene/paint.ts
  - client/src/mission/scene/frame.ts
  - client/src/mission/scene/burst.ts
  - client/src/mission/scene/screen.ts
  - client/src/mission/keel/keel.ts
  - tools/stargrim/derive_keel.py
  - tools/stargrim/mission_deck.py
  - client/src/mission/render/g.ts
  - client/src/mission/render/renderer.ts
  - client/src/mission/render/shader.ts
  - client/src/mission/field/raum.ts
  - client/src/mission/wreck/wreck.ts
  - client/src/mission/wreck/compartments.ts
  - client/src/mission/wreck/cabinet.ts
  - client/src/mission/captions.ts
  - client/src/mission/wreck/turbine.ts
  - client/src/mission/wreck/tornRoof.ts
  - client/src/mission/scene/echoes.ts
  - client/src/mission/field/wreckage.ts
  - client/src/game/photograph.ts
  - client/src/mission/crew/crew.ts
  - client/src/page/score.ts
  - client/src/page/scoreTables.ts
  - client/src/page/audioBank.ts
  - client/src/page/contactSound.ts
  - client/src/game/threatMusic.ts
  - client/src/page/sound.ts
  - client/src/page/homeScore.ts
  - client/src/page/scoreMixer.ts
  - client/src/page/delivery.ts
  - client/src/page/dialogueEffects.ts
  - client/src/page/nameVoice.ts
  - client/src/platform/dialogueTakes.ts
  - client/src/platform/directions.ts
  - client/src/game/speechTrack.ts
  - client/src/game/homeRoute.ts
  - crates/mission/src/commands.rs
  - crates/mission/src/tick.rs
  - client/src/page/menu.ts
  - tools/stargrim/derive.py
  - crates/mission/src/brood.rs
  - crates/mission/src/poses.rs
  - client/src/mission/scene/brood.ts
  - tools/stargrim/derive_bulwark.py
---
# The Hollow Orbit's Parts

The SG3 campaign started with the Hollow Orbit v3.3.1 reference. The current mission uses the
expanded wreck, approach cues and search team records, with the owner's v3 takes
([[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]). See [[First Contact]]
for the path through the wreck and [[Checking the Stargrim Builds]] for the original intake.

## How it works

- **The rules** (`crates/mission`) run at 60 Hz. The room and WebAssembly client use the same Rust code.
  Inputs include movement, aim, commands and form entries. The rules emit events and a JSON state each tick.
  The campaign fingerprint lives in `crates/mission/agreed.txt`. Check the pilot, drills and passage tests
  before regenerating the fingerprint. The client renders seeded sparks in `scene/burst.ts`.
- **The scenes, effects and HUD** (`mission/scene/`), `paint.js` and its companions line for line: the cameras, the
  world through `G`, and the 2D layer over it. `frame.ts` holds what the reference's globals held; `paint(frame)`
  returns what the page shows. Held call for call on 6,194 run states, and pixel for pixel on the same kind of
  canvas.
- **The Keel** (`mission/keel/`), ChatGPT's Keel Yard whole over WebGPU: the account screen's ship, the crossing's
  close broadside, and the deck at the meeting and in orbit, drawn at the world's size under the 2D layer.
  Its ships come from [[The Art]], drawn out of the reference's script by `tools/stargrim/derive_keel.py`; the walk
  on its deck is the rules' (`tools/stargrim/mission_deck.py` writes its blocks). The scene is drawn upside down so
  edges break as the reference's do. The atlases match the reference exactly; drawn frames differ in at
  most 0.24% of pixels, each alone.
- **One way to draw** (`mission/render/`). Every part draws through `G`, the reference's own calls (`tri`, `quad`,
  `box`, `rod`, `tile`, `sprite`, `glow`), over WebGPU in place of its WebGL 2: the same 32-byte vertex, the same
  lighting on the CPU, five modes, cached and streamed batches, and two passes, opaque with depth, then glow added
  without depth writes. A picture's texture is let go once the picture goes 600 frames undrawn, and made again if it is
  drawn again. Its shader, and the wreck's and Raum's light, are WGSL translations. The draws match the reference bit
  for bit; a few pixels differ where an edge lies exactly on pixel centres, which the two APIs give to opposite
  triangles, and where grain rounds.
- **Raum** (`mission/field/`), the planet's exterior: its static batch cached and built from the reference's seed, the
  convoy and the smoke by the camera, the strike's clock, and two atlases from [[The Art]]. Held call for call and
  pixel for pixel until #56, which added a broken drive and deck frames outside the relay apron
  (`mission/field/wreckage.ts`) and varied the flight and convoy paths.
- **The wreck** (`mission/wreck/`), Deep Reach's interior: cached batches chosen by depth, with the lamps, sparks,
  vents, embers and motes each frame, and its panels painted once on 2D canvases. Held call for call and pixel for
  pixel until #56, which added each passage's landmark: the surgical island, the pump well and its bridge, the
  occupied isolation tank, and the Ossuary's torn roof with a cargo rack that falls through it
  (`mission/wreck/compartments.ts`, `mission/wreck/turbine.ts`, `mission/scene/echoes.ts`).
- **The crew** (`mission/crew/`): the comms portrait, the figure and the officer's close-up, painted on 2D canvases in
  the game's thread, every clock counted at 16 Hz. Held pixel for pixel.
- **The score** plays the owner's 66 takes of the v3 mix
  ([[The Game Plays the Owner's 66 Picked Takes, the Audio v3 Mix]], back by
  [[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]) on the page's
  shared audio context, from `audio-v3/index` (`client/src/page/audioBank.ts`). The first gesture wakes the mixer.
  Sixteen cues, each a music loop and a room bed: the title, survey, sky, arrival, aftermath and release share the v3
  score, the wreck, identity and signal its tension, and Hunt, Bulwark and Siege its battle loop, which carries its
  own percussion and lifts as the fighting does. Triage and Ossuary play their room bed alone, Pumps plays Hunt's loop
  and Quarantine the wreck's. Losing one layer leaves the others playing. The opening plays its own score from Opening
  Kit v8, and the opening and arrival keep their picture clocks. Mono takes play 3 dB up, to make up for what the
  centred panner takes. The 16 sounds the owner picked on Freesound ([[Picking Sounds on Freesound]]) play in place of
  their takes, at the takes' levels, as `freesound/<cue>` from the art's table.
  - In the wreck the pulse stays low through the vents and door impacts. A visible threat after the shutter
    opens brings in combat; with none, the cue follows the passage the player is in: Triage, Pumps, Quarantine
    or Ossuary. Walls, sealed plates and bends break the sightline. See `game/threatMusic.ts`.
  - Seventeen contact sounds follow the wreck, ducts and door: the v3 mix has no takes for them, so they still come
    from the v15 studio (`studio/index`) until the owner's pass, but for the hull's flex and blind tap, now picks.
    Walking alternates feet on each surface's take. A jump, ledge grab, slide, hard landing and boost have separate
    sounds. Aim and ready stay silent.
  - **The dialogue's sounds and the player's name**, ChatGPT's v21 (`page/dialogueEffects.ts`,
    `platform/directions.ts`, `page/delivery.ts`, `game/speechTrack.ts`): each line of Search Four, the recovered tags,
    the archive and the eight debrief outcomes goes to `Score.blurb` as one take with its transcript, so its caption,
    the mouth and its effects keep one clock through a pause, a seek or an interruption; the pause menu keeps the
    whole text. Its effects are the game's own sounds, cut short (`platform/dialogueTakes.ts`): the v3 mix's, the
    owner's Freesound picks in their place, the wreck's door hit and breach, and four v21 recordings, the radio
    static, the lattice and the two cries, which the deploy renders from `tools/stargrim/studio/source/dialogue.py`
    (`dialogue_takes.py`) and checks by hash. Venn says the player's callsign on the radio and aboard the Iron Vow,
    made on the page from English spelling (`page/nameVoice.ts`); one with no Latin letter or digit is said as Four.
    The speech volume sets the voices; the effects play on the dry bus, under the master volume alone.
  - The rules send magazine removal at reload start for Dorset, Jovian and the Gatling. The second sound
    plays when the magazine fills. A switch before that point cancels it. Crimson and Saturnian each
    sound once at the start. Both practice and the room use these rules.
- **The Bulwark's encounter**, from ChatGPT's standalone Lattice Bulwark v3.3 and none of its bundled older mission:
  the fight draws the Bulwark from that package's two pages, and the rules hit each organ where its cel shows it
  (`crates/mission/src/poses.rs` reads `tools/stargrim/bulwark-poses.tsv` as it builds). Its brood of pods and
  Skitterlings (`crates/mission/src/brood.rs`, `scene/brood.ts`), the roar as the chest opens, the right-first
  death, the claws' contacts on the deck and the brood's count on the meter come with it. The pages and their
  table reach [[The Art]] through `tools/stargrim/derive_bulwark.py`. The approved mix covers both deaths. The
  scripted run flies the vault practice after the campaign, so its fingerprint covers the brood, the roar and both
  deaths; tests hold the poses, clips and clock to the three tables. The awakening stays v3.3.1's.
- **The menus** (`page/menu*.ts`): the reference's markup and style kept whole, on a stage over the game's canvas.
  On a screen wider than tall the stage fills it, each length ChatGPT measured by its 16∶9 stage's width measured by
  the 16∶9 picture that fits the screen, and what sits by an edge stays inside the safe area; on one taller than wide
  the stage is ChatGPT's 16∶9 box. The game opens each menu with what it shows; the page sends back each choice and
  the settings, which stay in the browser. The account screen registers, or signs a returning player in, through
  [[Accounts]] ([[The Account Screen Speaks of Real Accounts]], [[A Returning Player Signs In on Any Device]]).

- **The layout** (`scene/screen.ts`, [[The Mission Fills Every Screen]]): on a screen wider than tall the mission takes
  its shape and holds the reference's whole 768×432 logical pixels: 432 high on a screen wider than 16∶9, 768 wide on a
  narrower one, so at 16∶9 each frame is ChatGPT's. The world, the Keel and Raum's sky see more at the sides of a wider
  screen than 16∶9 and more above and below a narrower one, such as a tablet's 4∶3 (`zoom`); the films' bars, fades,
  vignette and eyelids cover the screen, and the title's poster and film cover it as the opening's film does, a soft,
  dim copy of them filling what they leave (`draw.ts` `titleBox`, `surround`). Each piece of the HUD, the hands and the
  touch controls keeps its size and moves by an offset (`edge`) to the edge or corner of the safe area it sits by in the
  reference; the hands and the reticle by the screen's middle and foot. A finger is placed by the same offsets, and the
  left thumb steers on the reference's share of the width. The menus' style gives the safe area to the game as the
  canvas's scroll margins. A screen taller than wide shows the 16∶9 picture across its width, with bars.
- **The loop** (`game/shell.ts`, ChatGPT's `game.js`): keys, the mouse, a pad and fingers made into the run's acts;
  the menus' routing; the run's hooks to the score and the menus. Beside it are `game/controls.ts` (the input, with
  ChatGPT's fingers among it), `game/menuState.ts`, `game/sparks.ts` (the particles) and `game/layers.ts` (the stacked
  canvases, [[GPU Drawing]]). `page/film.ts` plays the title film and posts its frames to the game. Each player's run
  is stepped by [[The Room]] too, and the page's is held to it ([[Prediction]]).

## Return to Raum

The end of the mission hands the ship to Homecoming. The arrival flight, transfer and walkable Sol Court share
the same game worker (`game/homecoming.ts`, `game/homeRoute.ts`, `game/homeInput.ts`). Four faction districts open off
the court, each built in `gpu/districts.ts` and the `gpu/district*.ts` beside it. Only the four envoys and the
commander's own gathering take an interaction (`game/courtResidents.ts`). Built but not yet shown: the plates with
other commanders' titles and levels over the crew rig (`game/commanderPlates.ts`, `game/courtActors.ts`,
`gpu/courtFigures.ts`, `gpu/courtSight.ts`), which wait on the room keeping each commander's presence, level and titles
for `createHomecoming`'s `presence`, which `game.ts` does not pass; and the route to each district
(`game/courtGuide.ts`), whose `guide()` nothing in the game calls. Holding N for 1.25 s (Vessel on touch, Y on a
pad) boards the Iron Vow (`game/boardHold.ts`): the page sends one `boardVessel` act, and the room mounts the
commander's orbit checkpoint only once they are debriefed, paused, alive, cleared and saved at the orbit, not in
practice; a refusal releases the scan. E, Sol Court or A goes back, and a second trip in the same visit keeps the place
on the deck. After the mission, a few steps
forward from Arrivals, the player can send the Reyes family the photo, once a visit; nothing leaves the browser for it
(`game/photograph.ts`). See [[Location Skies]] for
the position of the moon. The standalone Recruits v2 desk and its squad saves are review fixtures. Keep account
and room authority in SG3 when connecting that desk. See [[Checking the Stargrim Builds]].

## Earlier comparison limits

- Side by side with ChatGPT's build at 1280×720, the beats from the search to the extract differ in under 0.3% of
  their pixels. The title and the crossing differ where the film plays in real time, the account screen where its
  words are Stargrim's own, and the survey by about a tick, its cause unchecked. The boss, the meeting and the orbit
  were not compared. Other shapes than 16∶9 have no reference to hold to: ChatGPT drew only 16∶9.
- No part has been drawn on a real GPU; every check so far ran on Chromium's software WebGPU.
- Where the Bulwark v3.3 differs from v3.3.1 outside its encounter, v3.3.1 stays: the gate opens 2.9 s after the
  death (v3.3 opens it at once). The boss's caption also comes from v3.3.1. The
  awakening ends on v3.3.1's page and the fight starts on v3.3's, in the same view: the body visibly changes there.
  Beside v3.3's own vault page, the brood, the roar and the right-first death land within a few hundredths of a
  second of it; the two were not compared pixel for pixel.

For the system, observer and horizon rules, see [[Location Skies]].

The playable intake and current route are described in [[First Contact]].
