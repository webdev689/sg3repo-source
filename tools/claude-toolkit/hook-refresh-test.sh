#!/usr/bin/env bash
# Self-check for git-hooks/post-merge: in a scratch clone, a laid hook older than origin/main's is laid again (keeping
# its mode), one the install never laid stays absent, and an old branch checked out brings back no older guard.
set -eu
script="$(cd "$(dirname "$0")" && pwd)/git-hooks/post-merge"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git init -q --bare -b main "$tmp/origin.git"
git clone -q "$tmp/origin.git" "$tmp/clone" 2>/dev/null
cd "$tmp/clone"
git config user.email test@example.invalid
git config user.name test
git config push.negotiate false
mkdir -p tools/claude-toolkit/hooks tools/claude-toolkit/git-hooks
echo old >tools/claude-toolkit/hooks/rtk-guard.py && echo old >tools/claude-toolkit/git-hooks/pre-push
git add . && git commit -qm old && git branch old
echo new >tools/claude-toolkit/hooks/rtk-guard.py && echo new >tools/claude-toolkit/git-hooks/pre-push
git commit -qam new && git push -q origin main
export HOME="$tmp/home"
mkdir -p "$HOME/.claude/hooks"
echo old >"$HOME/.claude/hooks/rtk-guard.py"
echo old >.git/hooks/pre-push && chmod +x .git/hooks/pre-push
git checkout -q old
bash "$script" >/dev/null
[ "$(cat "$HOME/.claude/hooks/rtk-guard.py")" = new ] || { echo "FAIL: the Bash guard was not laid again"; exit 1; }
[ "$(cat .git/hooks/pre-push)" = new ] || { echo "FAIL: the pre-push hook was not laid again"; exit 1; }
[ -x .git/hooks/pre-push ] || { echo "FAIL: the pre-push hook lost its mode"; exit 1; }
[ ! -e "$HOME/.claude/hooks/serena-guard.py" ] || { echo "FAIL: a hook the install never laid was laid"; exit 1; }
[ -z "$(ls "$HOME/.claude/hooks" | grep -v '^rtk-guard.py$')" ] || { echo "FAIL: a temporary file was left"; exit 1; }
echo "hook-refresh-test: ok"
