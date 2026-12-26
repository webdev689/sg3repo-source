---
type: system
status: live
code:
  - crates/mission/src/loot/roll.rs
  - crates/mission/src/refit.rs
  - crates/mission/src/spoils/search.rs
  - shared/cargo.ts
  - shared/crew/cargo.ts
  - shared/crew/recovery.ts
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
| Credits | Intro enemies, mission pay, searched containers and occasional enemy drops | Recruits, weapons, the Frag pouch and better Medpatches in Sol Court, and weapon mastery aboard |
| Alloy | Found on missions, by hand ([[Alloy Is Found Only on Missions, by Hand]]) | The vessel's modules, and unlocking and ranking up ordnance |
| Shards | Hidden on missions, by hand | Outfits and banner glyphs at the Tailor |
| Parts | Dismantling items and searching containers | Ranking up an individual weapon aboard |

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

Each soldier gets two Frags and three Common Medpatches on every mission, free,
and a supply crate fills them again. A Starfarer equipped with the Repair Tool has it in place of the Medpatches, free
and never used up ([[The Repair Tool Is a Utility a Starfarer Equips]]).

- **The Frag pouch**, bought once at the Black Market, makes it four Frags. **The Uncommon and the Rare Medpatch**,
  bought once each at the Convenience Market, make the three heal 50 or 75 percent rather than 25.
- They are the crew's (`supplies.ts`), so all of a commander's Starfarers have them, and in a Company each soldier has
  what their own commander bought. A squadmate nobody plays heals others by it too.
- The page and the room both take them from the crew's record as the mission begins, into the file it is made from
  (`haul.rs`). The planning screen's first pad and the crew console show them.
- **Pack supplies** are separate. After the issued supply runs out, a player can spend an unlocked Frag or Medpatch
  from the Starfarer's pack. A locked spare stays put. The utility slot still determines whether a Medpatch can be
  used. If the selected grade disappears from the pack while the soldier is applying it, the action cancels.
  A spare Repair Tool can be brought home or dismantled. Carrying one does not change the equipped utility.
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

At the base mission rates ([[Everything a Commander Earns Is a Long Grind]]), assuming all ground finds come home.
The estimates exclude container contents, enemy drops and bonuses from mastery. Reaching weapon level 20 also
requires 49 Parts.

| To have | Asks | On Normal | On Grim |
|---|---|---|---|
| The whole vessel | 4,970 Alloy | 497 | 208 |
| Every berth, weapon and supply | 4,600 Credits, about 435 of them the intro's | 42 | 14 |
| One weapon at level 20 | 19,000 experience and 49 Parts | 190 | 60 |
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
| Loose weapons per commander | 2 | 2 | 3 | 3 | 4 |

- The primary objective pays the full stipend on a win and a quarter when nobody gets out. An unfinished objective
  pays nothing. Leaving before the end forfeits the pay.
- **Credits, Alloy, Shards and Parts take space in the field.** Only a commander present for a win receives the
  contents of their own extracted packs. The room counts the currencies once. The crew banks recovered Parts,
  returns supplies and registers each gun under its own serial ([[The Crew Between Missions]]).
- The ground has two possible sites for Shards. The mission places a single pile at one of them one time in four.
  One kill in 100 leaves 5 Credits, or 10 from a Major or stronger. These also need room in a pack.
- Each commander has their own roll at every search site. The commander's soldiers share the contents at that site.
  Leaving and coming back preserves what was left. A site rolls at most the number of piles below, keeping what fits.

| Search site | Grid | Most piles | Possible finds |
|---|---|---|---|
| Locker | 5 × 4 | 4 | Frags, Repair Tool, Medpatches, Parts |
| Desk | 3 × 2 | 2 | Credits, Parts, Medpatches |
| Cabinet | 4 × 3 | 3 | Medpatches, Parts, Credits |
| Crate | 6 × 4 | 5 | Parts, Repair Tool, Frags, Alloy |
| Satchel | 3 × 3 | 3 | Frags, Medpatches, Credits |
| Safe | 4 × 2 | 3 | Credits, Alloy, Parts |

### Dismantling and rank

A Common weapon yields 2 Parts, an Uncommon 4, a Rare 8, a Legendary 16 and an Isotope 32. Each supply yields
one Part. A whole currency pile yields one Part. Parts cannot be broken down further. Dismantling in the field
leaves physical Parts to extract. Aboard, the balance changes immediately.

The weapon a soldier wields earns experience equal to mission Credits, with 10% more per level of that model's
mastery. A spare in the pack earns none. Each promotion consumes 1,000 experience and the following Parts at the
crew console. Excess experience waits for the next promotion, up to the maximum for that gun.

| Current level | Parts per promotion | Perk that can open |
|---|---|---|
| 1–4 | 1 | First at 5 |
| 5–9 | 2 | Second at 10 |
| 10–14 | 3 | Third at 15 |
| 15–19 | 4 | Fourth at 20 |

A gun only unlocks perks it rolled. Level 20 is the limit. Model mastery remains a separate purchase with
Credits and stays with the commander when a gun is lost.

### What the intro pays

Measured on 24 December 2026: every kill the intro pays for, 73 of them, rolled for 1,000 different commanders.

| Found by a commander who picks up everything | Least | One in ten has less | Middle | One in ten has more | Most |
|---|---|---|---|---|---|
| Credits | 249 | 363 | 435 | 508 | 612 |

- 90 to 120 of the Credits are the Bulwark's. The middle commander finds 3 Medpatches, and nobody more than 9.
- The scripted player, who fights through without searching, left with 273.
- So the intro buys three or four recruits, or a weapon and a recruit, and leaves the rest of the shelves for
  missions to pay for.

## Mission receipts

The account keeps the three most recent full reports and the last twelve mission IDs. This lets a delayed retry
match an earlier payment even when the corresponding report has already rotated out.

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
