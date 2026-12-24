---
type: system
status: live
code:
  - client/src/game/deckStation.ts#GlassTap
  - client/src/game/wallStation.ts#WallStation
  - client/src/game/operations.ts#Operations
  - client/src/game/crewConsole.ts#CrewConsole
  - client/src/page/consoleDesk.ts#consoleDesk
  - shared/crew/gearDesk.ts#gearDesk
  - client/src/game/galaxyTable.ts#atTable
  - client/src/game/deckRegistry.ts#DeckRegistry
  - client/src/page/menuForms.ts#openCommission
  - crates/mission/src/intro_actions.rs
---
# The Vessel's Stations

What the commander can walk up to and use on their vessel's deck
([[The Vessel's Console Holds the Crew, and Its Screen the Ship]]).

| Station | Where | What it opens |
|---|---|---|
| The galaxy table | The bridge | The Conquest chart ([[The Hollow Orbit's Parts]]) |
| Operations | The large screen before the hangar rail | The vessel's registry: its name, hull colours and pattern |
| The crew console | The passage | The crew, what each carries, and the vessel's stores |

## How a station works

- `deckStation.ts` holds what they share: the commander stands upright, within reach and facing within 45 degrees of the
  glass. E, controller A, a tap on the glass or on the prompt opens it, and a drag still walks or looks.
- A station is used on a cleared commander's own deck, with no menu, pause or field unit over it.
- **Operations** is reached from up to 3.7 m of the desk before it. It does not open aboard the leader's vessel, which
  flies the leader's name and colours ([[The Shared Vessel]]).

- `wallStation.ts` is a station whose glass hangs on a wall: Operations and the crew console differ only in where the
  glass is, who may use it and what it opens.

## The crew console

- It opens for a commander with a Foundry, aboard their own vessel: a Company's member does not see the leader's crew.
  It is the screen Sol Court's counters use, and the deck holds still behind it until Leave, Escape or controller B.
- It shows the commander's Credits, Alloy and Shards, each Starfarer aboard with their Commander ID, every weapon in the
  vessel's armory with who carries it, and the Frags and Medpatches in its stores.
- A weapon wears its rarity's border, there and at the Armory's counter and in its details
  ([[Guns Wear Their Rarity's Border, and Portraits Have Bigger Pixels]]).
- **Equipping.** `gearDesk.ts` hands a weapon to a Starfarer and writes the crew's file, on this device or in the
  account ([[Accounts]]). A spare weapon leaves the old one in the armory. A weapon another Starfarer carries is traded
  for the one its new carrier had, so no one is left without. Nothing is paid.
- A Starfarer on loan keeps the faction's own gear, and a lost weapon is not shown.

## The registry in orbit

- It is the form the vessel was commissioned with, over the same view of the hull, which wears each choice as it is
  made. Cancel, Escape or controller B leaves the vessel as it was.
- Saving sends the same `commission` act. The room takes it at the commissioning, or in orbit from a cleared commander,
  checks the name and paint by the same rules and writes the file. Nothing else in the file changes, and the same
  registry again writes nothing.
- Everyone who sees the vessel reads its name and paint from that file ([[The Shared Orbit]]).

## Limits

- The weapon handed over at the console is kept, but a mission does not issue it yet: the room does not read the crew's
  gear.
- Commander mastery is not on the console: nothing earns or spends it, and what a level asks is the owner's to say
  ([[What the Vessel Unlocks and Upgrades]]). Armor and helmets do not exist in the game yet, and there is one kind of
  throwable and one of utility, so only weapons are chosen.
- A commander from before the registry has no name or paint of their own on file: their vessel stays the Iron Vow and
  Operations does not open.
- The modules are drawn, not kept: every vessel shows the prototype's upgraded bays, drives and bridge, on the hull and
  on the screen's schematic. What they do waits on [[What the Vessel Unlocks and Upgrades]].
