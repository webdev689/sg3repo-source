---
type: system
status: live
code:
  - client/src/game/deckStation.ts#GlassTap
  - client/src/game/wallStation.ts#WallStation
  - client/src/game/operations.ts#Operations
  - client/src/game/deckLife.ts#DeckLife
  - client/src/mission/keel/watch.ts#deckWatch
  - client/src/mission/keel/pressureDoors.ts#pressureMotors
  - client/src/mission/keel/watchPieces.ts
  - client/src/mission/keel/bridgePieces.ts
  - client/src/game/crewConsole.ts#CrewConsole
  - client/src/page/consoleDesk.ts#consoleDesk
  - shared/crew/gearDesk.ts#gearDesk
  - shared/crew/mastery.ts#masteryOf
  - client/src/game/galaxyTable.ts#atTable
  - client/src/game/transmatPads.ts#TransmatPads
  - client/src/game/missionRoute.ts#MissionRoute
  - crates/mission/src/intro_actions.rs
  - client/src/game/refit.ts#Refit
  - client/src/game/shipPainter.ts#ShipPainter
  - client/src/mission/keel/inspection.ts#Inspection
  - client/src/mission/keel/fittings.ts#built
  - client/src/mission/keel/kit.ts#Kit
  - client/src/page/operationsDesk.ts#OperationsDesk
  - client/src/page/operationsPanel.ts#operationsFrame
  - client/src/page/registryForm.ts#wireRegistry
  - client/src/platform/interiors.ts#interiors
  - client/src/mission/keel/interior.ts#coated
  - client/src/platform/vesselModules.ts#modules
  - client/src/platform/ordnance.ts#ordnance
  - crates/mission/src/refit.rs
  - crates/mission/src/support.rs
---
# The Vessel's Stations

What the commander can walk up to and use on their vessel's deck
([[The Vessel's Console Holds the Crew, and Its Screen the Ship]]).

| Station | Where | What it opens |
|---|---|---|
| The galaxy map | The bridge | The Conquest chart ([[The Keel and Its Galaxy Map]]) |
| Operations | The large screen before the hangar rail | The vessel: its name and paint, its inside, its ordnance and its modules |
| The four transmat pads | The bridge, under its windows | The way down to a mission ([[Operations]]) |
| The crew console | The passage | The crew, what each carries, and the vessel's stores |

## How a station works

- `deckStation.ts` holds what they share: the commander stands upright, within reach and facing within 45 degrees of the
  glass. E, controller A, a tap on the glass or on the prompt opens it, and a drag still walks or looks.
- A station is used on a cleared commander's own deck, with no menu, pause or field unit over it.
- **Operations** is reached from up to 3.7 m of the desk before it.
- **Aboard their leader's vessel**, a Company's members use Operations and the crew console for their own things: their
  own crew, stores, ordnance and vessel
  ([[A Company's Members Use Their Own Things Aboard the Leader's Vessel]]). The deck they stand on stays
  the leader's ([[The Shared Vessel]]).
- `wallStation.ts` is a station whose glass hangs on a wall: Operations and the crew console differ only in where the
  glass is, who may use it and what it opens.

## Crew on watch

Up to eight recruits walk between the chart, the passage, Operations and the hangar rail. The watch draws
from the commander's crew, including reserves and anyone on loan. A recovering recruit joins when fit.
The two lanes leave the transmat pads and consoles clear. A recruit keeps walking out of sight. When
two meet by Operations they can stop to talk, with a pause for the reply.

The first two levels of each module give the watch a station apiece. Recruits check the chart and its
sensors, tend the couplings and rotor bench, or work the two lifts. With no equipment fitted they pause
at the rail or look over the room instead. Their shifts spend no supplies and confer no bonuses.

Each passage door slides open for a commander, a visitor or a recruit approaching from either side.
The doors hold for followers and hide names and speech when shut. They add no obstacle to the walkable
deck. In a Company, each player sees their own recruits working the host's equipment. Visitors are still
the other players in the room. The watch changes neither the roster nor the shared room state.

## The crew console

- It opens for a commander with a Foundry, and shows their own crew, never another's. It is the screen Sol Court's
  counters use, and the deck holds still behind it until Leave, Escape or controller B. In the storage and the
  workshop, Escape and B answer an open question with no before they close either.
- The crew list stays beside the selected Starfarer. Up and Down follow the list. **Vessel storage** (S or
  controller Y) and **Weapon workshop** stay below it. Tab moves out of the list without changing soldiers.
- **Loadout**, **Training**, **Armory** and **Records** separate the work. Left and Right change sections when
  their buttons have focus. Page Up and Page Down or the bumpers scroll the open section. Commander XP appears
  in Records on short and narrow screens. The last mission and memorial are there too.
- **Loadout** (`consoleLoadout.ts`) opens each slot in storage, including empty ones. The pack count opens the
  pack. Utility and Throw are chosen under the equipment. With no recruits the console still explains standard
  issue and offers the armory and records ([[The Crew Console Shows Each Starfarer's Gear in One Place]]).
- The Credits are what is left, here and on the large screen, and a dash until the accounts have said the crew
  ([[The Economy]]).
- **Vessel storage** shows the vessel and the selected Starfarer's pack at the same cell size. In the field,
  both grids scale together. Larger holds scroll. Drag a weapon to its slot or select it and use Equip.
  Open Utility or Throw to change the standard issue. **Stack all** combines compatible partial stacks
  separately in each hold.
  **Stow unlocked** sends unlocked loose items from this pack to the vessel. It leaves locked items, equipped
  gear and every other pack alone. Both actions use the same revision check as moving a single item.
  Storage opens on a movable item when one is available. From Armory it follows the chosen weapon.
  Shift-click or Shift+Enter transfers the focused item. A pending upgrade or dismantle question disables
  both bulk actions until the player answers.
- **Cross-Trained** is a handling trait available to new recruits. It adds a secondary slot. Filling it reduces each
  weapon's reserve by 25%. Stow the secondary to restore the full allowance on deployment. Both weapons keep their
  own serial, upgrades and progress and both are at risk on a failed extraction ([[The Crew Between Missions]]).
- **Weapon workshop** upgrades a weapon and fits its parts. Parts, materials, trade goods and skins can still move
  between the vessel and a pack here ([[The Economy]]). Both trays use the inventory cell size. The workshop,
  weapon inspection and Storage all show the ammunition allowance for the current loadout.
- A weapon wears its rarity's border, there and at an envoy's counter and in its details
  ([[Guns Wear Their Rarity's Border, and Portraits Have Bigger Pixels]]).
- **Equipping.** `gearDesk.ts` hands a weapon to a Starfarer and writes the crew's file, on this device or in the
  account ([[Accounts]]). A spare weapon leaves the old one in the armory. A weapon another Starfarer carries is traded
  for the one its new carrier had, so no one is left without. Nothing is paid.
- **The utility** is chosen there too, Medpatches or the Repair Tool, and goes down with that Starfarer on every
  mission ([[The Repair Tool Is a Utility a Starfarer Equips]]).
- A Starfarer on loan keeps the faction's own gear, and a lost weapon is not shown.
- **Recovery, training, the last mission and the memorial** are here too ([[The Crew Between Missions]]).
- **Mastery** ([[Commander Mastery and Levels Grow With Each Mission]]). Under the weapon chosen is how well the
  commander knows its model: its level of ten, the experience toward the next, and what it gives every copy. A full bar
  is claimed there for its Credits. `mastery.ts` holds the rules, the accounts run the same ones online, and it is
  claimed aboard, outside the city, as gear is handed out.

## The transmat pads

- They open once a mission is locked in at the galaxy console
  ([[A Mission Is Planned at the Galaxy Console, and the Pads Open Once It Is Locked In]]).
  Until then a pad's plate says Pads closed and why, with no key to press, and the compass points at the galaxy map.
- Once one is locked in the compass points at the nearest pad. Standing on any of the four is enough, whichever way the
  commander looks. E, controller A or a tap on the plate is ready, a second press or a step off the pad calls it off,
  and after a count of three the squad goes down ([[Operations]]). `departure.ts` has it.
- What a mission is played with loads as the first mission is planned, so a player who never goes on one does without
  it. Where it does not load, the pad says so and offers to try again.
- The way down and the way back are the scan of the trip to Sol Court (`missionRoute.ts`). The old view stays until the
  scan covers it, and the ground, which takes about two seconds to build, is made under it.
- The commander's own run waits on the deck meanwhile, and a room lost and joined again leaves the mission as it was,
  or the way down to it under the scan.
  Leaving the mission, from its results or the pause menu, comes back to the pad.
- What is locked in lasts until the squad goes down, another mission is planned or the page is closed. In a room, only a
  region being fought over can be planned, and one whose front has closed since is refused at the pads with the reason
  ([[The War]]).

## Warping to a planet

- The galaxy map opens a planet only once the vessel is at it, and until then offers to warp there
  ([[A Vessel Warps to a Planet Before It Can Be Used]]). The map closes for it.
- The page sends the `warp` act with the planet's name. The rules take it on the deck of a vessel in service, from a
  list of the map's 36 planets, and write the file.
- `game/warp.ts` only follows the planet it is told, so a member aboard sees the leader's warp too: 3.65 seconds of
  streaks in the windows (`gpu/bridgeSky.ts`), under which the planet outside changes. A steady view has no streaks.
- Sol Court is reached only from Raum, and from nowhere on the way ([[Sol Court Is Reached Only From Raum]]).
- No other vessel is seen on the way, and those round the new planet are asked for on arrival ([[The Shared Orbit]]).

## The large screen

It has three tabs, each with a list on the left, and on the right a picture, what the choice gives, its price and the
button that buys it ([[The Large Screen Takes After Helldivers 2's Ship Management]]). The vessel's name, its planet and
the commander's currencies stay along the top.

- **The ship in the picture is the vessel itself**, drawn by the game in a window of the page, in the name and paint
  being tried and with the level picked already fitted. The camera goes to the part the level changes, and inside, to
  Operations, while the inside is changed. The deck holds its last picture behind the screen.
- **Buying is held**, 0.7 s, by the pointer, Enter, Space or the pad's A, so no single press spends Alloy. A screen
  reader's press buys at once. The button says what is missing instead: a level, a module, or Alloy and how much.
- Q and E, or LB and RB, turn the tabs. The arrows, the stick and the mouse pick a row. Escape or B leaves.
- `Refit` in the game holds what is tried and sends what is bought. The rules decide: the room takes each act in orbit
  only, from a cleared commander whose vessel is in service. The page says it is done once the room has answered, says
  so when the connection dropped first, and still says it when the answer comes late.
- No label shows under 11 px on a phone. Held sideways, the picture sits beside the name.

### Vessel

- The name, the hull colors and the pattern, on the same form the vessel was commissioned with. Save changes sends the
  same `commission` act, and the same registry again writes nothing. Leaving with changes not saved is warned of once.
- Under them, for a vessel in service only: the interior color and its texture
  ([[The Lattice Field, the Models and the Vessel Get a Richer Design]]). Eight colors and four textures, plate, ribbed,
  quilted and hex tile, make 32 coats.
- The file keeps the coat as `intro.interior`, color + 8 × texture, and leaves it out for the first, the command room's
  own. A `commission` act that says nothing of it leaves it as it is.
- `interior.ts` lays the coat on the steel of the deck's and the bridge's sheets, once each time it changes. Each kind
  of steel takes its own share of the color, the panels the most and the frames the least, and lamps, screens and the
  hangar's markings none. The Foundry's insignia and the hull keep the livery.
- Everyone aboard sees the leader's coat: the accounts send it with the name and paint.
- Beside it: each module's level and the ordnance the commander has.

### Modules

- The bays, the drives and the bridge have three levels each, bought in order for 20, 60 and 150 Alloy. The first level
  opens rank 2 of its own kind of ordnance, the next rank 3, the last rank 4
  ([[Alloy Buys the Vessel's Modules, Which Open Higher Ordnance Ranks]]).
- The file keeps them as `intro.modules`, two bits each, and leaves it out while all are basic.
- Everyone who sees the vessel sees its levels ([[The Shared Orbit]]). The first level keeps the ship's own art
  and adds cargo skids, engine radiators or lookout galleries. Each level keeps the fittings of those before it.
  `hullPieces.ts`, `hangarPieces.ts` and `watchPieces.ts` build the fittings in the ship's own tiles and light.
  They take every livery and interior coat without another download.
- On the bridge, the second level fits low sensor banks into the foredeck. The third wraps a glazed
  command gallery around the tower, with two blade aerials aft. The chart stays clear at every level.
- The lift signs use the numbers painted on the lifts. Each work surface faces the same mark the crew uses
  (`platform/watchStations.ts`). The new fittings leave the walk, chart glass and Operations screen clear.

| Module | Level I | Level II | Level III |
|---|---|---|---|
| Bays | Port hoist and levers on the rail | Starboard loading arm and grip | Stores racks and transfer lights |
| Drives | Second coupling and twin gauges | Rotor bench by Operations | Cooling lines above the couplings |
| Bridge | Plotting keys beside the chart | Angled spectrum console opposite | Two readouts facing the passage |

- A new piece stays within 9.8 m of the ship's middle, which its small pictures reach, and one in the hangar stays
  clear of the vehicles on the lifts. `pieces.test.ts` holds both.

### Ordnance

- Every piece is listed by kind.
- Rank 1 of the Gatling, the Boost pack, Field supplies and the Artillery Strike is issued to every commander.
  Other unlocks cost 10 to 30 Alloy by piece ([[Ordnance]]). Ranks 2, 3 and 4 cost 30, 50 and 80.
  The Kinetic strike is the intro's alone
  ([[The Intro's Own Orbitals Stay in the Intro]]).
- `intro.ordnance` in the file keeps only the ranks bought. A mission reads them as it starts.
- **Four pieces go on a mission.** The four places under a piece's facts say which; pressing one puts the piece there.
  The orbitals keep their order ([[Ordnance]]). A piece just unlocked takes the place of what was issued from the same
  module, and the screen says which; with none of those left, it asks for a place.
- **Choose one backpack call.** Unlocking the Ordnance Pack replaces the Boost pack call if it is on the list.
  To switch packs, pick the other pack and press the slot that holds the current one. It can then move to any slot.
  An older list with both keeps the first pack and fills the second pack's slot with an unused issued call.

- **Every piece has four ranks**, each giving one thing more: a shorter wait, another pass, more spares
  ([[Every Piece of Ordnance Has Four Ranks, and Field Supplies Wait Three Minutes]]). The list says what each adds, and
  the next one's box all that it gives. A phone held sideways shows them two by two.
- **To add a piece of ordnance**: give it a row in `ORDNANCE` (`refit.rs`) with its module, issue status,
  unlock price and highest rank, its benefits in `ordnance/ranks.rs` and the same data in `platform/ordnance.ts`.
  The list,
  the prices, the purchase and the file take it from there. Tests hold the two together. A vehicle unlocked this way
  then stands in the hangar once `shared/crew/hangar.ts` knows it.

## The hangar

- **It holds the commander's own vehicles** ([[The Hangar Holds the Vehicles a Commander Owns]]): the Panther or the
  Panther Supply on the starboard lift, and one Meerkat on the port one. The Mastiff takes a free lift, the starboard
  one first. With both taken it stands in place of the Panther, unless that is of a higher rank. A lift with no vehicle
  is empty, with its marking on the floor. Each is unlocked in the Ordnance tab and called down on a mission
  ([[Called Vehicles]]).
- `hangar.ts` in `shared/crew` reads them from the ranks in the file, as one small number: which Panther, which
  Meerkat, and whether a Mastiff. The accounts send that number with the vessel's name and paint, and the leader's
  room passes it on, so a visitor sees the leader's vehicles. The ranks themselves are not sent.
- `parked.ts` in the vessel's drawing poses each vehicle with the rig a mission drives it by, at rest, and makes one
  still model of them in the deck's own vertices, which the deck's pass draws. Their art loads only for a vessel that
  has one, and the hangar is drawn without them until then.
- The camouflage on their sheet takes the livery's color and keeps its light and dark. The rest of the sheet stays.
- Nobody walks in the hangar: the player looks down from the rail. So the vehicles stop no one.

## Limits

- Armor and helmets do not exist in the game yet.
- A commander from before the registry has no name or paint of their own on file: their vessel stays the Iron Vow and
  Operations does not open.
- The arrival over Sol Court draws the upgraded hull for everyone, as its shape is part of the city's art. The
  schematic's outline is the upgraded one too.
- The crew console was opened with the key, a weapon equipped and one traded in a local browser on a software GPU, with
  local rooms and accounts, at a desktop's and a phone's sizes. A mastery was claimed and a title worn there too, with
  pay a mission would bring written into the file by hand.
- The large screen was tried there with the mouse, the keys and a scripted pad at nine sizes, and the vessel's paint and
  patterns with it. How either station goes with a real pad, a finger or a real graphics card, no one has said.
- The game's own code drew the Panther and each Meerkat in the hangar on a software GPU, in eight liveries and at each
  level of the bays. A visitor's view of them is tested offline.
