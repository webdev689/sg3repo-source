---
type: system
status: live
code:
  - server/accounts/social.ts#socialAsk
  - server/accounts/friends.ts
  - server/accounts/companies.ts
  - server/accounts/places.ts#copyFor
  - server/accounts/migrations/0006_friends.sql
  - server/accounts/migrations/0021_departures.sql
  - server/accounts/departures.ts#departures
  - client/src/page/departureBoard.ts#departureBoard
  - client/src/page/menuForms.ts#wireSocial
  - server/rooms/attendance.ts
  - client/src/net/socialLink.ts#SocialLink
  - client/src/game/friendsDesk.ts#FriendsDesk
  - client/src/page/socialDesk.ts#SocialDesk
  - client/src/platform/social.ts
---
# Friends and Companies

Players with a username add each other as friends, go together as a Company of up to four, and land in the same Sol
Court ([[The Shared City]]). Ported from No Shores ([[Friends, Blocks and Companies]]).

## What the player does

- **The Social tab** of the pause menu, in the city and aboard the vessel, lists who is in the place, and beside them
  the player's friends, Company, those who asked them and those they block. Those who wait for an answer come first, in
  gold, and the tab wears a gold mark while any do.
- **A friend is added** by typing their username, or from the card of a player in the city. The one asked accepts or
  declines. A guest is told to name their account in Settings first ([[Accounts]]).
- **A Company** starts with an invite and has a leader, who alone invites, takes members out and hands the lead on. Its
  members board the leader's vessel ([[The Shared Vessel]]).
- **Join game** on a friend's card goes to their city: from the bridge at Raum the commander goes down to it, and from
  another copy they move across. A full one is said to be full.
- **While they play**, a card under the compass says who has asked something of them, once, and never over a screen that
  is still covered.

## How it works

- **The accounts keep it** (`server/accounts/`), in tables of their own. `POST /v1/social` answers all of it as it
  stands, and `POST /v1/social/ask` does one act and answers the same. The page reads it every half minute as it plays
  and after each ask, so an ask reaches the other player within that. A read is also how the accounts know a player is
  playing: one not heard from for 100 seconds is offline.
- **A block is never told.** An ask or an invite of one who blocks the asker is kept and reads to them as any other, and
  the one who blocks is never shown it. Unblocked in time, it is. A block ends the friendship and the invites between
  the two, and keeps the one blocked out of a Company with them.
- **Limits**: 100 friends and requests of their own a player, the newest 100 who wait on them shown, four in a Company,
  invites that stand ten minutes, or until their sender leads no longer, and a member gone from the game ten minutes is
  let go. A leader who deletes their account hands the Company on, as one who leaves does. Each is counted in the
  statement that writes, so two asks at once cannot pass it.
- **Where players are.** Each copy of the city tells the accounts who is in it as they come and go and once a minute,
  and that word lasts two and a half minutes. One the accounts do not take is said again after a second, then after
  twice as long each time, up to the minute (`attendance.ts`). A ticket for the city then names the copy to try first:
  the friend's one the player asked for, else the one they dropped out of, else where most of their Company are, else
  their friends.
- **On the page** the game's thread holds the link and the menu asks it ([[The Game Thread]]). In the city a player is
  known by their account's username, which the room says of all but guests ([[Messages]]).

## Court departures and service records

Open Departures at the square or in Social in [[The Shared City]]. Named players in the same Court copy
can post for Operation, Defense, Expedition or Conquest. A solo commander or Company leader chooses a
difficulty unlocked by their visiting commander. The accounts use the same settled earnings and unlock
levels as the briefing. Open seats come from Company membership. Marking interest lets the leader invite
that player. They still have to accept. The leader picks the actual mission on the vessel.

A notice lasts ten minutes at most. Closing it, boarding, changing commander or copy, handing over command
or filling the Company clears it. The room roster filters out departed players between account reads.
Only the leader sees the list of interested commanders. Blocks work both ways. Writes share the existing
60 social actions per account per hour. A visible city menu or a leader recruiting in the Court refreshes
the board every eight seconds.

Select a commander in the Court or their Social card to read their settled mission, win, kill and rescue
totals. Where available, the card shows the equipped weapon and rarity, utility and throwable of the first
member of their selected squad. The accounts read the visiting slot and return only these public readings
and faction. The roster, inventory, serials, funds, incidents and medical information stay private.
No record appears for guests, blocked accounts, absent commanders or unreadable crews.

Apply migration 0021 before serving the new accounts code. Regenerate the protocol from both schemas and
deploy matching room, WebAssembly and client builds.

## Text chat

Open Chat with Y, / or the HUD control. A named account can speak to its Sol Court copy, its orbit around
one planet in one copy, or its Company. The Company channel travels with the squad. The server checks
membership on reads, sends and reports. A draft cannot follow its author into another audience.

Each channel shows at most 40 recent messages from the last 15 minutes. A Company member sees only
messages since joining. Each line allows 240 characters. The server checks text, limits repeats and shares
the rate limit across channels. Muting lasts for this session. A block works both ways across sessions.
A report hides the message from its reporter and copies the original into `chat_reports` for private review.
The hourly sweep removes reports after 30 days. Operators can set an account's `chat_restrictions.until`
in Unix milliseconds. Reports never impose restrictions automatically.

Apply accounts migrations 0018 through 0020 before serving the new accounts code. Rebuild the protocol
and ship matching rooms and client builds together. In Sol Court, on the deck and in orbit, three dots
replace a commander's level for other players while inventory or pause is open. Orbit updates on the
presence refresh. The saved level never changes.

## Limits

- Players in the city can read each other's usernames, which is what a friend is added by. A username alone signs no
  one in.
- Blocking a player does not hide them in the city or around a planet, nor take them out of a Company both are in: its
  leader can, or either can leave.
- Every friend and Company member can see that a player is playing, and that they are in Sol Court.
- A Company goes on missions together ([[The Shared Mission]]).
