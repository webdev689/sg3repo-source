# Stargrim release checkpoints

Start each session with [the handoff](bible/Hand-off.md) and the [release procedure](bible/05-Procedures/Stargrim%20Release%20Law.md).
Read the current private Stargrim Release Ledger and SG3 push log where available. Compare them with open PRs, their
actual heads and main. Keep private files and links outside Git. If a record is unavailable, mark the gap and check
GitHub before relying on an earlier status.

- Follow [client instructions](client/AGENTS.md) for playable work and the reuse rules for all changes.
- For the guns drawn in code, start at [their guide](tools/guns/README.md).
- At each approval, preserve the exact sources, assets, tests and restore instructions outside scratch.
  Record the revision before starting the next milestone. Keep unfinished changes distinct.
- Before a push, check the reviewed path and asset plan with `tools/stargrim/checkpoint.py`.
  Verify from a fresh checkout, run the relevant tests and `cargo xtask repo`, and follow the existing PR workflow.
- After a push, verify the fetched head and tree, record the push, and check CI on that head.
  Track integration, merge and deployment independently. Preserve outstanding work in the handoff.
