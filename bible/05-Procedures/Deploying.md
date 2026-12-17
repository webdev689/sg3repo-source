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
---
# Deploying

Each push to main deploys the game to Cloudflare, and the deploy workflow can be run by hand from GitHub's Actions
tab ([[Everything Merges and Deploys]]). It uses the Cloudflare keys in the repository's GitHub Secrets,
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and stops at once without them.

1. **The accounts' database.** The first deploy makes the D1 database `stargrim-accounts`; each writes its id into
   its own copy of the accounts' config, as git keeps a stand-in, and applies the migrations not yet applied.
2. **The art.** The first deploy makes the R2 bucket `stargrim-art`; each deploys the art's Worker, which serves it
   ([[The Art]]).
3. **The accounts, then the rooms**, each on its `workers.dev` address, with `PAGES` set to the game's page,
   `https://stargrim.pages.dev`, and `COMMIT` to the commit deployed. The accounts go first, as the rooms' service
   binding reaches theirs ([[Accounts]], [[The Server]]).
4. **All three answer as this commit**: their health answers must name it within a minute, as a new version takes
   seconds to reach Cloudflare's every place, or the deploy stops before the page.
5. **The art's files.** `tools/stargrim/art.py` asks the art for each file its table names, and puts each it lacks
   into the bucket, staged from the handoff's downloads ([[Checking the Stargrim Builds]]), which are fetched only
   then: a deploy that adds no art fetches nothing.
6. **The page**, built with the rooms' and the accounts' addresses written into `DEPLOYED` in its own copy of
   `address.ts`, so it plays online there ([[The Connection]]), and the art's into `ART_AT` in its own copy of
   `art.ts`, then published to the Cloudflare Pages project `stargrim`.

One deploy runs at a time, and none is stopped halfway. A room keeps nothing, so a deploy empties every room and its
players join again.
