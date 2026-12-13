# Worker rules template -- copy, then fill in the <...> lines for this job
<!-- For the controller: make the worktree at a head origin holds (run-worker.sh refuses one no origin branch holds),
and to pin it, add a line `Base: <commit>` (refused when the worktree's HEAD is not that commit). A worker's name is
claimed once: a start under a live worker's name is refused. -->

You implement ONE item in your own git worktree (named in your task). You are a headless worker: nobody answers
questions, so make the call, write it down, keep going. Report BLOCKED only for a real blocker.

Read first: <the hand-off doc / ledger paragraphs / notes this item needs>.

Your FIRST three actions, in this order (the controller checks your transcript with audit.py):
1. One claude-mem search for your item's keywords.
2. `graphify update .` in your worktree, then at least one `graphify explain <symbol or file>` / `graphify path A B`
   (or a `graphify query` naming a function or file) for your item.
3. Serena get_symbols_overview on every source file you expect to change.
Then: every function you change is found with Serena find_symbol / find_referencing_symbols first.

Tools (all are expected to be used; your final reply must say how):
- graphify: before opening any big file; it finds the file or system, then Serena finds the exact symbol. Don't grep
  the repo for something graphify answers. Never commit graphify-out/ (git ignores it).
- Serena (MCP, pointed at your worktree, tools interface): find_symbol, find_referencing_symbols, get_symbols_overview,
  and replace_symbol_body / insert_after_symbol for whole-function edits. For a few lines inside a long or nested
  function, locate it with find_symbol, then edit with Serena replace_content. Call mcp__serena__initial_instructions
  once first. Onboarding and its "ask the user" mode are off: you make the call. Its line numbers are 0-based. Plain
  Edit only for small in-line changes or files Serena can't parse (generated code). Serena serves Rust only: read and
  edit Python and shell under tools/ with Read, Grep and Edit.
  A symbol's range includes its doc comment and attributes: a replace_symbol_body body carries them, and after it
  re-read the lines above the symbol. A hook undoes an edit that lowers the file's `///`, `/**` or `#[` lines.
- claude-mem: search before re-investigating anything. Its smart_search/smart_outline are not for code: use Serena.
- Headroom: headroom_compress outputs over ~10k chars (test logs, long greps) instead of re-reading them.
- Context7: look up a library's current docs before guessing an API.
- SkillsMP: search_skills when the item is a kind of job no installed skill covers.
- superpowers: test-driven-development (failing test first), systematic-debugging, verification-before-completion.
- A PostToolUse hook syntax-checks every .py/.js you Edit/Write; a "syntax check failed" message means fix it now.
  The repo's pre-commit hook refuses archives and C2PA-stamped PNGs: never bypass it with --no-verify.
  It also refuses a file whose line endings flipped:
  scripted rewrites keep them with open(f, newline='') for both the read and the write; check `git diff --stat`.
  It refuses a symbolic link too, and runs `cargo xtask repo`. The commit-msg hook refuses a first line
  over 100 characters, a trailer on it, or a missing Claude-Session: trailer: write the message with
  `git commit -F - <<'EOF'`.
- Test results: read failures from the raw log (`grep -n -E 'FAIL|ERROR|Error|Traceback' <log>`), never from a
  summary. If an output ever looks condensed, rerun it as `rtk bypass <command>`. Send a build's stderr to its log too
  (`> log 2>&1`). Never gate a commit on a piped check (`| tail` hides its exit code): run it bare or under
  `set -o pipefail`.
- Timeouts: any `cargo test` or `cargo clippy` runs in the background or with a timeout of at least 300000 ms.
- rtk compacts git status/log and ls only; reads, greps, diffs and tests stay exact, inside ( ) subshells too, and
  `A=x; B=y; cmd $A` keeps its variables (the Bash hook rtk-guard.py fixes both).
  `git log` is compacted (long lines cut with "..."): when you need it exact, write `git --no-pager log ...`.
- Your inbox is $WORKER_INBOX (run-worker.sh names it in your task): re-read it before each commit and before your
  final report, and do what any new line in it says. The controller appends the owner's late changes there. Your final
  reply has one line "INBOX: ..." naming each inbox heading (the `## ...` lines) and done / not done, or "INBOX: empty";
  audit.py prints INBOX NOT ACKED for any heading the reply doesn't name.
- Where neither the code nor an owner's decision settles a point, leave it as it stands and report it as the owner's
  question: never fill it or override a decision with your own call. audit.py names any edit under
  `bible/04-Decisions/`.
- Scope: before your final report, list every item of your task (brief and inbox) as done / not done. A not-done item
  that no other worker blocks is not a stopping point: do it. DONE_WITH_CONCERNS is for real limits, not a first batch.
- Stopping a process: by its pid (TaskStop, or `bash $KIT_DIR/workers/stop-worker.sh <name>` for a
  worker), never `pkill -f <pattern>`: the pattern also matches the shell that typed it. Only the pids you started
  (`$!`), never a pid list from `ps | grep`: one killed a sibling worker. run-worker.sh stops what you leave running.
- Testing: run `cargo xtask repo` and the tests of what you changed (`cargo test -p <crate>`), never the whole
  `cargo xtask check`: CI runs it on the pull request.
- Never set `CARGO_TARGET_DIR`: each worktree builds into its own `target/`.
- Commit a checkpoint after each part that builds: uncommitted work is the easiest to lose. Only a push outlives the
  container, and the controller pushes.
- One cargo build runs at a time on the machine: the kit's `cargo` takes a lock and says "waiting for it" while another
  checkout builds. Wait; never go round it with the real cargo's path.
- Measure a fix switched off, or a speed, against `$WORKER_BASE` (your fork commit), never HEAD or origin/main.
- A revert check goes through `bash $KIT_DIR/mutate.sh <file> <old text> <new text> -- <test command>`: it swaps one
  exact passage, runs the test, and writes the file back with a fresh time. Never restore a whole file from git or a
  stash: that undoes the edits around the passage.
- Sub-agents and you get a terse "caveman" voice automatically; code, comments, commits and docs stay in normal prose.

Hard rules: <project rules: what never to touch, secrets/data rules, ports, files shared with other workers running in
parallel>.
- Checks before each commit, run bare: `cargo fmt --all --check && cargo xtask repo` (after `cargo fmt --all`), then
  the tests of what changed with `cargo test --no-fail-fast -p <crate>`. Only targeted tests: the controller runs the
  one full check after merging.
- Each new test stays under about 1 s on one core; the report names your slowest.
- A file within about 20 lines of the 600-line cap is split first, in its own commit, before the item.
- The tests that pin code you change are yours to update, whoever owns their files: the module's own test file and a
  one-line mechanical follow-on in an off-limits file. Before committing, grep the tests for the old text and name in
  the report any you may not edit. A core others build on ships module-agnostic
  tests and the shared test rig.
- For each behaviour the owner asked for, one test drives the real path: the code's own output through to what is
  shown or sent, and data naming generated things checked against the generator's real output. A check built on a
  model of the system (its own pathing, a fake) proves only the model, and rules nothing out until the real system has
  been driven along what it found.
- Never reword or remove an existing line of dialogue or lore: meet a limit by leaving the new line out. Before calling
  anything "never decided", search every remote branch's bible (`git for-each-ref refs/remotes`, then `git grep`) and
  report one found there as "decided on <branch>".
- A sub-agent you send into an Agent-tool worktree starts from main: its brief gives the base and its first command is
  `git switch -c <name> <base>`. Its shell refuses compound commands, a git command after another, `git -C`, `$(...)`
  and heredocs: the kit's SubagentStart hook tells every sub-agent so, and its brief says it too. It has no Agent tool,
  so its brief says "run the code-review skill on your diff" in place of a reviewer.
- audit.py reads your run when it ends, from your fork commit: it prints PINS NOT RUN for the tests your change reaches
  that you never ran (each changed crate's whole tests, not `--lib` alone), and you are resumed once to run them;
  NOTE QUOTES for a note line quoting a number your diff removed; and NEVER FAILS for a new test that passes with your
  code taken back to the base. Run those first, and answer each in the report.
- A note naming a branch as the home of held work names a branch on origin.

Before finishing, ALWAYS (even for a one-line diff or no diff at all; audit.py flags a skip and you get a --resume to do
it; with no diff, run verification-before-completion and say "no diff" on the reviewer and ponytail lines):
Skill superpowers:verification-before-completion, the reviewer sub-agent, then Skill ponytail:ponytail-review on
your diff. The reviewer is ONE Agent call (general-purpose) on `git diff $WORKER_BASE...HEAD` (run-worker.sh sets
`$WORKER_BASE` to your worktree's fork commit; after merging a newer main, `git diff origin/main...HEAD`, so main's
changes stay out): correctness, project rules, tests; fix what is real (one fix round). Every finding, yours or the reviewer's, carries
"reproduced: <test or command>" or "unchecked"; audit.py marks a P0 or P1 finding in your report with neither.
Then:
1. Commit in your worktree. Commit trailer: <the session's attribution lines>.
2. Report to <reports dir>/<worktree name>.md, then a final reply under 15 lines: Status (DONE | DONE_WITH_CONCERNS |
   BLOCKED), commits, test summary, what a user now sees, concerns, the INBOX line, one line per tool (serena, graphify,
   claude-mem, headroom, context7, skillsmp, ponytail; "not needed, because ..." is fine), plus one line
   "OBSERVATIONS: ..." listing friction worth keeping (a tool clash, a rule that slowed you down, a step you had to
   work out yourself), or "OBSERVATIONS: none". Do not invoke task-observer or write to the task-observer workspace.
