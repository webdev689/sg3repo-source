---
type: decision
date: 2026-12-29
status: in force
---
# Any Container Can Hold Anything, and Difficulty Makes It Better

Talking about widening the loot pool, and shown a list of its own for each kind of container, the owner wrote:

> "Container values seem like too much conplexity. I just feel like tou should be able to find anything in a container
> at chance, scaling with difficulty"

Then, asked what a soldier should find:

> "Utilities should be very rare
>
> Throwing Items should be rare
>
> Med packs should be rare
>
> Materials should be uncommon
>
> More variety of lootable items that can be sold for balanced credits. Common
>
> Dismantling items should give a smaller amount of materials
>
> Variety of scrap items that can be dismantled for materials"

And of the numbers, the names and all that was still open:

> "Can you just take some autonomy, research throughly and make the best decisions and come back when this is 100%"

## What it settles

- Every container draws from one list, and anything can be in any of them. A harder mission gives better finds.
- Things to sell are common, Materials uncommon, throwing items and Medpatches rare, and utilities very rare.
- There are more things to sell, and scrap to dismantle. Dismantling gives less than it did.

ChatGPT built it ([[ChatGPT Designs the Lootables and a Grid Inventory]]), and [[The Economy]] says how it works in the
game. Everything below is Claude's call, and the owner's to change.

## How a container is filled

Each holds one, two or three things, as often each, in a grid of 5 × 4 whatever it looks like. Each thing takes two
rolls: how rare it is, by the mission's difficulty, and then which of that row it is.

| Chance in 100 | Easy | Normal | Hard | Brutal | Grim |
| --- | --- | --- | --- | --- | --- |
| Common | 70.5 | 62.5 | 55 | 47 | 38 |
| Uncommon | 22 | 26 | 29 | 32 | 35 |
| Rare | 6 | 9 | 12 | 15 | 18 |
| Very rare | 1 | 1.7 | 2.9 | 4.5 | 7 |
| Rarest | 0.5 | 0.8 | 1.1 | 1.5 | 2 |

| Row | What it is, and its share of the row in 100 |
| --- | --- |
| Common | A common thing to sell 52, scrap 44, 2 to 7 Credits 4 |
| Uncommon | 1 or 2 Materials 78, a Common or Uncommon attachment 12, an uncommon thing to sell 10 |
| Rare | A Medpatch 35, a Frag, Inferno or Vortex 35, one High Grade Material 14, a Rare attachment 10, a rare thing to sell 6 |
| Very rare | A Repair Tool 48, a Legendary attachment 20, two High Grade Materials 18, a Sealed reliquary 14 |
| Rarest | A gun 50, one Anomalous Material 18, a skin 16, a Resonant core 12, an Isotope attachment 4 |

Alloy and Shards are the whole squad's, so they are no part of those rolls. Each container rolls for them once, for
everyone, and holds what it rolls beside its other things. Whoever opens it sees the same pile, and it counts once.
Today each commander rolls their own, so four who search one crate bring home four times its Alloy on average.

| Chance in 100 containers | Easy | Normal | Hard | Brutal | Grim |
| --- | --- | --- | --- | --- | --- |
| 2 Alloy | 0.4 | 0.7 | 1.2 | 1.8 | 2.8 |
| 5 Shards, and then no Alloy | 0.08 | 0.13 | 0.18 | 0.24 | 0.32 |

- This rarity says how often a thing is found. A gun's own grade is a roll of its own, at the odds of a weapon case on
  that difficulty (`weaponFind.ts`). In the Uncommon row an attachment is Common or Uncommon, as often each.
- A Medpatch or a throwing item is Common, Uncommon or Rare at 70/25/5 in 100 on Easy, 60/30/10 on Normal, 50/35/15 on
  Hard, 40/38/22 on Brutal and 30/40/30 on Grim. Half of what there is to throw is Frags, and a quarter each of the
  other two.
- A better Frag reaches farther, as a Vortex does: 4.8, 5.6 and 6.4 m. It hurts as much at the middle. The whole blast
  stretches, for enemies, for vehicles and for whoever threw it. It breaks no more wall and digs no bigger crater.
- All but the Alloy and the Shards is each commander's own roll, as now.
- A container holds one gun at most, and a commander sees four guns from containers on a mission at most, taken or not.
  Past that the row is rolled again without its gun.
- The rooms' own lists go: medical, engineering, survey, stores and watch. Their labels stay, as the desk's and the
  locker's are what open an Expedition's sealed safe.
- An Expedition's two finds that take work stay worth it, from the same list. The sealed safe holds three things, all
  Rare or better. The hidden crate holds two, the first Rare or better. "Rare or better" rolls among the last three rows
  alone, by their own chances: on Normal 78 Rare, 15 very rare and 7 rarest in 100.
- Weapon cases, Alloy deposits, the Shards' satchel, what enemies drop and the intro stay as they are.

## Things to sell

Pawn buys them. None can be dismantled. The eight that are there already keep their price. Ten are new.

| Row | Thing | Credits | Squares | Stack | Share of its kind in 100 |
| --- | --- | --- | --- | --- | --- |
| Common | Ration tin, new | 1 | 1 | 5 | 12.5 |
| Common | Enamel mug, new | 1 | 1 | 5 | 12.5 |
| Common | Playing cards, new | 1 | 1 | 5 | 12.5 |
| Common | Work lamp, new | 2 | 1 | 5 | 12.5 |
| Common | Harmonica, new | 2 | 1 | 5 | 12.5 |
| Common | Field compass, new | 2 | 1 | 5 | 12.5 |
| Common | Pocket radio, new | 3 | 2 × 1 | 5 | 12.5 |
| Common | Wristwatch, new | 3 | 1 | 5 | 12.5 |
| Uncommon | Wiring spool | 5 | 1 | 3 | 35 |
| Uncommon | Copper winding | 10 | 1 | 3 | 25 |
| Uncommon | Survey camera, new | 12 | 2 × 1 | 3 | 15 |
| Uncommon | Optical glass | 15 | 1 | 3 | 15 |
| Uncommon | Pump regulator | 20 | 1 | 3 | 10 |
| Rare | Survey archive | 30 | 1 | None | 45 |
| Rare | Brass telescope, new | 35 | 3 × 1 | None | 35 |
| Rare | Signal prism | 45 | 1 | None | 20 |
| Very rare | Sealed reliquary | 70 | 2 × 2 | None | |
| Rarest | Resonant core | 100 | 2 × 2 | None | |

## Scrap

All of it is new and common. It cannot be sold, only dismantled, in the field or aboard. In the field that also makes
room: five in one square become five Materials, which stack to ten.

| Scrap | Materials | Squares | Stack | Share in 100 |
| --- | --- | --- | --- | --- |
| Bent plate | 1 | 1 | 5 | 18 |
| Cable bundle | 1 | 1 | 5 | 18 |
| Cracked visor | 1 | 1 | 5 | 18 |
| Dead battery | 1 | 1 | 5 | 18 |
| Burnt circuit board | 1 | 1 | 5 | 18 |
| Seized motor | 2 | 2 × 1 | 3 | 7 |
| Broken pump | 3 | 2 × 2 | None | 3 |

## What dismantling gives

| Thing | Before | Now |
| --- | --- | --- |
| A gun, Common to Isotope | 2, 4, 6, 8 or 10 Materials | 1, 2, 3, 4 or 5 |
| High Grade Materials from a Rare, Legendary or Isotope gun | 1, 2 or 3 | 1, 1 or 2 |
| Anomalous Material from an Isotope gun | 1 | 1 |
| An attachment, Common to Isotope | It could not be dismantled or sold | 1, 1, 2, 2 or 3 Materials |
| A Medpatch, a throwing item or a Repair Tool | 1 Material | 1 |
| A pile of Credits, Alloy or Shards | 1 Material | 1 |

An attachment is dismantled one at a time, aboard too, so breaking a spare never takes the rest of its stack.

## What stacks in a pack

Storage aboard stacks as freely as before. Two grades never share a stack.

| Thing | Before | Now |
| --- | --- | --- |
| Credits, Alloy, Shards | No real limit | The same |
| Materials, High Grade, Anomalous | 10, 3, 2 | The same |
| Medpatches | 3, the owner's number ([[Utilities and Throwables Have Three Grades]]) | The same |
| Frags, Infernos, Vortexes | 65,535 | 3 |
| Things to sell, and scrap | 65,535 | 5, 3 or none, as their tables say |
| Guns | None | None |
| Repair Tools, attachments, skins | 65,535 | None |

## Why these numbers

Counted on 29 December 2026 with every place on the galaxy map, and some thousands of simulated missions for each
difficulty. An Operation has 17 to 1,020 containers, 70 in the middle, a Defense about 40 and an Expedition 8.

| Found by one commander in 20 containers | Before | Normal | Grim |
| --- | --- | --- | --- |
| Credits, once all is sold | 33 | 58 | 84 |
| Materials, dismantled scrap included | 24 | 24 | 24 |
| Medpatches | 12 | 1.2 | 2.5 |
| Things to throw | 9 | 1.2 | 2.5 |
| Repair Tools | 4 | 0.3 | 1.3 |
| Very rare and rarest finds together | | 1 | 3.6 |
| Guns | 0 | 1 in 6 missions | 2 in 5 missions |

| Call | Why |
| --- | --- |
| Common things sell for 1 to 3 Credits | At the 24 that salvage beside a deposit sells for, 20 containers would pay three times what a Normal win does. As it is, a Normal win with its finds goes from some 217 Credits to 242, and the long grind stays ([[Everything a Commander Earns Is a Long Grind]]) |
| No limit on what a big city pays | 90 containers, a whole mission's work, pay some 260 Credits on Normal. The odds hold it, so no rule is needed that a player cannot see |
| A Legendary or Isotope gun is in 1 of 1,400 containers on Normal and 1 of 110 on Grim | A weapon case has one 9 and 45 times in 100, so the guarded cases stay the place to go |
| Small stacks for what is sold, and none for the best | What 20 containers and 7 in 10 of the ground's finds hold takes 46 squares on Normal and 73 on Grim, and a pack has 20, 30 or 42. So a player chooses each time |
| Materials keep their stack of ten | A gun's level asks for them by the dozen, so they are nothing to choose between |
| Shards can be in a container, at 1 in 770 on Normal | "Anything", and still the "very rare finds" of [[Shards Are Very Rare Finds, and Will Be Sold]]: the ground gives 2.5 a mission, and 20 containers 0.1 |
| An attachment's grade is its row's | One that is very rare to find is never a Common one. Isotope ones stay likelier beside a weapon case |
| An attachment can be dismantled | A spare one had no use at all |
| A better Frag reaches farther | A Rare one did no more than a Common one, which spoils a rare find |

## What the build has to hold

- A test rolls the real list and holds the table above, as `economyPace.test.ts` holds the rest.
- Every crew saved before loads whole. A stack over its new limit moves aboard as an older Medpatch stack does. A
  reliquary or a core, which now takes four squares, finds another place in the same hold, or else goes aboard. Both
  happen before the save is checked, wherever it is (`decode` and `savedMarket`), as `storageOf` refuses two things in
  one square.
- Alloy deposits keep their own eight things to sell in their order. They pick by position in `salvage`, so the new
  things and the scrap are lists of their own.
- Scrap that was carried down, added to in the field and then dismantled brings home the Materials of all of it. Only
  supplies do so today (`spoils/cargo.rs`, `recovery.ts`).
- Every new thing has its picture drawn in code
  ([[Every Inventory Item Is Drawn in Code, and the Team Tags Are Gone]]) and a short line that keeps [[Plain Text]].
- Medpatches grow scarce as Normal grows harder, so the two are played together before either is called done.

## Not settled here

A weapon case for a chosen family of gun, a lost gun that can be won back and the odds of a better case after bad luck
are ideas in ChatGPT's review of 29 December 2026. The owner has not decided on them.

## Read for it

- [ARC Raiders' trinkets](https://arcraiders.wiki/wiki/Trinkets): they are for selling alone, and each has its own
  stack, from 1 to 25.
- [Loot tables in action RPGs](https://www.gamedeveloper.com/design/defining-loot-tables-in-arpg-game-design): the
  rarity is rolled first, and then a thing of that rarity.

Links: [[The Economy]], [[Operations]], [[Everything Found on a Mission Goes Into One Store]],
[[The Economy Is a Grind, but Still Manageable]], [[Alloy Is Found Only on Missions, by Hand]],
[[Inferno and Vortex Are Bought or Found, and Recruits Roll Their Kit]]
