---
type: rule
status: in force
---
# No WebGL

The game draws with WebGPU only. No script in `client/src/` names WebGL: not in code, a string or a comment. A 2D
canvas only paints pictures, a texture, the HUD's layer or a menu's portrait, which WebGPU then draws or the page
shows: ChatGPT's builds paint theirs that way, and they come over as they were built.

## Why

The owner chose WebGPU only ([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]).
One way to draw, not two: WebGPU computes on the GPU as well as drawing, so the GPU can take the heavy work
([[Architecture]]), and it draws from the game's own thread through a canvas the page hands it.

## How it is checked

The layers check ([[Running the Checks]]), in every script in `client/src/`:

- It reads each line for `webgl` in any case, in the line's plainest spelling, so `'web' + 'gl'` on one line is
  `'webgl'`.
- It refuses each `getContext(` whose argument is not the literal `'webgpu'` or `'2d'` (in either quote), read on
  the lines below as well where a formatter wraps it. A context name built any other way, across lines, in a
  template or in a name, is refused there, whatever it spells.

It reads spellings, not meaning: a guard against drift, not against disguise.
