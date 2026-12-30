---
type: decision
date: 2026-12-22
status: replaced
---
# One Session at a Time Integrates ChatGPT's Work

Replaced by [[Sessions May Share ChatGPT's Work Once They Tell Each Other]].

Asked whether only one Claude session at a time should integrate ChatGPT's work, after two sessions had overlapped on
its pull requests and a merge had failed because another session had just changed the same lines:

> "One session at a time"

## What it settles

- While one session integrates ChatGPT's work, a pull request or a patch, no other session does.

## Claude's calls

| Call | Where |
|---|---|
| Before it starts, a session looks at the account's running sessions; where one is integrating ChatGPT's work, it leaves the work to that session and tells the owner | [[Integrating a ChatGPT Pull Request]] |

Links: [[Integrating a ChatGPT Pull Request]], [[ChatGPT Builds, and Claude Integrates Its Pull Requests]],
[[Each Session Checks What Else Is Running Before It Starts]]
