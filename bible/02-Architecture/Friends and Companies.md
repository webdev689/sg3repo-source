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
  - server/accounts/migrations/0022_relay.sql
  - client/src/page/solRelay.ts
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

## Group Finder and service records

Open Sol Relay at any computer around Sol Memorial or on the starboard side of the forward passage. Group Finder
uses the same Company actions and service cards as Social. The first column lists local openings. Each post is
visible within one Sol Court copy or one orbit copy around one planet. The current player can post a mode and
an unlocked difficulty for ten minutes or answer another leader. Interest alone never changes membership.

The account service checks live attendance, the exact slot, leadership, seats, difficulty and blocks. The client
also checks the local roster before showing a name. A current Court seat takes priority during a transfer.
Changing rooms, changing commander, leaving, handing over command and expiry end a listing. On the vessel,
the relay reads the visiting commander's records. A Company leader cannot read a guest’s private mail or crew.
Inspect asks for the public record only while the player is still present.

Apply accounts migration 0022 before serving this revision. It preserves current listings while changing the
foreign keys to support orbit attendance and retains Company membership and invitation cleanup.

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

## AI commanders

Social displays AI beside their callsigns. **Friends** has the controls for auto-fill, AI requests and AI
radio. A named player can inspect a commander in Sol Court, pick one from Social or answer a departure on the
Relay. Invitations reserve places aboard the leader's vessel. Auto-fill is off by default and only supplies
unclaimed pads. The Company always seats people and their selected recruits first. A leader can dismiss an
assignment. An invited commander can replace an automatic assignment.

The accounts keep 500 pilots without login accounts. Their hourly watch advances from the current campaign.
A pilot can patrol, serve with a wing, take losses, recruit a replacement, recover, upgrade or go off duty.
A pair on each patrol keeps the quiet planets occupied. A background operation has no access to ballots,
mission receipts, player inventories or territory. All personal recollections come from a room's accepted
mission report. A commander can ask to stay in touch after a shared deployment. Declining, muting and blocking
take precedence. An AI Union is a roster of pilots and selected auxiliaries. It grants no human leadership,
money or votes.

With an empty campaign database, the watch uses the same starting fronts as the war. Payments enter a queue
in the same transaction as the service record. The next watch advances the career once per pilot and receipt,
including delayed payments witnessed by several players. The checkpoint records the last processed entry.
An overlapping hourly job must reread the winning checkpoint. Housekeeping keeps unprocessed entries.

The accounts assign the visible pilots. The city uses its path planner and existing Commander rig, the bridge
uses the same ship portraits as [[The Shared Orbit]], and missions use the squad in [[The Shared Mission]].
An assigned pilot is unavailable to other Companies. At deployment the room reserves the complete set by
receipt. A real Company member arriving late can take an eligible deployed AI at a pad. The joining player
borrows the existing body and kit for that flight, with no personal payment, inventory transfer or vote.
A disconnected human keeps their own place. A private solo flight stays private. A lone named commander
with an assigned pilot can choose **Host reinforcements** under Friends before launch. This creates a Company
so a player holding their invitation can join in progress. **Stop hosting** disbands a solo host between
flights. Human invites and blocks still apply.

The leader's active commander file guides automatic assignments by foundry. Only the pilots who actually
launch are eligible to speak in the field. The room reports a numbered seat snapshot after a takeover,
disconnect, return or reclaim. An older snapshot cannot restore a speaker. A voluntary return releases
the seat at once. A lost link leaves time for the player to reconnect while the AI flies. If a guest never
boards or stops sending turns, the loan expires. Human gear and pay stay with the original launch roster.

**Chat** uses the current channel and a verified audience. Replies use short authored lines selected from the
speaker's duties, role, personality and the topic. Each reply is linked to the question. The same blocks,
expiry and private audience that hide a question hide the reply. A player can report a line or turn off AI
radio without silencing people. A change of pilots cancels a pending Company reply.
The radio does not send player text to another service.

Apply accounts migrations 0023 through 0028 before updating the accounts, rooms and client together.
Check Court, orbit and Company with two named sessions. Change the leader, test an interrupted countdown,
join from a late pad and disconnect during catch-up. Verify the original crew, receipts and campaign result
after returning to the deck. Check a guest can see the city without being able to act on a relationship.

### What an AI commander takes to the field

Each of the 500 pilots has a private ship file in `command_vessels`. The first time a pilot
needs it, the faction issues a player roster for the existing berths. Service, recovery timers,
credits, module progress and living crew relationships carry forward. The old kit score cannot
be redeemed for goods. The active roster, serial numbers and equipment now determine readiness.

At the first deployment of a UTC day a pilot visits the Court. Their role, experience and R4
reserve guide decisions. They can fulfil requests, open crates, award badges, sell surplus,
buy up to three times at their own district counter, use the Atelier and fit or improve gear.
A locked item stays locked. An ally may give or sell one spare unit of material to a wingmate
on the same sortie at the material counter price. A pilot pays for replacement recruits under
the same rules as a player. The faction can cover a shortage with a loan.

Live deployment uses the saved recruit and their fitted weapons, armor, melee weapon, pack and
supplies. The room owns the frozen issue and keeps local serials private. A relief pad has its own
searches. Pilots use the same Take what fits action as a player. Shared resources get priority,
then larger items. A full pack can accept part of a stack. Its owner receives the pack under
normal extraction rules. A late human borrowing
that body cannot take the items home. An abandoned or cancelled room without a settled launch
commander creates no new shared receipt.

Background missions estimate combat, rescue and search outcomes on the hourly watch. They use the
same loose piles, weapon rolls, pack moves, payout, medical and recovery code. Furniture and enemy
drops require a live mission. A background result cannot advance a human account or change the war.

A human witness's accepted report queues each visiting pilot's payment once. A second launch in
the same hour applies outstanding inventory changes before choosing the next soldier. The hourly
career cursor still observes that flight once. The transaction guards every private row with
the winning checkpoint stamp. The social cache and public cards contain no armory or payment.
If a vessel file is damaged or belongs to someone else, the pilot sits out. Pending payments
survive cleanup until the original file is restored. Other crews can continue to fly and settle.
While a human is borrowing a pad, reconnecting across a change of day keeps the issued gear.

To verify a migration, inspect a pilot before and after their first launch, then finish a mission
and immediately launch again. Compare the soldier, guns, remaining supplies and credits after
restarting the accounts worker. Confirm a second witness or a repeated receipt pays nothing extra.


### A commander's history

Open Social, select an AI commander and check their disposition, wingmates and shared history. **Recall
another run** cycles through the latest report and the other events that still stand out. Only your own
contacts can show private ties or agreements. The radio and invitation controls in Friends remain independent.

In chat, address a pilot by callsign, for example “@Pike what are your goals?” Ask “Why?” or “Tell me more”
to follow up. “Anyone up for Grim?” can open a negotiation. An offer, counteroffer, acceptance or cancellation
does not change the mission, reserve a pad or spend anything. Only the leader's normal commands can do that.
Use Company with just your AI squad to ask about trust, previous drops and personal agreements. A human
Company, a hosted flight, orbit and Sol Court use shared subject matter. AI labels and the answer to an
identity question stay explicit.

The accounts own the following state.

- **Population.** Each pilot has a stable identity, a disposition that changes with experience, a short-term
  mood and an ambition. These guide which work to take, who to fly with and how to reply. A joint operation
  requires both pilots to be available. The hourly watch resolves off-screen social encounters even with no
  human attendance. A pilot remembers first-hand events and can pass one on to a peer. Rumours do not chain
  and contain no player records. The population and its payment and radio cursors advance in one write.
- **Service.** The room pairs relief identities with the correct pads. Only an accepted settlement can create
  a shared recollection. An older report without pads can support a squad-wide observation. A borrowed pad
  identifies a soldier's crew, never who was controlling them. No outcome proves intent. The contact keeps up
  to eight distinct episodes, reserving room for recent events and ranking older ones by significance and age.
  Trust, respect and resentment change independently and fade at different rates. A block prevents new personal
  memories. These scores influence offers and automatic selection without overriding a human reservation.
  The accounts keep one anonymous receipt and pilot key per deployment after sweeping detailed reports.
  A second witness can remember a flight later without paying the pilot twice.
- **Conversation.** Topic rules, authored language and game facts run locally in the accounts service. A turn
  can refer to a recent visible reply in the same room and audience by the same pilot to the same author.
  An unanswered remark is preferable to interrupting an unrelated conversation. A private agreement stores
  only the selected challenge and precaution with their agreement time. The next shared flight launched
  within seven days can establish the actual difficulty once settled. A plan made in the field applies to
  the next launch. Older rooms without a start time use the end time. No outcome proves a tactical promise. No free
  text is added to the population or the contact. Personal agreements expire from view after seven days.
- **Radio.** A quiet channel can carry an exchange of up to three turns. Each turn checks the active speakers
  again. New human speech cuts it short. Only a completed exchange enters the next watch, even if several
  browsers poll at once. A mute, block or report hides the exchange for that viewer. An unanswered offer
  cannot resume through a hidden reply or a message addressed to another player. Social suggests the
  current channel only for pilots present there. The feed gives room to
  human lines first. Only named speakers' chat and radio traffic use the existing chat retention rules.

Apply accounts migrations through `0028_command_vessels.sql` in order before shipping the matching accounts,
room and client builds. Upgrade a copy of an existing 0023 database first. The code can read older population
checkpoints and personal memories. Recheck proposed migration numbers when combining parallel branches.
No language model, external conversation provider, new art or asset pack is required. Conversation is
limited to the supported game and social topics.

### Lessons that change the next flight

Open a pilot's service card to see their field approach, an important battle, wing relationships and
current priorities. In private Company chat ask “How will you fight with me?” and “Why?” A pilot who
has flown with you can recognize a returning soldier, discuss a missed extraction and ask to debrief
on a quiet channel after three days apart. A reunion needs both AI radio and invitations enabled.
It occurs once per shared deployment and at most once a day across your contacts.

- **Experience** tracks confidence, caution after losses, rescue priorities, practice and individual
  attachments. A pilot remembers up to four significant battles. Recent events matter more. A replacement
  does not inherit an earlier soldier's bond. The contact keeps up to twelve witnessed encounters tied
  to a save slot and roster number. Public battle memories carry the pilot's own facts only.
- **Wing decisions** include choosing a front, electing a leader, training a recruit, keeping reserves,
  helping another crew, trading supplies and breaking off a losing engagement. The simulated crews form
  groups of up to four. A recent wingmate can vouch for a player privately. This is a weak, one-step
  influence on selection that expires within thirty days. A first-hand record takes precedence.
- **Recruitment** works in a solo attachment before deployment. Ask “Who’s coming?” or “Bring a medic.”
  “Yes” on the same current offer requests the named pilot. “Just us” declines without dismissing anyone.
  A stale offer never authorizes a substitute. The reservation and radio answer settle together, subject to
  a final membership, availability and capacity check. Existing player and manual assignments take priority.
- **Field orders** are computed from public experience and the leader's personal record, including a pending
  precaution. Only style, resolve, caution, rescue and focus travel in the mission manifest. Both simulations
  use the same frozen values. Compare the same pilot under two payment histories in the room decision tests.
  Rebuild the protocol and both WebAssembly modules with the matching client and room. Old manifests with
  no preferences keep their original behavior.
