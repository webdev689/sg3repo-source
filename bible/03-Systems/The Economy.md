---
type: system
status: live
code:
  - crates/mission/src/loot/roll.rs
  - crates/mission/src/refit.rs
  - shared/crew/cargo.ts
  - shared/crew/commanderCrew.ts
  - shared/crew/fieldCargo.ts
  - shared/crew/weaponKit.ts
  - shared/crew/workshop.ts
  - shared/crew/marketDesk.ts
  - shared/crew/marketLimits.ts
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
| Credits | Intro kills, mission wins, occasional enemy drops and salvage sold at Pawn | Recruits, weapons, attachments, materials, permanent supplies and weapon mastery |
| Alloy | Found on missions, by hand ([[Alloy Is Found Only on Missions, by Hand]]) | The vessel's modules, and unlocking and ranking up ordnance |
| Shards | Hidden on missions and paid for certain salvage at Pawn | Market outfits and banner glyphs, Black Market weapon skins |

- **A commander starts with nothing**: 0 Credits, no free recruit and no free replacement.
- **Mission Credits are paid into the crew once** by `syncCrew`. The file's bank keeps lifetime earnings.
  Screens use `commandFunds` for the spendable balance and show a dash until the crew record arrives.
- **Alloy is spent in the rules** (`refit.rs`), from the bank itself.
- **What a mission pays is kept by the accounts alone** (`earnings.ts`): all it ever paid each commander, added to by
  the room that ran it, once for each mission. The commander's file and their crew each remember how much of it they
  have had, and take the rest as they are next read. So neither can lose any, or have any twice, whichever is written
  last. The file takes the Credits and the Alloy, and the crew the Credits and the Shards.
- **The last 12 reports are for display.** The crew records its latest settled mission with the inventory
  change. Accounts keep up to 64 mission manifests pending, in payment order. If the queue fills, a crew
  sync frees room for the next retry. The newest 128 receipts and a time cutoff guard against double pay.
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

- **The Market** sells permanent upgrades. The Frag pouch raises the base issue to four. The Frag sling adds
  one more with or without the pouch. The Medpatch case adds one patch at the best grade the crew owns.
  Uncommon Medpatches heal 50 percent and Rare heal 75 percent. A crew can buy Rare directly.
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
| A Black Market weapon | 450–900 Credits by grade | Two offers a day, one copy of each per crew |
| The Frag pouch | 300 Credits | 1 |
| The Frag sling, the Medpatch case | 180 and 250 Credits | 1 of each |
| The Uncommon Medpatch, the Rare | 300 and 600 Credits | 1 of each |
| An outfit | 75 Shards | 2 |
| A banner glyph | 50 Shards | 15 |

Seven berths and every supply upgrade including both Medpatch grades cost 2,330 Credits.
Weapons are separate purchases with rotating rolls. The outfits and banner glyphs cost 900 Shards.
Mastering a weapon model costs 5,500 more over
its ten levels, or 55,000 for all ten models
([[Commander Mastery and Levels Grow With Each Mission]]). Every module, piece of ordnance and rank costs 4,970 Alloy
([[The Vessel's Stations]]).

### Rotating stock and salvage

The [[Sol Court Market Walk]] counters restock at midnight UTC. Black Market weapons cost 450, 600, 750 or
900 Credits from Uncommon through Isotope. Each crew can buy each of the two daily weapons once. Four
attachments rotate daily at 60, 100, 170, 270 or 420 Credits from Common through Isotope. A single-use weapon
skin costs 40 Shards when stocked, every third day.

Pawn sells upgrade materials and accepts separate trades from vessel storage. Each limit is per crew per day.

| Received | Price per unit | Units for sale | Trade per unit | Trades |
|---|---|---|---|---|
| Materials | 35 Credits | 10 | — | — |
| High Grade Materials | 180 Credits | 3 | 5 Materials | 4 |
| Anomalous Material | 850 Credits | 1 | 4 High Grade Materials | 1 |

Pawn buys the selected salvage stack in full. The confirmation shows the total Credits and any Shards
before the sale. Each item pays its own rate in `shared/crew/cargo.ts`, from 24 Credits for a Wiring spool
to 500 Credits and 5 Shards for a Resonant core.

### Field recovery and storage

Hold E at a marked cache. The crew gets the listed contents on extraction. The mission records each cache
for its collector. The after-action report and the vessel inventory read the same roll, even after reconnecting.

| Cache | Guaranteed cargo | Extra chance |
|---|---|---|
| Weapon case | One graded attachment | A weapon roll follows the existing mission rules |
| Alloy | 2–5 Materials and one of eight trade goods | 26% for one High Grade Material |
| Shards | Two High Grade Materials | 30% for one Anomalous Material |

Alloy and Shard caches also roll a 24% chance of a part. Every cache independently rolls a 1.2% chance of
a Dusk, Glacier or Solar skin. Applying a skin consumes it. Replacing a finish discards the previous one.

Open Weapon Workshop from the crew console. The vessel holds 64 stacks. Each active Starfarer has 12 pack
slots. Drag between grids, or select a stack and its destination. Equal items of the same grade merge.
Choose one, half (rounded down) or all when transferring between a pack and the vessel. A partial
transfer needs an empty cell or a matching stack. Select a mount to see compatible parts and compare
their stat changes before swapping. The armory can show equipped guns, spares or one family at a time.
Return gear to the vessel to trade it, fit it or spend it. A departing Starfarer's pack returns to storage.

### Serial numbers and fittings

Each foundry has five families with three firing profiles each. The serial keeps its profile. Changing a
part keeps all weapon progress. An installed part swaps back into vessel storage at its original grade.
The seven part types scale linearly from Common to Isotope.

| Mount | Part | Common | Isotope |
|---|---|---|---|
| Underbarrel | Grip | 10% less recoil | 30% less recoil |
| Underbarrel | Laser Sight | 9% less spread | 25% less spread |
| Sight | Red Dot | 4% less spread | 12% less spread |
| Sight | Optic | 6% more range | 18% more range |
| Sight | Long Range, snipers only | 14% more range | 30% more range |
| Magazine | Extended Mag | 20% more loaded, 10% more total | 52% more loaded, 30% more total |
| Magazine | Light Mag | 10% faster reload | 30% faster reload |

The rack, briefing and mission inventory read the same fitted sight, underbarrel and feed from the
issued serial. A bonus to capacity alone does not add a magazine to the picture. The optional model
catalog uses the flat side view with all fitted hardware where available. Missing hardware is drawn
separately at the model's sockets. On Crimson, the feed changes the cooling bank. On Longwatch, the
stock scope belongs to Long Range, and the empty slot shows the bare rail.

A recruit's card shows the kit that comes with the hire. Their weapon and each of zero to three parts
roll grades independently. Pins survive the one free manual refresh per UTC day. The 24 recruit traits
are grouped by handling, skill, habit and conditioning. Each recruit rolls at most one from each group.
A weapon gets one distinct trait per rarity above Common. They activate at levels 5, 10, 15 and 20.
All weapons draw from eight common traits. Rare and better Crimson weapons can roll one of three
heat traits in place of a common trait.

### Weapon upgrades

Each serial fired earns mission Credits as XP, plus 10% of that pay per mastery level, plus one XP
per round up to 100 rounds per mission. Each full 1,000 XP bar waits for the player to upgrade the gun.
Extra XP beyond the current bar does not carry over. The mastery track remains separate.

| Target | What each step costs | Damage increase per step |
|---|---|---|
| Levels 2–10 | 2–5 Materials, 30 in total | 1% of base |
| Levels 11–20 | 1–4 High Grade Materials, 22 in total | 1% of base |
| +1 to +4 | 1 Anomalous Material per attempt | 3% of base |
| +5 to +8 | 2 Anomalous Materials per attempt | 3% of base |
| +9 to +10 | 3 Anomalous Materials per attempt | 3% of base |

The first attempt at +1 has a 90% chance. Subtract seven percentage points for each rank already gained.
Failure spends the listed cost and keeps the rank. Add ten percentage points per miss at that rank.
The fifth attempt always succeeds. Success clears the miss count. Level 20 at +10 adds 49% of base damage.

Dismantling an unassigned weapon returns its mounted parts and 2, 4, 6, 8 or 10 Materials by rarity.
Rare, Legendary and Isotope also return 1, 2 or 3 High Grade Materials. Isotope adds one Anomalous Material.
Weapon purchases and hires that issue a new gun require space within the 300-gun limit, including
unclaimed paid weapons. An emergency loan can still keep the crew available. When a field find exceeds
300 guns, the least valuable unused spare becomes materials. Purchased, assigned,
loaned, fitted, trained or skinned guns stay safe. If the incoming find is the spare, the report shows its
material return.

### How long it takes

Set to Helldivers 2's pace ([[Everything a Commander Earns Is a Long Grind]]). These estimates exclude salvage sales.

| To have | Asks | On Normal | On Grim |
|---|---|---|---|
| The whole vessel | 4,970 Alloy | 497 | 208 |
| Every berth and supply upgrade | 2,330 Credits, including about 435 from the intro | 19 | 6 |
| One weapon at level 20, before mastery | 19 full bars, firing 1–100 rounds per win and upgrading immediately | 95–190 | 57–76 |
| One weapon model mastered | 55,000 experience and 5,500 Credits | 550 | 172 |
| A Veteran | 100 service points, 2 a mission: ranks come at 10, 30, 60 and 100 | 50 | 50 |
| Commander level 100 | 451,440 experience: 150 for level 2, then 90 more each | 4,511 | 1,410 |
| All Market outfits and banner glyphs | 900 Shards | 360 | 360 |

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
- **Playing alone with no account pays no mission rewards.** A commander without Shards cannot buy cosmetics.
- **A room that stops for good before it has told the accounts** pays nothing for its mission, and nobody in the crew is
  hurt on it.
- **Pay that takes the accounts more than 6 s to keep** shows aboard only when the campaign is next joined.
- No person has won a mission for its pay yet. A mission left early was played through local rooms and accounts, and a
  won one was written into them as the room would, and read right in the game.
