---
type: procedure
code:
  - tools/claude-toolkit/install-all.sh
  - tools/claude-toolkit/check-tools.sh
  - tools/claude-toolkit/hooks/kit-check.sh
---
# Using the Toolkit

How Claude uses the co-dev's toolkit in `tools/claude-toolkit/` ([[The Claude Toolkit]]). `CLAUDE.md` says when to
install it and what each session does at its start and end; this note says how to use each tool. The kit is kept as
its author ships it: the size, comments and assets checks skip it ([[Running the Checks]]).

## Running the kit

- The kit runs only in cloud sessions, where `CLAUDE_CODE_REMOTE` is `true`: it is built for their Linux containers.
  A cloud session that starts without the kit is told so before any work: `.claude/settings.json` runs
  `hooks/kit-check.sh` at each start.
- `CLAUDE.md` gives the install command. It installs the plugins, MCP servers and hooks, lays the git hooks in the
  clone, and ends with a check of every tool. Plugins and MCP servers it adds load in the next session; in the session
  that ran it, use a skill by reading its `SKILL.md` (`find ~/.claude/plugins/cache -path '*skills/<name>/SKILL.md'`).
  `cloud-setup-script.sh`, pasted into the environment's setup script, runs the install before Claude starts.
- After any change to the kit, run `bash tools/claude-toolkit/check-tools.sh --worker` and expect no FAIL line.
- Everything the install fetches is pinned: a commit's full hash, a version, or an archive by its SHA-256. A session
  holds the owner's keys, so what it runs is what was read when it was pinned. Bump a pin on purpose, after reading
  what changed.
- At a session's start, after each push, and before rewriting the hand-off, run `bash tools/claude-toolkit/pr-state.sh`.
  It prints each local branch's state against `origin/main`, fails on one that conflicts, and lists the open pull
  requests from GitHub. The hand-off lists none, and a session rewrites it only in its own pull request.
- Call its scripts as `bash x.sh` or `python3 x.py`.
- The repository is public: the task-observer's log stays in the session's `~/toolkit-data`, and is not saved to the
  repository.

## Tools

| Tool | How to use it |
|---|---|
| graphify | The code map. `graphify explain <symbol or file>` or `graphify path <A> <B>` for known names; `graphify query` only with a pointed question. Update it after every merge or commit. |
| Serena | MCP: `find_symbol`, `find_referencing_symbols`, `get_symbols_overview`, `replace_symbol_body`. graphify finds the file, Serena the exact symbol. |
| claude-mem | Search it before re-investigating anything. |
| Headroom | Compress big outputs with `headroom_compress`. `headroom learn` only suggests; a lesson goes in by hand once checked against `CLAUDE.md`. |
| Context7 | MCP: a library's current docs before guessing its API. |
| superpowers | brainstorming, writing-plans, test-driven-development, systematic-debugging, verification-before-completion, requesting-code-review. |
| ponytail | The smallest complete change, and a review before each merge. |
| Caveman | Sub-agents and workers only are terse; replies to the owner stay in full sentences. |
| rtk | Compacts `git status`, `git log` and `ls` only; reads, greps, diffs and tests stay exact. If an output looks cut, run it again as `rtk bypass <command>`. |
| Secret scan | `gitleaks git <checkout>` reads every commit for keys. The repository's `.gitleaks.toml` lets the game's item keys pass, which read like real ones, so anything it reports is to be looked into. The check runs it too ([[Running the Checks]]). |
| Shell lint | `shellcheck <script>`. |
| MarkItDown | `markitdown <file>` turns an uploaded PDF, Word, Excel or PowerPoint file into Markdown. |
| impeccable | The interface's design skill, for when there is an interface. |
| SkillsMP | Find a skill for a new kind of job. Needs the owner's key. |
| task-observer | Log each correction, tool clash or slow rule with its `new-observation.sh` into `$SHARED_DIR/task-observer`, never the repo. The owner approves every rule change at a review. |
| Commit guard | The clone's pre-commit hook refuses archives, C2PA-stamped PNGs, line-ending flips and symbolic links, then runs `cargo xtask repo`. Its commit-msg hook refuses a first line over 100 characters or holding a trailer, and in a cloud session a commit without its `Claude-Session:` trailer. Never bypass a hook with `--no-verify`. |
| Push guard | The clone's pre-push hook runs `cargo xtask repo`; `cargo fmt --check` and clippy when Rust, its config (`clippy.toml`, `rustfmt.toml`, `rust-toolchain.toml`, `.cargo/`) or a schema (`.fbs`) changed; `npm run format:check` when a file Prettier reads changed; and `npm run lint`, `npm run check:types` and the sound's stamp (`tools/sound/figures.test.ts`) when a script anywhere, a file of the client, the server or `shared/`, or the TypeScript config changed. It refuses the push at the first that fails, and refuses to push a commit that is not the worktree's `HEAD`. |
| Hook refresh | The clone's post-merge and post-checkout hooks lay the kit's hooks again from `origin/main` wherever they differ, so merging `main` brings its newer guards into the session. |
| Bash guard | `hooks/rtk-guard.py` refuses commands that did harm; each refusal says nothing in the command ran, and what to do instead. To wait on CI, subscribe to the pull request's activity and end the turn. |
| Question guard | `hooks/ask-guard.py` holds a question to the owner until a read-only check has passed it. |
| Workers | Headless `claude -p` sessions, each in its own worktree, for work that fans out: `workers/run-worker.sh`, with the brief built from `workers/brief-common-template.md`. |
