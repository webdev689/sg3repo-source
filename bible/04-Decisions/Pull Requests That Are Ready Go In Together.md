---
type: decision
date: 2026-12-28
status: in force
---
# Pull Requests That Are Ready Go In Together

Each merge brings a round of checks and a deploy of its own, and three ready pull requests had been planned one after
the other. Asked whether Claude should make it its standard way of working to check pull requests that are ready
together, instead of one at a time, so that changes go live sooner:

> "Yed"

## What it settles

- **Pull requests that are ready at the same time go in as one**: on one branch, with one round of checks and one
  deploy.

## Claude's calls

| Call | Where |
|---|---|
| One that is not ready is left out, and never holds the others up. | [[Integrating a ChatGPT Pull Request]] |
| Each keeps its own commits, so that one can be taken out again without the others. | [[Integrating a ChatGPT Pull Request]] |
| Ready ones in two sessions stay in two pull requests, one after the other. | [[Sessions May Share ChatGPT's Work Once They Tell Each Other]] |
| How big such a batch may be was not asked: the toolkit still warns past 100 files. | `tools/claude-toolkit/pr-state.sh` |

Links: [[Claude Merges and Deploys Without Asking]], [[Integrating a ChatGPT Pull Request]]
