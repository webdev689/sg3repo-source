#!/usr/bin/env bash
# Whether main's commit is a merge that holds the very files of a pull request's head GitHub's own check has passed, as
# one does whose branch held the latest main: then checking them again says nothing new, and PASSED=true tells the job's
# later steps so. On any doubt, an answer that cannot be read among them, it says nothing, and the check runs. It runs
# too where a file its caches go by changed, as a pull request finds no caches but main's and its own.
set -uo pipefail
tree=$(git rev-parse --verify --quiet 'HEAD^{tree}') && head=$(git rev-parse --verify --quiet 'HEAD^2') &&
  [ "$(git rev-parse --verify --quiet "$head^{tree}")" = "$tree" ] &&
  git diff --quiet 'HEAD^1' HEAD -- Cargo.lock '*Cargo.toml' .cargo rust-toolchain.toml '*package-lock.json' \
    tools/install-flatc.sh .github/workflows/check.yml &&
  passed=$(gh api "repos/$GITHUB_REPOSITORY/commits/$head/check-runs?check_name=check" |
    jq --arg head "$head" '.check_runs | length > 0 and all(.app.slug == "github-actions" and .name == "check" and
      .head_sha == $head and .status == "completed" and .conclusion == "success")') &&
  [ "$passed" = true ] || { echo "Not known to have passed already: checked here."; exit 0; }
echo "These files passed the check already, as $head."
echo "PASSED=true" >> "$GITHUB_ENV"
