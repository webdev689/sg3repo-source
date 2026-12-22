---
type: system
status: live
code:
  - server/accounts/wrangler.jsonc
  - server/accounts/worker.ts#ForRooms
  - server/accounts/saves.ts
  - server/accounts/commanders.ts
  - server/accounts/api.ts#handle
  - server/accounts/routes.ts#ROUTES
  - server/accounts/signIn.ts
  - server/accounts/sessions.ts
  - server/accounts/tickets.ts#redeem
  - server/accounts/limits.ts
  - server/accounts/address.ts
  - server/accounts/http.ts
  - server/accounts/pages.ts#pageAllowed
  - server/accounts/secrets.ts
  - server/accounts/names.ts
  - server/accounts/blockedWords.ts
  - server/accounts/housekeeping.ts#sweep
  - server/accounts/database.ts
  - server/accounts/migrations/0001_accounts.sql
  - server/accounts/sqliteForTests.ts
  - server/accounts/accountsForTests.ts
  - tsconfig.server.json
---
# Accounts

Sign-in. Every player is an account from their first visit: a guest, kept by a token their browser holds. A guest
may take a username and a password, and then sign in with them from any browser, on the game's account screen
([[A Returning Player Signs In on Any Device]]). The rooms learn who joins them through a one-time ticket, never the
player's token. Ported from No Shores ([[The Accounts]]).

## How it works

- **Its own Worker over D1** (`server/accounts/`), apart from the rooms, so a rooms deploy signs no one out. The page
  reaches its web API; the rooms reach its `ForRooms` entrypoint through their service binding.
- **The routes are one table** (`routes.ts`): each declares its method, path, who may ask, which of Cloudflare's
  counts it meets first, its limits in the order they count, and its answer. `api.ts` holds each route to its entry,
  so no answer repeats a check, and a test walks the table.

| Route | Who may ask | Limits | What it does |
|---|---|---|---|
| `GET /v1/health` | anyone | none | `{ ok, commit }`, the commit a deploy stamped (empty locally) |
| `POST /v1/guest` | anyone | Cloudflare's 10 a minute per address first, shared with sign-ins; then 10 an hour per network, 500 an hour everywhere | A new guest and its session |
| `GET /v1/me` | a live session | Cloudflare's 60 a minute per address | The account: its id, and its username (null for a guest) |
| `POST /v1/register` | a live guest | Cloudflare's 60 a minute per address first; then 10 an hour per account, 60 per address, 120 per network | The guest takes a username and password, converted in place |
| `POST /v1/login` | anyone | Cloudflare's 10 a minute per address first; then 20 per address, 40 per network, 10 per name per network, 100 per name, each in 10 minutes | A new session |
| `POST /v1/logout` | a session token | Cloudflare's 60 a minute per address | Ends that session |
| `POST /v1/ticket` | a live session | Cloudflare's 60 a minute per address first; then 600 an hour per account, above two tabs' tries at a full room (one each 15 seconds) | A one-time ticket to join one room, as the commander in the slot it names (the first where it names none) |
| `GET /v1/commanders` | a live session | Cloudflare's 60 a minute per address | The account, and what each of its four slots keeps ([[The Commander Slots]]) |
| `POST /v1/commanders/delete` | a live session | Cloudflare's 60 a minute per address first; then 60 an hour per account | Deletes the commander in one slot, and answers what is left |

- **Sessions.** A token is 256 random bits, sent only as `Authorization: Bearer <64 hex>`, never a cookie or in the
  address, and kept only as its SHA-256, so a copy of the database signs no one in. A named account's session lapses
  after 30 days unseen, and the browser that comes back is told so, which ends it; a guest's never does, as its token
  is its only way back. `seen_at` moves at most once an hour, so a request is not a write. An account keeps at most
  20 sessions, those it used last: in the same write that makes one more, the one seen longest ago ends, so no
  account's sign-ins fill the database.
- **Only the game's pages may ask**: the origins in `PAGES`, apart by spaces, or with none listed, a page on the
  loopback address, the rule the rooms hold joins to ([[The Server]]). Any other page is refused (403) before anything
  is counted or read, and is not let read why, so it can neither spend its visitors' addresses on the limits nor read
  a guest's token. The game's page is answered as its own origin, with `Vary: Origin`. A request with no origin is no
  page's but a script's, and is answered: it brings addresses of its own. A route that needs a token refuses a
  request without one before any count, so what a page elsewhere has a browser fetch with neither (an image) spends
  nothing. No answer is cached. A deploy lists the game's pages in `PAGES`.
- **Passwords** are PBKDF2-HMAC-SHA-256 at 100,000 iterations, the most a Worker derives, with a 16-byte salt and a
  32-byte key, kept as `pbkdf2-sha256$<iterations>$<salt>$<key>`. A name of the wrong shape, or a password longer than
  any account holds, is refused before it is counted by name or hashed (the counts by address and network come first,
  before the body is read); an unknown name is checked against a password kept for no one, so it takes as long as a
  wrong one; keys are compared in constant time. A password kept at fewer iterations is kept again at today's on
  sign-in.
- **Usernames** are 3 to 20 letters, digits or underscores, starting with a letter. None holds a blocked word however
  it is dressed, none claims to speak for the game, and no two differ only by look-alike letters (their skeleton):
  such a name is refused in words apart from one that is taken. Taking one is one conditional write.
- **Join tickets.** A live session asks for a ticket naming a room. It is 32 random bytes, kept only as its SHA-256
  with the room, the commander's slot and a minute's expiry, and goes with its session. The room redeems it through
  `ForRooms.redeem`, which spends it at once (`DELETE ... RETURNING`) and answers the account, its username and the
  slot only if the room matches and the minute has not passed. The rooms trust that answer, and the accounts trust the
  rooms: the service binding is the only way in.
- **Saves.** Each account keeps one save for each of its four commanders (`saves.ts`, `savedGame` in
  `shared/rooms/roomNames.ts`): the room loads the one its ticket's slot names when a player joins, and keeps it each
  time the game saves (`ForRooms.loadSave`, `keepSave`), so a commander resumes on any machine. A save is JSON
  of at most 8 KB under a game's name, and goes with its account.
- **Limits** are fixed windows counted in D1, by address (IPv4 whole, IPv6 by its /64), network (IPv6 by its /48),
  account, name, or everywhere. An IPv6 address that maps an IPv4 address (`::ffff:a.b.c.d`) counts as that address.
  Sign-in and a new guest, and every route that reads a session token, are counted first by address by one of
  Cloudflare's rate limit bindings (`SIGN_INS`, `TOKENS`), then all of them by network by a third (`NETWORKS`, 120 a
  minute), before the database or a hash is reached, so floods and made-up tokens cost the database nothing past those
  counts, from one address or from the many /64s of one /48. A refusal says how long to wait, in words and in
  `Retry-After`, which the game's page may read (`Access-Control-Expose-Headers`). The numbers are tunables.
- **Every body** is read up to 2,048 bytes however it is sent, by its declared length and by counting the bytes, then
  parsed. Anything that throws is answered as JSON: 409 for a write a constraint refused, else 500.
- **Housekeeping** runs on the hour, by a Cron Trigger, never on a request: counts whose window ended (so an address in
  a key lives about two hours at most), tickets past their minute, and guests unused 30 days, each with all that hangs
  off it. A lapsed named session is kept until its browser comes back to be told it lapsed, or the account's 20 end it.
- **Migrations** (`server/accounts/migrations/`) only ever move forward, and each is written so the code before it
  and after it both run on it, whichever deploys first.
- **Tests** run every rule on `node:sqlite` in memory, made by the real migrations, behind the same slice of D1 the
  Worker uses (`database.ts`). `npm run accounts` serves it on the loopback address with a local D1
  ([[Building and Testing]]).

## Limits

- Signing in with a password takes a session for that account; a guest's progress in the browser stays with the
  guest.
- About 50 networks can take the 500 new guests of an hour in a few seconds, and every new player then waits for the
  next hour ([[A Check Before a New Guest]]).
- Anyone with 10 IPv4 addresses, or 10 IPv6 /48s, of their own (a page elsewhere cannot lend them its visitors'), can
  stop a username's password working for everyone for 10 minutes at a time: 10 wrong guesses from each reach the
  name's ceiling of 100, which counts guesses from everywhere.
  A browser already signed in stays signed in. Whether such a sign-in should ask for a check instead waits on the
  owner ([[A Check Before Signing In]]).
- A password's hashing, 100,000 rounds, takes more processor time than the Workers Free plan's 10 ms a request, so
  sign-ins and new passwords may need the paid plan's limits; one new password account went through live on it. Guests
  hash no password.
- Cloudflare counts in each of its locations apart, so its limits are near, not exact; the database's limits
  hold across them.
- Discord, changing a password, signing out everywhere, deleting an account and getting one back wait on the owner
  ([[Open Questions]]).
