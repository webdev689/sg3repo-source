#!/usr/bin/env bash
# The SessionStart hook names a review that started and did not finish, rather than offering a new one; with none in
# progress it offers the due review as before. check-tools runs it.
# usage: bash task-observer-start-test.sh [path to task-observer-start.py]
h=${1:-$HOME/.claude/hooks/task-observer-start.py}
ws=$(mktemp -d); trap 'rm -rf "$ws"' EXIT
d=$ws/skill-observations; mkdir -p "$d/observation-log"
printf -- '---\nid: 1\nstatus: open\n---\n' > "$d/observation-log/0001-a.md"
echo 2026-01-01 > "$d/last-review-date.txt"
say() { echo '{}' | TASK_OBSERVER_WORKSPACE=$ws python3 "$h"; }
echo 'completed 2026-01-01' > "$d/review-started.txt"
say | grep -q 'A review is due' || { echo "FAIL: no review offered with none in progress"; exit 1; }
echo 'started 2026-01-08' > "$d/review-started.txt"
o=$(say)
grep -q 'The review started 2026-01-08 has not finished' <<<"$o" ||
  { echo "FAIL: the unfinished review is not named"; exit 1; }
grep -q 'A review is due' <<<"$o" && { echo "FAIL: a new review is offered while one is unfinished"; exit 1; }
echo "ok: an unfinished review is named and not offered again; with none, the due review is offered"
