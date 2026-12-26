---
type: system
status: live
code:
  - shared/war/supply.ts
  - shared/war/war.ts
  - shared/war/cause.ts
  - server/accounts/war.ts
  - server/rooms/mission.ts
  - server/rooms/missionOrders.ts
  - client/src/game/departure.ts
  - client/src/game/conquestSupply.ts
  - client/src/mission/operations/conquestPlan.ts
  - client/src/page/briefingMap.ts
  - tools/company/supply.test.ts
---
# Forward Posts

A squad can build a forward post for its faction in [[The War]]. A working post gives another way into
[[Conquest]]. The first landing remains available. The post stays in the region between fronts.

## How a squad builds one

- Complete the primary and get out. The debrief shows one load delivered, whether one commander flew or four.
  The faction pays for transport. The squad spends no credits. Difficulty changes influence as usual.
- All represented pledges must agree. No pledge, or several different pledges, sends no load. A mixed squad
  can still fight the Lattice together. A completed primary without extraction still moves the war as usual.
- The holder unloads directly into the post. Two loads finish it. Further flights add no stockpile.
- Other factions each stage up to two loads on this front. Only the winner may use its stores when the front
  closes. Losing the region removes the previous owner's works. A successful defence keeps them.
- The accounts service records the delivery with the accepted result. Paid receipts survive the rolling
  history while their original front remains open. The public map omits the private receipts.

## The route

A completed post draws from one friendly region with ground. A quiet source is preferred. Ties use chart
order, starting on the same planet and then on neighbouring worlds. A depot needs no post of its own.

- A fight at the depot warns commanders. Losing the depot cuts support immediately. Taking it back restores
  the route. Otherwise, after six campaign hours the post chooses a new depot.
- If no source is available after those six hours, orbital lift takes over until a route opens. A newly
  completed post with no source waits the same six hours. Building and rerouting do not require a player online.
- A post under attack supports its own defence. An attacker can draw from one quiet friendly post next to
  the target. Multiple posts never give multiple flank options.

## Choosing a landing

Only a faction against a faction can use the extra landing. In the briefing, keep the standard pad or choose
the flank by the foremost friendly flag. One choice moves the squad together. The survey runs after ordinary
placements, so supply cannot change the flags, roads, walls, finds, extraction or standard pads.

The flank must be reachable, within 54 m of that flag and at least 20 m sideways from the usual approach.
It may be at most 10 m closer in a straight line to each unheld flag. Walking distances can differ. If the
survey rejects every candidate, the squad uses the usual pads.

A player can lock in only after the current survey and army art load. At the last tick the room checks the
front, supply and fleet watch alongside current Company membership. A lost flank clears the selected
landing point, tells the Company and restarts the countdown on ordinary pads. The same field keeps the
squad ready. A replacement front needs fresh confirmation. A score change alone leaves the countdown intact.
A change of leader requires a new lock. Leaving the pads and coming back restarts the countdown.
Two failed checks of up to three seconds each return the Company to planning. The leader can unlock the mission
or choose another. An active mission keeps its landing, terrain and watch through a reconnect.

Forward posts change no damage, health, revives, reinforcements, rewards or influence. Check both sides
and the normal landing in playtests. A shorter walk or better cover can still change the first engagement.
