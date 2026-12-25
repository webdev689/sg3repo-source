#!/bin/bash
# cargo-lock.sh over a stand-in cargo that logs its start and end: two tests at once run one after the other, the
# second saying it waits; fmt, a cargo under the lock already, rust-analyzer's JSON check and the repo checks run beside
# a build, and two repo checks take turns. A cargo under a caller's `flock` of the lock (its path whole, or relative to
# the caller's folder) runs at once; one under a flock of another file still waits. Exits non-zero naming what failed;
# check_tools.py runs it.
set -u
KIT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
fail() { echo "cargo-lock-test: $1" >&2; exit 1; }
printf '#!/bin/bash\necho "start $1" >>%q\nsleep 0.3\necho "end $1" >>%q\n' "$T/log" "$T/log" >"$T/cargo"
chmod +x "$T/cargo"
export CARGO_REAL=$T/cargo CARGO_LOCK=$T/lock
c() { bash "$KIT/cargo-lock.sh" "$@"; }
c test one 2>/dev/null & first=$!; sleep 0.1
c test two 2>"$T/said" & second=$!; wait "$first" "$second"
[ "$(tr '\n' ' ' <"$T/log")" = "start test end test start test end test " ] ||
  fail "two tests at once overlapped: $(tr '\n' ' ' <"$T/log")"
grep -q 'waiting for it' "$T/said" || fail "the second build did not say it waits"
for beside in "fmt --all" "+nightly check --message-format=json-diagnostic-rendered-ansi" "CARGO_LOCK_HELD=1 test" \
  "xtask repo"; do
  : >"$T/log"; c build 2>/dev/null & held=$!; sleep 0.1
  case $beside in CARGO_LOCK_HELD=1*) CARGO_LOCK_HELD=1 c test ;; *) c $beside ;; esac 2>/dev/null; wait "$held"
  [ "$(head -2 "$T/log" | cut -d' ' -f1 | tr '\n' ' ')" = "start start " ] || fail "\"$beside\" waited for a build"
done
: >"$T/log"; c xtask repo & first=$!; sleep 0.1; c xtask repo 2>/dev/null & second=$!; wait "$first" "$second"
[ "$(cut -d' ' -f1 "$T/log" | tr '\n' ' ')" = "start end start end " ] || fail "two repo checks at once overlapped"
: >"$T/log"
{ timeout 10 flock -o "$CARGO_LOCK" bash "$KIT/cargo-lock.sh" test &&
  (cd "$T" && timeout 10 flock -o lock bash -c "cd / && bash '$KIT/cargo-lock.sh' test"); } 2>/dev/null ||
  fail "a cargo under a caller's flock of its lock waited on it"
[ "$(grep -c '^start' "$T/log")" = 2 ] || fail "a cargo under a caller's flock of its lock did not run"
: >"$T/log"; c build 2>/dev/null & held=$!; sleep 0.1
flock -o "$T/other" bash "$KIT/cargo-lock.sh" test 2>/dev/null; wait "$held"
[ "$(tr '\n' ' ' <"$T/log")" = "start build end build start test end test " ] ||
  fail "a cargo under a flock of another file went beside a build: $(tr '\n' ' ' <"$T/log")"
echo "cargo-lock-test: ok"
