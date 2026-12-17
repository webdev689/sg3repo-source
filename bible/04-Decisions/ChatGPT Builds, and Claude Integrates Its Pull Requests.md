---
type: decision
date: 2026-12-17
status: in force
---
# ChatGPT Builds, and Claude Integrates Its Pull Requests

> "So. What in going to do is build within ChatGPT. And send their PRs over. You'll integrate, organize, settle the
> server infastructure, update documentation, rules and checks, look for any issues or bugs, etc
>
> This will be our workflow from now on"

As the first pull requests were readied:

> "So I want to make sure you keep all the work coming over intact. Dont make any design changes yourself as a lot is
> already established"

## What it settles

- The owner builds in ChatGPT, and ChatGPT's pull requests come to this repository.
- Claude integrates each one: organises it, settles the server infrastructure it needs, updates the documentation,
  the rules and the checks, and looks for issues and bugs.
- This is the workflow from now on.
- All the work that comes over is kept intact, and Claude makes no design changes to it: much of it is already
  established.

## Claude's calls

| Call | Where |
|---|---|
| A ChatGPT pull request is merged into the session's own branch, and integrated there in one pull request of its own; ChatGPT's branch is never pushed to | [[Integrating a ChatGPT Pull Request]] |

Links: [[Integrating a ChatGPT Pull Request]], [[The Current Rendering Pipeline Goes Away]], [[Recording a Decision]]
