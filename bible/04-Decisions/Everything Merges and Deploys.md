---
type: decision
date: 2026-12-16
status: in force
---
# Everything Merges and Deploys

Asked whether the cleanup could merge as one pull request past the 100-file limit, after its audit:

> "Merge and deploy everything"

## What it settles

- The cleanup merges as one pull request.
- The game goes live: its page, the accounts and the rooms deploy to Cloudflare.

## Claude's calls

| Call | Why |
|---|---|
| Each push to main deploys all three, and a deploy can be run by hand. | The site published on each push to main before; the rooms and accounts now go with it. |
| The page is built to play online in the rooms and accounts the same run deployed. | A page and the rooms it plays in never come from different commits. |
| The accounts' database is made by the first deploy, its id kept out of git. | Git holds the config's stand-in; a deploy needs nothing set by hand. |
| The page at stargrim.pages.dev is the one origin the accounts and the rooms let ask. | It is the game's page. |

The last call gives way to [[Stargrim's Website Is at stargrim.com, and the Game Is Played There]].

Links: [[Deploying]], [[Space Combat Goes, and the Codebase Is Cleaned Up for the Turn]],
[[Claude Merges and Deploys Without Asking]]
