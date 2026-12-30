---
type: system
status: live
code:
  - shared/war/council.ts
  - shared/war/territory.ts
  - shared/war/war.ts
  - server/accounts/war.ts
  - server/accounts/ballots.ts
  - server/accounts/migrations/0014_council.sql
  - server/accounts/migrations/0016_war_writes.sql
  - server/accounts/housekeeping.ts
  - server/rooms/mission.ts
  - server/rooms/missionSeats.ts
  - client/src/net/warLink.ts
  - client/src/net/councilReply.ts
  - client/src/game/conquestBallot.ts
  - client/src/game/campaignMail.ts
  - client/src/game/conquestCouncil.ts
  - client/src/game/expedition.ts
---
# War Council

Commanders choose where their faction should open a [[Conquest]] front. [[The War]] still sets how many fronts
there are and whose turn it is. A vote changes no soldier, reinforcement, influence or starting position.

## From the Galaxy map

1. Open the council with its button or C. Each proposal shows the ground, the defender and what taking the region
   would do. Inspecting it leaves the vessel, squad and planned landing alone.
2. Support a proposal. The account can change it until a mission counts it. The public total stays put until then.
3. Start a mission for that faction on any live front open to the squad. The player must participate for at least
   half the mission, complete the primary objective and extract, standing or carried. Mixed squads can do this
   together against the Lattice. Each commander keeps their own choice.
4. The account confirms the vote on the chart. The mailbox in Court and on the vessel records the
   confirmation for a commander pledged to the voting faction. Select a launched order to find the front. F opens
   the latest attack and R opens a launched reserve. The player still chooses whether to travel or land.

## One account, one vote each UTC day

An account with a username or Discord link needs a pledged commander. All four slots and all factions share one
vote. A solo player has the same vote as any one member of a Company. Difficulty, kills and extra flights carry
no voting weight. The squad still moves its front once under the ordinary influence rules.

The accounts check the pledge in the saved slot. A room supplies the seats it saw play and extract. Time under
player control and the number of fresh turns must each cover at least half the flight. A player who reconnects
can make the cutoff. The room needs a fresh turn in the last three seconds, including for someone carried out.
A heartbeat alone gives no credit. A seat absent at extraction, a bot or a player left behind cannot vote.
Every voter belongs to the same launch and occupies one eligible pledged seat. A choice made after
launch must wait for another mission. Both the front and the council must still be open when the mission counts.

## How the order is chosen

- At midnight UTC each faction gets up to three reachable regions, preferring different outcomes, planets and
  opponents. The order rotates each round. A tie goes to the earlier published proposal. One vote can win.
- A target must still have its original defender and offer the same change of control. A current fight, a region
  at rest or the planet under the Axis rules it out. Exclude ground regions already under attack when counting a
  defender's territory. With twelve or fewer left, the council cannot direct an attack there. Ordinary attacks
  keep their own eight-region protection.
- The most popular eligible target gets the next regular attack. A defender already at its limit is skipped. Where
  every rival is busy, the council can redirect the attack only within the ordinary draw's defender. A backed
  alternative can take the order. If none qualify, the order lapses and the ordinary war chooses.
- A supported result takes priority. One unspent older order can wait in reserve for another regular turn. Each
  expires 48 hours after its own close. With no new votes a waiting order keeps its place. With no orders the
  ordinary war runs unchanged.

## Keeping it

The private choice and the public totals are separate. The accounts seal all qualifying choices and commit the
mission, receipt and votes in one database transaction. The war's version guards against concurrent writers.
A delayed edit that predates the latest saved choice cannot overwrite it. Repeating the same choice preserves
its original qualifying time and updates the time of the latest request. A switch needs another qualifying launch.
Once sealed, the account cannot vote again this round. A page receives only its own choice.
The hourly sweep clears expired choices in batches. A launched front retains its Council priority for fleet
dispatch after the next ballot opens.
An older war acquires councils on the next read. Older rooms can still move a front without casting votes.
