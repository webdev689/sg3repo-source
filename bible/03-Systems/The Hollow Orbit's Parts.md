---
type: system
status: planned
code:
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

## Limits

- Still to come: the mission's rules in Rust, its hostiles and arms, its scenes, effects and HUD, the Keel, and the
  game loop that plays them, online through [[The Room]].
- No part has been drawn on a real GPU; every check so far ran on Chromium's software WebGPU.
