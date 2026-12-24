---
type: system
status: live
code:
  - shared/crew/sortie.ts
  - shared/crew/medical.ts
  - shared/crew/debrief.ts
  - shared/crew/training.ts
  - shared/crew/quarters.ts
  - shared/crew/crewLines.ts
  - client/src/page/quartersPanel.ts
---
# The Crew Between Missions

What a mission does to the Starfarers who flew it, and what they learn aboard
([[Training, Injuries and Bionics Are Wired In, and Every Trait and Perk Works]]). The rules and the odds are the
[[Game Design]]'s and the approved recruits build's.

## How a mission reaches the crew

- **The room that ran the mission tells the accounts** as it ends ([[The Shared Mission]]): the place, the objective
  and, for each Starfarer who went, how they got out, the damage they took, how often they went down, their kills and
  whom they rescued (`sortie.ts`).
- **The accounts settle it in the crew's file at once** (`settleMission`), once for each mission by its name
  ([[Accounts]]). The crew console shows it the next time it is opened.
- Where a hit landed is each soldier's own roll for the mission, as the rules do not say it.
- Every roll comes from the soldier and the mission, so asking again never changes the answer.
- A Company's other Starfarers count for what they did there. Each is settled by their own commander's crew.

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
- **Left behind, their weapon is gone for good.** Whoever lives gets a standard one free, and a lost weapon that was
  bought can be bought again.
- **The fallen** leave the crew for its memorial, and a fit reserve takes their place in the squad.
- **With no one fit and no Credits to hire**, the faction lends a Starfarer until one is fit again.

## What they learn

- **Drills**: Rescue, Equipment and Movement. Corporal opens the first place and Veteran the second. They are chosen and
  changed at the crew console for nothing, and [[Starfarers in the Field]] says what each does.
- **A mentor**: a Veteran takes one Recruit or Trooper at a time. The first time both get out with the objective done,
  the junior earns 1 more service point, and the pair ends.

## At the crew console

[[The Vessel's Stations]] has the console. Under the Starfarer chosen it shows how long they are off duty, to the
second, what they say, their drills and their mentor. Below the stores are the last mission, with what became of each
and the risk they ran, and the memorial, where a survivor may answer a message once. A red cross marks the portrait of
anyone off duty, beside the words.

The crew's file keeps the last 12 missions in full, and only the totals of those before.

## Limits

- The intro sends no hired Starfarer, so it changes nothing for the crew.
- A mission pays nothing yet, so a Starfarer's gun gains no mastery on one ([[Missions Pay as Helldivers 2's Do]]).
- A Starfarer off duty stays in the squad behind those who are fit, and cannot be put on a pad (`muster.ts`).
