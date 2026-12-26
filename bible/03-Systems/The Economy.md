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
  - shared/crew/supplies.ts
  - shared/missionPay.ts
  - server/accounts/earnings.ts
  - server/rooms/missionPay.ts
---
# The Economy

What a commander earns and what they spend it on. Why each costs and pays what it does is in
[[Missions Pay as Helldivers 2's Do]].

## How it works

| What | Where it comes from | What takes it |
|---|---|---|
| Credits | Enemies in the intro, every mission won, and now and then an enemy on it | Recruits, weapons, the Frag pouch and better Medpatches in Sol Court, and weapon mastery aboard |
| Alloy | Found on missions, by hand ([[Alloy Is Found Only on Missions, by Hand]]) | The vessel's modules, and unlocking and ranking up ordnance |
| Shards | Hidden on missions, by hand | Outfits and banner glyphs at the Tailor |

- **A commander starts with nothing**: 0 Credits, no free recruit and no free replacement.
- **Credits are paid into the crew once**, by `syncCrew`, and spent from there. The file's bank keeps all that was ever
  earned, so no screen shows it as what is left: `commandFunds` does, and shows a dash until the accounts have said the
  crew.
- **Alloy is spent in the rules** (`refit.rs`), from the bank itself.
- **What a mission pays is kept by the accounts alone** (`earnings.ts`): all it ever paid each commander, added to by
  the room that ran it, once for each mission. The commander's file and their crew each remember how much of it they
  have had, and take the rest as they are next read. So neither can lose any, or have any twice, whichever is written
  last. The file takes the Credits and the Alloy, and the crew the Credits and the Shards.
- **Missions flown at once are paid once.** The room says when each commander went down and when their page was last
  heard from there. Two that share more than a minute were flown by pages that play as one commander in two rooms:
  together they give the most of each thing that either pays, and one weapon. What became of the Starfarers on both is
  settled all the same.
- **A deleted commander's pay is nobody's.** The room says the callsign and the intro's seed of who went, and pay for
  another than the commander in that slot now is refused.

### Supplies

Nothing a soldier uses up is owned. Each goes down on every mission with two Frags and three Common Medpatches, free,
and a supply crate fills them again. A Starfarer equipped with the Repair Tool has it in place of the Medpatches, free
and never used up ([[The Repair Tool Is a Utility a Starfarer Equips]]).

- **The Frag pouch**, bought once at the Black Market, makes it four Frags. **The Uncommon and the Rare Medpatch**,
  bought once each at the Convenience Market, make the three heal 50 or 75 percent rather than 25.
- They are the crew's (`supplies.ts`), so all of a commander's Starfarers have them, and in a Company each soldier has
  what their own commander bought. A squadmate nobody plays heals others by it too.
- The page and the room both take them from the crew's record as the mission begins, into the file it is made from
  (`haul.rs`). The planning screen's first pad and the crew console show them.
- **What was bought by the piece before is paid back once**, 15 Credits each, as the crew is next read
  (`commanderCrew.ts`), and so is each Medpatch brought home from the intro.

### Prices

| Bought | Costs | On sale in all |
|---|---|---|
| A recruit, with their weapon and gear | 100 Credits | 7 berths beside the survivor's |
| A weapon | 300 Credits | 9 of the foundry's 10, 4 a day: the survivor's own is the tenth. One left behind on a mission can be bought again |
| The Frag pouch | 300 Credits | 1 |
| The Uncommon Medpatch, the Rare | 300 and 600 Credits | 1 of each |
| An outfit | 75 Shards | 2 |
| A banner glyph | 50 Shards | 15 |

Every berth filled, every weapon and all the supplies cost 4,600 Credits, and all the looks 900 Shards. Mastering a
weapon model costs 5,500 more over its ten levels, or 55,000 for all ten models
([[Commander Mastery and Levels Grow With Each Mission]]). Every module, piece of ordnance and rank costs 4,970 Alloy
([[The Vessel's Stations]]).

### How long it takes

Set to Helldivers 2's pace ([[Everything a Commander Earns Is a Long Grind]]). Wins, for a player who takes every find:

| To have | Asks | On Normal | On Grim |
|---|---|---|---|
| The whole vessel | 4,970 Alloy | 497 | 208 |
| Every berth, weapon and supply | 4,600 Credits, about 435 of them the intro's | 42 | 14 |
| One weapon at level 20 | 19,000 experience, 1,000 a level | 190 | 60 |
| One weapon model mastered | 55,000 experience and 5,500 Credits | 550 | 172 |
| A Veteran | 100 service points, 2 a mission: ranks come at 10, 30, 60 and 100 | 50 | 50 |
| Commander level 100 | 451,440 experience: 150 for level 2, then 90 more each | 4,511 | 1,410 |
| All of the Tailor's looks | 900 Shards | 360 | 360 |

A crew from before is counted up once as it is read (`crewPace.ts`), so its ranks, weapon levels and mastery stay as far
along as they were.

### What a mission pays

| Won on | Easy | Normal | Hard | Brutal | Grim |
|---|---|---|---|---|---|
| Credits, to each player | 80 | 100 | 140 | 200 | 320 |
| Alloy on the ground, in finds of 2 | 8 | 10 | 16 | 22 | 24 |
| Shards on the ground of one mission in four, in one find | 10 | 10 | 10 | 10 | 10 |
| Weapon cases on the ground, each with a weapon for every player | 1 | 1 | 1 | 1 | 1 |

- With the work done and nobody out, a quarter of the Credits and no Alloy. With the work not done, neither.
- Shards are everyone's as soon as anyone takes them, whatever comes after. The ground has two places for them, and the
  rules leave them at one or neither by the mission's own chance (`Finds::hide`), as the same place is the same ground
  each time.
- **One kill in 100 leaves 5 Credits**, or 10 from a Major or stronger, for each commander to walk over
  ([[Enemies on a Mission Rarely Drop Credits and Ammo, and Nothing Else]]). The wrist counts them and the end card adds
  them to the pay. They are kept as the Alloy is, only once the mission is won.
- **A weapon case** is each commander's to open for themselves ([[Every Mission Hides a Weapon Case]]). They keep what
  is in it if the mission is won, they are on it at its end, and one of their own gets out. The harder the mission, the
  rarer it is likely to be ([[The Crew Between Missions]]).
- In open country Alloy lies by the camps, the caches and the jobs, and the Shards far from all of them
  (`sortiePlan.ts`). The case lies by the strongest camp that no job sends the squad to. In a walled place Alloy lies
  along the streets, and the Shards and the case in the alleys (`holdGround.ts`). In a [[Conquest]] Alloy lies by the
  posts, the Shards far from them and the case by the enemy's last post, all of it off the vehicles' lane
  (`conquestPlan.ts`). 156 missions on 28 of the map's places each had room for all of theirs, and in open country
  every one on ground a soldier can walk to.
- A find is marked with a light, taken by holding E, and counted on the wrist (`finds.ts`). The end card says what the
  mission paid.

### What the intro pays

Measured on 24 December 2026: every kill the intro pays for, 73 of them, rolled for 1,000 different commanders.

| Found by a commander who picks up everything | Least | One in ten has less | Middle | One in ten has more | Most |
|---|---|---|---|---|---|
| Credits | 249 | 363 | 435 | 508 | 612 |

- 90 to 120 of the Credits are the Bulwark's. The middle commander finds 3 Medpatches, and nobody more than 9.
- The scripted player, who fights through without searching, left with 273.
- So the intro buys three or four recruits, or a weapon and a recruit, and leaves the rest of the shelves for
  missions to pay for.

## Limits

- **What a kill pays on a mission has to stay small**: at the intro's rates a hundred Husks would leave about 700
  Credits, seven times what a Normal mission pays. At a mission's they leave 5.
- **An outfit bought while playing alone cannot be worn yet**: the accounts add it to a commander's wardrobe online only
  ([[Sol Court Market Walk]]).
- **Playing alone with no account pays nothing**, as no room runs the mission: such a commander has no Shards, so the
  Tailor sells them nothing.
- **A room that stops for good before it has told the accounts** pays nothing for its mission, and nobody in the crew is
  hurt on it.
- **Pay that takes the accounts more than 6 s to keep** shows aboard only when the campaign is next joined.
- No person has won a mission for its pay yet. A mission left early was played through local rooms and accounts, and a
  won one was written into them as the room would, and read right in the game.
