---
type: rule
status: in force
---
# No WebGL

The game draws with WebGPU only. No script in `client/src/` names WebGL: not in code, a string or a comment.

## Why

The owner chose WebGPU only ([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]).
One way to draw, not two: WebGPU computes on the GPU as well as drawing, so the GPU can take the heavy work
([[Architecture]]), and it draws from the game's own thread through a canvas the page hands it.

## How it is checked

The layers check reads every line for `webgl` in any case, in the line's plainest spelling, so `'web' + 'gl'` is
`'webgl'` ([[Running the Checks]]).
