#!/bin/bash
# run-worker.sh's refusals before anything starts, in a scratch repository: a worktree at another commit than the
# brief's `Base:`, a HEAD no origin branch holds, and a name a live worker holds. Each exits as run-worker.sh says,
# naming why; none starts a worker. Exits non-zero naming what failed; check_tools.py runs it.
set -u
KIT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
fail() { echo "run-worker-test: $1" >&2; exit 1; }
git init -q --bare "$T/origin.git"; git init -q "$T/main"; cd "$T/main"
git config user.email test@example.invalid; git config user.name test; git remote add origin "$T/origin.git"
git commit -q --allow-empty -m pushed; git push -q origin HEAD:refs/heads/main 2>/dev/null; git fetch -q origin
pushed=$(git rev-parse HEAD); git commit -q --allow-empty -m local
mkdir -p "$T/wt"; git worktree add -q --detach "$T/wt/w1" "$pushed"; git worktree add -q --detach "$T/wt/w2" HEAD
# A refusal that breaks reaches these stand-ins, which fail loudly, never a live headless session.
mkdir -p "$T/bin"; for c in claude serena headroom; do printf '#!/bin/sh\necho "STARTED %s"; exit 99\n' "$c" > "$T/bin/$c"; done
chmod +x "$T/bin"/*
start() { PATH="$T/bin:$PATH" bash "$KIT/workers/run-worker.sh" "$T/wt/$1" "$T/brief" 2>&1; echo "exit $?"; }
printf 'The task.\nBase: %s\n' "$(git rev-parse HEAD)" > "$T/brief"
said=$(start w1); grep -q "is not the brief's Base" <<<"$said" && grep -q 'exit 2' <<<"$said" ||
  fail "a worktree at another commit than the brief's Base: was not refused: $said"
printf 'The task.\n' > "$T/brief"
said=$(start w2); grep -q 'no origin branch holds' <<<"$said" && grep -q 'exit 2' <<<"$said" ||
  fail "a HEAD no origin branch holds was not refused: $said"
mkdir -p "$T/wt/reports"; echo $$ > "$T/wt/reports/w1.pid"
said=$(start w1); grep -q 'a worker named w1 is running' <<<"$said" && grep -q 'exit 3' <<<"$said" ||
  fail "a name a live worker holds was not refused: $said"
[ "$(cat "$T/wt/reports/w1.pid")" = $$ ] || fail "a refused start touched the live worker's pid file"
echo "run-worker-test: ok"
