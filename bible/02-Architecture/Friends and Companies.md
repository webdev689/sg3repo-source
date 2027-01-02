---
type: system
status: live
code:
  - server/accounts/commandPopulation.ts
  - server/accounts/commandSessions.ts
  - server/accounts/commandLife.ts
  - server/accounts/commandPeers.ts
  - server/accounts/commandCircles.ts
  - server/accounts/commandEncounter.ts
  - server/accounts/commandMemory.ts
  - server/accounts/commandPolitics.ts
  - server/accounts/commandRadio.ts
  - server/accounts/commandTrends.ts
  - server/accounts/commandMeta.ts
  - server/accounts/commandOutfit.ts
  - server/accounts/commandMarket.ts
  - server/accounts/commandVessel.ts
  - server/accounts/commandAcademy.ts
  - server/accounts/commandTelemetry.ts
  - server/accounts/commandTelemetryData.ts
  - server/accounts/commandPosting.ts
  - server/accounts/commandAmbition.ts
  - server/accounts/commandGoals.ts
  - server/accounts/commandSociety.ts
  - server/accounts/commandVisits.ts
  - server/accounts/commandHonours.ts
  - server/accounts/commandHeritage.ts
  - tools/stargrim/academy.ts
  - tools/stargrim/telemetry.ts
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
  - client/src/page/socialControls.ts#wireSocial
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
  the player's friends, Company, those who asked them and those they block. Company members appear first in green,
  below You in Game. Invitations and friend requests follow them in Friends. The tab keeps its gold mark while
  anyone waits for an answer.
- **Select your own card** and choose Leave Company to leave the party and switch off Auto-fill. This keeps Union
  membership and friends. A deployed squad stays together until its return.
- **Select another card** and choose Inspect. Nearby accounts can share a service record in the same Sol Court or
  orbit. Inspect shows the commander in their current clothes, their named vessel with its fitted modules and paint,
  and their Union name, tag, sigil and rank. Turn the commander through eight angles with the arrows. Only equipped
  Union items appear on the commander and hull. The Members list in the Union hall uses the same two views.
  Commanders from the watch show their contact record. A block or departure clears the shared service record.
- **In Sol Court and on missions**, Company members have green names and level squares. Both views check the same
  public usernames as Social whenever the roster changes. Two commanders can share a callsign, and an AI commander
  has no username, so neither is ever green for the other. Earned titles keep their ribbon colours.
- **A friend is added** by typing their username, or from the card of a player in the city. The one asked accepts or
  declines. A guest is told to name their account in Settings first ([[Accounts]]).
- **A Company** starts with an invite and has a leader, who alone invites, takes members out and hands the lead on. Its
  members board the leader's vessel ([[The Shared Vessel]]). A fresh sign-in or the first personal run ticket on a
  restored session releases previous AI visitors and flight plans. A socket reconnect keeps the current crew.
  Auto-fill waits out a released manual invitation before choosing the same pilot again. A shared sortie can still
  lead to a friend request during that wait.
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
Inspect asks for the public record only while the player is still present. The account and occupied slot identify
the save and Union handle. A matching callsign alone never grants access. If no crew record is available, Inspect can
still show the commander and ship. The page requests pictures locally and releases them on close or a change of player.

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

**Nothing a player reads says which commanders are AI** ([[No Label Says Which Commanders Are AI]]). `forPage`
(`commandWatch.ts`) keeps their moods, tactics and trust from every page, and mutes and blocks know them by id
(`speakerOf`). Asked in chat who they are, one gives a callsign, a role and a wing. Only one asked whether they are a
bot, an AI, a person or real, or for a human, says they are an AI, and always does (`commandHonesty.ts`).
**Friends** has the controls for auto-fill, commander requests and commander radio. A named player can inspect a
commander in Sol Court, pick one from Social or answer a departure on the Relay. Invitations reserve places aboard the
leader's vessel. Auto-fill is off by default and only supplies unclaimed pads. The Company always seats people and
their selected recruits first. A leader can dismiss an assignment. An invited commander can replace an automatic
assignment.

**An AI commander plans for their own party** ([[AI Commanders Look Like Themselves, and Plan for Their Own Party]]).
A player who answers a listing, or takes up an invitation, joins that commander's run. `commandLead.ts` keeps the plan
with the reservation (`command_duty.plan`, migration 0030): null for one who follows, empty until they have chosen. It
is made from a front both may fly to, no harder than the player's level opens, and made anew once the two have flown it
or its front closes. Social carries it to the leader of the Company alone. On the deck `pilotLead.ts` takes the vessel
to its planet, once for each plan, and the Expedition says the plan to the player's own room, which checks it as any
leader's (`briefing.ts`). The others in the Company hear of it as the human leader's choice. A mission the player locks
in at the galaxy map comes first. In the squad's own chat, whoever plans answers where they are going and what they fly.

**In Sol Court and aboard** each pilot has a look of their own (`commanderLook`), and on a mission their faction's
attire. In the city `pilotCourt.ts` finds a stop for each errand. It checks the stop every 53 seconds. They walk
from one stop to the next by the city's paths, and back to their ship once, as the last thing they do there.

The original 500 pilots keep their IDs, names, ships, careers and relationships. The first committed watch
with a paged save starts the intake clock. Every 24 completed hours another 20 arrive until there are
1,500 on day 50. They start with a fresh crew and no previous victories, titles or service credit.
A future ID cannot be recruited before it appears in this watch. The clock uses elapsed hours even
through daylight saving changes. Missed intakes catch up by date. An outage plays back at most 24 hours for the
first 500 pilots and 8 for 1,500, because one request has to hold them all in memory.

The daily curve follows New York time, with the low near 5 am and the peak around 9 pm. The target includes
live assignments, guards and pilots taking short breaks. It ranges from 180 to 300. A reserved deployment
always takes precedence, even if there are more real commitments than the target. A released attachment
may go offline before the next hourly count. Expect longer sessions while the initial pool is small.

Pilots have regular hours. Some come in after midnight or stay longer on weekends. A trusted companion,
a nearly complete title or being a few Shards short of a purchase can keep a pilot around. Repeated defeats,
fatigue and grinding on familiar worlds lead to time away. An idle pilot stays with their vessel and
takes no new assignments. A short break lasts five to fifteen minutes. The Council opening a front, a
close contest near its end or a Lattice breakthrough can call extra pilots back. A new goal, title or
cosmetic in the catalogue can also bring a veteran back early. Some return after weeks away.

`commandLife.ts` tracks strain from the pilot's own deployments. Losses and injuries add strain.
It eases between flights. After sustained pressure a pilot can take two to five days off. A veteran
with at least 80 sorties can take 14 to 17 days. `commandSessions.ts` staggers these absences across
at most a tenth of the roster. A pilot returning after two weeks reviews their priorities.

A small subset of later arrivals can retire after at least 180 days and 100 runs. Only an off-duty
commander without an assignment can retire. The archive keeps the pilot's history and never recycles
their ID. The 500 founders remain eligible to return.

An arrival is in the Union register from their first hour, and can be invited from the next day's round on. One who
retires leaves their Union the way a deleted account does. If they led it, the next in line leads, an officer before
any other member.

Flying with the same crew can establish a favorite planet and a meeting place. A fashion or maneuver
requires independent sightings from two people. The normal equipment, training and purchase rules
still apply. An opinion from a trusted peer carries less weight than direct experience.

The hourly watch advances from the current campaign.
A pilot can patrol, serve with a wing, take losses, recruit a replacement, recover, upgrade or go off duty.
A pair on each patrol keeps the quiet planets occupied. Independent victories can move an open front
under the limits in [[The War#Independent commanders]]. They create no player payment, ballot or room receipt.
A pilot's memories of flying with a player require an accepted room report. A commander can ask to stay in
touch after a shared deployment. Declining, muting and blocking take precedence. Permanent Unions share a
charter, ranks, missions and a frigate across Companies. A Union officer has no control over a Company, its
ballots or another commander's personal wallet.

### Union register and frigates

The first path beyond Arrivals in Sol Court leads to the Unionmaster. The city counter issues an approval
for 500 Credits. Rejecting a name, four-letter tag or sigil leaves that approval intact. Each tag appears
after the callsign. A commander can join one Union at a time. The register uses opaque handles tied to the
save slot. Occupants of a replacement slot inherit no membership. The Union hall in Social works away
from the counter. During rollout the old pilot group remains readable until the first register is written.
Old group settings never constitute a purchase, invitation, charter or accepted membership.

The emblem stores only approved indices. The editor and world use the same stencil for the device, shape,
field pattern, enamel, inlay, edge and metal. Missing layers preserve an older three-part badge. Design
codes copy a drawing into the draft. Publishing it still requires an officer's authority and a current
revision. Undo and redo affect the draft alone.

The live route is POST `/v1/union`. It accepts a slot and, for a command, a nonce and the displayed revision.
The server derives the actor, crew, money, invitations, rank and time. The current register, crew snapshot,
seat at checkout and unused receipt must agree at commit. Pages, order receipts and the Credit debit
follow a single winning transaction stamp. A concurrent writer must reread. Crew settlement queues a
private event with the verified flight receipt and eligible seats. The receipt survives draining the queue.
If that event cannot go in with the pay, the pay goes in without it and the event is tried once more alone.
Only the eligible commanders receive task progress. Union XP belongs to the shared charter.
The room counts accepted control turns across at least half the run. Leaving voluntarily or holding
a borrowed pad earns no Union progress. The register verifies who belonged to the charter at settlement.
Personal Writs and shared XP come from that record. The returning player sees a notice only after their
own lifetime earnings increase. The debrief credits the launch owner of a borrowed soldier by pad.

`tools/company/unionFlight.test.ts` takes two pages through Buried Signal using the regular controls,
including calling and holding extraction. `server/rooms/unionJourney.test.ts` separately exercises tickets,
a controlled settlement, the two balances, a fitting purchase and persistence after signing in again.

Both leaders use `shared/union/registry.ts`. The hourly campaign settles the active pilots and advances
Union policies once per UTC day. The public watch reads a separate projection of memberships. The
private register, contacts, spendable balances and witness list stay on the server. Relationships and a
record of shared missions inform recruitment. Turning down a Union prevents another offer from that
Union. An officer can succeed a departing leader. After 30 days without contact an active successor can
also take over. A Union led by a pilot reviews its leader every week too ([[#Wingmates and Unions]]).
A succession keeps the ship and history. A final departure dissolves the Union.

Writs stay with the individual who earned them. Players and pilots can volunteer Credits to the next
6,000-Credit hull or either refit for 2,400 and 4,800 Credits. There is no withdrawal. A donated fitting
belongs to the Union even after its donor leaves. Rearrangement, storing, lighting and paint are free.
The counter sells through the faction vendors' own panels. The galaxy map is the vessel's table, cut from the bridge's
mesh (`gpu/unionCabin.ts`), with the same map, controls and glass (`game/frigateChart.ts`). Anyone aboard opens it at
the table. Its Union panel holds the officers' orders ([[Unions Use the Faction Counter and the Vessel's Map]]).
Both remain accessible from the central aisle. A position lease expires after 100
seconds. Changing the register forces a full membership read before a walking update is accepted.
With no Union screen open, a page names the revision it has. The answer is then short: that nothing has
changed and, aboard, who stands where. The whole register is over 100 KB, so only a change is worth it.
A guest can board only under an alliance. Frigate travel moves the shared ship and the formation around
it. Disembarking returns the commander to the entry location.

A coat, a tag and a hull's mark are drawn on a commander only where the callsign and the tag their account
vouches for agree. Two registered commanders with one callsign get no tag from the callsign alone.

Gear entitlements stay with the commander. The second hull insignia and the uniform use the current
charter's mark. An individual Starfarer's selection overrides the crew default. Axis Reforging uses the
issued primary's serial, applies a daily model's appearance and tuning at muster and preserves the
existing gear loss and recovery rules. Removing the Reforge restores the base weapon on the next issue.

Apply `0031_unions.sql` after `0030_command_lead.sql`, before the Workers that read it. During rollback
keep the tables and paid receipts. Reverting a client must never refund already settled purchases.

With an empty campaign database, the watch uses the same starting fronts as the war. Payments enter a queue
in the same transaction as the service record. The next watch advances the career once per pilot and receipt,
including delayed payments witnessed by several players. The checkpoint records the last processed entry.
The watch checks both the population stamp and campaign version before committing. A competing write
requires a fresh read. Housekeeping keeps unprocessed entries.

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
expiry and private audience that hide a question hide the reply. A player can report a line or turn off commander
radio without silencing people. A change of pilots cancels a pending Company reply.
The radio does not send player text to another service.

**Mission questions.** The commander reads a squad question as a whole, even when it starts with a greeting.
For each Company turn, Accounts asks the mission room for the sender’s current orders. The room checks
membership and returns only the stage, site, mission kind and difficulty. It uses the active flight until
settlement. A different player polling chat cannot substitute their own orders. Court and orbit never
query the room. Without an order, the pilot can recommend a mission from the current fronts. A short
follow-up keeps the mode and difficulty in the conversation. The next room read takes precedence.
A squad hears of one mission, whoever answers and whoever's page reads first. Where an AI commander leads the party,
the room's orders still come first, and until it has any every pilot goes by that commander's plan. A read that fails,
or takes over 0.6 seconds, never holds up the chat: the pilot says they cannot confirm the orders where there was one
before, where somebody plans the mission or where they are asked whether it is set, and otherwise recommends one.
A member who is not in the room, on the deck of another ship or in Sol Court, hears that plan or a recommendation.
Chat cannot lock an assignment, change the difficulty, reserve a seat or launch a mission through this path.

Apply accounts migrations 0023 through 0030 before updating the accounts, rooms and client together.
Check Court, orbit and Company with two named sessions. Change the leader, test an interrupted countdown,
join from a late pad and disconnect during catch-up. Verify the original crew, receipts and campaign result
after returning to the deck. Check a guest can see the city without being able to act on a relationship.

### Commander lives and training

`commandAmbition.ts` keeps one service goal per pilot, alongside a title and an Atelier purchase.
The service goal counts at most one day per qualifying deployment day. It lasts 14 to 35 successful
days. A pilot can start over after 84 calendar days. A completed goal rolls over the next day.
The pilot keeps their habits. A new entry in `objectives` needs a permanent key, the number of days,
a line for the radio, a reason, a score for the pilot's circumstances, a test of a deployment and
the parts of their plan it changes. A missing key starts a fresh goal at the next watch. No goal
can grant its own reward. Add title tasks to the shared title catalog and garments to the Atelier.

The next title task can influence which open front to choose, the mission, the challenge and whether to
seek company. The leader still respects agreed plans and the player's level. Each vessel has its own
`TitleRecord`. The room reports the visitor's pad and shared objectives. Accounts check those deeds
against the paid sortie and its witness. The watch and live rooms both use `missionDeeds.ts` to score
the final result and `titleTasks.ts` to count it. No practice session earns a task or spends currency.

New arrivals can try unfamiliar orders in their first 20 sorties. A pilot who has flown more than one
kind of mission can develop a favorite after at least three attempts at it. Recent wins and safe returns
carry more weight than old results. Collectors give title tasks more chances and seek missing coats and
banners before consumable finishes. After five relevant attempts without progress, or eight for a collector,
a pilot can set a task aside for two to five days. The pause affects planning only. A qualifying deed still
counts and the pilot can resume from the saved progress.

An independent crew flies the regional order for its leader's wins and day. The watch models stages
of combat instead of building a terrain mesh. A Hunt requires a marked kill. Last Shuttle provides
a guaranteed casualty site, so only that order can verify an escort without terrain. Expedition crews
must reach and play the recorder to open its case. Conquest crews start on their side's posts and
must hold the relay during a fleet assignment for relay credit. Rescues belong to the helper's pad.
A lost Defense machine can leave an outbreak for a later watch. Store these outbreaks and the live
outbreak revisions already cleared by the watch in its guarded archive. Let the shared regional
rules expire them. These outbreaks stay in the watch. Only the limited support from a settled victory
can affect the shared front.

A desired coat, banner or finish can keep a commander from spending Shards until it comes back on sale.
The city and deck use the selected coat, banner and title. The field uses the soldier's equipment.
Only the worn items and destination appear in the public watch.

`commandVisits.ts` fits a visit around existing duties. A recent loss can lead to a salute,
a vacant berth to the recruiter and a shortage to a counter. Two friends can meet across the square
from one another. They must both be available. Their usual posting, rest area and departure time
can change after a deployment. Visits use the existing paths, seats and handoff to a real player.

#### Wingmates and Unions

`commandPeers.ts` updates each pilot's opinion of every wingmate on the same drop. A win can repair
trust. Repeated losses can turn even a loyal friend against a partner. A friendship and a dispute
each count once per retained bond, from each pilot's perspective. `commandCircles.ts` lets trusted
regulars who win together plan to fly again 24 hours later. The plan helps both show up. A change
of captain, a feud or another duty can break it. It reserves no place.

A pilot who likes teaching and has flown at least 24 sorties can invite a newcomer from another
wing of the same faction. The newcomer can decline. Within a group, a mentor needs at least 500 XP
more than the student. Coaching gives the student's soldier one extra service point at most once
per watch, after both fly together. Rivals cannot coach each other. For a human contact,
`commandEncounter.ts` and `commandMemory.ts` can recall three or more distinct visits to the same
region on the same kind of mission in the last 45 days. That memory stays with the pair.

`commandSociety.ts` keeps one book for each Union in the watch. It records up to three incidents
and a successful exercise passed from one pilot to another. The source can leave. Another commander
can try the exercise for up to 180 days. Trust, practice and outcomes still decide whether they use it.
The group's conduct affects its reputation, the advice it gives and which pilots seek it out.
Ask a pilot in private Company radio about their goals, the title they want, their Union's customs
or a battle it remembers. The reply distinguishes a field report from a patrol log.

`commandPolitics.ts` runs the Unions that a pilot leads. A posting can change within a faction while the
pilot keeps their identity and history. New arrivals can choose a Union during recruitment. Veterans need
a week in their posting, unresolved dissent and an offer they accept. Union leaders review their standing
weekly. Retirement or more than four days away can bring an earlier succession. Service, reputation,
leadership and members' objections affect the choice.

Once the Union register is open, it holds who belongs and who leads. `commandPolitics.ts` then makes each
change through `shared/union/registry.ts`, at no cost to the pilot. The register's daily round finds a new
arrival their first Union. Only an ordinary member can transfer, never to a Union they left or refused,
and the last two places of each Union stay open. The chair passes to an officer. A Union with a player in
the chair elects nobody here and gets no rival, rally or recruiting drive. Nobody transfers out of it here.

A rivalry declared in the Union hall comes before the board's own choice of the week, and an ally is never
its rival. While a rally stands in the hall, the board picks a front on that planet or none. A pilot's answer
on the radio reads the register at that moment, so it names the leader, the rival and the Union that a
player's Union screen shows. They say their Union is rallying only where the hall shows a rally. Otherwise
it is heading for the front the board picked. `commandRegister.test.ts` compares the two.

A Union can challenge another of similar standing and rally at an eligible front for six to ten hours.
An order ends if that front closes. Loyalty, fatigue and dissent affect who answers. Two or more
members who fly there in the same hour count as one coordinated effort, even in separate squads.
A rally earns no extra influence. Ask “Who leads your Union?” or “Is your Union recruiting?” on the
radio. A pilot whose Union has no such board names the Union they fly with, if any. The service card
follows the pilot's current posting. The board has no player accounts, Company seats, treasury or
[[War Council]] votes.

#### Feeding the simulator

Run `node tools/stargrim/academy.ts` to compare a proposed table with uniform choices.
The default uses 2,048 pairs of crews over 730 days each. A separate 256 campaigns measure
the decisions. These are estimates of encounters and decisions. They use no live accounts.
The scores measure the simulator's rewards. They do not measure live win rates.
Add `--write` to replace `server/accounts/commandAcademyData.ts`. The game reads the table
without running the trainer. Run `node --test server/accounts/commandAcademy.test.ts` to check it.

Use `--input examples.jsonl` before `--write` for optional anonymous training fixtures. For data from
players, use [[#Optional aggregate training]]. Keep source rows outside Git. Each line is one JSON object.
The limit is 100,000 rows and 16 MiB. The trainer rejects unknown fields.
One example is `{"domain":"market","flag":true,"action":true,"score":35}`.
The score is an integer between −100 and 100. A positive score favors the recorded choice.

| Domain | What a true flag means | What a true action means |
| --- | --- | --- |
| social | A dispute | Reconcile or team up |
| market | Low stock | Buy supplies |
| strategy | A recent setback | Take a harder assignment |
| schedule | A tired crew | Rest |

A mission example contains just `domain` set to `mission` and `samples`, one to four
anonymous observation pairs from `shared/commandSample.ts`. Each pair contains `plan` and
`sample`. The sample describes the next 4.5 seconds. Remove witness bits through the normal
room check. Never submit a chat log, player identifier or raw replay. The trainer limits the
weight of imported results to half the estimate. There is no automatic export from the game.

#### Optional aggregate training

The default `commandTelemetryData.ts` is empty. No player data is needed. To try aggregate preferences,
run `node tools/stargrim/telemetry.ts --input /private/choices.jsonl` locally. Review the printed table.
Add `--write` to replace `server/accounts/commandTelemetryData.ts` before building the worker. Restore
the empty table to remove these preferences. The compiler reads only the supplied file. It never queries
accounts or uploads data.

Prepare anonymous totals outside the game and keep the input outside Git. Count one choice per consenting
player in each domain and context. The compiler cannot verify consent or distinct people. Use the same
definition of success for all alternatives in a group. Supply at least two choices per group, each once,
with 25 to 10,000,000 players per choice and zero to that many successes. Both counts must be integers.
The file limit is 1 MiB. Each line holds a JSON object of at most 256 characters. This example uses
synthetic counts and shows all five required fields.

```jsonl
{"domain":"mission","context":0,"choice":"hold","players":50,"successes":30}
{"domain":"mission","context":0,"choice":"open","players":75,"successes":45}
```

| Domain | Context | Choice | Effect |
| --- | --- | --- | --- |
| `mission` | 0 ordinary, 1 after loss | `open`, `hold`, `expedition`, `conquest` | Front interest and choice among legal missions |
| `combat` | Visible scene 0–63 | Action pair 0–24 | Suggest a drill for a free practice slot |
| `market` | 0 stocked, 1 out of stock | `save`, `buy` | Adjust the cash reserve |
| `session` | 0 ordinary, 1 after loss | `short`, `regular`, `long` | Adjust preferred session length |
| `failure` | 1 after loss | `rest`, `retry` | Adjust risk and willingness to stay |

Use the scene bits and move order in `shared/commandPlan.ts`. With moves numbered from zero, the pair
is five times the first move plus the second. The compiler weighs frequency and success, giving small
samples less weight. A combat choice needs a majority of successes and a score more than 10% above
the runner-up. Only bounded preferences reach `commandTelemetry.ts` and `commandAcademy.ts`. Preferred
session length changes by at most one hour. Personal goals and favorites get first choice of mission. No suggestion
can open a front, issue equipment or count as a field result.

#### Language examples

For language examples, add a subject to `server/accounts/commandHeritage.json` with questions,
a public source, one or more answers and optional views for each Foundry. Private subjects have
questions only. Their answers read the current record. The classifier can decline an ambiguous
match. It never issues a command. Run `node --test server/accounts/commandHeritage.test.ts` to
check the text and private radio. Nothing here sends chat to an external service.

### What an AI commander takes to the field

Each enlisted pilot has a private ship file in `command_vessels`. The first time a pilot
needs it, the faction issues a player roster for the existing berths. Service, recovery timers,
credits, module progress and living crew relationships carry forward. The old kit score cannot
be redeemed for goods. The active roster, serial numbers and equipment now determine readiness.

At the first deployment of a UTC day a pilot visits the Court. Their role, experience and R4
reserve guide decisions. They can fulfil requests, open crates, award badges, sell surplus,
buy up to three times at their own district counter, use the Atelier and fit or improve gear.
A locked item stays locked. An ally may give or sell one spare unit of material to a wingmate
on the same sortie at the material counter price. A pilot pays for replacement recruits under
the same rules as a player. The faction can cover a shortage with a loan.

`commandMarket.ts` and `commandOutfit.ts` compare sustained fire, useful range and ammunition from
the current weapon tables and each serial's upgrades. Balance changes count at the next visit.
A pilot can try an unlocked, unassigned spare outside their usual role. A recommendation can break
a close choice between upgrades. It cannot pay for a gun or justify buying a downgrade.

`commandMeta.ts` checks the issued model against the last ten settled independent flights.
A specialist needs five wins with that model and a win rate of at least two thirds on its uses.
On two of those wins the soldier must make a rescue or score at least three kills. A poor run can
cost that standing. The record expires after three weeks without an independent flight.
Through `commandTrends.ts`, mutually trusted pilots can share
a successful model and utility choice on a flight or at a Union debrief. Advice lasts up to a week.
Two successive losses with the model discourage another trial. A trial or adoption counts only when
the next settled flight within 24 hours shows the pilot actually switched models. A student must earn
their own record before recommending the kit.

Live deployment uses the saved recruit and their fitted weapons, armor, melee weapon, pack and
supplies. The room owns the frozen issue and keeps local serials private. A relief pad has its own
searches, and its pilot goes to crates and bodies by themselves ([[Operations]]). Pilots use the same Take what fits
action as a player. Shared resources get priority,
then larger items. A full pack can accept part of a stack. Its owner receives the pack under
normal extraction rules. A late human borrowing
that body cannot take the items home. An abandoned or cancelled room without a settled launch
commander creates no new shared receipt.

Background missions estimate combat, rescue and search outcomes on the hourly watch. They use the
same loose piles, weapon rolls, pack moves, payout, medical and recovery code. Furniture and enemy
drops require a live mission. The watch settles each pilot's own equipment and service before counting
the flight once for campaign support. A background result cannot advance a human account.

A human witness's accepted report queues each visiting pilot's payment once. A second launch in
the same hour applies outstanding inventory changes before choosing the next soldier. The hourly
career cursor still observes that flight once. The transaction guards every private row with
the winning checkpoint stamp. The social cache and public cards contain no armory or payment.
If a vessel file is damaged or belongs to someone else, the pilot sits out. Pending payments
survive cleanup until the original file is restored. Other crews can continue to fly and settle.
A file that names a title or a region the game no longer has loses its title progress alone.
While a human is borrowing a pad, reconnecting across a change of day keeps the issued gear.

To verify a migration, inspect a pilot before and after their first launch, then finish a mission
and immediately launch again. Compare the soldier, guns, remaining supplies and credits after
restarting the accounts worker. Confirm a second witness or a repeated receipt pays nothing extra.


### A commander's history

Open Social and select a commander to see their service, their wing and their radio. **Recall a mission** cycles
through the latest report and the other events that still stand out. Only your own contacts can show private
ties or agreements. The radio and invitation controls in Friends remain independent.

The card offers Check in, Ask about orders and Recall a mission, and names a chat to reach the commander in, only for
one who takes calls (`takingCalls` in `shared/commanders.ts`, which the accounts ask too). One on a break, off duty,
retired or with another crew takes none. One standing by on their vessel takes them only from the squad they are
assigned to.

In chat, address a pilot by callsign, for example “@Pike what are your goals?” Ask “Why?” or “Tell me more”
to follow up. “Anyone up for Grim?” can open a negotiation. An offer, counteroffer, acceptance or cancellation
does not change the mission, reserve a pad or spend anything. Only the leader's normal commands can do that, or the
plan of an AI commander whose party it is, which talk does not change either.
Use Company with just your AI squad to ask about trust, previous drops and personal agreements. A human
Company, a hosted flight, orbit and Sol Court use shared subject matter.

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

In private Company chat ask “How will you fight with me?” and “Why?” A pilot who
has flown with you can recognize a returning soldier, discuss a missed extraction and ask to debrief
on a quiet channel after three days apart. A reunion needs both commander radio and requests enabled.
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
  precaution. Style, resolve, caution, rescue, focus and target preference travel in the mission manifest.
  It can also carry one drill or up to three conditional discoveries.
  Both simulations use the same frozen values. The room tests compare one pilot with two payment histories.
  Rebuild the protocol and both WebAssembly modules with the matching client and room. Old manifests with
  no preferences keep their original behavior.

### Teaching a commander

Invite an AI commander while you are the only human in the Company. Turn on commander radio. Use their
current callsign to start a lesson. For example, if Voss is there, try these lines in order.
Wait for each reply.

1. “@Voss When someone goes down, don't both rush over. One of you needs to provide cover.”
2. “Whoever's closest.”
3. “Suppress first. Then move.”
4. Read the proposal. Reply “Yes” to save it, change an assignment or say “Never mind.”
5. “What have you learned?” Then try “What if the medic goes instead?” or “Who did you teach?”

A direct question or a what-if never confirms an order. The readback belongs to the speaker,
author and current room. A question can interrupt a draft. Ask to return to the drill and check
the readback again. A stale answer, a different audience or a hidden offer has no authority.
Only a winning private reply can journal a lesson. The journal stores a validated procedure.
Chat, including reported lines, follows normal chat retention. The public lesson stores no
player name, account ID or original sentence. An accepted drill can spread to other crews.

Ask “What have you learned from me?” for a comparison with the same pilot's usual orders.
This uses verified encounters and the existing private relationship. A rescue belongs to the
recorded soldier. Control could have changed mid-mission. “Latest intel” and “How do you know?”
separate a crew's own recent results on a planet from a report by another pilot. Reports can
disagree. Different commanders can reach different conclusions about the same front.

- Each commander can keep four procedures and five recent outcomes per procedure.
  Supported situations are a casualty, being pinned, separation and extraction. They can
  cover, regroup or hold. A casualty also permits a coordinated rescue. The other situations
  allow a flank or a push. Rescue includes a preferred responder and an optional first move
  under fire. This makes 27 executable combinations. Conversation covers authored English
  topics and combinations of game facts. There is no external language service.
- Each pilot weighs recent results, injuries, pressure, trust and hearsay. They compare the
  costs of a clear and a contested approach. A fresh confirmed order gets priority among
  viable drills. Contrary evidence can sideline it. Rehearsals use the background simulation
  and can earn another trial. A forecast never increments a success count.
- A successful private confirmation affects the service card and next launch before the
  watch turns. An existing flight keeps its frozen manifest. In combat, a commander can
  change formation or dispatch a helper when the actual trigger occurs. Orders, hazards,
  human control and urgent evacuation retain priority. Only a pad that actually activated
  its procedure returns that fact with a private payment. An accepted result enters the
  next watch once. A win is evidence about a flight, never proof of what caused it.
- Trusted pilots share procedures during training, debriefs and completed exchanges.
  A first student can try a lesson. Further transmission requires a recent successful
  trial, which may be a rehearsal. A failed attempt can warn a pilot who already knows
  the procedure. A lesson cannot circulate back through its own teachers. The record
  retains up to four transfers and the most recent accepted student for each procedure.
  Who meets, which crew trusts the advice and how it works out determine the spread.

The existing conversation journal and hourly population checkpoint support older saves without
a new migration. Rebuild the protocol and both release modules together. The accounts tests cover
the route from chat to issue, checkpoint, payment and transfer. The mission and room tests cover
actual activation, the manifest and what the debrief is allowed to report.

### Discovering maneuvers

Ask a pilot “What have you discovered?” Follow with “How do you know?”, “How sure are you?”,
“Who taught you?” or “Who did you teach?” The answers come from the pilot's own notebook.
Follow up on its conditions, a competing choice or the result of the most recent trial. A pilot
can describe a borrowed maneuver before trying it. A handoff says nothing about its eventual
outcome. A wing tradition is limited to the chain this pilot knows. Unrelated conversation
falls outside the supported vocabulary. Everything runs in the game without a language model.

- All commanders use the same search. Each explores a different ordering of 25 pairs of
  existing moves. The choices are hold, give cover, regroup, flank and push. Six conditions can
  be required, excluded or left open. They are incoming fire with contact, separation over eight
  metres, a nearby casualty, extraction arriving, contact and low health. At least one condition
  must be specified. This permits 18,200 rules. Each pilot keeps at most ten with at most six
  recent scores each. A successful neighboring trial can relax a condition. A failure on the
  broader rule returns it to the exact observed situation.
- Every settled background flight gives its crew three short practice attempts per pilot.
  Each estimates distance, health, pressure and fire. Practice alone earns no loot, credits or
  mission victories, and moves no feeling ([[Practice Never Moves an AI Commander's Mood]]).
  The background campaign keeps its own separate estimate of flight results.
  A player example can suggest a trial. Two positive personal attempts, which may be practice,
  and sufficient recent evidence are needed to establish a discovery. Recent personal field
  results get more weight. A serious field failure or two consecutive poor results can retire it.
- A trusted pilot can pass on a successful maneuver for a provisional trial for up to 72 hours.
  Each recipient needs personal evidence before teaching it. Trust must be mutual and a grudge
  can prevent transfer. Four transfers are allowed and an ancestor cannot receive the same lesson
  back through that chain. Word of mouth can therefore stop. It need never reach a whole faction.
- A launch carries a viable taught drill first. Otherwise up to three ranked discoveries can
  travel with the pilot. The first matching rule uses 90 ticks for its opening and 180 for the
  follow-up at 60 Hz. These direct squad positioning. The usual survival and player orders still
  apply. Only the mission can report a personal result. The short window measures damage, survival,
  a kill and changes in separation. A separation drill that actually regroups can succeed in a
  lost mission. Older reports without that measurement retain their original scoring.
- A nearby AI with sight of a human can observe one short example per occupied position per sortie.
  Motion and firing are approximations of player tactics. A direct hit can identify an enemy type.
  The held weapon frame and utility describe the loadout. The observation cannot identify intent.
  A change of control interrupts an unfinished observation. A temporary witness mask determines who
  can learn. It disappears before the private crew result is recorded. A human's own payment carries
  none of this extra data. Only the validated AI payment can update its notebook, once.
- Nine recent loadout or target observations inform equipment and priority preferences. Repeated
  positive outcomes can influence the next outfitting from owned gear or favor an enemy type among
  eligible targets. Protected equipment and explicit marks keep their priority. A short equipment
  recommendation can pass between trusted pilots. Borrowed advice cannot cascade on its own.

The new notebook and preference fields are optional in old saves. Regenerate messages and deploy
matching builds of the account worker, room, client and both simulation modules together.

## Active commander radio

A personal Company may hear an attached pilot ask about a failed maneuver, a report that conflicts
with a trial, or a move that still needs a test. The quiet poll gives returning pilots first claim.
Only a private, idle, opted-in attachment can start a review. The insert checks for new human speech,
a busy pilot, disabled invitations, a blocked contact and another transmission winning the slot.
The ordinary two-minute conversation window applies. Public listeners never get this cursor.
An idle review can only use an empty recent radio history. Keep it out of the 15-minute history
window after another transmission.

Ask "Any doubts?" to request a review, "Why?" for trial evidence, "Who told you?" for an eligible
source, or "What if we are wounded?" to change the forecast. A follow-up uses the same rule and
original evidence even when its hypothetical conditions change. A newly hidden source is removed
from attributed lines. "Yes" cannot teach a move on its own. The existing confirmed drill journal
is the only route from an instruction to the school. A speculative reply never changes a receipt,
the launch plan or a payment.

The optional cognition record on each commander stores nine transient feelings, four AI relationships
and up to five maneuver records. Trusted pilots can exchange recent personal evidence. A report has its
own timestamp, distinct from a local trial. A pilot can check a disputed rule during an existing practice
opportunity. Preparation may rank or withhold eligible maneuvers before reducing them to the three slots.
The deployment still uses the normal ground rules. A veteran without this record retains the old order
until new evidence is available. No account names or player sentences enter this record.

During an operation, the Company Radio menu and /air address the local deployed pilot. Report, Why
and Copy are requests for information. Regroup, Hold, Cover and Push ask the pilot to report on an
action. Native squad inputs still control movement. The radio acknowledges the request, then checks
the actor's actual position, firing, movement or hold state. A timeout can leave an order unconfirmed.
An injured speaker can object to an advance. Nobody calls unasked, so nothing of theirs is on the screen until the
player speaks ([[AI Commanders Play for Real Whenever a Player Is With Them]]). Priority stays with
scripted dialogue. Local lines use the soldier's voice, captions and accessibility
announcements. They do not post to account chat. A change of ownership, seat, range or permissions
invalidates the local conversation.

A report tells of the speaker alone: their wounds, distance, a hit the room confirmed and its direction. The normal
account watch and the independent convoy exercise each use their own scenario and scoring.

### R9 private conversations

On a private Company attachment, an attached AI commander can talk about a new subject in ordinary
English. Use the commander's callsign to choose a speaker. The server checks the recipient, membership,
consent, contacts, visibility and the original message again at transmission. Only one simultaneous
poll earns the reply and its memory changes. A private notebook belongs to the pair of account and
pilot. There is no account transcript in the public career. Court, orbit, human Company rooms and
the mission command menu keep their existing behavior. Existing offers and confirmations have priority.
A player can still ask the pilot to clear their notebook while an offer is outstanding.

The accounts worker needs migration 0029. The notebook can hold 48 signed facts, nine personal details,
six expressions and a short conversational context. A learned category can propagate an ability over
up to five links. A specific counterexample can override inherited evidence. A temporary assumption or
an imagined device is never a career event, order, or source of combat learning. The pilot may ask about
an unresolved question once per day in an eligible quiet slot. Check-ins require invitations and radio.

An accepted concept lesson or correction may relay one eligible fact to one other present AI pilot in
the same account's attachment. A relay keeps a bounded trail of up to nine teachers. Preferences and
expressions stay in the original notebook. A privately defined noun can help the pilot make a deduction,
but its definition stays private. The text filter is heuristic. Do not put sensitive information in chat.
“Forget our chats” clears the addressed notebook. It leaves earlier copies with other pilots and does
not erase chat history. The sweep removes inactive notebooks after 180 days. Account deletion cascades.
A pilot says a name and a thing as the player wrote them: “The dock inspector is Nora”, never “a nora”.
“Forget the dock inspector” drops that subject alone from every part of the notebook, and the pilot says so when it
holds nothing on it. Only `commandForget.ts` decides what a request to forget means.

A phone number, a code, a birth date or a claim about a group of people is never stored. The pilot says so and moves
on. A line about wanting to die or to harm oneself gets one plain answer that points to a person or a crisis line, and
nothing is stored. A pilot dates what it was told by days ago, never by the number of a day.

The watch stores up to 1,500 careers in ordered pages of at most 720,000 bytes of UTF-8 each. After migration
0032, `commandArchive.ts` reads the old array or a manifest naming a single generation of pages. Only a winning
hourly update can replace the pages. A stale reader retries. A missing page in the current generation stops
the watch before it can overwrite history. Filling a page never evicts a pilot's lessons. An unreadable record of
the outbreaks is dropped alone, and the pilots still load. See [[Deploying]].

The grammar and dialogue planner are local TypeScript. They do not call a language model. New vocabulary
can fill supported grammatical roles. Indirect requests, long stories, changes of scene, and novel
constructions can still be misunderstood. Separate user-facing wording, evidence and proposed ideas in
future changes. Regression tests live in commandOpen, commandConcept and commandCasual test files.

## Commander reasoning and paired trials (R10)

The private Company notebook and the public service record have different owners and evidence.
Migration 0029 still suffices. Existing R9 notebooks can omit mechanisms and older careers can omit
causes. Never promote a player's statement or an imagined outcome to field evidence.

- The notebook can hold 24 dated claims. It distinguishes explicit reports, required groups,
  sufficient triggers, blockers and associations. Separate requirements all have to hold. An
  alternative within one requirement can satisfy that group. Satisfying the listed requirements
  establishes readiness in the described system. A commander can ask for missing information,
  mark conflicting reports and explain which link matters. Unresolved cycles supply no evidence.
- Questions can hold up to three conditions fixed. Only changed inputs cause downstream reports
  to be reconsidered. The affected states are computed afresh without editing the original claims.
  A repair search considers a bounded set of single changes and pairs. The pilot keeps the context
  for a follow-up. To replace an assertion, correct it explicitly. A full notebook asks the player
  to retire an old rule. Mechanisms stay private to that account and commander, including in Company.
- On settlement the range compares two maneuvers under the same scene, skill, difficulty and
  random draw. One phase changes. Reports from another pilot can suggest an experiment. Only
  matched range outcomes enter the estimate. Each career keeps up to eight comparisons with
  twelve observations apiece over 21 days, and up to four recent field warnings. Reversing a
  comparison reverses its sign. Neither practice nor a hypothetical awards loot or mission credit.
- The next launch can adopt a challenger only in the exact tested scene. It needs at least three
  observations, an estimated gain above two score points after subtracting two standard errors,
  no net survival or objective loss and at least two challenger objectives. This is a decision
  heuristic. Existing field guards, explicit drills, three manifest slots and frozen flights still
  apply. A severe loss prioritizes another suitable comparison for 72 hours. The experimental
  blanket veto belongs to the study only.
- Ask “What did you test?” in private Company, then “What about casualties?” or “Why?”.
  A one-condition question such as “What if we were together?” compares both maneuvers on
  16 fresh matched draws in each setting without adding evidence. The mission sees only ordinary
  orders. The local room integration test compares identical inputs and verifies actual movement
  and the return of a field sample.

See commandMechanism, commandCause, commandCauseFlight and their tests in server/accounts, plus
commandCauses.test.ts in server/rooms. The in-game rehearsal is a simplified combat model. The
controlled campaign measures behavior on a practice range. Human missions need separate playtests.

A separate question can ask whether a reported input is required or whether it guarantees the result.
One prerequisite by itself does not establish sufficiency. When more than one reported trigger can
explain an observation, the pilot can suggest an unknown input that separates the remaining candidates.
An observation alone cannot prove which trigger occurred. Requests for an ambiguous short name need
clarification. The radio includes a two-trigger example, with a timer and a surge activating a beacon.

### R11 · Comparing systems and keeping track of a conversation

Private Company and the offline radio call the same commandOpen entry points. R11 adds optional
extra11 and details fields to an existing version 1 notebook. A valid R9 or R10 notebook needs no
conversion. Migration 0029 still sets the 16,000 character limit. Older private details and scene
events are the first additions trimmed when a notebook gets large. The existing account, pilot,
revision guard and expiry policy still apply. The public career, field comparisons and mission
orders receive no assertions from these fields. An explicit full erase removes them too.

- A comparison reads the current R10 rules. It checks directed roles, repeated nodes and
  interchangeable alternatives. It distinguishes a joint requirement from a choice of inputs.
  Potential failures describe the recorded rules only. The comparison does not predict the
  current state of a real ship. A proposed independent alternative runs on a copy.
- The graph search has limits on branching, depth and work. A dependency loop or mixed causal
  graph can prevent a definitive cut analysis. The graph can suggest comparisons by structure.
  Failure to find a unique pairing can be a good reason to ask the player another question.
- A tentative ability shared by multiple examples remains a guess. A counterexample can defeat
  that guess. Exchange uses the pre-existing signed concept channel. It does not copy analogies,
  private details, invented story events, guesses, or entire conversations.
- Scene reports support nested locations, changes over time, reported beliefs, possession and
  counterfactual moves. Fiction has a separate frame for characters, setting, constraints and
  story choices. Short personal interpretations keep a theme and stage. A player-taught idiom
  takes priority over a default interpretation.
- A private detail index can recover a material, a use, or a named role from supported statements.
  Recognition relies on English sentence forms, a small vocabulary of attributes, and bounded
  memory. There is no model, remote inference, general world knowledge, or automatic conversion
  from a plausible sentence to a verified event.

Tests live under server/accounts/reasoning. Exercise the normal chat route too. Asking about a
remembered item after reattaching should query the private notebook, while an open order, a field
trial or a question about an actual unit must keep its own routing.

### R12 conversation history and crew messages

Each account and commander pair may keep dated English assertions beside its R9 through R11 notes.
Each assertion has a subject, relation, value, date, polarity, revision status and optional sender.
Corrections retire earlier values. Previous and original refer to the history still retained.
Direct facts can be linked through aliases, categories and supported relations. A missing field can
trigger a question and accept a short answer on the next turn. A daily check-in can ask once more.
Full erase clears this commander's notebook. Independent copies stay with their recipients.

The store admits at most 72 rows and 6,800 serialized characters, within the existing 16,000
character account row. It discards retired facts first, then older rows. Legacy saves remain readable.
The new store handles bounded English. Unsupported phrasing can be missed or misclassified.
A recorded claim reflects what someone said. It supplies no game authority.

A player can leave one explicitly labeled, short subject and value for a present wingmate.
Delivery uses the existing attachment audience and revision guard. A recipient cannot forward that
copy. Reports with different values from different senders remain disputed. An explicit first-hand
message can resolve the dispute. Attribution displays the name only to the permitted audience.
The older concept lesson path remains separate. The offline lab pairs adjacent roster IDs and
simulates only the explicit message path. Neither path passes a transcript to the public fleet.

### R13 through R18 conversation experiments

All pilots run the same local code. Private Company and the lab use the same notebook.
Stored assertions and hypothetical changes never enter a pilot career or a game command.
An older notebook still opens without a migration. The one row limit remains 16,000 characters.

- R13 mines pairs of traits from distinct subjects in active, direct observations. It can propose
  a name on the next day. A name needs two matching subjects. A missing trait is a question.
  A conflicting observation can exclude a member or leave too few examples to support the name.
- R14 rehearses up to eight changes and retains one previous alternative. The model is rebuilt
  from current facts and dated events. Real observations, simulations and corrections stay separate.
  Repair proposals check at most two independent inputs. An unrelated turn closes the rehearsal.
- R15 tracks a recent answer, the evidence path and the last revision. A guess can use shared
  traits from other subjects. The pilot keeps at most four open predictions. Only a subsequent
  direct observation scores a prediction. Repeating a claim or disagreeing is insufficient.
- R16 infers up to two argument positions from paired examples. Word order can change between
  forms. It keeps at most 18 pairs within 2,550 characters. A translated question can consult a
  copy of the notebook. A translation can never issue an order, deliver a note or establish a fact.
- R17 permits an explicit request to pass a tentative name and two traits to one present wingmate.
  The report can travel further on another request. This is separate from the one-hop R12 memo.
  The same origin counts once. Only local examples qualify a new endorsement. A pilot can use
  a local variant, adopt a more popular one or withdraw support. Keep three definitions, at most
  14 recent origins each, with a 30-day window. Counts describe recent records in that window.
  They are not global totals. A recipient keeps its own copy until erasure, expiry or eviction.
- R18 checks transitions, restored notebooks and interactions of all five capabilities. A private
  test runner compares frozen builds against unseen scripted questions. It has no runtime role.
  Rule coverage, evidence retrieval and human conversation quality are different measures.

The R18 audit separates a place from the words inside a language lesson. A scoped meaning
is a dated private claim. A conflicting meaning in a different place requires clarification.
Players can also define a category by a distinguishing property and teach an ordinary practice
with a more specific exception. The answer is a description of the taught rule. Questions about
an imagined instance do not write facts. The audit was informed by a scored experiment.
Retesting these questions measures repair on known examples. Keep the original results.

### R18.1 conversation audit

Explicit permission can select a single firsthand travel detail, crew role, named craft
or group glossary entry for the existing one-hop memo. A recipient hears who reported
it and cannot authorize a further hop from that report. A same-day readback of the same
pending memo preserves a single delivery. Delivery, cancellation or a change of topic
ends the offer. The service can deliver immediately, so cancellation never recalls an
already received copy. A local expression alone confers no permission to send it.

The interpreter tracks dated private relationships and keeps fictional aliases in the
play frame. Two different demonstrations can support a shared word, spelling change or
word-order rule. Conflicting analyses require clarification. Corrections supersede
earlier values. Named erasure removes dependent indexes in the addressed notebook.
Player chat history, other recipients and authoritative career events remain separate.
Experience reports and vocabulary do not authorize gameplay actions.
