---
type: pick
status: ported
area: architecture
from:
  - server/bot/
  - site/src/panel/
  - site/panel/index.html
  - tools/botCommands.ts
  - .github/workflows/bot.yml
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# The Discord Bot and Its Panel

No Shores' Discord bot and its panel, ported and given Stargrim's look at the owner's ask: "Lets now move onto the
discord bot, giving everything a proper design pass for stargrim. You should have access to all our logos also"
([[What No Shores Already Has Comes Over Whole, Without Asking]]). How it works here: [[The Discord Bot]].

## What comes over

- The Worker, its Gateway, its D1 and its pictures' bucket, every module No Shores' server runs, the panel's API and
  its Discord sign-in, with their tests and migrations. The patch notes module comes with the rest of the patch notes
  ([[The Patch Notes]]).
- The panel, its composer, previews and forms, with its tests, at `stargrim.com/panel/` under its own policy.
- The deploy's steps: the database and bucket made once, the keys given only when the repository has them, the card
  signing key made once, the commands written, and the health answer naming the commit.

## What is better

- **Stargrim's look throughout**: the website's palette for every embed, the welcome card drawn in Stargrim Signal
  under a night sky, the panel in the website's fonts and cut buttons, and the bot's own picture and banner set on
  each deploy where Discord has none.
- **Its own address**, `bot.stargrim.com`, not the account's `workers.dev`.
- **One deploy**: the bot deploys last in the game's workflow, once the domain serves, so a merge needs no second
  workflow and no gate of its own.
- **Stricter types and lint** than No Shores held it to, with no `async` that awaits nothing.

## What stays behind

- The game's own modules (houses, the developers' roles, linked characters) and the binding to the accounts. The houses
  and the binding have since come over ([[Faction Roles]]).
- The panel's pages built by No Shores' site maker: Stargrim's website is plain files, so the panel is its own page.
