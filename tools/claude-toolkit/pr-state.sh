#!/usr/bin/env bash
# Each local branch with commits not on origin/main: those commits, whether it merges cleanly with origin/main
# (git merge-tree), and whether origin holds its head. A pull request that conflicts with main starts no CI run, and CI
# is the only full check, so a conflict fails this script. Run it at a session's start, after each push and before
# rewriting the hand-off. It also warns:
#   ANOTHER SESSION  a branch's newest commit, here or on origin, carries another session's Claude-Session: trailer and
#                    is under PR_STATE_HOURS (6) old: ask before working on it;
#   TOO BIG          a branch whose diff against origin/main passes 100 files (the owner's limit);
#   BASE NOT MAIN    an open pull request that merges into another branch than main;
#   HAND-OFF         bible/Hand-off.md's line count, each "Open pull requests" entry whose pull request has merged
#                    ("Merge pull request #N" on origin/main), and each open pull request missing from that list.
# Git, plus one `gh api` REST read of the open pull requests (never `gh pr`, which a cloud session refuses). The pull
# requests' CI state comes from the GitHub tools, as the last line says.
set -u
git fetch -q origin main || echo "pr-state: could not fetch origin/main; comparing with the copy already here"
git rev-parse -q --verify origin/main >/dev/null || { echo "pr-state: FAILED, no origin/main to compare with"; exit 1; }
bad=0
me=${CLAUDE_CODE_REMOTE_SESSION_ID:-}; me=${me#cse_}; hours=${PR_STATE_HOURS:-6}; now=$(date +%s)
# shortcut: one page of 100 open pull requests; page on when the repository holds more.
pulls=$(gh api 'repos/{owner}/{repo}/pulls?state=open&per_page=100' \
  --jq '.[] | [.number, .head.ref, .base.ref, .title] | @tsv' 2>/dev/null) ||
  { echo "pr-state: the open pull requests could not be read (gh api); their checks below are skipped"; pulls=; }
# another_session <branch> <commit>: says so when the commit is recent and another session's.
another_session() {
  local when url
  IFS=$'\t' read -r when url < <(git log -1 --format='%ct%x09%(trailers:key=Claude-Session,valueonly,separator=%x20)' "$2")
  [ -n "$url" ] && { [ -z "$me" ] || [[ $url != *"session_$me"* ]]; } && [ $((now - when)) -lt $((hours * 3600)) ] &&
    echo "   ANOTHER SESSION: $1's newest commit ${2:0:12} ($(((now - when) / 60)) min ago) is $url's; ask before working on it"
}
for branch in $(git for-each-ref --format='%(refname:short)' refs/heads); do
  ahead=$(git rev-list --count "origin/main..$branch") || continue
  [ "$ahead" = 0 ] && continue
  echo "== $branch: $ahead commit(s) not on origin/main"
  git --no-pager log --format='   %h %s' "origin/main..$branch"
  git merge-tree --write-tree origin/main "$branch" >/dev/null 2>&1
  case $? in
    0) echo "   merges cleanly with origin/main" ;;
    1) echo "   CONFLICTS with origin/main: its pull request starts no CI run until origin/main is merged in"; bad=1 ;;
    *) echo "   could not test the merge with origin/main (git merge-tree --write-tree needs git 2.38)"; bad=1 ;;
  esac
  files=$(git diff --name-only "origin/main...$branch" | wc -l)
  [ "$files" -le 100 ] ||
    echo "   TOO BIG: $files files against origin/main, past the owner's 100; split it into pull requests of one change each"
  head=$(git rev-parse "$branch")
  another_session "$branch" "$head"
  if ! remote=$(git ls-remote origin "refs/heads/$branch"); then
    echo "   origin: could not be read"; bad=1
  elif remote=${remote%%$'\t'*}; [ -z "$remote" ]; then
    echo "   origin: no branch $branch (not pushed)"
  elif [ "$remote" = "$head" ]; then
    echo "   origin: holds its head ${head:0:12}"
  else
    echo "   origin: holds ${remote:0:12}, not its head ${head:0:12} (push it)"
    git fetch -q origin "refs/heads/$branch" 2>/dev/null && another_session "origin's $branch" FETCH_HEAD
  fi
done
while IFS=$'\t' read -r number _ base title; do
  [ -n "$number" ] && [ "$base" != main ] && echo "BASE NOT MAIN: #$number merges into $base, not main: $title"
done <<<"$pulls"
handoff=$(git rev-parse --show-toplevel)/bible/Hand-off.md
if [ -f "$handoff" ]; then
  echo "HAND-OFF: $(wc -l <"$handoff") lines"
  listed=$(awk '/^## /{open = ($0 == "## Open pull requests")} open' "$handoff")
  merged=" $(git log --format=%s origin/main | sed -nE 's/^Merge pull request #([0-9]+)([ :].*)?$/\1/p' | tr '\n' ' ') "
  for n in $(grep -oE '^- (Draft )?#[0-9]+' <<<"$listed" | grep -oE '[0-9]+'); do
    [[ $merged == *" $n "* ]] && echo "HAND-OFF STALE: #$n has merged; take its entry out of Open pull requests"
  done
  while IFS=$'\t' read -r number _ _ title; do
    [ -n "$number" ] && ! grep -qE "^- (Draft )?#$number\b" <<<"$listed" &&
      echo "HAND-OFF MISSING: #$number $title is open and not under Open pull requests"
  done <<<"$pulls"
fi
echo "pr-state: now read each pull request's CI state on that head with the GitHub tools; this script cannot see it"
exit $bad
