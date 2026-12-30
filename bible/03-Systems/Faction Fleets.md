---
type: system
status: live
code:
  - shared/war/fleet.ts
  - shared/war/fleetOrders.ts
  - shared/war/war.ts
  - shared/war/supply.ts
  - server/accounts/war.ts
  - server/rooms/missionPay.ts
  - crates/mission/src/conquest.rs
  - client/src/game/conquestFleets.ts
  - client/src/game/fleetShips.ts
  - client/src/gpu/capitalHulls.ts
  - client/src/gpu/courtFleet.ts
  - client/src/mission/keel/commandHull.ts
  - client/src/mission/keel/flagship.ts
  - client/src/mission/field/airTraffic.ts
  - client/src/mission/field/afterbody.ts
  - client/src/game/chartHulls.ts
  - client/src/game/fleetReadout.ts
  - client/src/net/fleetReply.ts
  - client/src/platform/relayWords.ts
  - client/src/page/briefingPanel.ts
  - tools/company/fleets.test.ts
---
# Faction Fleets

Each Foundry keeps one First Fleet in [[The War]]. Its flagship and two escorts have individual hull integrity.
A commander can look up all four fleets on the galaxy map with Fleets (L), locate their orders and see the ships
in orbit. The ships fly their Foundry colours. A disabled hull disappears from the formation.

## Recognising ships

Only the command berth carries a Foundry capital. In the opening, in orbit and from the ground, look for
Crimson’s industrial carrier, Jovian’s reservoir hauler, Saturnian’s twin-drum ark and Dorset’s military
cutter. The guards are Keels. Losing a flagship leaves the surviving guards at their own stations.
The same pledge on a player ship never changes its hull, name, paint, fittings or berth.

Use the opening kit v8 fleet geometry for capital ships and the Yard exterior for commander vessels.
The bridge and overhead views share the Keel portrait pass. Reduced models for passing formations
keep their original sections and drive positions. The survey, pursuit, Conquest and [[Sol Court Market Walk]]
draw from those same vessel families. Ambient traffic does not report a fleet arrival or change the war.
The chart traces its markers from the same meshes. A lone fleet shows its capital while the flagship
is intact. A guard on its own, a group of contacts, a commander and the deck marker use the Keel profile.
When a ship loses thrust, the drive plates go dark. Bridge windows and running lights have separate power.
The stranded Deep Reach wreck retains the Yard’s aft plates, bridge and four cold drives behind the
rupture. Its lock, walkable interior and breach still belong to the mission. The Fletcher is a tactical
aircraft with its own ordnance mounts.

## Orders

- The account service advances the fleets on the shared hourly campaign clock. The war saves their positions, routes,
  assignments, damage and any current contest. A commander logging out has no effect on an order.
- Only a live faction against faction front can draw two fleets. A pair already travelling gets first consideration.
  Attacks launched by the [[War Council]] get priority, as do threatened posts and their sources. A recently fought
  region loses priority on release. Older fronts break equal priorities.
- Both fleets must be free and have time to arrive and finish a six-hour watch before the front closes. Each moves
  one chart border per hour. A fleet can pass a gas world. It cannot fight for one.
- The attacker invades. The defender sends a defence or escorts a supply position. A defender racing to meet an
  invader already in orbit intercepts it. Both must arrive before Companies can earn marks.
- A Council front keeps its priority when the next ballot opens. The route and arrival hour belong to that
  front. Interception ends on arrival. Once a ship departs, it leaves the bridge view and the sky over the old
  world. The chart still shows its route. Reading the same hour again never advances a ship.

## Holding the relay

A Company flying [[Conquest]] during the watch can raid or guard the relay. The briefing and field display identify
post C. Hold C when the field is won and get somebody out. The mission room reads the final flags. The account service
checks the front and the watch the squad joined. Only the five final flags at field victory supply relay evidence.
If those flags are missing or invalid, ignore the relay attempt entirely. Ground influence and valid freight
stand. Opposing Companies play separate missions against the garrison.

- One qualifying mission earns one mark for its side, up to two. Solo and four-seat Companies count equally.
  Flying without C still earns the ordinary result. An unsuccessful extraction earns no mark.
- After six hours both sides need at least one successful extraction for control to change hands. Unanswered
  marks still damage enemy escorts. Compare marks per successful extraction through each side's second mark.
  Six or more extractions count alike. Equal rates draw. One capture in one run holds off a perfect two in two
  and beats two in three. Further missions after two marks cannot change that side's score.
- The chart and the briefing show each side's rate, marks and runs. A side with no extractions is pending.
  The forecast compares the next successful extraction with and without C at the current opposing score.
  At one in one against two in three, taking C keeps the lead at 100%. Missing it drops the side to 50%,
  behind the rival's 67%. Compare the underlying fractions before rounding the percentages for display.
- A winner denies the other side its optional flank landing here for up to three hours. A victorious defender can
  keep a completed local post working through a supply cut. Normal landings remain open. See [[Forward Posts]].
- Closing a ground front resolves outstanding damage and cancels control. No blockade carries into a new battle for
  the same region. A late mission cannot add a mark to another watch. Fleets never move the ground bar themselves.

## Losses and repair

Use a base loss of 5 on a win, 8 on a draw and 20 on a defeat. The flagship loses that many points. The first escort
loses twice that amount and the other loses the base amount. Each escort also loses five per opposing mark.
Integrity stops at zero. The defeated fleet withdraws even if it still has three working hulls.
The three-hour commitment lasts only while the ground front is open. If that front closes early, apply any
outstanding damage once and release the ships. A change of assignment clears the previous role.

On loading a campaign with a missing formation, assemble the replacement at home and route it to its next
assignment. Discard any watch that depended on the absent fleet. Reading that hour again leaves the route,
integrity and orders unchanged.

A disabled ship or a flagship at 50 or below sends the formation for repair when released from station.
Where possible it withdraws to a different friendly world. Only full hours at the berth restore integrity,
25 per hull per hour until all three reach 100. A captured berth forces a new route, even during repair.
The fleet keeps the repairs already earned. Lesser damage carries into the next engagement.
