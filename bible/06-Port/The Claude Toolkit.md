---
type: pick
status: ported
area: tooling
from:
  - tools/claude-toolkit/
  - .claude/settings.json
commit: 21f3122779106dd68a779512b04fe3e5fbfbebb3
---
# The Claude Toolkit

The co-dev's kit every Claude session works inside: its plugins and servers, its guards, its workers and its log of
friction ([[No Shores' Toolkit and Checks Come Over to Stargrim]]).

## What comes over

- The install and its check of every tool, the session-start hook that says when the kit is missing, and the
  cloud setup script.
- The guards: the Bash, question, syntax and Serena hooks, and the commit, message and push hooks, the push guard
  running this repository's quick checks.
- The workers and their audit, the task-observer with its pinned copy, and the branch and pull request scripts.

## What stays behind

- The game's picture, freeze and performance probes, the dungeon and encounter tools, and the numbers in flight:
  each reads No Shores' game.
- The guards for No Shores' deploys, renders and storage, and its rules template.
- The save of the friction log to a branch of the repository: this repository is public, so the log stays in the
  session.
- knip, the finder of dead TypeScript, until there is TypeScript.
