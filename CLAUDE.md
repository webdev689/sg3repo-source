# CLAUDE.md

Stargrim, the owner's game. Everything about it is in the Obsidian vault `bible/`: start at `bible/Home.md`, and
`bible/Hand-off.md` says where the work stands.

## Musts

- **Release checkpoints.** Follow `bible/05-Procedures/Stargrim Release Law.md` on resume, approval and handoff.
  Reconcile the reviewed plans, GitHub heads, external art and remaining work before marking a release complete.
- **Reuse approved systems.** Follow `bible/05-Procedures/Stargrim Reuse Law.md` for every feature and port.
  Verify the source, the live connection and the regression test before signing off.
- **The owner sets the vision.** Never invent game design. Record a decision only once the owner makes it, in the
  owner's words (`bible/05-Procedures/Recording a Decision.md`). When a choice is the owner's, ask: one question at a
  time, in what the player sees or does.
- **ChatGPT builds; Claude integrates.** The owner builds in ChatGPT and sends its pull requests over; Claude
  integrates each, keeping all of it intact and changing none of its design
  (`bible/05-Procedures/Integrating a ChatGPT Pull Request.md`).
- **What No Shores already has comes over whole, without asking**; only Stargrim's own game design goes to the owner
  (`bible/05-Procedures/Porting from No Shores.md`). Each comes over smaller and better organised than it was.
- **No bloat.** Every file has one job and sits where the vault's layout says. Delete what nothing uses.
- **Done means `cargo xtask check` passes in CI on the pull request's head**
  (`bible/05-Procedures/Running the Checks.md`). Before a push, run `cargo xtask repo` and the tests of what changed
  and of what uses it; the toolkit's push guard refuses a push whose quick checks fail.
- **A pull request for each change, and one for all that are ready at once**
  (`bible/04-Decisions/Pull Requests That Are Ready Go In Together.md`). Claude merges it into `main` once CI passes on
  its head with the latest `main` in it, without asking
  (`bible/04-Decisions/Claude Merges and Deploys Without Asking.md`). If `main` has moved, bring it into the branch and
  let CI pass again first. Sessions take turns: once a big change is ready to merge, its session asks the others to
  hold their merges, and tells them when it is in.
- **Verify before claiming.** Say "tested offline" or "tested live"; reproduce a cause before stating it, else call it
  unchecked.
- **The repository is public.** No keys, tokens or personal details in any file or commit; keys live only in the
  repository's GitHub Secrets.

## Every session

The toolkit runs only in a cloud session, where `CLAUDE_CODE_REMOTE` is `true`. On the owner's own computer, skip
steps 1 and 3; read and rewrite the hand-off all the same.

1. From the repo root: `KIT_DIR=$PWD/tools/claude-toolkit REPO_DIR=$PWD bash tools/claude-toolkit/install-all.sh`.
   Read any FAIL line it prints.
2. Read `bible/Home.md`, `bible/Hand-off.md` and `bible/05-Procedures/Using the Toolkit.md`, and run
   `bash tools/claude-toolkit/pr-state.sh` for the open pull requests, which the hand-off does not list. Before resuming
   work from the hand-off or starting a new change, list the account's running sessions; if one names the same branch,
   plan or work, stop and ask. Tell each session whose work is near yours which files you take, and which number if
   you add a migration to the accounts' database.
3. Run `graphify update .`, then task-observer's scan:
   `bash ~/.claude/skills/task-observer/scripts/session-start-scan.sh ${SHARED_DIR:-$HOME/toolkit-data}/task-observer`.
4. At the end: `bash tools/claude-toolkit/claude-mem-save.sh`, then `headroom learn --project .` (it only suggests:
   keep a lesson only once checked against this file), then `bash tools/claude-toolkit/held-branches.sh` (push each
   branch it lists, or say it will be lost) and `bash tools/claude-toolkit/pr-state.sh`. If the session's work has a
   pull request, rewrite `bible/Hand-off.md` in it, as things will stand once it merges; a session with no pull
   request of its own leaves the hand-off as it is.

## Commands

- `cargo xtask check`: the check CI runs, both languages. `cargo xtask repo`: only the repo checks.
- `cargo xtask shaders`: every shader the client compiles, validated as WGSL; a step of `cargo xtask check`.
- `npm run crawl`: whether any scene's pixels crawl as the eye moves; a step of `cargo xtask check`.
- `cargo xtask schema`: the messages' code into `generated/`, which the protocol crate needs before any other cargo
  build; after a clone, and whenever a schema or the rules change. `cargo xtask wasm`: the WebAssembly.
- `npm run dev`: the client in a browser with WebGPU, after `npm ci` once and the generated code (`cargo xtask schema`
  and `cargo xtask wasm`, or one `cargo xtask check`), which the client, the rooms and their tests import.
- `npm run accounts`: the accounts on the loopback address, with a local D1.
- `npm run rooms`: the rooms on the loopback address, beside `npm run accounts`, whose tickets they redeem.
- `npm run panel`: the Discord bot's panel in a browser, at `/panel/`; `npm run bot`: the bot on the loopback address,
  which a panel on this machine talks to.
- The game in `npm run dev` plays alone; with the accounts and the rooms up, its address with
  `?rooms=ws://127.0.0.1:8787&accounts=http://127.0.0.1:8788` plays it online on this machine.
