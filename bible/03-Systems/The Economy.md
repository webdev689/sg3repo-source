---
type: system
status: live
code:
  - crates/mission/src/loot/roll.rs
  - crates/mission/src/refit.rs
  - shared/crew/commanderCrew.ts
  - shared/crew/marketDesk.ts
  - shared/crew/mastery.ts
  - shared/crew/recruitRoster.ts
  - shared/missionPay.ts
  - server/accounts/earnings.ts
  - server/rooms/missionPay.ts
---
# The Economy

What a commander earns today, what they can spend it on, and what has no use yet. Why a mission pays what it does, and
what is still to change in Sol Court, is in [[Missions Pay as Helldivers 2's Do]].

## How it works

| What | Where it comes from | What takes it |
|---|---|---|
| Credits | Enemies in the intro, and every mission won | Recruits, weapons, outfits, banner glyphs, Frags and Medpatches in Sol Court, and weapon mastery aboard |
| Alloy | Found on missions, by hand ([[Alloy Is Found Only on Missions, by Hand]]) | The vessel's modules, and unlocking and ranking up ordnance |
| Shards | Hidden on missions, by hand | Nothing yet |
| Medpatches | Enemies in the intro, and the Convenience counter | Those found in the intro heal there. Nothing takes the rest |
| Frags | The Black Market | Nothing: a mission lends its own two |

- **A commander starts with nothing**: 0 Credits, no free recruit and no free replacement.
- **Credits are paid into the crew once**, by `syncCrew`, and spent from there. The file's bank keeps all that was ever
  earned, so no screen shows it as what is left: `commandFunds` does, and shows a dash until the accounts have said the
  crew.
- **Alloy is spent in the rules** (`refit.rs`), from the bank itself.
- **What a mission pays is kept by the accounts alone** (`earnings.ts`): all it ever paid each commander, added to by
  the room that ran it, once for each mission. The commander's file and their crew each remember how much of it they
  have had, and take the rest as they are next read. So neither can lose any, or have any twice, whichever is written
  last. The file takes the Credits and the Alloy, and the crew the Credits and the Shards.

### Prices

| Bought | Credits | On sale in all |
|---|---|---|
| A recruit, with their weapon and gear | 100 | 7 berths beside the survivor's |
| A weapon | 100 | 9 of the foundry's 10, 4 a day: the survivor's own is the tenth. One left behind on a mission can be bought again |
| An outfit | 75 | 2 |
| A banner glyph | 50 | 15 |
| A Frag or a Medpatch | 15 | No limit |

One of everything that lasts, with every berth filled, costs 2,500 Credits. Mastering a weapon model costs 550 more over
its ten levels, or 5,500 for all ten models ([[Commander Mastery and Levels Grow With Each Mission]]). Every module and
every rank on sale costs 132 Alloy ([[The Vessel's Stations]]).

### What a mission pays

| Won on | Easy | Normal | Hard | Brutal | Grim |
|---|---|---|---|---|---|
| Credits, to each player | 80 | 100 | 140 | 200 | 320 |
| Alloy on the ground, in finds of 2 | 8 | 10 | 16 | 22 | 24 |
| Shards on the ground, in finds of 10 | 20 | 20 | 20 | 20 | 20 |
| Weapon cases on the ground, each with a weapon for every player | 1 | 1 | 1 | 1 | 1 |

- With the work done and nobody out, a quarter of the Credits and no Alloy. With the work not done, neither.
- Shards are everyone's as soon as anyone takes them, whatever comes after.
- **A weapon case** is each commander's to open for themselves ([[Every Mission Hides a Weapon Case]]). They keep what
  is in it if the mission is won, they are on it at its end, and one of their own gets out. The harder the mission, the
  rarer it is likely to be ([[The Crew Between Missions]]).
- In open country Alloy lies by the camps, the caches and the jobs, and the Shards far from all of them
  (`sortiePlan.ts`). The case lies by the strongest camp that no job sends the squad to. In a walled place Alloy lies
  along the streets, and the Shards and the case in the alleys (`holdGround.ts`). 156 missions on 28 of the map's
  places each had all of theirs, and in open country every one on ground a soldier can walk to.
- A find is marked with a light, taken by holding E, and counted on the wrist (`finds.ts`). The end card says what the
  mission paid.

### What the intro pays

Measured on 24 December 2026: every kill the intro pays for, 73 of them, rolled for 1,000 different commanders.

| Found by a commander who picks up everything | Least | One in ten has less | Middle | One in ten has more | Most |
|---|---|---|---|---|---|
| Credits | 249 | 363 | 435 | 508 | 612 |

- 90 to 120 of the Credits are the Bulwark's. The middle commander finds 3 Medpatches, and nobody more than 9.
- The scripted player, who fights through without searching, left with 273.
- So the intro buys three or four recruits, or some of them and a weapon, and leaves the rest of the shelves for
  missions to pay for.

## Limits

- **No kill may pay on a mission**: at the intro's rates a hundred Husks would leave about 700 Credits, seven times what
  a Normal mission pays.
- **Bought Frags and Medpatches do nothing yet**, nor do the Medpatches brought home. The counter says so before the
  player pays, and the crew console counts them. Each is paid back once supplies are bought for good.
- **An outfit bought while playing alone cannot be worn yet**: the accounts add it to a commander's wardrobe online only
  ([[Sol Court Market Walk]]).
- **Shards buy nothing yet**: the Tailor's outfits and the banner glyphs are to cost them.
- **Playing alone with no account pays nothing**, as no room runs the mission.
- **A room that stops for good before it has told the accounts** pays nothing for its mission, and nobody in the crew is
  hurt on it.
- **Pay that takes the accounts more than 6 s to keep** shows aboard only when the campaign is next joined.
- No person has won a mission for its pay yet. A mission left early was played through local rooms and accounts, and a
  won one was written into them as the room would, and read right in the game.
