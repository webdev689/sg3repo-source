---
type: system
status: live
code:
  - shared/crew/sortie.ts
  - server/rooms/missionPay.ts
  - server/accounts/earnings.ts
  - shared/crew/medical.ts
  - shared/crew/debrief.ts
  - shared/crew/weaponFind.ts
  - shared/crew/flightCargo.ts
  - shared/crew/recovery.ts
  - shared/crew/losses.ts
  - shared/crew/cargo.ts
  - shared/crew/storage.ts
  - shared/crew/gearDesk.ts
  - shared/crew/melee.ts
  - shared/crew/meleeStats.ts
  - shared/crew/melee.test.ts
  - client/src/page/meleeView.ts
  - shared/crew/training.ts
  - shared/crew/quarters.ts
  - shared/crew/crewLines.ts
  - client/src/page/quartersPanel.ts
  - client/src/game/cargoView.ts
---
# The Crew Between Missions

What a mission does to the Starfarers who flew it, and what they learn aboard
([[Training, Injuries and Bionics Are Wired In, and Every Trait and Perk Works]]). The rules and the odds are the
[[Game Design]]'s and the approved recruits build's.

## How a mission reaches the crew

- **The room that ran the mission says what happened** (`missionPay.ts`), and the accounts keep each with what it paid
  until the crew has settled it (`earnings.ts`, [[The Economy]]). Each says the place, the objective, the pay and, for
  each Starfarer who went, how they got out, the damage they took, how often they went down, their kills and whom they
  rescued. Of the commander's own it says what each took down too, which no other crew is told.
- **The crew settles each mission once**, by its name, the next time the crew is asked for (`syncCrew`). The room asks
  as soon as it has paid, before anyone goes on another ([[Accounts]]).
- Every roll comes from the mission and who went, so asking again never changes the answer. What became of somebody is
  rolled by the pad they went from, as each crew knows another's people by other ids: all of a Company find the same.
- A Company's other Starfarers count for what they did there. Each is settled by their own commander's crew.
- **If everyone leaves**, by the menu or by a closed page, whoever was down is left behind. Whoever stood is as if they
  had got out, or as if carried where an enemy was within 30 m of them
  ([[Leaving a Fight Has a Price, and a Lost Mission Waits]]).
- **If the machine of a walled place is destroyed**, everyone is left behind ([[Missions Pay as Helldivers 2's Do]]).

## What a mission leaves

| They got out | Death | A lost limb, if they live | An injury |
|---|---|---|---|
| Standing | None | None | 20% for each full health bar of damage and 15% for each time down, 75% at most |
| Carried | 10% | 10% | Certain |
| Left behind | 50% | 25% | Certain |

- **Off duty.** An injury or a bionic's fitting takes 60 minutes from the mission's end. Each mission another Starfarer
  flies takes up to 15 minutes off.
- **A bionic limb** replaces a lost one for nothing. If that limb is lost again, the bionic one is mended.
- **Service points.** The primary objective gives 1 to everyone who went, and getting out gives 1 more. A Starfarer on
  loan earns none.
- **An effect** may stay with them for their next deployments, good or bad ([[Starfarers in the Field]]).
- **Left behind, their weapon is gone for good**: the one they went with, whoever was handed it at the console since.
  Whoever lives and has none for it gets a standard one free. What was bought from an envoy is not for sale a
  second time.
- **The weapons that went are the ones that learn**, whoever holds them by the end
  ([[Commander Mastery and Levels Grow With Each Mission]]).
- **The fallen** leave the crew for its memorial, and a fit reserve takes their place in the squad.
- **With no one fit and no Credits to hire**, the faction lends a Starfarer until one is fit again. One taken back
  while on a mission still brings home its report and the weapon found.

## What each Starfarer carries

The recruit's seed determines a base pack size, which their ID and gear card shows before hiring. Quartermaster raises
it by one step. Packs Light lowers it by one. They cancel each other, and the size stays within these limits.

| Size | Grid | Cells |
|---|---|---|
| Small | 5 × 4 | 20 |
| Medium | 6 × 5 | 30 |
| Large | 7 × 6 | 42 |

- The vessel starts with a 10 × 12 hold. Another 12 rows open when needed to receive gear. Existing armories put
  spare guns into the first available spaces and keep the original serials, levels, perks and assignments.
- Each recruit has a Melee slot. The free Common Honorblade remains available even after a failed
  deployment. An older crew gets that same blade without a save rewrite. A found or purchased blade
  occupies two cells in storage and has its own serial. Equipping it moves the serial out of the
  pack or hold into the slot, as a gun's does ([[Melee Weapons Are Treated Like Any Other Weapon]]). The slot opens the
  blade in it. The room receives the pattern, the grade and the +. Inspect these on
  pause. A physical blade follows the usual loss and recovery rules. It upgrades to +10 as armor does
  ([[Blades Upgrade to +10, as Armor Does]]) and has no mastery or attachments. Find blades in
  searchable containers or at any faction's counter.
  See [[The Armory and the Honorblade]] for the attacks.
- A gun lives in one place at a time, equipped, packed or in the hold. Equipping a spare returns the old gun to
  that inventory where it fits, or to the vessel. Inspect a gun for its roll, level, experience, rank, fitted parts and
  finish. At the crew console, a move must fit without overlapping another item. Rotating swaps the two dimensions.
  On touch, a swipe scrolls the storage, even over an item. Hold an item to lift it, then drag. A mouse drags at once.
- Locks prevent spending, dropping and dismantling. The workshop and the envoys use only what is not locked, and a stack
  keeps its lock when it is moved. An equipped weapon must also be put away first.
  See [[The Economy]] for what dismantling returns and what an upgrade costs. If the crew has more than 300 guns,
  pieces of armor and headgear, and supplies across the hold, the packs and what is worn, sell or dismantle enough
  spares before launching again. Materials, attachments, trade goods and skins do not count. A find past 300 guns
  takes the place of the plainest unused spare, which becomes materials. A gun that is locked, or that a soldier took
  down in a pack, is never that spare. One just found can be, though it still rides in the pack it came home in.
- **Only extracted packs come home.** A failed mission, a commander leaving early or a soldier left behind costs
  every item in the affected packs, even locked gear brought from the vessel. A carried Starfarer's pack returns
  on a win. If they later die of their wounds or a loan ends, recovered belongings go to the vessel.
- The room records everything sent down as it was then, the parts on each gun included, and what each soldier carried
  out. What was taken off, broken down or moved aboard meanwhile is lost with the pack or the gun all the same, as far
  as the vessel still has it: what is locked goes last. What was added to a stack meanwhile stays aboard (`losses.ts`).
- Supplies and guns stay packed at their extracted positions. Credits, Alloy and Shards go to their balances, and the
  workshop's goods to the vessel. The squad shares its Alloy and Shards ([[The Economy]]). Each commander can search
  the same object independently. Closing it preserves the remaining contents. A soldier must stay in reach with
  a clear path on the same storey. If that storey falls, the soldier moves to another floor, goes down or
  disconnects, the search closes. Two lockers above one another keep separate stock.
- **Broken down in the field**, an item leaves each of its materials in a cell of its own, where the item lay. An
  Isotope handgun covers two cells and leaves three materials, so it needs one free cell and stays whole without it.
- The mission records each equipped gun at launch. Its serial determines weapon experience and casualty losses
  even when someone changes the loadout aboard before the report arrives. A soldier can occupy only one pad.
  At debrief, packed supplies brought from the vessel do not count as new finds.

## A weapon found

Each gun left on the ground lies in a case, which can be searched where it is. The room rolls guns for each commander
from their own foundry, handguns too, and no gun twice with the same cadence. Mission difficulty sets the odds
independently for each gun. Extraction preserves the inspected roll. The last mission names the recovered weapons. Old
reports can still name a single find.

| Difficulty | Guns | Common | Uncommon | Rare | Legendary | Isotope |
|---|---|---|---|---|---|---|
| Easy | 2 | 45% | 33% | 17% | 4% | 1% |
| Normal | 2 | 30% | 37% | 24% | 7% | 2% |
| Hard | 3 | 19% | 33% | 31% | 13% | 4% |
| Brutal | 3 | 10% | 26% | 35% | 22% | 7% |
| Grim | 4 | 4% | 17% | 34% | 32% | 13% |

A Common gun has no perk, an Uncommon one, a Rare two, a Legendary three and an Isotope four. Each recovered gun
starts at level 1, with an attachment in the same case. The Weapon Workshop upgrades that specific gun when its
experience bar is full and the materials are there. Only the perks already unlocked at deployment apply during the
mission.

## What they learn

- **Service points**: one for the primary objective, and for getting out with it done another, two on Hard and Brutal or
  three on Grim. Whoever is left behind has the first alone.
- **Drills**: Rescue, Equipment and Movement. Corporal, at 30 service points, opens the first place and Veteran, at 100,
  the second. They are chosen and changed at the crew console for nothing, and [[Starfarers in the Field]] says what
  each does.
- **A mentor**: a Veteran takes one Recruit or Trooper at a time. The first time both get out with the objective done,
  the junior earns 5 more service points, and the pair ends.

## At the crew console

[[The Vessel's Stations]] has the console. Under the Starfarer chosen it shows how long they are off duty, to the
second, what they say, their loadout, their drills and their mentor. Below the armory is the last mission, with what
became of each and the risk they ran, and the memorial, where a survivor may answer a message once. A red cross marks
the portrait of anyone off duty, beside the words.

The crew's file keeps the last 12 missions in full, and only the totals of those before.

## Limits

- The intro sends no hired Starfarer, and a mission flown with no account is run by no room. Neither hurts, promotes or
  loses anyone.
- A Starfarer off duty stays in the squad behind those who are fit, and cannot be put on a pad (`muster.ts`). Once
  they are back they can be, with the briefing still open: its page and the room each judge it as time goes by.
- A gun carried out in a pack: the rules, the room, the accounts and the console are each tested offline with the
  next one's own words. No one has said yet that they brought one home in play.
