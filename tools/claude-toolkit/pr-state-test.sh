#!/usr/bin/env bash
# Self-check for pr-state.sh: in a scratch clone, a pushed branch that merges cleanly passes, and one that conflicts
# with origin/main and was never pushed fails with both said. Another session's recent commit is ANOTHER SESSION (this
# session's own is not), a branch past 100 files is TOO BIG, and with the one gh api read stubbed, a pull request into
# another branch is BASE NOT MAIN and the hand-off's merged and missing entries are named.
set -eu
script="$(cd "$(dirname "$0")" && pwd)/pr-state.sh"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git init -q --bare -b main "$tmp/origin.git"
git clone -q "$tmp/origin.git" "$tmp/clone" 2>/dev/null
cd "$tmp/clone"
git config user.email test@example.invalid
git config user.name test
git config push.negotiate false
echo one >file && git add file && git commit -qm one && git push -q origin main
git switch -qc clean && echo other >other && git add other && git commit -qm clean && git push -q origin clean
git switch -q main && git switch -qc clash && echo two >file && git commit -qam clash
git switch -q main && echo three >file && git commit -qam three && git push -q origin main
# A branch another session committed to minutes ago, past 100 files; and main's merge of pull request #7.
git switch -qc theirs && echo theirs >theirs && git add theirs &&
  git commit -qm theirs -m "Claude-Session: https://claude.ai/code/session_other"
git switch -q main && git merge -q --no-ff theirs -m "Merge pull request #7 from o/theirs" && git push -q origin main
git commit -q --allow-empty -m "Merge pull request #6: a title after a colon" && git push -q origin main
git switch -q theirs && echo more >more && git add more &&
  git commit -qm more -m "Claude-Session: https://claude.ai/code/session_other"
git switch -q main && git switch -qc big && mkdir many && for i in $(seq 101); do echo "$i" >"many/$i"; done &&
  git add many && git commit -qm many
mkdir -p bible && printf '# Hand-off\n\n## Open pull requests\n\n- #7 Merged since\n- #6 Merged too\n- #8 Still open\n\n## Next\n\n- #9 in Next\n' \
  >bible/Hand-off.md
# The one gh api read, stubbed: #8 is listed, #9 is not, and #10 merges into another branch.
mkdir "$tmp/bin" && printf '#!/bin/sh\nprintf "8\\tclean\\tmain\\tStill open\\n9\\tx\\tmain\\tNot listed\\n10\\ty\\tclean\\tStacked\\n"\n' \
  >"$tmp/bin/gh" && chmod +x "$tmp/bin/gh"
git switch -q clean
out=$(CLAUDE_CODE_REMOTE_SESSION_ID=cse_mine PATH="$tmp/bin:$PATH" bash "$script") &&
  { echo "FAIL: a conflict did not fail the script"; exit 1; }
for want in "== clean: 1 commit(s)" "merges cleanly" "origin: holds its head" "== clash: 1 commit(s)" \
  "CONFLICTS with origin/main" "origin: no branch clash" "GitHub tools" \
  "ANOTHER SESSION: theirs's newest commit" "TOO BIG: 101 files" "BASE NOT MAIN: #10 merges into clean" \
  "HAND-OFF: 11 lines" "HAND-OFF STALE: #7 has merged" "HAND-OFF STALE: #6 has merged" "HAND-OFF MISSING: #9 Not listed"; do
  grep -qF "$want" <<<"$out" || { echo "FAIL: missing \"$want\" in:"; echo "$out"; exit 1; }
done
for never in "ANOTHER SESSION: clean" "HAND-OFF STALE: #8" "HAND-OFF MISSING: #8" "TOO BIG: 1 "; do
  ! grep -qF "$never" <<<"$out" || { echo "FAIL: \"$never\" said in:"; echo "$out"; exit 1; }
done
# This session's own commit is no other session's.
mine=$(CLAUDE_CODE_REMOTE_SESSION_ID=cse_other PATH="$tmp/bin:$PATH" bash "$script" || true)
! grep -qF "ANOTHER SESSION" <<<"$mine" || { echo "FAIL: the session's own commit was called another's"; exit 1; }
echo "pr-state-test: ok"
