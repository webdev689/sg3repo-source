---
type: procedure
code:
  - tools/stargrim/checkpoint.py
  - tools/stargrim/test_checkpoint.py
---
# Stargrim Release Law

[[Every Approved Milestone Gets a Release Checkpoint]]. Recover the exact reviewed work even if the next session
starts with an empty workspace. Use [[Stargrim Reuse Law]] to identify the live path and assets.

## Resume and approve

1. Read [[Hand-off]], the private `Stargrim-Release-Ledger.md` and `Stargrim-SG3-Push-Log.md` where available.
   Fetch main and check open pull requests. Compare each head with the ledger. Keep unverified rows open.
2. Give each milestone a stable ID. Record the approval, exact scope, source revision, expected files, shared
   dependencies, art and pack keys, tests, live entry point and remaining work. Split later edits into a new revision.
3. At approval, preserve a recoverable copy outside scratch before moving on. Keep Git sources in incremental
   commits on a feature branch. Save unpublished sources, assets, test inputs, preview and restore steps in the
   private project library. Check byte lengths and SHA-256 digests. Preserve source even when a preview exists.
4. Restore into an empty folder and exercise the result. Record any missing inputs and keep the milestone open.
   Keep media and private records outside Git. Follow [[Checking the Stargrim Builds]] for staged assets.

Track each revision as developing, approved, packaged, integrated, pushed or merged. Distinguish a backed-up
preview from a working game feature. Record branch, commit, PR, CI and deployment evidence separately, since a
source package can reach GitHub before the game uses it. Never infer approval from a file name.

## Before pushing

Prepare a private JSON plan from the approved scope, independently of the final diff. Use a full Git base SHA.
List every added or modified path in `files`, every deletion in `remove` and other required tracked paths in
`requires`. For a rename list both sides. Use the keys in the art table and packs table for external dependencies.
For example, a client edit that depends on the armory catalog would have this shape.

```json
{
  "id": "example",
  "base": "<full reviewed base SHA>",
  "files": ["client/src/mission/arms/overlay.ts"],
  "remove": [],
  "requires": ["client/src/platform/armory.ts"],
  "art": ["mission/arms/catalog"],
  "packs": ["armory"]
}
```

From the repository root, review tracked, untracked and ignored paths. Commit only scoped changes. Run

```sh
python3 -B tools/stargrim/checkpoint.py record ../plan.json --out ../receipt.json --stage ../stage --cache ../packs
```

The check compares the entire committed change set against the plan and checks required paths. It reports ignored
output and stops on unexpected local files. It verifies the bytes of declared or changed art and packs and changed
delivery volumes. Supply source packs as individual files in the cache. Omit unused directories for code-only changes.
Correct missing dependencies at their source. Keep the receipt with the private checkpoint.

Check out that exact commit in a fresh directory, run the verifier there without `--remote`, then run the relevant
tests, build and `cargo xtask repo` per [[Running the Checks]]. Check live integration separately from fixture tests.
Record skipped checks with reasons. Preserve changes from other sessions.

## After pushing

Fetch the branch from origin. In a clean checkout of the fetched commit, set `branch` to its name.
Use the original receipt and asset directories.

```sh
python3 -B tools/stargrim/checkpoint.py verify ../receipt.json --remote "$branch" --stage ../stage --cache ../packs
```

Confirm the PR head, base and changed files. Record the Eastern time, branch, before and after SHAs, commit count
and PR in the private push log. Check the full CI run for that head and the patch notes check on the PR.
Repeat verification for any change of head. A receipt proves the named files and hashes, never a gameplay result.

Follow [[Integrating a ChatGPT Pull Request]]. Check the actual merged paths, assets and integration commit on
main, including any separate integration PR. Record deployment and asset publication separately. A green PR alone
cannot close an entry. On handoff, retain the next action and blocker for every open entry. Re-read the current
ledger before writing, preserve concurrent entries and use version checks. Keep public notes free of private links.
