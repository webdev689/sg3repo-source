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

On 23 December, two changes that each passed alone had failed the checks together on `main` and stopped its deploy.
Asked whether to add a rule to check a pull request with the latest `main` before merging it, at the cost of another
round of checks whenever `main` has moved:

> "Yes"

## What it settles

- **Claude merges each of its pull requests into `main` once `cargo xtask check` passes in CI on its head**, and the
  deploy that follows goes live, without asking the owner each time.
- **CI passes with the latest `main` in the branch.** If `main` has moved, it is brought in and the checks run again
  before the merge.
- **The live game updates with every change**, though one that changes what the rooms are built of empties them. Any
  other leaves them up, with the missions under way ([[Deploying]]). Sign-in goes live with it.
- **Game design still goes to the owner**: a choice that is theirs is asked, one question at a time, as before.

## Claude's calls

| Call | Where |
|---|---|
| A pull request still holds each change, or all that are ready at once ([[Pull Requests That Are Ready Go In Together]]), and a merge still waits for CI on its head. | `CLAUDE.md`, [[Integrating a ChatGPT Pull Request]] |
| Each merge's deploy is checked live once it runs, as before. | [[Deploying]] |

Links: [[Everything Merges and Deploys]], [[ChatGPT Builds, and Claude Integrates Its Pull Requests]],
[[Four Lessons From Building the War Become Rules]]
