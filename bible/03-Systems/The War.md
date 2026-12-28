---
type: system
status: live
code:
  - shared/war
  - server/accounts/war.ts
  - server/accounts/migrations/0012_war.sql
  - server/accounts/migrations/0015_war_receipts.sql
  - server/accounts/migrations/0016_war_writes.sql
  - server/accounts/warReceipts.ts
  - server/rooms/mission.ts
  - client/src/net/warLink.ts
  - client/src/net/warReport.ts
  - client/src/game/frontWords.ts
  - client/src/game/galaxyRoute.ts
  - client/src/game/conquestWar.ts
  - client/src/game/conquestFronts.ts
  - client/src/game/conquestLog.ts
  - client/src/gpu/conquestWorlds.ts
  - client/src/platform/warWords.ts
  - crates/mission/src/worlds.rs
---
# The War

One war for the whole galaxy, shared by every player: four factions and the Lattice over the 164 regions that have
ground ([[The War Has a Few Live Fronts, and Is Strictly PvE]]). It goes on whether or not anyone plays.

## What the player sees

- **The galaxy map** colours each planet by who controls it, and marks every front. A planet's page lists its regions,
  who holds each, and at a front the two sides, how far the attack has got and when it closes. The Lattice view shows
  what it holds and where the Axis is. A log tells what was taken, held and freed lately.
- **It opens on a front the player may fight at.** A quiet region cannot be set as a landing site, and says why, as
  does a front between two factions that are neither the player's.
- **The [[War Council]]** lets commanders direct their faction's next ordinary attack. A mission can count a
  vote for each participating player who extracts, with the same total influence as any other mission.
- **[[Faction Fleets]]** travel between fronts. A squad that holds the relay and extracts can help its fleet
  escort a post or blockade an enemy flank. The map shows where each fleet is headed and how its ships fared.
- **[[Forward Posts]]** show delivered loads and the supply route. A working post can offer the squad a flank
  landing in a faction battle. The debrief confirms each load delivered.
- **The planning screen** says what the mission is for, which side the squad is on, whose garrison the planet has and
  what the squad's planets send with it. The mission's kind follows the front: Conquest where two factions fight, and
  an Operation, a Defense or an Expedition ([[Expeditions Send Four Soldiers Inside]]) where the Lattice does.
- **When a mission ends** the results screen says how far the front moved, and shows it in gold on the front's bar, or
  that it is settled and whose the region is (`toldNews` in `frontWords.ts`, `outcomeFront` in `menuOutcome.ts`).
- **On deck** a line tells of the Axis coming or going, and of land the player's faction has won or lost.

## Fronts

| Front | Who may fight | Missions | How it ends |
| --- | --- | --- | --- |
| A faction attacks another | Commanders of those two, each for their own | [[Conquest]] | 48 h, or the bar full or empty |
| The Lattice comes for a region | Anyone, together | Defense, Operation | 48 h, or the bar full or empty |
| The Axis stands over a planet | Anyone, together | As above, at three of its regions | 72 h, or the bar full or empty |
| A lost region to take back | Anyone, together | Operation, Defense | The bar full, or 72 h with nobody there unless it is coming free |

- **The bar** runs from 0, beaten off, to 1, taken. A fight between factions starts in the middle, nearer 0 on a planet
  its defender controls and nearer still on one they dominate.
- **An attack comes from next door**: another region of the planet, or a planet it borders on the chart.
- **Nobody there**: the Lattice takes a region in about 24 hours, and one mission holds it where it is for up to 8.
  Between two factions the smaller gains a little. What the Lattice holds comes free by itself only while it has more
  than 18% of the ground.
- **Who gets a saved region**: its holder, if they did a fifth of the work, else whoever did the most. Commanders of no
  faction may fight the Lattice too, and count for nobody.
- **Reserve eight ground regions for each faction.** Subtract every threatened holding when choosing ordinary,
  Lattice and Axis targets. A [[War Council]] order leaves twelve. Count new threats as they open in the same hour.
- **The Axis attempts an incursion every Friday.** It needs three eligible targets together. It prefers a planet
  free of other Lattice attacks. While it stands there, the Lattice opens no other attack on that planet. The Axis is
  driven off if it got no more than one of the three regions it came for. The last front ends the incursion
  immediately, even between hourly ticks.
- **The Lattice comes for no more by itself** once it has 30% of the ground. With what the Axis takes it had
  about a third at the most in a simulated year, whether nobody played or a thousand missions a day were flown.

## What a mission is worth

- **Influence** is 60, 100, 150, 210 or 280 by difficulty, once for a mission however many flew it, split among the
  commanders' factions, and halved where the work is done but nobody gets out, as the [[Game Design]] has it. A mission
  lost moves nothing.
- **A bar takes 1,000**, or more on a day when more than that comes in, so the war turns at much the same speed however
  many play. One mission moves it by a quarter at most.
- **The outnumbered count for more**: up to four times, by how much influence each faction's commanders brought in over
  the last three days.
- **Control** is more than half of a planet's regions, and Dominated all of them, at once and only for as long.

## What a planet gives

Each of the seven lands gives one thing to every commander of the faction that controls a planet of it, once however
many it has. A Company of several factions has all of theirs (`perks.ts`, `worlds.rs`).

| Land (as the map names it) | What it sends |
| --- | --- |
| Spore (Forest) | One more shared revive |
| Ocean | One more Medpatch each |
| Cinder (Volcanic) | One more grenade each |
| Storm | One more call each of every strike that runs out |
| Frost (Ice) | Orbital support is ready 10% sooner |
| Desert | The transmat arrives 20% sooner |
| Crystal | The codex shows enemies to 90 m rather than 60 |

In Conquest the side that controls the planet has 20 more reinforcements as well.

## How it works

- **One value**: `War` in `shared/war/war.ts`, changed by an hour going by (`step`), a mission come home
  (`report`) and votes it earns (`addVote`). Each answers a new one with no clock or chance of its own.
- **One versioned row** holds the shared campaign. The first request after an hour advances it. A writer
  that loses a race reads the new state and retries.
- **Private receipts** keep the original answer by mission ID beyond the recent history. Accounts save the
  result, the campaign change and any votes together. The hourly sweep reviews up to 4,096 due receipts.
  Review starts after 72 hours. Keep the receipt another day while the original front remains open.
  Migration 0016 copies receipts still in the shared history. A trigger records each new one with the write,
  including during a mixed deployment. A receipt from a previous mission can never replace the current debrief.
- **Map updates.** Pages and rooms compare the campaign hour and the committed version, including two reports
  from the same hour. A damaged ground report cannot replace the chart. Missing optional fleet or Council data
  leaves usable ground orders in place. Signing out clears personal voting information.
- **Only a room can report.** The room that ran a mission sends its region, front, difficulty, outcome and the
  commanders' pledges over the rooms' own binding ([[The Shared Mission]]). A page cannot. Each mission has a name and
  counts once, however often it is told.
- **A front that closed while a mission flew** is moved by nothing, and the page says so.
- **The page** asks for the war on deck, at the galaxy map and on a mission, each minute, and again after a mission.
  Until it is heard, or signed out, the map says there is no report, every landing site has missions, and nothing
  counts.

## Limits

- The numbers are Claude's, tried in simulated months and never with players.
- A gas giant has no ground, so no front opens there and its regions keep their first holders.
- The war is not told outside the game: neither the site nor Discord shows it.
- One battle won in a local browser on a software GPU, with local rooms and accounts, moved its front.
