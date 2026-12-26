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

- **The room that ran the mission says what happened** (`missionPay.ts`), and the accounts keep the last three with
  what they paid (`earnings.ts`, [[The Economy]]). Each says the place, the objective, the pay and, for each Starfarer
  who went, how they got out, the damage they took, how often they went down, their kills and whom they rescued. Of the
  commander's own it says the weapon each went with too, which no other crew is told.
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
  Whoever lives and has none for it gets a standard one free, and a lost weapon that was bought can be bought again.
- **The weapons that went are the ones that learn**, whoever holds them by the end
  ([[Commander Mastery and Levels Grow With Each Mission]]).
- **The fallen** leave the crew for its memorial, and a fit reserve takes their place in the squad.
- **With no one fit and no Credits to hire**, the faction lends a Starfarer until one is fit again. One taken back
  while on a mission still brings home its report and the weapon found.

## A weapon found

A commander who opened the mission's weapon case and won has a weapon more in the armory
([[Every Mission Hides a Weapon Case]]). `weaponFind.ts` rolls it from the crew and the mission, so asking again gives
the same one. The last mission names it with its rarity, and any of the crew can carry it. The armory lists the rarest
first.

## What they learn

- **Drills**: Rescue, Equipment and Movement. Corporal, at 30 service points, opens the first place and Veteran, at 100,
  the second. They are chosen and changed at the crew console for nothing, and [[Starfarers in the Field]] says what
  each does.
- **A mentor**: a Veteran takes one Recruit or Trooper at a time. The first time both get out with the objective done,
  the junior earns 5 more service points, and the pair ends.

## At the crew console

[[The Vessel's Stations]] has the console. Under the Starfarer chosen it shows how long they are off duty, to the
second, what they say, their drills and their mentor. Below what each soldier carries is the last mission, with what
became of each and the risk they ran, and the memorial, where a survivor may answer a message once. A red cross marks
the portrait of anyone off duty, beside the words.

The crew's file keeps the last 12 missions in full, and only the totals of those before.

## Limits

- The intro sends no hired Starfarer, and a mission flown with no account is run by no room. Neither hurts, promotes or
  loses anyone.
- A Starfarer off duty stays in the squad behind those who are fit, and cannot be put on a pad (`muster.ts`). Once
  they are back they can be, with the briefing still open: its page and the room each judge it as time goes by.
- A weapon brought home from a mission's case: the rules, the room, the accounts and the console are each tested offline
  with the next one's own words, and the game's code drew the case on a software GPU. No one has said yet that they
  brought one home in play.
