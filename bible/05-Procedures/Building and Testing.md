---
type: procedure
code:
  - package.json
  - tsconfig.json
  - tsconfig.base.json
  - tsconfig.page.json
  - tsconfig.worker.json
  - tsconfig.node.json
  - tsconfig.page-tests.json
  - tsconfig.worker-tests.json
  - tsconfig.server.json
  - vite.config.ts
  - eslint.config.js
  - .prettierrc.json
  - crates/xtask/src/toolchain.rs
---
# Building and Testing

How to install the client's tools, run the game in a browser, build it and test it ([[The TypeScript Toolchain]]).
The Rust side is cargo's own. [[Running the Checks]] says what a change must pass.

## Install

- Node 22.19 or newer, as `package.json` asks: from 22.18 Node runs a test's TypeScript with no build step, and
  Wrangler's tools ask for 22.19.
- `npm ci` once, and again whenever `package-lock.json` changes. `cargo xtask check` runs it itself when
  `node_modules/` is missing or older than the lock.
- The generated code before any `npm run`, `npm test` included: `cargo xtask schema` and `cargo xtask wasm`, or one
  `cargo xtask check`, which makes both. The client, the rooms and the shared code import `generated/`, which git
  does not hold; make it again whenever a schema or the rules change.

## Run, build, test

| Command | What it does |
|---|---|
| `npm run dev` | Serves `client/` with Vite on a local address; open it in a browser with WebGPU. |
| `npm run build` | Builds the client into `dist/`, which git ignores. |
| `npm run build:panel` | Builds the Discord bot's panel into `target/served/panel/`, as a deploy serves it. |
| `npm run bundle` | Bundles each Worker as a deploy would, into `target/workers/`, and uploads nothing. |
| `npm run accounts` | Applies the accounts' migrations to a local D1 and serves the accounts with Wrangler on `http://127.0.0.1:8788`. |
| `npm run rooms` | Serves the rooms with Wrangler on `http://127.0.0.1:8787`; beside `npm run accounts`, they redeem its tickets. |
| `npm test` | Runs every `*.test.ts` in `client/`, `server/`, `shared/`, `site/`, `desktop/`, `tools/company/`, `tools/crawl/`, `tools/deploy/`, `tools/patch-notes/`, `tools/site/`, `tools/freesound/`, `tools/sound/`, `tools/survey/` and `tools/words/`, those of the fleet-watch simulator in `tools/fleet-lab/` and those of the guns' kit in `tools/guns/` that draw in no browser, with Node's own test runner. `node tools/guns/kit/straight.test.cjs` needs Playwright and is run by hand. |
| `npm run survey` | Builds the look-round of [[Operations]]' regions into one file, `target/survey.html`. |
| `npm run crawl` | Whether any scene's pixels crawl as the eye moves ([[Running the Checks]]). |
| `npm run panel` | Serves the bot's panel with Vite, at `/panel/`. |
| `npm run bot` | Applies the bot's migrations to a local D1 and serves the bot with Wrangler on port 8789, for a panel on this machine ([[The Discord Bot]]). |
| `npm run desktop` | Builds the desktop app and opens it with Electron; `npm run desktop:build` only builds it ([[The Desktop App]]). |
| `npm run check:types` | `tsc -b`, then the desktop app's own: each TypeScript project, checked with the globals of the place its code runs. |
| `npm run lint` | ESLint, with the types: floating promises, missed switch cases, short names, no `/// <reference>`. |
| `npm run format` | Prettier lays out every file it reads; `npm run format:check` only checks. |

Vite and Node strip the types without checking them, so a build or a test run proves nothing about types:
`npm run check:types` does.

## Play

- **Alone**: `npm run dev`, and open the address it prints. The game starts its own room on a thread of its own; W,
  A, S, D, the arrows or a pad's left stick walk the player's body. `?perf` shows the readout, with the room's lag.
- **Online, on this machine**: `npm run accounts` and `npm run rooms`, each in a terminal of its own, then `npm run dev`
  and open its address with `?rooms=ws://127.0.0.1:8787&accounts=http://127.0.0.1:8788`. Each browser profile is a
  guest of its own. Two tabs of one profile, once it keeps a session, are one player: the room keeps the newer and
  closes the older ([[The Connection]]).
- A browser that runs WebGPU only behind a flag needs it on. Headless Chromium draws with SwiftShader given
  `--enable-unsafe-webgpu --enable-features=Vulkan --use-vulkan=swiftshader --use-angle=vulkan
  --enable-unsafe-swiftshader --use-webgpu-adapter=swiftshader`.

## The TypeScript projects

| Project | Holds | Globals |
|---|---|---|
| `tsconfig.page.json` | `client/src/page`, `client/src/platform`, the bot's panel (`site/panel`), and the pages of the sound's bench and board (`tools/sound/`), the text board (`tools/words/`) and the survey (`tools/survey/`) | The DOM |
| `tsconfig.worker.json` | `client/src/game`, `gpu`, `mission`, `music`, `net`, `rules`, `room`, `speech`, `platform`, the crawl check's scenes (`tools/crawl/`) and the survey's worker (`tools/survey/`) | A worker's |
| `tsconfig.page-tests.json` | The tests of `page`, `platform` and the bot's panel, and the survey's build, checks and tests (`tools/survey/`) | The DOM and Node's |
| `tsconfig.worker-tests.json` | The tests of `game`, `gpu`, `mission`, `music`, `net`, `rules`, `room` and `speech`, and `tools/company/` | A worker's and Node's |
| `tsconfig.server.json` | `server/`, but its tests, the aids only tests reach and the scripts a deploy runs | Cloudflare's Workers' (`@cloudflare/workers-types`) |
| `tsconfig.node.json` | The server's tests, the aids only they reach (`*ForTests.ts`), the scripts a deploy runs (`server/bot/application.ts`, `server/rooms/build.ts`), the website's picture tool and tests (`tools/site/`), the crawl check's runner and tests (`tools/crawl/`), the laws on the game's text and the text board, but its page (`tools/words/`), the launcher's tests, the deploy's tests (`tools/deploy/`), `shared/`, the patch notes' tools (`tools/patch-notes/`), the Freesound search (`tools/freesound/`), the sound's measure and its check (`tools/sound/`, but the bench), `vite.config.ts`, `eslint.config.js` | Node's, with WebAssembly's from `shared/nodeWebAssembly.d.ts` |

- `tsconfig.json` lists the six, and `tsconfig.base.json` holds what they share: `strict`,
  `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noUnusedLocals`,
  `noUnusedParameters`, `noFallthroughCasesInSwitch`, `noImplicitOverride`, `noUncheckedSideEffectImports`, and only
  erasable syntax, so Node can strip it.
- `platform` is in both threads' projects, so it compiles only while it uses neither the DOM nor a worker's globals.
- `shared/` is compiled in each project that imports it: the Workers', a worker's and Node's. Node's types hold no
  `WebAssembly`, so `shared/nodeWebAssembly.d.ts` names the little of it the shared code uses, for that project alone.
- A Worker imports a `.wasm` file as its compiled module (`server/rooms/wasm.d.ts`).
- WebGPU's types come with TypeScript's own DOM and worker libraries.
- The Workers are typed with `@cloudflare/workers-types`, not `wrangler types`, whose output is a generated file of
  some 17,000 lines ([[Generated Files Stay Out of Git]], [[Small Files]]).
- Imports name a file with its `.ts` ending, as Node needs to run it.

## Tests

- A test sits beside its code as `<name>.test.ts`, written with `node:test` and `node:assert/strict`: one behaviour
  per test, named for it.
- A test is typed with the globals of the thread its code runs in, and Node's, so it cannot lean on the other
  thread's.
- No browser is faked wholesale: a test gives the code the little it reads, by hand.
- GPU code is checked in a browser with WebGPU; the pure parts around it are tested here.
- A shader's code is a constant, exported by the file that makes it and named in its `createShaderModule` call, so
  `cargo xtask shaders` can validate it ([[Running the Checks]]).
- Server tests run on `node:sqlite` in memory, made by the real migrations; Node 22 runs it with no flag, with an
  experimental warning.

## Versions

| Tool | Version |
|---|---|
| TypeScript | 6.0.3 |
| typescript-eslint | 8.75.0 |
| ESLint | 10.17.0 |
| Vite | 8.4.2 |
| Prettier | 3.10.2 |
| `@types/node` | 22.20.8 |
| Wrangler | 4.173.1 |
| `sharp`, which Wrangler brings too | 0.35.5 |
| `@cloudflare/workers-types` | 5.20261210.1 |
| `flatbuffers` (the page's runtime) | 25.9.23, the version of flatc and the Rust crate |
| Node in CI | 22.23.5, through `actions/setup-node` pinned by its commit |

- Every tool is pinned to one exact version, and the lock pins what each brings, so every machine and CI run the
  same tools. A bump is a change of its own, made after reading what changed.
- TypeScript stays on 6.0 while typescript-eslint takes TypeScript only below 6.1; it moves to 7 once
  typescript-eslint supports it.
- `@types/node` follows Node 22, the Node CI runs, so a test cannot lean on what Node 22 lacks.
