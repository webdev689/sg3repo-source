#!/bin/bash
# One cargo build at a time on the machine. install-all.sh lays this as `cargo` in ~/.local/bin, ahead of
# ~/.cargo/bin on PATH, so every checkout, worker and Agent-tool sub-agent goes through it: a build, test, check,
# clippy, bench, doc or xtask first takes the lock CARGO_LOCK (/tmp/cargo-build.lock) and holds it until cargo ends; a
# second one waits, saying so. A cargo under the lock already runs at once: one started with CARGO_LOCK_HELD set
# (`cargo xtask check`'s own steps, which a locked cargo starts) or under a caller's `flock` of the lock. So do the
# other subcommands (fmt, metadata, tree; run, which would hold the lock as long as what it starts) and
# rust-analyzer's checks (`--message-format=json...`), which it repeats at each edit and drops when a newer one starts.
real=${CARGO_REAL:-$HOME/.cargo/bin/cargo}
sub=; for a in "$@"; do case $a in +* | -*) ;; *) sub=$a; break ;; esac; done
case $sub in
  b | build | t | test | c | check | clippy | bench | doc | xtask | nextest) ;;
  *) exec "$real" "$@" ;;
esac
case " $* " in *" --message-format=json"*) exec "$real" "$@" ;; esac
[ -z "${CARGO_LOCK_HELD:-}" ] || exec "$real" "$@"
lock=${CARGO_LOCK:-/tmp/cargo-build.lock}
# The repo checks run before every commit and build only xtask, so they take turns among themselves and never wait
# behind another checkout's long build or tests.
case " $* " in *" xtask repo "*) lock=$lock.repo ;; esac
# An ancestor `flock` naming the lock (whole, or relative to its own folder) holds it: waiting on it would never end.
pid=$PPID
while [ "$pid" -gt 1 ] && read -r stat 2>/dev/null </proc/"$pid"/stat; do
  if mapfile -d '' -t argv 2>/dev/null </proc/"$pid"/cmdline && [ "${argv[0]##*/}" = flock ]; then
    for a in "${argv[@]:1}"; do
      case $a in /*) ;; *) a=/proc/$pid/cwd/$a ;; esac
      [ "$a" -ef "$lock" ] && exec "$real" "$@"
    done
  fi
  stat=${stat##*) }; read -r _ pid _ <<<"$stat"
done
flock -n -o "$lock" true ||
  echo "cargo: another build holds $lock; waiting for it (one build at a time on the machine)" >&2
# -o: what cargo starts never inherits the lock, so a process outliving it cannot hold every later build.
CARGO_LOCK_HELD=1 exec flock -o "$lock" "$real" "$@"
