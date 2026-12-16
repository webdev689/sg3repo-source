---
type: decision
date: 2026-12-14
status: replaced
---
# The Testground Goes Live Beside the Testspace

Replaced by [[Space Combat Goes, and the Codebase Is Cleaned Up for the Turn]].

With the testspace published on each push to main:

> "I think we should get the the sessions testground on the same workflow"

## What it settles

- The testground is deployed, as the testspace is, by the same workflow.

Links: [[Testground]], [[Testspace]], [[The Testspace Goes Live on Cloudflare Pages]]

## Claude's calls

Each is the owner's to change.

| Call | Where |
|---|---|
| The testground is on the same site as the testspace, at `/testground/`; the site's root still sends to `/testspace/` | [[Testground]] |
| The deploy draws the figure itself, every body, move and layer, first person and the items, as `render.py --all` does | [[Testground]] |
| Each run starts from the figure the last one drew and keeps what it draws even when it is stopped, so the first, which draws it all, can take hours | [[Testground]] |
