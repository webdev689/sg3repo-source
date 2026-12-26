---
type: system
status: live
code:
  - crates/mission/src/conquest.rs
  - crates/mission/src/conquest/army.rs
  - crates/mission/src/conquest/army/doctrine.rs
  - crates/mission/src/conquest/army/front.rs
  - crates/mission/src/conquest/tests/stand_in.rs
  - client/src/game/briefMaps.ts
  - client/src/page/briefingPanel.ts
  - client/src/platform/warWords.ts
  - client/src/mission/scene/conquestHud.ts
---
# Faction Doctrines

On a front in [[The War]], the two armies in [[Conquest]] each follow the doctrine of the Foundry named
in the deployment. A Company fights alongside one army. Each player keeps control of their own soldier.
The same rules govern the opposition.

## The order

Once five seconds have passed, an army can assign one section at its normal review. Starts are at least
20 seconds apart, even after casualties or a recall. A second order must wait for the first to end.
A new order takes three live sections, at least two soldiers in the chosen section, more than 12% of
the army's strength and a foothold. Existing captures, a live counterattack by that section, a slipping
last garrison and the end of the fight take priority.

- **Crimson Foundry** sends a second section to a neutral or hostile flag that one section is already
  advancing on. A single survivor or a patrol away from the line cannot lead that column. A third
  section cannot join by this order. Strike a weaker post while the column is together.
- **Jovian Syndicate** favours an open outside crossing on the way to a flag it does not hold. The
  section pays for its approach in travel time. Guard the side route while the rest of the squad presses.
- **Saturnian Collective** relieves a held flag that is slipping, has opponents in its circle or has
  two fresh reports on its approach. Up to one other section can already be coming. Hold the ring if they
  are on your side. Attack another flag if they are coming against you.
- **Dorset Consortium** favours a crossing within 140 m by road where an ally has seen an opponent.
  After 35 seconds even a quiet patrol still on the move can turn to investigate. It keeps the earlier
  of its two deadlines. Move on after being spotted.

## What keeps the battle moving

Crimson and Saturnian use the post roads. The chosen point must be within 210 m and add at most 65 m
to the normal choice. The order lasts up to 12 seconds. Taking the target, losing the lead section,
losing the flag under protection or clearing its threat can release the section earlier.

Jovian and Dorset use the existing crossings. An open wing adds 42 to the route score for Jovian.
A nearby reported contact adds 58 for Dorset. A single report normally adds 61. A witness must be
alive and in the field, with a sighting less than four seconds old, within 65 m of the destination
and more than 22 m from every flag. The same conditions apply to Saturnian reports. A sighting
guides movement only. Each shooter still has to see a target.

The half-force patrol limit at dispatch, 120 m quiet detour limit, time on station, mandatory return
to the front and all ordinary recall rules apply. A change of assignment gives no extra troops,
tickets, aim, fire support, revives or territory. The army pays the same costs if that section falls.

## What the squad sees

The briefing explains both sides using the surveyed front. The tally can show the allied section and
its intended flag between higher-priority warnings and events. A crossing on the wrist is a waypoint.
The letter on the tally names the post beyond it. The room and page compare the timing and assignments
of both armies in the simulation fingerprint. Only the allied section and post go in the directive
shown to players.

## Limits

The mirrored trial uses the mission's test pilot on rolling ground, with or without AI. It measures
the field decision before extraction. The Company test uses scripted inputs for one to four seats.
Human tactics, network conditions and long-term effects on the campaign require connected playtests.
