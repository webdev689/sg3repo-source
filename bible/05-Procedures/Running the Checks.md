---
type: procedure
code:
  - crates/xtask/src/main.rs
  - crates/xtask/src/checks/mod.rs
  - crates/xtask/src/checks/layers.rs
  - crates/xtask/src/checks/intro.rs
  - crates/xtask/src/checks/faces.rs
  - crates/xtask/src/checks/html.rs
  - crates/xtask/src/toolchain.rs
  - crates/xtask/src/shaders.rs
  - crates/xtask/src/schema.rs
  - crates/xtask/src/wasm.rs
  - tools/crawl/flat.ts
  - tools/crawl/orbit.ts
  - tools/crawl/run.ts
  - tools/crawl/scenes.ts
  - tools/crawl/shaders.ts
  - tools/crawl/standIn.ts
  - .cargo/config.toml
  - clippy.toml
  - .github/workflows/check.yml
  - .gitleaks.toml
  - tools/deploy/passed.sh
  - .github/workflows/art-tests.yml
  - .github/workflows/patch-notes.yml
  - tools/patch-notes/steNotes.ts
  - tools/words/breaches.ts
  - tools/words/gameWords.ts
  - tools/words/textLaws.ts
---
# Running the Checks

A change is done when `cargo xtask check` passes in CI on its pull request's head. CI runs it on every pull request, in
four parts side by side, and its job `check` passes only where all four did. Claude merges only once that one is green
on the head ([[Claude Merges and Deploys Without Asking]]): GitHub itself does not hold a merge back. On `main`, the
deploy runs it first, through `check.yml`, and deploys a commit only once it passes ([[Deploying]]). A merge that holds
the very files of its pull request's head, whose `check` GitHub's Actions passed, passes at once there: a branch with
the latest `main` in it merges so. On any doubt it is checked whole (`tools/deploy/passed.sh`), as is a merge that
changes what the caches go by, a lock file or `check.yml` among them, since a pull request finds no caches but `main`'s
and its own.

- `cargo xtask check`: the repo checks, then the messages' code (`cargo xtask schema`), the WebAssembly (`cargo xtask
  wasm`), and the toolchain's steps below. Its last line says passed or failed, and the commit it covered. `cargo xtask
  check <part>` runs one part alone, as each of CI's machines does: `rust` (the repo checks and Rust's steps),
  `typescript` (format, lints, types, the shaders and the builds), `tests` (the TypeScript's) or `pixels` (the moving
  pixels and the Python tools' tests); each makes the messages' code, and all but `rust` the WebAssembly. Clippy also
  refuses platform float maths, clocks, `HashMap` and `HashSet` ([[The Rules Agree to the Bit]]). `cargo xtask` runs
  with `--locked`, so a `Cargo.lock` behind its manifests fails every command, never rewritten.
- `cargo xtask repo`: the repo checks alone, in about 5 seconds, with no npm. Run it before every push; the toolkit's
  commit and push guards run it too ([[Using the Toolkit]]).
- `cargo xtask schema`: the messages' code from `crates/protocol`'s schemas, with the protocol's version, into
  `generated/messages`, its TypeScript rewritten into what Node runs, beside the rules' tick for the page
  ([[Messages]]). The protocol crate does not build without it, nor on code made from other schemas than its own or
  before a change to what the mission is built from. Its first run on a machine installs the pinned flatc into
  `target/flatc/`.
- `cargo xtask wasm`: the room's and the mission's WebAssembly, built for release into
  `generated/wasm`, each refused if it imports anything, outgrows its budget or holds a path of the machine that built
  it ([[The Doors Import Nothing]]).
- `cargo xtask shaders`: every shader the client compiles, validated as WGSL with WebGPU's capabilities alone, as
  WebGPU itself reports a broken one only as a warning. A shader's code is the constant named by `code` in its
  `createShaderModule` call, exported by the file that makes it or imported from there by name; Node runs the
  client's code for its value, and naga, the WGSL front end wgpu builds on, validates it, and again with each entry
  point's pipeline constants filled in, as Firefox does when it makes the pipeline. A call it cannot read is a
  failure, never passed over, and so is a bitwise operator beside another unparenthesised, which naga accepts and
  Chrome's Tint refuses.
- `npm run crawl`: the moving pixels ([[GPU Drawing]]). The game's own renderers draw the passage, the bridge with
  others' vessels in its windows, the wreck with a figure in it, the end wall of each of its bays, the finale's road
  before and after the Axis, a planet's yard, another's plants, a gravel road, a wet twin track, Sol Court, the galaxy
  chart and a person of the 2D layer in a headless Chrome, the eye moving by an eighth of a pixel at a time. It fails
  where more of a scene pops than `LIMITS` in `tools/crawl/run.ts` allows, a pop being a change of more than 72 of 255
  in one step, or where a scene is one flat colour, as nothing of it drew. Pictures of plates and seams stand in for the
  art, which is not in git, and Chrome's software GPU draws, so it needs no graphics card and takes about 15 seconds, a
  minute on CI's machines. Each scene and its pops are left in `target/crawl/` as pictures. It needs Chrome, found where
  it is usually installed or named in `CHROME`, and fails without it. A new renderer gets a scene of its own. It first
  has Chrome compile every shader the client makes (`shaders.ts`), as Chrome's own compiler refuses some that naga finds
  valid, such as a derivative taken after a return only some pixels take. It then reads back eight points of the orbit's
  worlds (`orbit.ts`): a region's color is its current holder's, and a ring draws past the air.
- `cargo xtask decisions`: the owner's decisions over the files a change touches, read before making it. A changed
  file leads to each note whose `code:` names it, and that note to the decisions it links.

## The toolchain's steps

They run in the order a failure is cheapest to read, and stop at the first that fails, naming the command that runs
it alone ([[Building and Testing]]). Each runs with Wrangler's metrics off and its fetches from Cloudflare off
(`WRANGLER_SEND_METRICS`, `CLOUDFLARE_CF_FETCH_ENABLED`), so the Workers' bundle needs no key and no network.

| Step | Command |
|---|---|
| install (TypeScript) | `npm ci`, only when `node_modules/` is missing or older than `package-lock.json` |
| install (desktop app) | `npm ci --prefix desktop --ignore-scripts`, the same in `desktop/`: Electron's types, without Electron |
| format (Rust) | `cargo fmt --all --check` |
| format (TypeScript) | `npm run -s format:check` |
| lints (Rust) | `cargo clippy --workspace --all-targets --features mission-wasm/operations --locked -- -D warnings`, with the field only `npm run survey` builds |
| lints (TypeScript) | `npm run -s lint` |
| types (TypeScript) | `npm run -s check:types` |
| shaders (valid WGSL) | `cargo xtask shaders`, run within the check |
| tests (Rust) | `cargo test --workspace --locked --no-fail-fast` |
| tests (TypeScript) | `npm run -s test` |
| moving pixels | `npm run -s crawl` |
| tests (Python) | `python3 -B -m unittest discover -s tools/stargrim -p 'test_*.py'`: the Stargrim builds' loader and the art's table, offline ([[Checking the Stargrim Builds]]) |
| build (Workers) | `npm run -s bundle`: each Worker bundled by Wrangler as a deploy bundles it (`--dry-run`), uploaded nowhere |
| build (panel) | `npm run -s build:panel`: the Discord bot's panel |
| build (client) | `npm run -s build` |

CI checks out the pull request's head, not the merge GitHub makes of it, so the verdict names the commit pushed. Each
part's machine installs Node 22.23.5 and runs `npm ci` before its part, and keeps the Rust builds and the pinned flatc
in caches: one of Rust's builds for `rust`, and one the other parts and the deploy share. The machine of `rust` first
reads every file for a key or a token with gitleaks, by the rules in `.gitleaks.toml`, and fails on one; a key added and
taken out again within a pull request it does not see ([[Using the Toolkit]]). The machine of `pixels` also gets
numpy; where it is missing, the Python test of Sol Court's crowd in its music is passed over.

## The tests of the real art

The game's art is not in git, so the client's tests that read it show as skipped in the check, one for each file, and
`client/src/platform/art.test.ts` refuses a file whose tests of the art would vanish without a word. The workflow
`art-tests` runs them on each pull request that changes the client, after each deploy of `main`, and by hand: it fetches
the art they read from where the live game plays it, about 180 MB, and holds each file to its hash. A pull request with
new art gets a warning and passes untested, as only its deploy puts the art there: read the run that follows the deploy.
On a machine with the staged builds ([[Checking the Stargrim Builds]]), run
`STARGRIM_REFERENCE=<staged builds> node --test <the test's file>`.

## The patch notes' check

A pull request's patch notes live in its description, which `cargo xtask check` never sees, so a workflow of their
own reads them each time the pull request opens, is edited or is pushed to: the patch notes, and the pull request's
title where they give none, against the rules of [[Patch Notes]] a machine can read (a sentence's and an item's
length, semicolons, -ing verb forms, contractions and complex verbs). It runs the pull request's own script with a
read-only token, the description and the title given it as data. `node tools/patch-notes/steNotes.ts <file>` checks a
draft.

## The game's words

One of the TypeScript tests reads every line a player reads or hears, and refuses one that breaks [[Plain Text]],
[[Dialogue]] or [[Terms]] where a machine can tell. `node tools/words/textLaws.ts` lists each breach with its place, and
`node tools/words/gameWords.ts <part of a path>` lists the lines themselves. It reads the client, the desktop app, the
shared code, the servers, the bot, the website, the launcher and its feed, the panel and the rules; not the words inside
the art, the films and the pictures.
The owner edits the lines on [[Using the Text Board|the text board]], which warns by the same laws (`breaches.ts`).
Two lines of the mission's own that no one hears are let pass, as the client says its own in their place.

After a change to any line a player reads or hears, run `node --test "tools/words/**/*.test.ts"` before the push. It
takes 15 seconds, and neither the push guard nor the tests beside the changed file read the line.

## What a test must reach

- **A mission's test plays on until the mission is over**, with the player going down on the way. One that stops at the
  win does not show that a won mission can end.
- **A change across the page, the rooms and the accounts** gets a test for each thing one of them must still know after
  another reconnects or restarts.
- **The tests run before a push** are those of what changed and of what uses it: where an exported function gives
  another result, the tests beside its callers run too.
- **A check outlasts the limit it is about**: one on a lost connection stays longer than the 30 seconds after which a
  silent player is let go. A shorter one says which limit it did not reach.
- **A live check names what the picture must show, and looks for it.** No errors is not the same as the right picture:
  where the picture is black or was not drawn, the report says so.

[[Four Lessons From Building the War Become Rules]] and [[Four Lessons on Checking Become Rules]] are why.

## The repo checks

| Check | What it refuses |
|---|---|
| layout | A top-level entry not on its list; a folder under `crates/` that is no crate, or a crate not named after its folder. |
| size | A source file over 600 lines, or a test file over 800 ([[Small Files]]); a page, a shader and SQL count as source, and a file is a test by its name. |
| intro | A shared file of the rules (`crates/mission/src`) or the page (`client/src`) that asks for the intro's steps at all. A `Step::`, a step compared by name, and `includes(run.step)`, `has(run.step)` or `[run.step]` each count, and so do those of a name the file gives the step (`const { step: s } = run`, `const s = run.step`); the intro's own files, listed in `checks/intro.rs`, are exempt ([[The Intro Stays Contained, and Its Systems Carry Over]]). `CEILINGS` in `checks/intro.rs` names the few files of `client/src/mission/scene/` that still ask and holds each to its count, which only falls. |
| faces | Text the client sets in a typeface other than the interface's three, or a fourth one loaded ([[Stargrim UI Consistency Law]]). What is painted on the wreck's walls and machines, and the developer's `?perf` readout, are exempt. |
| comments | A comment over 8 lines, one that carries history or points into the bible ([[Comments Say Why]]), and a comment line past 120 characters; in the code, a page, the `.wgsl` shaders, and the `.fbs`, `.sql`, `.sh`, `.toml`, `.yml`, `.jsonc` and `tsconfig*.json` files. |
| layers | A client script outside a declared layer, an import its layer may not make, an entry point imported by anything but an entry point ([[The Client Has One-Way Layers]]), Node's modules outside tests ([[Client Code Never Reaches Node]]), any import between `server/` and `client/` ([[The Server and the Client Never Import Each Other]]), an import of either from `shared/`, Node's modules in `shared/` outside its tests and their aids ([[Shared Code Imports Neither Side]]), and any mention of WebGL or a `getContext(` that does not name `'webgpu'` or `'2d'` itself ([[No WebGL]]). |
| html | A page that is more than one canvas and one module script, a stylesheet in the client, and a script that builds, styles or writes into the page's elements outside the bridge files the check lists ([[The Page Builds Its Few Elements in Known Places]]). |
| assets | A file over 1 MB, and media or builds outside `bible/Attachments/` ([[Generated Files Stay Out of Git]]). |
| crates | A crate not declared in `CRATES` or not a member of the workspace, a run-time dependency its entry does not allow, read as cargo reads the manifests (`cargo metadata`), a crate without the workspace's lints, a crate `CRATES` keeps off the standard library whose `lib.rs` does not say so or brings `std` back ([[The Rules Agree to the Bit]]), an attribute anywhere in a Rust file's code that allows unsafe code in a crate `CRATES` gives no reason for or outside every crate, a `#[path]` that takes a module's file from outside its crate, and a cargo configuration (`.cargo/config*`) that names `rustflags` or `cap-lints`, which could silence the workspace's lints. |
| vault | A link that resolves to no note, or names a heading its note lacks; a `code:` path outside the repository, one that does not exist or does not define its symbol, and a folder given a symbol; and a note's line past 120 characters ([[Notes Say How It Works Now]]). |
| note history | A note's line that tells history: an old value, an earlier plan ([[Writing Notes]]). |

The toolkit in `tools/claude-toolkit/` is kept as its author ships it: the size, comments and assets checks skip it.

## Adding to them

A new check comes with its tests, on made-up input beside it, and with the rule it holds. A new top-level folder is
added to the layout check's list, and a new crate to `CRATES`, in the change that makes it.
