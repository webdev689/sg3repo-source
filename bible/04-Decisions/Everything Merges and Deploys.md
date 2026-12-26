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
| Each push to main deploys the page and the accounts, and the rooms where what they are built of has changed. A deploy can be run by hand. | What is merged is what is played. A deploy of the rooms ends the missions under way in them, so one that changes nothing of theirs leaves them up ([[Deploying]]). |
| The page is built to play online with the accounts the same run deployed, in rooms of its own commit's build. | A page never plays in rooms built otherwise than its commit has them. |
| The accounts' database is made by the first deploy, its id kept out of git. | Git holds the config's stand-in; a deploy needs nothing set by hand. |
| The page at stargrim.pages.dev is the one origin the accounts and the rooms let ask. | It is the game's page. |

The last call gives way to [[Stargrim's Website Is at stargrim.com, and the Game Is Played There]].

Links: [[Deploying]], [[Space Combat Goes, and the Codebase Is Cleaned Up for the Turn]],
[[Claude Merges and Deploys Without Asking]]
