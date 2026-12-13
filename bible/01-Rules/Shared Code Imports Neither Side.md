---
type: rule
status: in force
---
# Shared Code Imports Neither Side

No script in `shared/` imports one in `client/` or `server/`, and none reaches Node's modules but its tests and the
aids only tests reach (`*ForTests.ts`). The client and the server both may import it.

## Why

Code both sides run, such as the host of a room online and of the room a player plays alone ([[The Server]]), is
written once. It runs in the browser and in Cloudflare's Workers, so it may lean on neither side's code, nor on Node.
The core's engineering calls are Claude's ([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]).

## How it is checked

The layers check ([[Running the Checks]]). The shared code is compiled in every TypeScript project that imports it,
each with the globals of the place it runs ([[Building and Testing]]).
