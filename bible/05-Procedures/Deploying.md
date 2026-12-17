---
type: procedure
code:
  - .github/workflows/deploy.yml
  - client/src/net/address.ts#DEPLOYED
  - server/accounts/wrangler.jsonc
  - server/rooms/wrangler.jsonc
---
# Deploying

Each push to main deploys the game to Cloudflare, and the deploy workflow can be run by hand from GitHub's Actions
tab ([[Everything Merges and Deploys]]). It uses the Cloudflare keys in the repository's GitHub Secrets,
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and stops at once without them.

1. **The accounts' database.** The first deploy makes the D1 database `stargrim-accounts`; each writes its id into
   its own copy of the accounts' config, as git keeps a stand-in, and applies the migrations not yet applied.
2. **The accounts, then the rooms**, each on its `workers.dev` address, with `PAGES` set to the game's page,
   `https://stargrim.pages.dev`, and `COMMIT` to the commit deployed. The accounts go first, as the rooms' service
   binding reaches theirs ([[Accounts]], [[The Server]]).
3. **Both answer as this commit**: their health answers must name it within a minute, as a new version takes
   seconds to reach Cloudflare's every place, or the deploy stops before the page.
4. **The page**, built with the two addresses written into `DEPLOYED` in its own copy of `address.ts`, so it plays
   online there ([[The Connection]]), and published to the Cloudflare Pages project `stargrim`.

One deploy runs at a time, and none is stopped halfway. A room keeps nothing, so a deploy empties every room and its
players join again.
