---
type: decision
date: 2026-12-18
status: in force
---
# Claude Merges and Deploys Without Asking

> "Merge and deploy. You dont have to keep on asking me."

The owner's word as the pull request that dropped the accounts' old alias was ready.

On 22 December, asked whether the live game should update once a day or with every change, as each update empties the
rooms and sends anyone playing back to their last checkpoint:

> "Every change"

## What it settles

- **Claude merges each of its pull requests into `main` once `cargo xtask check` passes in CI on its head**, and the
  deploy that follows goes live, without asking the owner each time.
- **The live game updates with every change**, though each update empties the rooms. Sign-in goes live with it.
- **Game design still goes to the owner**: a choice that is theirs is asked, one question at a time, as before.

## Claude's calls

| Call | Where |
|---|---|
| A pull request still holds each change, and a merge still waits for CI on its head. | `CLAUDE.md`, [[Integrating a ChatGPT Pull Request]] |
| Each merge's deploy is checked live once it runs, as before. | [[Deploying]] |

Links: [[Everything Merges and Deploys]], [[ChatGPT Builds, and Claude Integrates Its Pull Requests]]
