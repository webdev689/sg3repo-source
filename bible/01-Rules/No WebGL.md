---
type: rule
status: in force
---
# No WebGL

The game draws with WebGPU only. No script in `client/src/` names WebGL: not in code, a string or a comment.

## Why

One way to draw, not two. WebGPU computes on the GPU as well as drawing, so the GPU can take the heavy work
([[Architecture]]), and it draws from the game's own thread through a canvas the page hands it.

## How it is checked

The layers check reads every line for `webgl`, `WebGLRenderingContext` and `WebGL2RenderingContext`
([[Running the Checks]]).
