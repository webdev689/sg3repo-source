---
type: system
status: live
code:
  - server/accounts/wrangler.jsonc
  - server/accounts/worker.ts#ForRooms
  - server/accounts/worker.ts#ForBot
  - server/accounts/worker.ts#ForDeliveries
  - server/accounts/deliveries.ts
  - shared/crew/deliveries.ts
  - client/src/platform/mail.ts
  - client/src/page/mailbox.ts
  - server/accounts/saves.ts
  - server/accounts/commanders.ts
  - server/accounts/crews.ts
  - server/accounts/earnings.ts
  - server/accounts/api.ts#handle
  - server/accounts/routes.ts#ROUTES
  - server/accounts/signIn.ts
  - server/accounts/sessions.ts
  - server/accounts/discord.ts
  - server/accounts/password.ts
  - server/accounts/linked.ts
  - server/accounts/tickets.ts#redeem
  - server/accounts/limits.ts
  - server/accounts/address.ts
  - server/accounts/http.ts
  - server/accounts/pages.ts#pageAllowed
  - server/accounts/secrets.ts
  - server/accounts/names.ts
  - server/accounts/blockedWords.ts
  - server/accounts/housekeeping.ts#sweep
  - server/accounts/social.ts
  - server/accounts/database.ts
  - server/accounts/migrations/0001_accounts.sql
  - server/accounts/migrations/0005_discord.sql
  - server/accounts/migrations/0017_place_slot.sql
  - server/accounts/ballots.ts
  - server/accounts/warReceipts.ts
  - server/accounts/sqliteForTests.ts
  - server/accounts/accountsForTests.ts
  - client/src/net/accounts.ts#AccountLink
  - client/src/game/accountDesk.ts
  - client/src/page/accountPart.ts
  - client/src/page/discordCame.ts
  - tsconfig.server.json
---
# Accounts

Sign-in. Every player is an account from their first visit: a guest, kept by a token their browser holds. A guest
may take a username and a password, and then sign in with them from any browser, on the game's account screen
([[A Returning Player Signs In on Any Device]]), or sign in with Discord
([[Discord Signs Players In, and Factions Are Roles There]]). The rooms learn who joins them through a one-time
ticket, never the player's token. Ported from No Shores ([[The Accounts]]).

## How it works

- **Its own Worker over D1** (`server/accounts/`), apart from the rooms, so a rooms deploy signs no one out. The page
  reaches its web API; the rooms reach its `ForRooms` entrypoint through their service binding. It reads one thing of
  a room, a player's mission, through `MISSION_ROOMS`, and answers without it where the rooms are down or older.
- **The routes are one table** (`routes.ts`): each declares its method, path, who may ask, which of Cloudflare's
  counts it meets first, its limits in the order they count, and its answer. `api.ts` holds each route to its entry,
  so no answer repeats a check, and a test walks the table.

| Route | Who may ask | Limits | What it does |
|---|---|---|---|
| `GET /v1/health` | anyone | none | `{ ok, commit, discord }`: the commit a deploy stamped (empty locally), and whether Discord sign-in is set up |
| `POST /v1/guest` | anyone | Cloudflare's 10 a minute per address first, shared with sign-ins; then 10 an hour per network, 500 an hour everywhere | A new guest and its session |
| `GET /v1/me` | a live session | Cloudflare's 240 a minute per address | The account: its id, its username (null for a guest), whether Discord is linked, whether it has a password, and whether it asks for it |
| `POST /v1/register` | a live guest | Cloudflare's 240 a minute per address first; then 10 an hour per account, 60 per address, 120 per network | The guest takes a username and password, converted in place; one linked to Discord may take the username alone |
| `POST /v1/login` | anyone | Cloudflare's 10 a minute per address first; then 20 per address, 40 per network, 10 per name per network, 100 per name, each in 10 minutes | A new session |
| `POST /v1/logout` | a session token | Cloudflare's 240 a minute per address | Ends that session |
| `POST /v1/logout/everywhere` | a live session | Cloudflare's 240 a minute per address | Ends every session of the account; a plain guest is refused, as it could not come back |
| `POST /v1/password` | a live session | Cloudflare's 240 a minute per address first; then 10 in 10 minutes per account, shared by every ask that shows a password | Sets or changes the password, and ends every other session |
| `POST /v1/account/delete` | a live session | the same | Deletes the account and all it keeps |
| `POST /v1/discord/start` | a live session | the same | Where to send the page for Discord, and the nonce it keeps |
| `GET /v1/discord/callback` | anyone | Cloudflare's 10 a minute per address first; then 20 in 10 minutes per address | Discord sends the player here, and this sends them back to the page |
| `POST /v1/discord/finish` | a live session | Cloudflare's 240 a minute per address | Links Discord, or answers a session for the account it is linked to |
| `POST /v1/ticket` | a live session | Cloudflare's 240 a minute per address first; then 900 an hour per account, above the tries of a page that waits for three rooms (one each 15 seconds) | A one-time ticket to join one room, as the commander in the slot it names (the first where it names none), and for the city the copy to ask first |
| `POST /v1/social` | a live session | Cloudflare's 240 a minute per address | The player's friends, Company, requests, invites and blocks ([[Friends and Companies]]) |
| `POST /v1/chat` | a live session with a username | Cloudflare's 960 a minute per network, chat's own | Reads one channel's lines, or says one |
| `POST /v1/orbit` | a live session | Cloudflare's 240 a minute per address | Says which commander is on deck, and answers whose vessels are around the planet ([[The Shared Orbit]]) |
| `GET /v1/war` | a live session | Cloudflare's 240 a minute per address | The war as it stands, asked each minute on a vessel's deck, at its galaxy map and on a mission ([[The War]]) |
| `POST /v1/council` | a live session with a username or Discord | Cloudflare's 240 a minute per address first; then 30 a minute per account | Backs a proposal of the War Council of the faction that the commander in the slot it names is pledged to, and answers with the war and the account's choice ([[War Council]]) |
| `POST /v1/social/ask` | a live session | Cloudflare's 240 a minute per address first; then 60 an hour per account | Asks one thing of another player, or leaves the Company, and answers the same |
| `GET /v1/commanders` | a live session | Cloudflare's 240 a minute per address | The account, and what each of its four slots keeps ([[The Commander Slots]]) |
| `POST /v1/crew` | a live session | Cloudflare's 240 a minute per address | The selected crew, its private delivery receipts and the result of any order |
| `POST /v1/commanders/delete` | a live session | Cloudflare's 240 a minute per address first; then 60 an hour per account | Deletes the commander in one slot, and answers what is left |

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
- **What only the player may do asks the password** (`password.ts`): a new one, linking Discord, and deleting. An
  account with none, and a session that signed in with Discord, are not asked, so a forgotten password is set anew by
  signing in with Discord.
- **Discord** (`discord.ts`) is asked for the `identify` scope and nothing more, and only the player's Discord id is
  kept. The page asks to start, and goes to Discord with a state; Discord sends the player to the callback, which sends
  them back to the very page they left with a one-time code in the address's fragment; the page gives the code with the
  nonce it kept. State, nonce and code are kept only as their SHA-256, for ten minutes, and spent once, so a link sent
  to another player signs them in to nothing. A Discord account linked already signs in to its account; one linked to
  none is linked to the account that asked. Linking from Settings never moves the player to another account. The keys
  are the bot's Discord app's; without them the accounts say Discord is not set up.
- **What the bot may ask** (`linked.ts`, through `ForBot`): a linked member's commander's name and faction, the
  pledged commander played last, and nothing more ([[The Discord Bot]]).
- **Usernames** are 3 to 20 letters, digits or underscores, starting with a letter. None holds a blocked word however
  it is dressed, none claims to speak for the game, and no two differ only by look-alike letters (their skeleton):
  such a name is refused in words apart from one that is taken. Taking one is one conditional write.
- **Join tickets.** A live session asks for a ticket naming a room, and is given it with the room's name: for `run`,
  the player's own, named after their account, which is given to no one else ([[The Server]]). It is 32 random bytes,
  kept only as its SHA-256 with the room, the commander's slot and a minute's expiry, and goes with its session. The
  room redeems it through `ForRooms.redeem`, which spends it at once (`DELETE ... RETURNING`) and answers the account,
  its username and the slot only if the room matches and the minute has not passed. The rooms trust that answer, and
  the accounts trust the rooms: the service binding is the only way in.
- **Saves.** Each account keeps one save for each of its four commanders (`saves.ts`, `savedGame` in
  `shared/rooms/roomNames.ts`): the room loads the one its ticket's slot names when a player joins, and keeps it each
  time the game saves (`ForRooms.loadSave`, `keepSave`), so a commander resumes on any machine. The one loaded to play
  or kept last is the commander last played, whose vessel a Company is aboard and whose faction Discord shows; one a
  mission's room only looks at, as it settles what they came back with, is not. A save is replaced only by the same
  commander's, told by the callsign and the intro's seed, and only a new commander's first may fill an empty slot, which
  a room sends until it hears that one was kept: from then on, a room still playing a deleted commander cannot bring
  them back, nor ever write over whoever has the slot now. A save is JSON of at most 12 KB under a game's name, and
  goes with its account.
- **Crews.** Each commander's crew is a row of its own (`crews.ts`, `crews`): its Starfarers, their gear, the vessel's
  stores, what was bought and the Credits left. Only the accounts write it and only the room writes the save, so neither
  overwrites the other. A crew is made the first time it is asked for once the save names a Foundry, and is paid what
  the commander's missions earned since, once. What became of whoever flew them is settled then too, once each
  ([[The Crew Between Missions]]). The page says only what it wants (`shared/crew/crewOrder.ts`); the same desks as on
  a page that plays alone do it, at the accounts' clock and prices. Recruiting and faction trading require the exact
  commander slot reported by [[The Shared City]] at request and commit. Migration `0017_place_slot.sql` leaves
  older attendance records unverified until the next room update. The four faction envoys stay in the Court. The
  Shard Atelier also accepts a verified
  presence on deck for the same slot ([[Sol Court Market Walk]]). Only the pledged faction's envoy sells the
  crew weapons. Existing serials
  and paid receipts stay with the crew. Equipping and training are done from the vessel. Of two orders at once one is
  done, and the other is refused as the board changed.
  Crew and earnings writes check that the save and prior record still match, so a late write cannot transfer
  another commander's gear or pay after slot replacement. A crew is at most 1.5 MB, which its memorial fills at
  about 4,000 fallen, and goes with its commander.
- **Earnings.** Each commander has a row for lifetime pay and pending mission reports (`earnings.ts`, `earnings`).
  Only the room that ran a mission adds its result (`ForRooms.pay`). The crew saves the latest settled mission ID
  alongside its rewards. The next payment clears acknowledged reports. If 64 reports are still waiting, the room
  retries later. The crew's visible history holds the latest 12 debriefs independently of that queue.
  The accounts keep 128 recent mission receipts and the end time of the newest discarded receipt to reject retries.
  They also keep the last 128 awards to check overlapping room sessions, including the firing bonus for each
  weapon serial on missions that paid no Credits. The save and crew collect outstanding pay on read ([[The Economy]]).
- **The war** is one row, a version and a body (`war.ts`), brought to the hour by whoever asks after it first. Only a
  mission's room adds to it, through `ForRooms.count` ([[The War]]).
- **Limits** are fixed windows counted in D1, by address (IPv4 whole, IPv6 by its /64), network (IPv6 by its /48),
  account, name, or everywhere. An IPv6 address that maps an IPv4 address (`::ffff:a.b.c.d`) counts as that address.
  Sign-in and a new guest, and every route that reads a session token, are counted first by address by one of
  Cloudflare's rate limit bindings (`SIGN_INS`, `TOKENS`), then all of them by network by a third (`NETWORKS`, 480 a
  minute), before the database or a hash is reached, so floods and made-up tokens cost the database nothing past those
  counts, from one address or from the many /64s of one /48. Chat, which an open page asks after every three seconds,
  has a count of its own by network (`CHATS`, 960 a minute), so it slows nobody's game. A refusal says how long to
  wait, in words and in `Retry-After`, which the game's page may read (`Access-Control-Expose-Headers`). The numbers
  are tunables.
- **Every body** is read up to 2,048 bytes however it is sent, by its declared length and by counting the bytes, then
  parsed. Anything that throws is answered as JSON: 409 for a write a constraint refused, else 500.
- **Housekeeping** runs on the hour, by a Cron Trigger, never on a request: counts whose window ended (so an address in
  a key lives about two hours at most), tickets past their minute, Discord sign-ins past their ten, invites to a Company
  past their ten, places in the city or around a planet past their word, receipts of the missions the war counted once
  their review is past, the choices of closed councils, and guests unused 30 days and not linked to Discord, each with
  all that hangs off it. A lapsed named session is kept until its browser comes back to be told it
  lapsed, or the account's 20 end it.
- **Migrations** (`server/accounts/migrations/`) only ever move forward, and each is written so the code before it
  and after it both run on it, whichever deploys first.
- **Tests** run every rule on `node:sqlite` in memory, made by the real migrations, behind the same slice of D1 the
  Worker uses (`database.ts`). It refuses a SELECT joined of more than 5, as D1 does.
  `npm run accounts` serves it on the loopback address with a local D1 ([[Building and Testing]]).

## Developer deliveries

A trusted operator can send a note and deposit Credits, Alloy or Shards to one pledged commander.
The operator needs an internal Worker bound to the accounts service. Deploy the new accounts code
before enabling the sender. Older earnings writers drop the receipt list on their next mission payment.
After a rollback to such code, never send an earlier delivery again: its ID would pay a second time. The crew also
keeps how many Credits it was sent, so new Credits reach that wallet only once they pass that total.
No database migration is needed for these receipts. Configure only the operator's service binding
with this entry in its `services` array.

```json
{ "binding": "DELIVERIES", "service": "stargrim-accounts", "entrypoint": "ForDeliveries" }
```

Keep the sender private. The page, rooms and Discord bot have no grant method. Check the recipient
against the current save and pass its account ID, zero-based slot, exact alias and numeric intro seed.
Do not put private information in the delivery ID. Use a unique ID of 1–64 letters, digits, dots,
underscores or hyphens. Supply all three whole amounts, using zero for each absent currency.
Subject and body are plain text, at most 96 and 640 characters respectively.

```ts
const receipt = await env.DELIVERIES.deliver(
  { account, slot, alias, seed },
  { id, subject, body, credits, alloy, shards },
);
```

- Record the returned ID and UTC timestamp (`at` in milliseconds) in the operator's private log.
  On an interrupted request, retry with the identical recipient, payload and ID. A repeat returns
  the first receipt. Reusing the ID with different content fails.
- The receipt and deposit share one guarded write to earnings. The accounts reject a changed
  commander or an overflowing balance. Each commander can retain 128 deliveries. A full log refuses
  new deliveries so an old ID cannot be replayed after eviction.
- Opening the terminal refreshes the crew. The authenticated reply carries receipts to the player's
  mailbox on either deck or Court. Wallets settle through the same crew and save reads as mission pay.
  Sent Credits stay out of what missions paid: they reach the wallet and raise no level
  ([[Credits Sent to a Commander Only Fill Their Wallet]]). There is no claim action. Deleting the
  commander deletes the earnings row and receipts.
- Browser storage keeps read markers and recent campaign reports. Private receipt text and amounts
  stay in memory until the session ends or the commander changes. Each browser tracks its own reads.
  A fresh browser rehydrates deliveries from the account.
- Run `node --test server/accounts/deliveries.test.ts client/src/page/mailbox.test.ts` against
  disposable test data before issuing mail. No deployed operator binding is included here.

## In the game

- **The account form** offers Use Discord beside its main button, and a player whose account Discord keeps is asked a
  callsign alone. The page back from Discord opens on the commander screen, which says what came of it.
- **Settings has an Account section** in a game played online (`accountPart.ts`), from the recruit's first pause: who is
  signed in, Discord, the password, signing out here or everywhere, and Delete account, held as a commander's deletion
  is. It asks the accounts as it is opened, through the game's thread, which alone holds the session (`accountDesk.ts`).
- **Signed out or deleted**, the player is a new guest: the room is joined again and the commander screen opens on empty
  slots, saying what was done.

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
- A password's hashing, 100,000 rounds, takes more processor time than the Workers Free plan's 10 ms a request, which
  the paid plan the account is on does not hold it to ([[The Server]]). One new password account went through live.
  Guests hash no password.
- Cloudflare counts in each of its locations apart, so its limits are near, not exact; the database's limits
  hold across them.
- A player with no Discord linked who forgets their password has no way back: the accounts keep no email. Discord, once
  linked, cannot be unlinked but by deleting the account.
- The page goes to Discord with a full load, so a mission resumes at its last checkpoint.
- Discord sign-in was tried with a stand-in for Discord, and a real outage of the accounts only in the tests and a local
  browser.
