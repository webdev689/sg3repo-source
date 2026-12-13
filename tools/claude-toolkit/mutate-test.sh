#!/bin/bash
# mutate.sh on a scratch file: a test that pins the passage kills the mutation, one that does not lets it survive, the
# file comes back whole with a fresh modification time either way, old text not in the file once is refused with the
# file untouched, and a saved copy left by a killed run refuses the next mutation until --restore writes it back.
# Exits non-zero naming what failed; check_tools.py runs it.
set -u
KIT=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
export MUTATE_DIR=$T/saved
fail() { echo "mutate-test: $1" >&2; exit 1; }
m() { bash "$KIT/mutate.sh" "$@" >/dev/null 2>&1; }
f=$T/code.rs; printf 'let a = 1;\nlet b = 2;\nlet b = 2;\n' >"$f"; whole=$(cat "$f"); touch -d '2001-01-01' "$f"
m "$f" 'let a = 1;' 'let a = 9;' -- grep -q 'a = 1' "$f"; [ $? = 0 ] || fail "a pinning test did not kill the mutation"
[ "$(cat "$f")" = "$whole" ] || fail "the file did not come back whole after a killed mutation"
[ "$(stat -c %Y "$f")" -gt "$(date -d '2001-01-02' +%s)" ] || fail "the file came back with its old modification time"
m "$f" 'let a = 1;' 'let a = 9;' -- true; [ $? = 1 ] || fail "a test that pins nothing did not let the mutation survive"
[ "$(cat "$f")" = "$whole" ] || fail "the file did not come back whole after a surviving mutation"
m "$f" 'let c = 3;' 'x' -- true; [ $? = 2 ] || fail "old text missing from the file was not refused"
m "$f" 'let a = 1;' 'x' -- false; [ $? = 2 ] || fail "a test failing before the swap was not refused"
MUTATE_DIR=$f m "$f" 'let a = 1;' 'x' -- true; [ $? = 2 ] || fail "a file that could not be saved was swapped"
m "$f" 'let b = 2;' 'x' -- true; [ $? = 2 ] || fail "old text in the file twice was not refused"
[ "$(cat "$f")" = "$whole" ] || fail "a refused mutation changed the file"
# A run killed mid-test leaves its saved copy: the next is refused, --restore writes the file back.
mkdir -p "$MUTATE_DIR"; cp "$f" "$MUTATE_DIR/$(realpath "$f" | sha1sum | cut -c1-16)"; echo broken >"$f"
m "$f" 'broken' 'x' -- true; [ $? = 2 ] || fail "a mutation over a copy never written back was not refused"
m --restore "$f" && [ "$(cat "$f")" = "$whole" ] || fail "--restore did not write the saved copy back"
m --restore "$f"; [ $? = 2 ] || fail "--restore with no saved copy was not refused"
echo "mutate-test: ok"
