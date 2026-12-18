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
  - client/src/page/menu.ts
  - tools/stargrim/derive.py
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
  mask, and the deck at the meeting and in orbit, drawn at 768×432 and scaled by whole pixels under the 2D layer.
  Its ships come from [[The Art]], drawn out of the reference's script by `tools/stargrim/derive_keel.py`; the walk
  on its deck is the rules' (`tools/stargrim/mission_deck.py` writes its blocks). The scene is drawn upside down so
  edges break as the reference's do. The mask and atlases match the reference exactly; drawn frames differ in at
  most 0.24% of pixels, each alone.
- **One way to draw** (`mission/render/`). Every part draws through `G`, the reference's own calls (`tri`, `quad`,
  `box`, `rod`, `tile`, `sprite`, `glow`), over WebGPU in place of its WebGL 2: the same 32-byte vertex, the same
  lighting on the CPU, five modes, cached and streamed batches, and two passes, opaque with depth, then glow added
  without depth writes. Its shader, and the wreck's and Raum's light, are WGSL translations. The draws match the
  reference bit for bit; a few pixels differ where an edge lies exactly on pixel centres, which the two APIs give to
  opposite triangles, and where grain rounds.
- **Raum** (`mission/field/`), the planet's exterior: its static batch cached and built from the reference's seed, the
  convoy and the smoke by the camera, the strike's clock, and two atlases from [[The Art]]. Held call for call and
  pixel for pixel.
- **The wreck** (`mission/wreck/`), Deep Reach's interior: six cached batches chosen by depth, with the lamps, sparks,
  vents, embers and motes each frame, and its 25 panels painted once on 2D canvases. Held call for call and pixel for
  pixel.
- **The crew** (`mission/crew/`): the comms portrait, the figure and the officer's close-up, painted on 2D canvases in
  the game's thread, every clock counted at 16 Hz. Held pixel for pixel.
- **The score** (`page/score.ts`): ChatGPT's mixer on the page's one audio context, its banks drawn out of the
  mission's own score by `tools/stargrim/derive.py` into [[The Art]]. The game sends cues, effects, pause and volume.
- **The menus** (`page/menu*.ts`): the reference's markup and style kept whole, on a 16∶9 stage over the game's
  canvas. The game opens each menu with what it shows; the page sends back each choice and the settings, which stay
  in the browser. The account screen registers, or signs a returning player in, through [[Accounts]]
  ([[The Account Screen Speaks of Real Accounts]], [[A Returning Player Signs In on Any Device]]).

- **The loop** (`game/shell.ts`, ChatGPT's `game.js`): keys, the mouse, a pad and fingers made into the run's acts;
  the menus' routing; the run's hooks to the score and the menus. Beside it are `game/controls.ts` (the input, with
  ChatGPT's fingers among it), `game/menuState.ts`, `game/sparks.ts` (the particles) and `game/layers.ts` (the stacked
  canvases, [[GPU Drawing]]). `page/film.ts` plays the title film and posts its frames to the game. Each player's run
  is stepped by [[The Room]] too, and the page's is held to it ([[Prediction]]).

## Limits

- Side by side with ChatGPT's build at 1280×720, the beats from the search to the extract differ in under 0.3% of
  their pixels. The title and the crossing differ where the film plays in real time, the account screen where its
  words are Stargrim's own, and the survey by about a tick, its cause unchecked. The boss, the meeting, the orbit and
  the phone sizes were not compared.
- No part has been drawn on a real GPU; every check so far ran on Chromium's software WebGPU.
