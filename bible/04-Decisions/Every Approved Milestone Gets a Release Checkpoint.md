---
type: decision
date: 2026-12-21
status: in force
---
# Every Approved Milestone Gets a Release Checkpoint

> "Question. Within long sessions, how can we ensure work is packaged correctly and pushed so nothing gets left behind"

The owner accepted durable backups at approval, incremental Git commits and pull requests, and a persistent ledger.

> "Lets do this now"

## What it settles

Preserve each approved revision while its sources are available. Reconcile the ledger on resume, before a push and
afterward. Confirm what reached main before closing a milestone. Follow [[Stargrim Release Law]].
