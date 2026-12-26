---
type: pick
status: ported
area: architecture
from:
  - package.json
  - tsconfig.json
  - tsconfig.node.json
  - vite.config.ts
  - eslint.config.js
  - .prettierrc.json
  - .prettierignore
  - .editorconfig
  - .gitattributes
  - crates/xtask/src/toolchain.rs
  - crates/xtask/src/checks/layers.rs
  - crates/xtask/src/checks/html.rs
commit: 21f3122779106dd68a779512b04fe3e5fbfbebb3
---
# The TypeScript Toolchain

No Shores' tools for its client (TypeScript, ESLint, Prettier, Vite and Node's test runner), their steps in its
check, and its layers and html checks ([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]).
How to use them: [[Building and Testing]].

## What comes over

- The tools, Prettier's settings, Node's test runner on TypeScript it strips with no build step, and Vite with
  module workers and no cross-origin isolation headers.
- ESLint's readable-name rules: three letters at least, but for the short names everyone reads at a glance.
- The TypeScript steps in `cargo xtask check`, beside the Rust ones, in No Shores' order.
- The layers check: imports read in every form, entry points, Node's modules and WebGL
  ([[The Client Has One-Way Layers]], [[Client Code Never Reaches Node]], [[No WebGL]]).
- The html check: the page, stylesheets, the refused page calls in their plainest spelling, and tests' aids
  ([[The Page Builds Its Few Elements in Known Places]]). Their tests come with both.

## What is better

- Every tool is pinned to one exact version.
- Each thread's code is typed with its own globals: the page's with the DOM, the game's with a worker's. The shared
  `platform` is typed in both projects, so it uses only what both have. One `tsc -b` checks every project.
- TypeScript is stricter from the first line: unchecked index access, exact optional properties, implicit returns,
  unused parameters and unchecked side-effect imports are all refused.
- ESLint reads the types: the type-checked preset, with promises left floating or misused, and switches that miss a
  case.
- Every client script sits in a layer, none beside them free of the rule, and a test holds the layers to one
  direction.
- The html check refuses a bridge file it lists that is no longer there.
- The check installs the tools itself when they are missing or behind the lock.
- The push guard runs Prettier, ESLint and the type check.
- A page's size and comments are checked as code's are.

## What stays behind

- No Shores' own layers and entry points, its Vite plugins, its scripts for the messages, WebAssembly, server, site
  and desktop app, and their packages: each comes with the part that needs it.
- The shares a part of the check is cut into: CI runs its four parts side by side, each whole ([[Running the Checks]]).
- The stylesheet read as text, which only No Shores' font used, and Vite's client types, which nothing reads.
