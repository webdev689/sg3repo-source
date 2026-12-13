---
type: decision
date: 2026-12-13
status: in force
---
# No Shores' Toolkit and Checks Come Over to Stargrim

> "lets port over the toolsets next"

Told that No Shores has two, the Claude toolkit and the repo checks, and that the toolkit is the co-dev's work, so
porting it into this public repository publishes their scripts:

> "Port both toolkits now"

## What it settles

- The co-dev's Claude toolkit comes over, in `tools/claude-toolkit/`, published with the repository
  ([[The Claude Toolkit]]).
- No Shores' repo checks come over, as `cargo xtask check`, which CI runs on every pull request
  ([[The Repo Checks]]).
- Each comes over without what only No Shores used.

Links: [[Porting from No Shores]], [[Using the Toolkit]], [[Running the Checks]]
