#!/usr/bin/env bash
# Install the full tool list in a fresh cloud workspace. Run first in every new session.
# Settings (environment variables, all optional): KIT_DIR (this folder), SHARED_DIR (persistent data: task-observer log,
# claude-mem save; default ~/toolkit-data), REPO_URL + REPO_DIR (clone your repo and pin Serena/graphify there),
# CONTEXT7_API_KEY, SKILLSMP_API_KEY. Keys stay in the environment only, never in files.
KIT_DIR=${KIT_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}; SHARED_DIR=${SHARED_DIR:-$HOME/toolkit-data}; export KIT_DIR SHARED_DIR
# Plugins and MCP servers load in the NEXT session; scripts (graphify, headroom learn, impeccable) work at once.
# Ends with check-tools.sh (one PASS/WARN/FAIL line per tool and per clash) and exits with its result, so a step that
# failed silently can't pass. Combined all-tools worker test: bash "$KIT_DIR/check-tools.sh" --worker
cd ~ || exit 1   # run from inside a mounted folder, the mount dropped the cwd mid-run and every later step failed silently
fails=0; trap 'r=$?; fails=$((fails+1)); echo "install-all: FAILED (exit $r) at line $LINENO: $BASH_COMMAND" >&2' ERR
# A step inside an && chain does not fire the ERR trap (a hash mismatch would pass unseen): such a chain ends in this.
failed() { fails=$((fails+1)); echo "install-all: FAILED: $1 (its download, SHA-256 check or install)" >&2; }
export no_proxy="${no_proxy:+$no_proxy,}localhost,127.0.0.1" NO_PROXY="${NO_PROXY:+$NO_PROXY,}localhost,127.0.0.1" npm_config_noproxy=localhost,127.0.0.1   # append: keep the environment's direct hosts
set -x
# The cloud Setup script runs with a bare PATH: make claude, node and ~/.local/bin tools (uv, serena, rtk) findable
export PATH="$HOME/.local/bin:/opt/claude-code/bin:/opt/node22/bin:$PATH"
# Every tool below is pinned (a commit's full hash, a version, or an archive's SHA-256): this script runs in every session
# that holds the owner's keys, so what it runs is what was read when it was pinned. Bump a pin on purpose, after reading
# what changed.
clone_at() { git init -q "$3" && git -C "$3" fetch -q --depth 1 "$1" "$2" && git -C "$3" checkout -q FETCH_HEAD; }   # url, commit, dir
command -v claude >/dev/null || npm install -g -q @anthropic-ai/claude-code
claude plugin install superpowers@anthropic-plugin-directory
ponytail_at='DietrichGebert/ponytail#96608e078b2d5ea607c5c3b8b5a54d1c1fba6846'
# A container that added it unpinned must drop that entry first: the CLI refuses a second source under one name.
claude plugin marketplace add "$ponytail_at" 2>/dev/null ||
  { claude plugin marketplace remove ponytail >/dev/null 2>&1; claude plugin marketplace add "$ponytail_at"; }
claude plugin install ponytail@ponytail
# claude-code-setup (Anthropic, official directory): one read-only skill, claude-automation-recommender, that scans a
# repo and recommends hooks, skills, MCP servers and subagents. No hooks, MCP servers or settings of its own.
claude plugin install claude-code-setup@anthropic-plugin-directory
# claude-mem keeps its store in ~/.claude-mem, which dies with the container: restore the project's saved copy first
# (a session saves it at the end with claude-mem-save.sh).
[ -f "$SHARED_DIR/claude-mem/claude-mem.tgz" ] && [ ! -f ~/.claude-mem/claude-mem.db ] && tar xzf "$SHARED_DIR/claude-mem/claude-mem.tgz" -C ~
npx -y claude-mem@15.19.0 install --provider claude </dev/null   # without a provider an agent shell only saves setup for later
# claude-mem's file-read gate denies a full-file Read of any file it has notes on and points to its own smart_outline:
# that clashes with exact reads and with Serena for symbols. Off; its search/memory stay on.
python3 -c "
import json, os
p = os.path.expanduser('~/.claude-mem/settings.json'); os.makedirs(os.path.dirname(p), exist_ok=True)
s = json.load(open(p)) if os.path.exists(p) else {}
s['CLAUDE_MEM_FILE_READ_GATE_ENABLED'] = 'false'; json.dump(s, open(p, 'w'), indent=2)
"
# impeccable: `npx impeccable install` downloads from impeccable.style, which this workspace's network blocks.
# Install its skill from GitHub instead; its engine comes from the npm registry on first use.
tmp=$(mktemp -d) && clone_at https://github.com/pbakaus/impeccable b49177d32788f2dc585c42831d845dacf1ebed2c "$tmp/impeccable" \
  && mkdir -p ~/.claude/skills && rm -rf ~/.claude/skills/impeccable \
  && cp -r "$tmp/impeccable/.claude/skills/impeccable" ~/.claude/skills/ && rm -rf "$tmp"
sh ~/.claude/skills/impeccable/scripts/impeccable telemetry off >/dev/null 2>&1 || true   # no usage beacon
# Its design hook reviews UI edits as they land; its manifest and consent live outside git, so they are set each session.
[ -z "${REPO_DIR:-}" ] || (cd "$REPO_DIR" && sh ~/.claude/skills/impeccable/scripts/impeccable hooks on >/dev/null)
# headroom-ai needs a newer PyYAML than Debian's, which pip cannot uninstall
pip install --break-system-packages -q --ignore-installed PyYAML==6.0.3
pip install --break-system-packages -q "headroom-ai[mcp,proxy]==0.44.0" &&   # [mcp] pins mcp<2; mcp 2.x breaks headroom mcp serve
 headroom mcp install --agent claude --proxy-url http://127.0.0.1:8786
# headroom_compress only shrinks output when Headroom's local proxy runs (else it stores the text uncompressed, "router:noop").
# 127.0.0.1 only, on a port of its own (8787, its default, is the rooms'), upload beacon off. JSON/structured output compresses; plain-text compression needs huggingface.co (blocked).
curl -s --noproxy '*' --max-time 2 http://127.0.0.1:8786/health >/dev/null || \
  (HEADROOM_BEACON=off nohup headroom proxy --host 127.0.0.1 --port 8786 --no-subscription-tracking >/tmp/headroom-proxy.log 2>&1 &)
pip install --break-system-packages -q graphifyy==0.9.111 && graphify install --platform claude
# user scope: without --scope it landed in local scope for the cwd only, invisible to threads in the local clone and workers
python3 -c "
import json, os
p = os.path.expanduser('~/.claude.json'); d = json.load(open(p)) if os.path.exists(p) else {}
for v in d.get('projects', {}).values(): v.get('mcpServers', {}).pop('skillsmp', None)   # old local-scope copies
json.dump(d, open(p, 'w'), indent=2)
"
claude mcp remove -s user skillsmp >/dev/null 2>&1 || true
# skillsmp.com/mcp needs a SkillsMP account (401 AUTH_REQUIRED without one). The key lives only in
# the environment variable SKILLSMP_API_KEY; the literal ${SKILLSMP_API_KEY} is expanded by Claude Code at connect time.
# set +x keeps the key out of the log: the test below would print it expanded.
set +x
if [ -n "${SKILLSMP_API_KEY:-}" ]; then
  claude mcp add --scope user --transport http skillsmp https://skillsmp.com/mcp --header 'Authorization: Bearer ${SKILLSMP_API_KEY}'
else
  echo "skillsmp: no SKILLSMP_API_KEY set; registered without auth (it will answer 401)"
  claude mcp add --scope user --transport http skillsmp https://skillsmp.com/mcp
fi
set -x
# The shared folder's repo is owned by another user id: that one repo is trusted, never every one on the machine.
if [ -n "${REPO_DIR:-}" ] && ! git config --global --get-all safe.directory | grep -qxF "$REPO_DIR"; then
  git config --global --add safe.directory "$REPO_DIR"
fi
# Left over from older setups: the markitdown MCP server (it needed mcp 2.x in its own env, and timed out at
# session start; the CLI below is what the rules use), the full caveman plugin (made the main session terse) and its marketplace.
claude mcp remove -s user markitdown >/dev/null 2>&1 || true
claude plugin uninstall caveman@caveman >/dev/null 2>&1 || true; claude plugin marketplace remove caveman >/dev/null 2>&1 || true

# --- Serena, Caveman, rtk, MarkItDown ---
# Serena: symbol-level code navigation/editing over language servers (find_symbol, find_referencing_symbols,
# replace_symbol_body). MCP server, loads next session. Pinned to the local clone of the shared repo when there is one, else the session cwd.
uv tool install -q git+https://github.com/oraios/serena@0cef825f802d5323f8cb4bda3a5af52bf704770f
# Work happens in a local clone (REPO_DIR, default ~/<repo name>); Serena and graphify are pinned there.
# Set REPO_URL to have it cloned here; with neither set, Serena follows the folder the session starts in.
serena_proj=${REPO_DIR:-}
if [ -n "${REPO_URL:-}" ]; then
  serena_proj=${serena_proj:-$HOME/$(basename "${REPO_URL%.git}")}
  [ -d "$serena_proj/.git" ] || git clone -q "$REPO_URL" "$serena_proj"
fi
if [ -n "$serena_proj" ] && [ -d "$serena_proj/.git" ]; then
  # "n" answers the extra-server prompts, which abort without a terminal.
  [ -f "$serena_proj/.serena/project.yml" ] || yes n | serena project create $(bash "$KIT_DIR/serena-languages.sh" "$serena_proj") "$serena_proj"
  grep -qx '.serena/' "$serena_proj/.git/info/exclude" || echo '.serena/' >> "$serena_proj/.git/info/exclude"   # never committed
  # A clone made for one branch fetches only that branch, so origin/main never moves and a check against it compares
  # a branch with its own base. Keep main's tracking ref fetched.
  git -C "$serena_proj" config --get-all remote.origin.fetch | grep -qE 'refs/heads/(\*|main):' ||
    git -C "$serena_proj" config --add remote.origin.fetch '+refs/heads/main:refs/remotes/origin/main'
  serena_where="--project $serena_proj"
else
  serena_where="--project-from-cwd"
fi
# Serena 2.x defaults to a REPL interface (only initial_instructions + serena_repl): --agent-interface tools gives the
# named tools (get_symbols_overview, find_symbol, find_referencing_symbols, replace_symbol_body ...) the rules use.
# Its base modes include "interactive" (tells the agent to ask the user): replaced by editing + no-onboarding, since
# threads and workers make the call themselves.
serena start-mcp-server --help >/dev/null 2>&1   # creates ~/.serena/serena_config.yml on first run
python3 -c "
import os, re
p = os.path.expanduser('~/.serena/serena_config.yml')
if os.path.exists(p):
    s = open(p).read()
    open(p, 'w').write(re.sub(r'^base_modes:\n(?:- .*\n)*', 'base_modes:\n- editing\n- no-onboarding\n', s, flags=re.M))
"
claude mcp remove -s user serena >/dev/null 2>&1 || true
claude mcp add --scope user serena -- serena start-mcp-server --context=claude-code $serena_where --open-web-dashboard false --agent-interface tools
# Caveman (JuliusBrussee/caveman): terse voice for SUB-AGENTS only, via our own SubagentStart hook.
# The main session stays in normal prose (the owner reads it), so the full caveman plugin (which turns the main session terse) is not installed.
tmp=$(mktemp -d) && clone_at https://github.com/JuliusBrussee/caveman 9b243662ff98d392bc0a95b865a554583d71be75 "$tmp/caveman" \
  && mkdir -p ~/.claude/caveman ~/.claude/hooks && cp "$tmp/caveman/skills/caveman/SKILL.md" ~/.claude/caveman/ && rm -rf "$tmp"
cat > ~/.claude/hooks/caveman-subagent.py <<'EOF'
import json, os, re, sys
sys.stdin.read()
p = os.path.expanduser('~/.claude/caveman/SKILL.md')
if not os.path.exists(p): sys.exit(0)
body = re.sub(r'\A---.*?---\s*', '', open(p, encoding='utf-8').read(), flags=re.S)
note = ('\n\nScope: you are a sub-agent. Your report goes to the main Claude, never straight to the user. '
        'Keep code, comments, commits, docs, ledger and memory files, and anything a person will read in normal prose.')
# The Agent tool's isolation worktree has a stricter shell than the session that sends a sub-agent there, which the
# sender cannot see from its side: every sub-agent is told it here, so no brief has to remember it.
note += ('\n\nIn an Agent-tool isolation worktree (.claude/worktrees/agent-*): it starts from main, so your first command '
         'is `git switch -c <name> <base>` with the base your brief names. Its shell refuses compound commands: run '
         'one plain command per call, and one git command per call with no `git -C`, no `$(...)` and no heredoc; '
         'put anything longer in a script in your scratchpad and run it alone; write files with the Write tool.')
print(json.dumps({'hookSpecificOutput': {'hookEventName': 'SubagentStart', 'additionalContext': 'CAVEMAN MODE ACTIVE (sub-agent only)\n\n' + body + note}}))
EOF
# rtk (rtk-ai/rtk, Apache-2.0 edition): PreToolUse hook that compacts noisy Bash output (git status/log, ls, find).
# Code reads, greps and diffs stay exact (config below); test and build commands are never rewritten. Its v1.2.0 archive
# is checked here against the hash its release listed when pinned, not against a list the same release could replace.
case "$(uname -m)" in
  x86_64) rtk_target=x86_64; rtk_sum=a28407dc13038bdc9c2a1f5a047b0c636e0c1d495b15523576e2adb992a06a17 ;;
  aarch64) rtk_target=aarch64; rtk_sum=9786c61dbbea704e1468ee7060930d3b45b67f79ba2babfb73463e85340628d9 ;;
  *) rtk_target=unknown; rtk_sum=none ;;
esac
tmp=$(mktemp -d) && curl -fsSL -o "$tmp/rtk.tgz" \
  "https://github.com/rtk-ai/rtk/releases/download/v1.2.0/rtk-oss-$rtk_target-unknown-linux-musl.tar.gz" \
  && echo "$rtk_sum  $tmp/rtk.tgz" | sha256sum -c --quiet - && tar -xzf "$tmp/rtk.tgz" -C "$tmp" rtk \
  && mkdir -p ~/.local/bin && install -m 755 "$tmp/rtk" ~/.local/bin/rtk && rm -rf "$tmp" \
  && rtk init -g --auto-patch || failed rtk
# One cargo build at a time on the machine: the kit's cargo (cargo-lock.sh) in ~/.local/bin, ahead of ~/.cargo/bin.
mkdir -p ~/.local/bin && install -m 755 "$KIT_DIR/cargo-lock.sh" ~/.local/bin/cargo
mkdir -p ~/.config/rtk && cat > ~/.config/rtk/config.toml <<'EOF'
# Code reads, searches and diffs pass through untouched; only status/log/ls noise is compacted.
# find stays exact too: rtk's find silently skipped .worktrees/, out/ and .serena/, so a search could miss files.
[hooks]
# diff, wc, pytest, jq, curl and git with -C / -c / --no-pager / log -p / stash show were condensed too
# (found by check-tools.sh): all exact now. git push too: it showed a refused push as "Everything up-to-date".
# rtk ignores this list inside ( ) subshells; rtk-guard.py (below) puts it back.
exclude_commands = ["find", "grep", "rg", "cat", "head", "tail", "sed", "git diff", "git show", "git blame", "git -C", "git -c", "git --no-pager", "git log -p", "git log --patch", "git stash show", "git format-patch", "diff", "wc", "pytest", "jq", "curl", "make", "cargo test", "go test", "docker logs", "git push"]

[telemetry]
enabled = false
EOF
# Syntax hook: after Edit/Write, parse .py (no .pyc) and node --check .js; silent unless the file is broken.
cp "$KIT_DIR/hooks/syntax-check.py" ~/.claude/hooks/syntax-check.py
# rtk guard: runs rtk's rewrite, then keeps NAME=... assignments
# and excluded commands inside ( ) exact, and restores graphify-out/ before git pull/rebase/merge.
cp "$KIT_DIR/hooks/rtk-guard.py" ~/.claude/hooks/rtk-guard.py
# Serena guard: undoes a replace_symbol_body / insert_before_symbol that drops doc comments or attributes.
cp "$KIT_DIR/hooks/serena-guard.py" ~/.claude/hooks/serena-guard.py
# Question guard: refuses a question to the owner until a read-only check has passed it (CLAUDE.md, "Verify before
# claiming").
cp "$KIT_DIR/hooks/ask-guard.py" ~/.claude/hooks/ask-guard.py
# Register the caveman sub-agent hook, the syntax, Serena and question hooks, and put the rtk guard in rtk's place
# (idempotent).
python3 - <<'EOF'
import json, os
p = os.path.expanduser('~/.claude/settings.json')
s = json.load(open(p)) if os.path.exists(p) else {}
guard = 'python3 ~/.claude/hooks/rtk-guard.py'
pre = s.setdefault('hooks', {}).setdefault('PreToolUse', [])
seen = False
for e in pre:
    keep = []
    for h in e.get('hooks', []):
        if h.get('command') in ('rtk hook claude', guard):
            if seen:
                continue                       # drop duplicates
            h['command'], seen = guard, True
        keep.append(h)
    e['hooks'] = keep
pre[:] = [e for e in pre if e.get('hooks')]
if not seen:
    pre.append({'matcher': 'Bash', 'hooks': [{'type': 'command', 'command': guard}]})
serena = 'mcp__serena__replace_symbol_body|mcp__serena__insert_before_symbol'
for ev, cmd, matcher in (('SubagentStart', 'python3 ~/.claude/hooks/caveman-subagent.py', None),
                         ('PostToolUse', 'python3 ~/.claude/hooks/syntax-check.py', 'Edit|Write|MultiEdit'),
                         ('PreToolUse', 'python3 ~/.claude/hooks/serena-guard.py', serena),
                         ('PostToolUse', 'python3 ~/.claude/hooks/serena-guard.py', serena),
                         ('PreToolUse', 'python3 ~/.claude/hooks/ask-guard.py', 'AskUserQuestion')):
    hooks = s.setdefault('hooks', {}).setdefault(ev, [])
    if not any(h.get('command') == cmd for e in hooks for h in e.get('hooks', [])):
        e = {'hooks': [{'type': 'command', 'command': cmd, 'timeout': 60 if matcher else 10}]}
        if matcher:
            e['matcher'] = matcher
        hooks.append(e)
# MCP_TIMEOUT: Serena/Headroom need over the 30 s default to connect; the cloud env var was missing once and Serena timed
# out. RTK_SUPPRESS_HOOK_WARNING: rtk-guard replaces rtk's own hook, and rtk otherwise prints
# "No hook installed, run rtk init" into command output.
for k, v in (('MCP_TIMEOUT', '120000'), ('RTK_SUPPRESS_HOOK_WARNING', '1')):
    s.setdefault('env', {}).setdefault(k, v)
json.dump(s, open(p, 'w'), indent=2)
EOF
# task-observer (rebelytics, pinned 56e89071): logs task friction and tool clashes to
# $SHARED_DIR/task-observer for review. Workers get TASK_OBSERVER_ROLE=worker from run-worker.sh.
# The repository is public, so its log is never saved to it: it lasts as long as the container.
bash "$KIT_DIR/task-observer/install.sh"
# The repository's Rust toolchain (rust-toolchain.toml), installed once here: parallel workers each installing it raced.
[ -z "${REPO_DIR:-}" ] || [ ! -f "$REPO_DIR/rust-toolchain.toml" ] || (cd "$REPO_DIR" && rustup toolchain install)
# gitleaks, the secret scanner (`gitleaks git <repo>` reads every commit), and shellcheck, the shell linter for the
# audits: each release archive checked against the SHA-256 read from its own download when pinned, as rtk's is.
case "$(uname -m)" in
  x86_64) gl_target=x64; gl_sum=79a3ab579b53f71efd634f3aaf7e04a0fa0cf206b7ed434638d1547a2470a66e
    sc_target=x86_64; sc_sum=8c3be12b05d5c177a04c29e3c78ce89ac86f1595681cab149b65b97c4e227198 ;;
  aarch64) gl_target=arm64; gl_sum=b4cbbb6ddf7d1b2a603088cd03a4e3f7ce48ee7fd449b51f7de6ee2906f5fa2f
    sc_target=aarch64; sc_sum=12b331c1d2db6b9eb13cfca64306b1b157a86eb69db83023e261eaa7e7c14588 ;;
  *) gl_target=unknown; gl_sum=none; sc_target=unknown; sc_sum=none ;;
esac
tmp=$(mktemp -d) && curl -fsSL -o "$tmp/gitleaks.tgz" \
  "https://github.com/gitleaks/gitleaks/releases/download/v8.30.0/gitleaks_8.30.0_linux_$gl_target.tar.gz" \
  && echo "$gl_sum  $tmp/gitleaks.tgz" | sha256sum -c --quiet - && tar -xzf "$tmp/gitleaks.tgz" -C "$tmp" gitleaks \
  && mkdir -p ~/.local/bin && install -m 755 "$tmp/gitleaks" ~/.local/bin/gitleaks && rm -rf "$tmp" || failed gitleaks
tmp=$(mktemp -d) && curl -fsSL -o "$tmp/shellcheck.txz" \
  "https://github.com/koalaman/shellcheck/releases/download/v0.11.0/shellcheck-v0.11.0.linux.$sc_target.tar.xz" \
  && echo "$sc_sum  $tmp/shellcheck.txz" | sha256sum -c --quiet - && tar -xJf "$tmp/shellcheck.txz" -C "$tmp" \
  && mkdir -p ~/.local/bin && install -m 755 "$tmp/shellcheck-v0.11.0/shellcheck" ~/.local/bin/shellcheck && rm -rf "$tmp" \
  || failed shellcheck
# MarkItDown: turn uploaded PDF/Word/Excel/PowerPoint files into Markdown: `markitdown file.xlsx > file.md`
pip install --break-system-packages -q "markitdown[pdf,docx,xlsx,pptx]==0.1.7"
# Context7 (Upstash): current docs for libraries and tools. Needs mcp.context7.com allowed in the
# cloud environment's network settings; skipped quietly until then.
if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 https://mcp.context7.com/mcp)" != "000" ]; then
  # The free anonymous tier runs out of monthly quota: put a key in the environment variable CONTEXT7_API_KEY
  # (cloud environment settings; never in files). set +x keeps the key out of the log.
  set +x
  claude mcp remove -s user context7 >/dev/null 2>&1 || true
  if [ -n "${CONTEXT7_API_KEY:-}" ]; then
    # Literal ${CONTEXT7_API_KEY}: Claude Code expands it from the environment when it connects, so the key never lands in ~/.claude.json.
    claude mcp add --scope user --transport http context7 https://mcp.context7.com/mcp --header 'CONTEXT7_API_KEY: ${CONTEXT7_API_KEY}'
  else
    echo "context7: no CONTEXT7_API_KEY set; using the anonymous tier (monthly quota)"
    claude mcp add --scope user --transport http context7 https://mcp.context7.com/mcp
  fi
  set -x
else
  echo "context7: mcp.context7.com not reachable (allow it in the environment's network settings); skipped"
fi

# --- Commit guard, then the check ---
# OmniRoute (AI gateway) is opt-in and NOT installed here: never in the API path without the owner's yes.
# Git hooks in the local clone (worktrees share them): pre-commit refuses zips, C2PA-stamped PNGs, line-ending
# flips, symbolic links and a failing `cargo xtask repo`; commit-msg a joined first line or a missing session trailer;
# pre-push a failed quick check or a commit that is not the worktree's HEAD; post-merge and post-checkout lay these
# and the Claude hooks above again from origin/main, so a session that merges main runs main's guards.
if [ -d "${serena_proj:-/nonexistent}/.git" ]; then
  for h in pre-commit commit-msg pre-push post-merge post-checkout; do
    cp "$KIT_DIR/git-hooks/$h" "$serena_proj/.git/hooks/$h" && chmod +x "$serena_proj/.git/hooks/$h"
  done
fi
set +x
trap - ERR
[ "$fails" -gt 0 ] && echo "install-all: $fails install command(s) failed (see FAILED lines above); the check below shows which tools it hit"
bash "$KIT_DIR/check-tools.sh"
rc=$?
# The session that ran this install never sees the plugins and MCP servers it added.
echo "install-all: this session can't call newly installed plugin Skills or MCP servers. For a Skill, read its SKILL.md"
echo "  (find ~/.claude/plugins/cache -path '*skills/<name>/SKILL.md') and follow it; hand Serena/claude-mem work to a worker."
[ "$fails" -gt 0 ] && exit 1
exit $rc
