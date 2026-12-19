---
type: procedure
code:
  - .github/workflows/deploy.yml
  - client/src/net/address.ts#DEPLOYED
  - server/accounts/wrangler.jsonc
  - server/rooms/wrangler.jsonc
  - server/art/wrangler.jsonc
  - client/src/platform/art.ts#ART_AT
  - tools/stargrim/art.py
  - server/site/wrangler.jsonc
  - server/site/_headers
  - server/bot/wrangler.jsonc
  - server/www/worker.ts#toBareDomain
  - server/www/wrangler.jsonc
  - tools/patch-notes/patchNotes.ts
  - tools/patch-notes/launcherNotes.ts
---
# Deploying

Each push to main deploys the game to Cloudflare, and the deploy workflow can be run by hand from GitHub's Actions
tab ([[Everything Merges and Deploys]]). It uses the Cloudflare keys in the repository's GitHub Secrets,
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and stops at once without them.

1. **The databases.** The first deploy makes the D1 databases `stargrim-accounts` and `stargrim-bot`; each writes
   their ids into its own copies of their configs, as git keeps a stand-in, and applies the migrations not yet applied.
2. **The art.** The first deploy makes the R2 bucket `stargrim-art`; each deploys the art's Worker, which serves it
   ([[The Art]]).
3. **The accounts, then the rooms**, each on its `workers.dev` address, with `PAGES` set to the game's pages,
   `https://stargrim.com` and `https://stargrim.pages.dev`, and `COMMIT` to the commit deployed. The accounts go
   first, as the rooms' service binding reaches theirs ([[Accounts]], [[The Server]]).
4. **All three answer as this commit**: their health answers must name it within a minute, as a new version takes
   seconds to reach Cloudflare's every place, or the deploy stops before the page.
5. **The art's files.** `tools/stargrim/art.py` asks the art for each file its table names, and puts each it lacks
   into the bucket, staged from the handoff's downloads ([[Checking the Stargrim Builds]]), which are fetched only
   then: a deploy that adds no art fetches nothing.
6. **The domain.** The first deploy adds `stargrim.com` to the Cloudflare account; while it is not yet active, each
   deploy warns with the two nameservers the owner sets at the domain's registrar, once
   ([[Stargrim's Website Is at stargrim.com, and the Game Is Played There]]). This needs the token's Zone: Edit; a
   token without it only warns.
7. **The patch notes**, once `stargrim.com` serves: the newest merged pull requests' patch notes, read from GitHub
   with the workflow's own token, which may read the pull requests, written into the run's copy of the launcher's
   feed before it is staged, and into `patch-notes.json` beside it for the Discord bot ([[The Launcher]]).
8. **The page**, built with the rooms' and the accounts' addresses written into `DEPLOYED` in its own copy of
   `address.ts`, so it plays online there ([[The Connection]]), and the art's into `ART_AT` in its own copy of `art.ts`.
   Until `stargrim.com` is active, it is published to the Cloudflare Pages project `stargrim`. Once it is, it is built
   under `/play/` and served there by the Worker `stargrim-site` (`server/site/`), beside the website at the root
   ([[The Website]]) and ChatGPT's launcher under `/launcher/` ([[The Launcher]]); `www.stargrim.com` is the Worker
   `stargrim-www` (`server/www/`), which sends every address to the bare domain; and the Pages project is replaced by
   one that sends every address to the same one under `stargrim.com/play/`. The deploy then asks the domain for the
   game, the website, the launcher, a 404, and www's redirect, for up to about ten minutes while its certificate comes.
9. **The Discord bot**, once `stargrim.com` serves, at `bot.stargrim.com` ([[The Discord Bot]]). The first deploy
   makes its database beside the accounts' (step 1) and its bucket `stargrim-bot-media`. Each gives it the Discord
   keys the repository has, makes its card signing key once, writes its slash commands, picture and banner, and waits
   up to about ten minutes for its health answer to name the commit. The panel is built into `/panel/` in step 8.

One deploy runs at a time, and none is stopped halfway. A room keeps nothing, so a deploy empties every room and its
players join again.
