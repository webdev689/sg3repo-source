---
type: decision
date: 2026-12-14
status: replaced
---
# The Testspace Goes Live on Cloudflare Pages

Replaced by [[Space Combat Goes, and the Codebase Is Cleaned Up for the Turn]].

Once the testspace was built:

> "merge and deploy the page"

Asked where the testspace page should live on the web, Cloudflare Pages or GitHub Pages, the owner chose:

> "Cloudflare Pages (Recommended)"

## What it settles

- The testspace page is deployed, on the web for anyone with its address.
- It is hosted on Cloudflare Pages.

Links: [[Testspace]], [[Starships Are Forged Like the Figure and Flown Freely, Arcade Style, Seen From Behind]],
[[The Testground Goes Live Beside the Testspace]]

## Claude's calls

Each is the owner's to change.

| Call | Where |
|---|---|
| Only the testspace goes live: the game's page, the testground, the rooms and the accounts stay undeployed; the testground since changed by [[The Testground Goes Live Beside the Testspace]] | [[Testspace]] |
| The site is published on each push to main, and built on each pull request without publishing | [[Testspace]] |
| The Cloudflare Pages project is named `stargrim`, and the site's root sends to `/testspace/` | [[Testspace]] |
| The deploy draws the ship's renders itself and keeps them until the forge or the palette changes | [[Testspace]] |
