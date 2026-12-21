---
type: pick
status: ported
area: architecture
from:
  - server/accounts/accounts.ts
  - server/accounts/http.ts
  - server/accounts/secrets.ts
  - server/accounts/database.ts
  - server/accounts/sqliteForTests.ts
  - server/accounts/accountsForTests.ts
  - server/accounts/worker.ts
  - server/accounts/wrangler.jsonc
  - server/accounts/names.ts
  - server/accounts/blockedWords.ts
  - server/accounts/migrations/20261117210000_accounts.sql
  - server/accounts/migrations/20261118181357_name_skeletons.sql
  - server/accounts/migrations/20261122150000_guests_by_age.sql
  - server/accounts/accounts.test.ts
  - server/accounts/names.test.ts
  - server/address.ts
commit: 21f3122779106dd68a779512b04fe3e5fbfbebb3
---
# Accounts

No Shores' accounts: a Worker over D1 where every player starts as a guest and may take a username and password
([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]). How it works here:
[[Accounts]].

## What comes over

- Its own Worker over D1, apart from the rooms; guest first; a session as a 256-bit bearer token kept only as its
  SHA-256; named sessions lapsing after 30 days unseen, a guest's never.
- PBKDF2-SHA-256 at the Workers' 100,000 iterations, its self-describing format, the constant-time compare, the
  password kept for no one, and the name's shape checked before any hash.
- The username's shape, the block list and how it reads a dressed word, the reserved words, and the look-alike
  skeleton, with their tests.
- The limits and their numbers: Cloudflare's first on sign-in, then the database's per address, per name per address
  and per name everywhere; new guests per IPv6 /48 and everywhere. IPv6 counted by its /64.
- The body cap however a body is sent, bearer tokens only, plain JSON for whatever throws, and the health answer
  naming the commit.
- The slice of D1 the code uses, tested on `node:sqlite` with the real migrations.

## What is better

- **A route table.** Each route declares who may ask and its limits, and one place holds every route to them; a test
  walks the table. No Shores repeated the checks in each case of a hand switch.
- **Rooms never hold the token.** A page asks for a one-time ticket naming the room, a minute long and spent at once,
  and the room redeems it through its binding. In No Shores a room held the bearer token, which works on the whole API
  for 30 days, or for ever for a guest.
- **`seen_at` moves at most once an hour**, not on every request.
- **Housekeeping runs on a Cron Trigger**, not on a new guest's request, so it happens when no guests are made too.
- **Counts go when their window ends**, swept on the hour, so an address in a key lives about two hours at most, not
  a day or more.
- **A password kept at fewer iterations is kept again** at today's on sign-in.
- **Asks that show a token are counted at Cloudflare by address and by network** before the database is reached, so
  made-up tokens cost it nothing past those counts. No Shores looked each one up.
- **Only the game's pages may ask**, as the rooms let in, so a page elsewhere cannot spend its visitors' addresses on
  the limits or read a guest's token. No Shores let any page ask.
- **A refusal says how long to wait**, in words and in `Retry-After`.
- **No answer is cached**, and a ticket goes with its session.
- **Typed as the Worker runs**: the Workers' own types, neither the DOM's nor Node's, and the server and the client
  never import each other ([[The Server and the Client Never Import Each Other]]).

## What stays behind

- Characters and their slots (since brought over, [[The Commander Screen]]), the vault, the developers table, friends,
  guilds, homes and every other table of the game's content, and the bot's binding.
- The reserved words that were No Shores' own names.
- Housekeeping on guest creation, and the `created_at` of a session, which nothing read.

## What waits for the owner

- Discord sign-in and linking, which needs a Discord app and the owner's keys.
- Changing a password, signing out everywhere, deleting one's account, and getting an account back.
- A check before a new guest, in place of a cap on new guests everywhere.
- Deploying the Workers, which needs the owner's yes and keys.

Each is a question in `07-Open`, listed in [[Open Questions]].
