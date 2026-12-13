#!/bin/bash
# A revert check through one script: swaps one exact passage of a file, runs the test, and writes the file back.
# usage: bash mutate.sh <file> <old text> <new text> -- <test command...>
#        bash mutate.sh --restore <file>     (after a run that was killed before it wrote the file back)
# The file is saved to a path this script owns before the swap and written back from it after the test, whatever the
# test did, with a fresh modification time so cargo rebuilds it. Never the whole file from git or a stash:
# that undoes the edits around the passage. Exits 0 when the test fails on the mutation (KILLED: the test pins it),
# 1 when it passes (SURVIVED), 2 when refused: the old text missing or not once in the file, the test failing before
# the swap (a KILLED would mean nothing), or an earlier saved copy of the file never written back.
set -u
dir=${MUTATE_DIR:-${TMPDIR:-/tmp}/mutate}; mkdir -p "$dir"
saved() { echo "$dir/$(realpath "$1" | sha1sum | cut -c1-16)"; }
put_back() { [ -s "$2" ] || [ ! -s "$1" ] || return 1; cat "$2" >"$1" && touch "$1" && rm -f "$2"; }   # never from a lost copy
if [ "${1:-}" = --restore ]; then
  [ $# = 2 ] || { echo "usage: mutate.sh --restore <file>" >&2; exit 2; }
  copy=$(saved "$2")
  [ -f "$copy" ] || { echo "mutate: no saved copy of $2 to write back" >&2; exit 2; }
  put_back "$2" "$copy" && echo "mutate: $2 written back"; exit
fi
[ $# -ge 5 ] && [ "$4" = -- ] || { echo "usage: mutate.sh <file> <old text> <new text> -- <test command...>" >&2; exit 2; }
file=$1 old=$2 new=$3; shift 4
[ -f "$file" ] || { echo "mutate: no file $file" >&2; exit 2; }
copy=$(saved "$file")
[ ! -f "$copy" ] || { echo "mutate: an earlier mutation of $file was never written back: mutate.sh --restore $file" >&2; exit 2; }
python3 -I - "$file" "$old" <<'PY' || exit 2
import sys
n = open(sys.argv[1], newline='').read().count(sys.argv[2])
if n != 1: sys.exit(f"mutate: the old text is in {sys.argv[1]} {n} times, not once; nothing changed")
PY
"$@" >/dev/null 2>&1 || { echo "mutate: the test fails before any swap; fix it or the command first" >&2; exit 2; }
cp "$file" "$copy" && cmp -s "$file" "$copy" || { rm -f "$copy"; echo "mutate: $file could not be saved to $copy" >&2; exit 2; }
trap 'put_back "$file" "$copy"' EXIT
trap 'exit 130' INT TERM
python3 -I - "$file" "$old" "$new" <<'PY'
import sys
path, old, new = sys.argv[1:4]
text = open(path, newline='').read()
open(path, 'w', newline='').write(text.replace(old, new))
PY
touch "$file"
"$@"; code=$?
if [ "$code" = 0 ]; then echo "mutate: SURVIVED: the test passed with the mutation, so it does not pin that passage"; exit 1; fi
echo "mutate: KILLED: the test failed with the mutation (exit $code)"; exit 0
