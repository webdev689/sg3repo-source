---
type: system
status: live
code:
  - server/bot/main.ts
  - server/bot/worker.ts
  - server/bot/gateway.ts
  - server/bot/interactions.ts
  - server/bot/auth.ts
  - server/bot/application.ts
  - server/bot/registry.ts
  - server/bot/law/modules.ts
  - server/bot/law/message.ts
  - server/bot/layout/stargrim.ts
  - server/bot/layout/messages.ts
  - server/bot/modules/cardDrawing.ts
  - server/bot/modules/patchNotes.ts
  - server/bot/modules/game.ts
  - server/bot/modules/factionRoles.ts
  - server/bot/law/gameShape.ts
  - shared/patchNoteFile.ts
  - server/bot/wrangler.jsonc
  - site/panel/index.html
  - site/panel/panelMain.ts
  - site/panel/panel.css
  - server/site/_headers
---
# The Discord Bot

Stargrim's own Discord bot, with No Shores' modules ([[The Discord Bot and Its Panel]]): moderation, community and
engagement, set up from its panel at `stargrim.com/panel/`.

## How it works

One Worker, `stargrim-bot`, at `bot.stargrim.com`, with its own D1 (`stargrim-bot`), an R2 bucket for the pictures
servers upload (`stargrim-bot-media`), and one Durable Object holding Discord's Gateway. `main.ts` is what Cloudflare
runs; `worker.ts` routes and keeps the clock.

- **The law** (`law/`): what the bot and the panel both run. Each module's settings, tables and acts are declared once;
  a save is checked against them, a member's Discord permissions become a panel level (none while they are timed out
  there), and a message is built within Discord's limits.
- **Interactions** arrive signed at `/v1/discord/interactions`, and a bad signature is refused. `/panel` links to the
  panel; the rest goes to the module that owns it, where that module is on.
- **Sign-in** is Discord's OAuth2 with PKCE, coming back to `/v1/auth/discord/callback`. The panel keeps its session in
  the tab's own storage, never the storage the game's pages share.
- **The Gateway** keeps one connection and a snapshot of each server, which the panel's pickers draw from. Its own
  memory holds the channel each thread is in, so a channel a setting lists covers its threads and a forum its posts.
- **The clock** runs each minute: the Gateway checked on, each module's minute, and once an hour old rows swept and
  each server the bot left a month ago forgotten: its rows, its pictures and the Gateway's memory of it.
- **While Discord does not answer**, what the clock was to post waits. A giveaway is drawn once, and its winners are
  told in the first minute Discord answers; a feed with an item untold is read again each minute; a scheduled
  announcement is tried each minute until a quarter hour past its time. Each goes with a nonce (`postOnce` in
  `kit.ts`), so Discord makes no second post of one it took in the past few minutes without its answer arriving.
- **Log lines** go out beside the events, each channel's in order, so a burst of them never holds auto-mod back. Past
  200 waiting for one channel, one line says how many were left out.
- **In raid mode** nothing posts for each member who joins or leaves, no welcome, direct message or log line: a
  welcome's rate limit would hold back the timeouts of those after. The clock gives those who stay their roles.
- **The layout** (`layout/`) builds Stargrim's server: its roles, channels, rules, guide and first news, in the words
  of the website.

## The modules

Moderation, logs, auto-mod, raid guard, welcome (with its card), levels, role menus, tickets, polls, giveaways,
birthdays, starboard, socials, invites, stats, tags, suggestions, announcements, temporary voice, patch notes, the game
and the server layout, each in `modules/` and named in `registry.ts`.

- **Patch notes** reads `stargrim.com/launcher/patch-notes.json`, which each deploy writes ([[The Launcher]]), each
  minute, and posts the notes merged since a server's last post in its channel, one card for each update in the
  website's ice, the role it names mentioned once
  ([[Claude Fills In the Update Notes From the Patch Notes, as No Shores Writes Them]]). A server's first post covers
  the day before it; a minute the site does not answer is tried again the next. The layout turns it on in #patch-notes,
  with the Patch notes role.
- **The game** gives each member whose Discord is linked the role of their commander's faction: Crimson Foundry, Jovian
  Syndicate, Saturnian Collective or Dorset Consortium ([[Faction Roles]],
  [[Discord Signs Players In, and Factions Are Roles There]]). It asks the accounts through its own binding, as a
  member joins and at a sweep every ten minutes, at most 50 changes a server each. A member with no pledge, or no
  link, holds none of the four; no other role is touched; and while the accounts do not answer nothing changes.
  `/link` says how to link, and a message may name the member's commander and faction. Building the layout makes the
  four roles and turns the module on.

## Its look

- **Colours**: the website's palette (`COLOURS` in `law/message.ts`). A case, a log line, a giveaway or a patch
  note has a colour that says what it is; every other card takes the server's Card color from the bot's own
  settings: gold until one is chosen, and brass where the layout sets it.
- **The welcome card**: the night sky with a crimson haze, stars and a cut-corner frame, in Stargrim Signal, the
  title prompt's pixel letters (`cardLetters.ts`).
- **Its picture and banner**: the Stargrim S and Raum, from the website's art, set on each deploy where Discord has
  none (`application.ts`).
- **The panel**: the website's fonts, colours and cut buttons, its own page and stylesheet, under a policy that lets
  it talk to the bot and Cloudflare's analytics alone.

## Running it

- `npm run bot` runs the bot here on port 8789; `npm run panel` the panel at `localhost:5173/panel/`, which talks to
  it.
- The deploy runs it last, once `stargrim.com` serves ([[Deploying]]). The Discord keys are the owner's, in the
  repository's secrets: `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`, `DISCORD_PUBLIC_KEY` and
  `BOT_OWNERS`. Without one, that part answers that it is not set up.
- The faction roles need the bot's Manage Roles, its own role above the four, and the Server Members intent.
- Public Bot must be off on the bot's page in the Discord Developer Portal: while it is on, anyone can add the bot to
  their server and upload to it.

## Limits

- The faction roles were tried with a stand-in for Discord. A raid on the server and a real outage of Discord are tested
  offline only.
- The panel counts sign-in starts in each of Cloudflare's isolates, not across them (`server/bot/auth.ts`). It stays so
  on purpose until starts flood it.
