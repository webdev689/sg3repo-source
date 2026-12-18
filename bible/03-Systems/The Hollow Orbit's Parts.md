---
type: system
status: planned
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
  - client/src/mission/crew/crew.ts
  - client/src/page/score.ts
  - client/src/page/scoreTables.ts
  - client/src/page/audioBank.ts
  - client/src/page/sound.ts
  - tools/stargrim/derive_score.py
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

ChatGPT's first mission (v3.3.1, [[Checking the Stargrim Builds]]), brought over part by part, line for line, with
none of its design changed. Each part below is in and held to the reference; the mission is not yet played in the
game.

## How it works

- **The rules** (`crates/mission`), ChatGPT's `logic.js` rule for rule in Rust, stepped at a fixed 60 Hz with what
  the player holds, the look, and the commands and forms' entries a tick carries; what the reference's hooks heard
  comes out as events, and the state reads as JSON under the reference's own names. The page loads the same crate
  as WebAssembly (`crates/mission-wasm`, `rules/mission.ts`). Against the reference, over the whole campaign, the
  drills and long random play, no event lands on a different tick; numbers drift at most 1.4e-14 in scripted play,
  as `libm`'s sine, cosine and power differ from the browser's by one unit in the last place. The scripted
  campaign's fingerprint is pinned in `crates/mission/agreed.txt`. Sparks come out as seeded bursts, which the
  page makes with the reference's maths (`scene/burst.ts`).
- **The scenes, effects and HUD** (`mission/scene/`), `paint.js` and its companions line for line: the cameras, the
  world through `G`, and the 2D layer over it. `frame.ts` holds what the reference's globals held; `paint(frame)`
  returns what the page shows. Held call for call on 6,194 run states, and pixel for pixel on the same kind of
  canvas.
- **The Keel** (`mission/keel/`), ChatGPT's Keel Yard whole over WebGPU: the account screen's ship, the crossing's
  mask, and the deck at the meeting and in orbit, drawn at the world's size under the 2D layer.
  Its ships come from [[The Art]], drawn out of the reference's script by `tools/stargrim/derive_keel.py`; the walk
  on its deck is the rules' (`tools/stargrim/mission_deck.py` writes its blocks). The scene is drawn upside down so
  edges break as the reference's do. The mask and atlases match the reference exactly; drawn frames differ in at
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
  pixel for pixel.
- **The wreck** (`mission/wreck/`), Deep Reach's interior: six cached batches chosen by depth, with the lamps, sparks,
  vents, embers and motes each frame, and its 25 panels painted once on 2D canvases. Held call for call and pixel for
  pixel.
- **The crew** (`mission/crew/`): the comms portrait, the figure and the officer's close-up, painted on 2D canvases in
  the game's thread, every clock counted at 16 Hz. Held pixel for pixel.
- **The score** uses the owner's v3 mix ([[The Game Plays the Owner's 66 Picked Takes, the Audio v3 Mix]]) on the page's
  audio context. The first gesture wakes the mixer.
  Mission cues and timed game sounds share the bank, volume, pause and 26-voice limit. A route selects a
  recording, its playback rate and any extra gain. The slot gain includes the review trim. A silent route
  starts no voice. The opening film keeps its own synchronized track ([[The Opening]]).
  - Each of the twelve cues plays one music loop and one room bed. Shared loops keep their position when
    the cue changes. Combat raises the music briefly. Dialogue lowers the music on a separate bus.
  - The mission sends one step per contact. The flats use grit and the other rooms use metal. Aim and
    ready changes are silent. A Gatling shot sends one pulse. Only an explicit burst asks for a sequence.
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
  vignette and eyelids cover the screen, and the title's poster and film show whole in its middle, with the stage's
  colour in the bars. Each piece of the HUD, the hands and the touch controls keeps its size and moves by an offset
  (`edge`) to the edge or corner of the safe area it sits by in the reference; the hands and the reticle by the screen's
  middle and foot. A finger is placed by the same offsets, and the left thumb steers on the reference's share of the
  width. The menus' style gives the safe area to the game as the canvas's scroll margins. A screen taller than wide
  shows the 16∶9 picture across its width, with bars.
- **The loop** (`game/shell.ts`, ChatGPT's `game.js`): keys, the mouse, a pad and fingers made into the run's acts;
  the menus' routing; the run's hooks to the score and the menus. Beside it are `game/controls.ts` (the input, with
  ChatGPT's fingers among it), `game/menuState.ts`, `game/sparks.ts` (the particles) and `game/layers.ts` (the stacked
  canvases, [[GPU Drawing]]). `page/film.ts` plays the title film and posts its frames to the game. Each player's run
  is stepped by [[The Room]] too, and the page's is held to it ([[Prediction]]).

## Limits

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
