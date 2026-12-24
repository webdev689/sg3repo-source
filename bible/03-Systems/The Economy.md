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
---
# The Economy

What a commander earns today, what they can spend it on, and what has no use yet. What changes once missions are in the
game, and every number for it, is in [[Missions Pay as Helldivers 2's Do]].

## How it works

| What | Where it comes from | What takes it |
|---|---|---|
| Credits | Enemies in the intro, and nothing else | Recruits, weapons, outfits, banner glyphs, Frags and Medpatches in Sol Court, and weapon mastery aboard |
| Alloy | Nothing until missions are in ([[Alloy Is Found Only on Missions, by Hand]]) | The vessel's modules, and unlocking and ranking up ordnance |
| Shards | Nothing | Nothing |
| Medpatches | Enemies in the intro, and the Convenience counter | Those found in the intro heal there. Nothing takes the rest |
| Frags | The Black Market | Nothing: a mission lends its own two |

- **A commander starts with nothing**: 0 Credits, no free recruit and no free replacement.
- **Credits are paid into the crew once**, by `syncCrew`, and spent from there. The file's bank keeps all that was ever
  earned, so no screen shows it as what is left: `commandFunds` does, and shows a dash until the accounts have said the
  crew.
- **Alloy is spent in the rules** (`refit.rs`), from the bank itself.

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

- **Credits can run out for good**: the intro pays once, so a commander who has spent it all has no way to earn more
  until missions pay.
- **No kill may pay on a mission**: at the intro's rates a hundred Husks would leave about 700 Credits, seven times what
  a Normal mission pays.
- **Bought Frags and Medpatches do nothing yet**, nor do the Medpatches brought home. The counter says so before the
  player pays, and the crew console counts them. Each is paid back once supplies are bought for good.
- **An outfit bought while playing alone cannot be worn yet**: the accounts add it to a commander's wardrobe online only
  ([[Sol Court Market Walk]]).
- **Shards have no source or use** until missions hide them.
