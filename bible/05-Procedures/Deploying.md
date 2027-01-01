---
type: procedure
code:
  - .github/workflows/check.yml
  - .github/workflows/deploy.yml
  - client/src/net/address.ts#DEPLOYED
  - server/accounts/wrangler.jsonc
  - server/accounts/migrations/0032_command_pages.sql
  - server/accounts/migrations/0033_command_refill.sql
  - server/accounts/commandArchive.ts
  - server/rooms/wrangler.jsonc
  - server/rooms/build.ts
  - server/art/wrangler.jsonc
  - client/src/platform/art.ts#ART_AT
  - tools/stargrim/art.py
  - server/site/wrangler.jsonc
  - server/site/_headers
  - server/site/builds.ts
  - tools/site/pictures.ts
  - tools/deploy/retry.sh
  - server/bot/wrangler.jsonc
  - .github/workflows/desktop.yml
  - server/www/worker.ts#toBareDomain
  - server/www/wrangler.jsonc
  - tools/patch-notes/patchNotes.ts
  - tools/patch-notes/launcherNotes.ts
---
# Deploying

Each push to main deploys the game to Cloudflare, and the deploy workflow can be run by hand from GitHub's Actions tab
([[Everything Merges and Deploys]]). It runs `cargo xtask check` on the commit first, as `check.yml` does on a pull
request, and deploys only once it passes ([[Running the Checks]]), which is at once where the commit holds the very
files its pull request passed with, and only while the commit is main's head: an old run started again deploys nothing,
nor does a failed job of it run again alone, which asks once more what main's head is. It uses the Cloudflare keys in
the repository's GitHub Secrets, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, given only to the steps that reach
Cloudflare, and stops at once without them.

The steps a deploy most often stops at, the downloads and the domain, run before the accounts and the rooms go live,
so a deploy that stops there leaves the game as the last one left it. So does the rooms' build, which a dry run makes
and `server/rooms/build.ts` names by a hash of its code, its config and `PAGES` (step 9).

1. **The art.** The first deploy makes the R2 bucket `stargrim-art`; each deploys the art's Worker, which serves it
   ([[The Art]]), and waits up to a minute for its health answer to name the commit, as a new version takes seconds
   to reach Cloudflare's every place. The bucket also holds the builds' files (step 8), and one rule, for their folder
   alone, clears each out 30 days after it was last put.
2. **The art's files.** `tools/stargrim/art.py` asks the art for each file its table names, and puts each it lacks
   into the bucket, staged from the handoff's downloads ([[Checking the Stargrim Builds]]), which are fetched only
   then: a deploy that adds no art fetches none of them. It then asks again for each file it put, and stops the
   deploy if the art still lacks one. A download is tried four times, over two minutes.
   The packs come from the release `sg3-handoff-1` and separate asset branches. Keep the branches that supply
   `SPLIT` and `ELSEWHERE` in `intake.py` out of main. These include `assets/hold-the-signal-r2` for the website,
   `assets/coded-guns-r9` for weapon art, `assets/score-r5`, `assets/ordnance-r3` and `assets/mastiff-r4`.
3. **The domain.** `stargrim.com` must be active in the Cloudflare account and the key able to read it, or the deploy
   stops ([[Stargrim's Website Is at stargrim.com, and the Game Is Played There]]). The version of `stargrim-site` up
   is read here too, for steps 8 and 9 to go back to, and one Cloudflare does not name stops the deploy, but on the
   first, which has none.
4. **The patch notes**: the newest merged pull requests' patch notes, read from GitHub
   with the workflow's own token, which may read the pull requests, written into the run's copy of the launcher's
   feed before it is staged, and into `patch-notes.json` beside it for the Discord bot ([[The Launcher]]).
5. **The website, the launcher and the panel**, staged into the folder the Worker
   `stargrim-site` (`server/site/`) serves: the website at the root ([[The Website]]), ChatGPT's launcher under
   `/launcher/` ([[The Launcher]]), and the Discord bot's panel built into `/panel/`. `tools/site/pictures.ts` writes
   a thumbnail for each picture of its press library there, and a picture the pack lacks stops the deploy.
6. **The databases.** The first deploy makes the D1 databases `stargrim-accounts` and `stargrim-bot`; each writes
   their ids into its own copies of their configs, as git keeps a stand-in, and applies the migrations not yet applied.
7. **The accounts**, on their `workers.dev` address, with `PAGES` set to the game's pages, `https://stargrim.com` and
   `https://stargrim.pages.dev`, and `COMMIT` to the commit deployed ([[Accounts]]). The Discord app's keys go in with
   them where the repository has them, the secret one before the deploy, as a key put after it makes a version without
   the commit. The rooms' address, on the same `workers.dev` subdomain, is named from theirs. They also read a room
   (`MISSION_ROOMS`), and until step 9 puts up rooms that can answer, AI commanders in chat only recommend missions.
   That binding names the rooms' Worker, which a new Cloudflare account does not have yet: there, expect to deploy the
   accounts once without it. Not tried.
8. **The page**, built with the rooms' and the accounts' addresses written into `DEPLOYED` in its own copy of
   `address.ts`, so it plays online there ([[The Connection]]), and the art's into `ART_AT` in its own copy of `art.ts`.
   It is built under `/play/` beside what step 5 staged. Its scripts and WebAssembly are put in the art's bucket under
   `play/assets/`, and then `stargrim-site` is deployed. While that version reaches Cloudflare's every place, one place
   may hand out the page of one build and another be asked for its script while holding the other build's. The site
   reads a file its own version lacks from the bucket (`builds.ts`), so the page starts whichever build it is of;
   without its script it would stay empty and never try again. After a month with no deploy, the next one finds the
   last build's files cleared out, and a page caught in its few seconds stays empty until opened again. Wrangler ties
   the domain to a version once it is up, so a deploy that fails may have its page live: `stargrim-site` then goes back
   to the version of step 3, and the deploy stops.
9. **The rooms**, with the same `PAGES` and `COMMIT`, after the accounts, as their service binding reaches theirs
   ([[The Server]]), and after the page: their deploy empties every room, and a page the new rooms refuse as old
   reloads once, onto this commit's page, live by then. So rooms whose health answer names this commit's build and
   protocol stay up, with the missions under way in them, as after a change to the notes alone; any other answer, or
   none, deploys, with the build's name in `BUILD`. The protocol is part of the code, so rooms left up never refuse the
   new page. Nothing runs between the page and the rooms. If the rooms' deploy still fails, the deploy stops, but asks
   first which rooms are up, as Wrangler puts their version up before it sets their address. Beside this commit's rooms
   the page stays, and the deploy is to be run again; otherwise `stargrim-site` goes back to the version of step 3,
   which the rooms still up play with. It stops too if they answer on another address than the page was built for.
10. **Both answer**: the accounts' health answer must name this commit within a minute, and the rooms' its build and
    protocol, as rooms left up name the commit they came from, or the deploy stops.
11. **www and the Pages project**: `www.stargrim.com` is the Worker `stargrim-www`
    (`server/www/`), which sends every address to the bare domain, and the Pages project is replaced by one that sends
    every address to the same one under `stargrim.com/play/`. The deploy then asks the domain for the game, by the name
    of this build's own script, the website, the launcher, a 404, and www's redirect, for up to about ten minutes.
12. **The Discord bot**, at `bot.stargrim.com` ([[The Discord Bot]]). The first deploy
    makes its database beside the accounts' (step 6) and its bucket `stargrim-bot-media`. Each gives it the Discord
    keys the repository has, makes its card signing key once, and keeps it: a list of the bot's secrets that fails
    stops the deploy rather than make it again. It writes the bot's slash commands, picture and banner, and waits up to
    about ten minutes for its health answer to name the commit.
13. **The desktop app**, released only when its code changed since its last release, or for the Mac alone where its
    build failed then ([[The Desktop App]]): its installers packed on Windows, the Mac and Linux, put on R2 under
    `desktop/`, and asked of `stargrim.com/download/`.

Each deploy of a Worker, the databases' migrations, the builds' files and the Pages project are tried three times, ten
seconds apart (`tools/deploy/retry.sh`), as a moment's trouble at Cloudflare is no reason to stop.

One deploy runs at a time, and none is stopped halfway. The desktop app's release holds no lock: the next deploy
never waits on its installers. A room keeps nothing, so a deploy of the rooms empties every one and its players join
again.

## Commander checkpoints

Step 6 applies `0032_command_pages.sql` before the accounts Worker changes. It adds an empty table and leaves the
existing population and private vessels intact. A worker reading the current hour can still use the old array.
The first new hourly write establishes a founding hour and replaces the array with a short manifest. That write,
its ordered pages, both cursors and the private vessels share one transaction. A launch may advance the write
stamp without changing which pages belong to the hour.

To check the change on a local copy, run `node --test server/accounts/commandArchive.test.ts` and reload the watch
from a second worker. Check that the manifest's count matches the restored pilots and that only one page generation
remains. The offline simulation's full JSON export can exceed the size of a D1 row. Once a manifest exists, keep
the page reader in any rollback build. Older array-only workers cannot read it.

Step 6 also applies `0033_command_refill.sql` before the accounts Worker changes. Existing contacts start with
no wait for auto-fill. Only a released manual seat sets the new deadline. The social request timer stays intact.
An earlier Worker can ignore the added column.

## Getting the players' saves back

Cloudflare keeps the history of each D1 database by itself (its Time Travel): any minute of the last 7 days on the
Workers Free plan, or 30 on the Paid one. A restore puts the whole of `stargrim-accounts` back to that minute, so every
account, commander and save made since is lost: only the owner decides on one, and nobody has tried one yet.

1. `npx wrangler d1 time-travel info stargrim-accounts --timestamp <time>` finds the minute, such as
   `2026-12-22T18:00:00Z`.
2. `npx wrangler d1 time-travel restore stargrim-accounts --timestamp <time>` goes back to it.

It is no copy elsewhere: a database deleted, or a Cloudflare account lost, takes its history with it.

## Limits

- What a deploy does when its rooms fail is tested offline only (`tools/deploy/deploy.test.ts`). The step that stops a
  failed job run again once `main` has moved on has no test.
