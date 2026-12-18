---
type: decision
date: 2026-12-18
status: in force
---
# Stargrim's Website Is at stargrim.com, and the Game Is Played There

The owner, on what comes next:

> "I plan to port the website, bot, launcher, etc and redesign them for stargrim"

> "Website first"

> "I also have the domain ready"

Asked what the domain is and whether it is already on the Cloudflare account:

> "No you'll need to set it up. It's stargrim.com"

Asked where players play the game once stargrim.com is live, offered "The site at stargrim.com and the game under
stargrim.com/play/, as No Shores does with its domain. The accounts and rooms accept stargrim.com. A guest who played
at stargrim.pages.dev starts fresh there, menu settings too; a registered account signs in and keeps its progress.":

> "stargrim.com/play/ (Recommended)"

## What it settles

- No Shores' website, Discord bot and launcher come over, redesigned for Stargrim, the website first.
- Stargrim's website is at `stargrim.com`, and Claude sets the domain up.
- The game is played at `stargrim.com/play/`. The accounts and the rooms accept `stargrim.com`.
- A guest who played at `stargrim.pages.dev` starts fresh at `stargrim.com`, menu settings too; a registered account
  signs in there and keeps its progress.

## Claude's calls

Each is the owner's to change.

| Call | Why |
|---|---|
| The deploy adds `stargrim.com` to the Cloudflare account and prints the nameservers the owner sets at the domain's registrar, once. | Only the registrar can point the domain at Cloudflare, and no registrar key is kept. |
| Until `stargrim.com` answers, the game stays at `stargrim.pages.dev`; once it does, `stargrim.pages.dev` sends players to `stargrim.com/play/`. | The game is never unplayable during the move, and no stale copy is left behind. |

Links: [[Deploying]], [[Everything Merges and Deploys]]
