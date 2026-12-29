---
type: system
status: live
code:
  - crates/mission/src/loot/roll.rs
  - crates/mission/src/refit.rs
  - crates/mission/src/spoils.rs
  - crates/mission/src/spoils/containers.rs
  - crates/mission/src/spoils/search.rs
  - shared/cargo.ts
  - shared/crew/cargo.ts
  - shared/crew/storage.ts
  - shared/crew/flightCargo.ts
  - shared/crew/recovery.ts
  - shared/crew/commanderCrew.ts
  - shared/crew/economyPace.test.ts
  - shared/crew/fieldCargo.ts
  - shared/crew/market.ts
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
  - shared/fieldCargo.ts
---
# The Economy

What a commander earns and what they spend it on. Why each costs and pays what it does is in
[[Missions Pay as Helldivers 2's Do]] and [[The Economy Is a Grind, but Still Manageable]].

## How it works

| What | Where it comes from | What takes it |
|---|---|---|
| Credits | Intro kills, mission wins, searched containers, occasional enemy drops and salvage sold at Pawn | Recruits, weapons, attachments, materials, permanent supplies and weapon mastery |
| Alloy | Found on missions, by hand ([[Alloy Is Found Only on Missions, by Hand]]) | The vessel's modules, and unlocking and ranking up ordnance |
| Shards | Hidden on missions, and nowhere else | Market outfits and banner glyphs, Black Market weapon skins |
| Materials, three grades | Found on missions, dismantled guns and supplies, and Pawn | Upgrading one weapon aboard |

- **A commander starts with nothing**: 0 Credits, no free recruit and no free replacement.
- **Mission Credits are paid into the crew once** by `syncCrew`. The file's bank keeps lifetime earnings.
  Screens use `commandFunds` for the spendable balance and show a dash until the crew record arrives.
- **Every Shard comes through the accounts' ledger** (`earnings.ts`), as they are to be sold. No shop, trade or kill
  gives any.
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
- **How far a commander's titles are** is kept in the same row, and counted in the same write ([[Titles]]).
- **A deleted commander's pay is nobody's.** The room says the callsign and the intro's seed of who went, and pay for
  another than the commander in that slot now is refused.

### Supplies

Each soldier gets two Frags and three Common Medpatches on every mission, free,
and a supply crate fills them again. A Starfarer equipped with the Repair Tool has it in place of the Medpatches, free
and never used up ([[The Repair Tool Is a Utility a Starfarer Equips]]). One who is given Infernos or Vortexes has as
many of those in place of the Frags
([[Inferno and Vortex Are Bought or Found, and Recruits Roll Their Kit]]).

- **The Market** sells permanent upgrades. The Frag pouch raises the base issue to four. The Frag sling adds
  one more with or without the pouch. The Medpatch case adds one patch at the best grade the crew owns.
  Uncommon Medpatches heal 50 percent and Rare heal 75 percent. A crew can buy Rare directly.
- **Inferno and Vortex** are bought there by grade, once for the crew. The crew console says who throws which, and gives
  one to whoever's crew bought it or who came with it (`throwable` and `brought` of their file). The pouch and the sling
  count for them as for Frags.
- The upgrades are the crew's (`supplies.ts`), so all of a commander's Starfarers have them, and in a Company each has
  what their own commander bought. A squadmate nobody plays heals others by it too.
- The page and the room both take them from the crew's record as the mission begins, into the file it is made from
  (`haul.rs`). The planning screen's first pad and the crew console show them.
- **Pack supplies** are separate. After the issued supply runs out, a player can spend an unlocked grenade or Medpatch
  from the Starfarer's pack. A locked spare stays put, and neither the HUD nor the pause menu counts it. The utility
  slot still determines whether a Medpatch can be used. If the selected grade disappears from the pack while the
  soldier is applying it, the action cancels. A spare Repair Tool can be brought home or dismantled. Carrying one
  does not change the equipped utility.
- **What was bought by the piece before is paid back once**, 15 Credits each, as the crew is next read
  (`commanderCrew.ts`), and so is each Medpatch brought home from the intro.

### Prices

| Bought | Costs | On sale in all |
|---|---|---|
| A recruit, with their weapon and gear | 100 Credits | 7 berths beside the survivor's |
| A Black Market weapon | 450–2,000 Credits by grade | Two offers a day, one copy of each per crew |
| The Frag pouch | 300 Credits | 1 |
| The Frag sling, the Medpatch case | 180 and 250 Credits | 1 of each |
| The Uncommon Medpatch, the Rare | 300 and 600 Credits | 1 of each |
| An Inferno, a Vortex: Common, Uncommon, Rare | 300, 600 and 900 Credits | 1 of each |
| An outfit | 75 Shards | 2 |
| A banner glyph | 50 Shards | 15 |

Seven berths and every supply upgrade including both Medpatch grades cost 2,330 Credits. A Rare Inferno and a Rare
Vortex, which stand for the grades below them, cost 1,800 more.
Weapons are separate purchases with rotating rolls. The outfits and banner glyphs cost 900 Shards.
Mastering a weapon model costs 5,500 more over
its ten levels, or 55,000 for all ten models
([[Commander Mastery and Levels Grow With Each Mission]]). A full refit costs 4,440 Alloy.
All nine module levels cost 690,
the 17 unlocks cost 390 and the 63 upgrades cost 3,360 ([[The Vessel's Stations]], [[Ordnance]]).

### Rotating stock and salvage

The [[Sol Court Market Walk]] counters restock at midnight UTC. Black Market weapons cost 450, 750, 1,200
or 2,000 Credits from Uncommon through Isotope. Each crew can buy each of the two daily weapons once. Four
attachments rotate daily at 60, 100, 170, 270 or 420 Credits from Common through Isotope. A single-use weapon
skin costs 40 Shards when stocked, every third day.

Pawn sells upgrade materials and accepts separate trades from vessel storage. Each limit is per crew per day.

| Received | Price per unit | Units for sale | Trade per unit | Trades |
|---|---|---|---|---|
| Materials | 10 Credits | 10 | — | — |
| High Grade Materials | 60 Credits | 3 | 5 Materials | 4 |
| Anomalous Material | 400 Credits | 1 | 4 High Grade Materials | 1 |

Pawn buys the selected salvage stack in full, for Credits alone. The confirmation shows the total before the sale.
Each item pays its own rate in `shared/crew/cargo.ts`, from 1 Credit for a Ration tin to 100 for a Resonant core. All 18
are in [[Any Container Can Hold Anything, and Difficulty Makes It Better]]. An Alloy deposit draws from eight of them, a
Wiring spool to a Resonant core, and what lies with it sells for 24 on average.

### Field recovery and storage

Hold E to mine an Alloy deposit or open a weapon case or satchel. The first completed hold fractures the
deposit for that commander and opens the field grid. Transfer the contents into the pack to take them. The
broken rock stays in place and a bag marks any remaining cargo. Each commander searches independently.
The squad counts the same Alloy units once. Shards appear in a satchel on one mission in four. Extra items
are rolled as the mission begins.

A kill that leaves Credits drops a small satchel. Rounds fall in an ammunition can and the opening can also
leave a sealed Medpatch. These use the existing automatic collection after landing. The package holds the
original drop and has no extra search roll.

| Found | What always lies with it | Extra chance |
|---|---|---|
| A cased gun | One graded attachment | — |
| Alloy | 2–5 Materials and one of eight trade goods | 26% for one High Grade Material |
| Shards | Two High Grade Materials | 30% for one Anomalous Material |

Alloy and Shards also have a 24% chance of an attachment beside them. Each find has a 1.2% chance of a Dusk, Glacier
or Solar skin. Applying a skin consumes it. Replacing a finish discards the previous one.

The field pack and vessel storage use the same matching rules. A stack has one item, one grade and one lock
state. Guns keep their own serial, perks and XP. A transfer fills the selected stack first, then other matching
stacks. Excess goes into a free space or stays at the source. A full pack can still accept a top-up. Players can
also select two matching stacks or drag one onto another. Deployed serials stay distinct during a mission so
that a loss or a return can be settled against what went down.

| Cargo | Field stack | On return |
| --- | --- | --- |
| Credits | 4,294,967,295 in one cell, including drops from enemies | The carrier must extract. Credits go to that commander's wallet. |
| Alloy and Shards | 4,294,967,295 each. Alloy uses two cells and Shards one. | When anyone extracts, each commander gets the full shared haul. The same loose units count once. |
| Medpatches, Frags, Infernos and Vortexes | Three per grade | Stay in the returning soldier's pack. |
| Repair Tools | None: each takes 2 × 2 cells | Stay in the returning soldier's pack. |
| Materials | 10 Common, 8 Uncommon, 5 Rare, 3 Legendary or 2 Isotope | Newly found units go straight to vessel storage. High Grade Materials are Legendary and Anomalous Material is Isotope. |
| Trade goods | Five of the common ones, three of the uncommon, none of the better | Newly found units go straight to vessel storage. |
| Scrap | Five, three Seized motors, or one Broken pump | Newly found units go straight to vessel storage. |
| Attachments and skins | None | Newly found units go straight to vessel storage. |

A crew from before loads whole (`migrateCargo` in `storage.ts`): a stack over its new limit moves aboard, and a Sealed
reliquary or a Resonant core, which now takes 2 × 2 cells, finds another place in the same hold or goes aboard too.

Vessel storage holds 65,535 per stack and opens another stack for excess recovered goods. A supply that yields
more than one field stack of the same material can only be dismantled aboard. Locking a stack protects it from
use and dismantling. A lock does not protect a lost pack.

The room records quantities at departure. It tracks new units on a deployed serial separately and spends new
supplies first. Goods added aboard after launch are outside that mission's haul and losses. Currency is settled
by the accounts alone. The save, ledger and wallet use exact whole units through 9,007,199,254,740,991.
The slot badge abbreviates long counts. Inspection and the wallet give exact quantities.

Open Weapon Workshop from the crew console. It shows the vessel's stacks and each Starfarer's pack, with the cells
each has filled. Drag a stack to another hold, or select it and its destination. Equal items of the same grade merge.
A pack without room for a stack does not take it, and the workshop says so. Choose one, half (rounded down) or all.
Select a mount to see compatible parts and compare their stat changes before swapping. The armory can show equipped
guns, spares or one family at a time. Return gear to the vessel to trade it, fit it or spend it. A locked stack wears
a lock and counts for none of the three until it is unlocked. A departing Starfarer's pack returns to storage.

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

The rack, briefing, vessel storage and field inventory draw the same fitted sight, underbarrel, feed and finish from
the issued serial. A bonus to capacity alone does not add a magazine to the picture. The optional model
catalog uses the flat side view with all fitted hardware where available. Missing hardware is drawn
separately at the model's sockets. On Crimson, the feed changes the cooling bank. On Longwatch, the
stock scope belongs to Long Range, and the empty slot shows the bare rail.

A recruit's card shows the kit that comes with the hire, with a utility and a throwable rolled
for them. Their weapon and each of zero to three parts
roll grades independently. Pins survive the one free manual refresh per UTC day. The 24 recruit traits
are grouped by handling, skill, habit and conditioning. Each recruit rolls at most one from each group.
A weapon gets one distinct trait per rarity above Common. They activate at levels 5, 10, 15 and 20.
All weapons draw from eight common traits. Rare and better Crimson weapons can roll one of three
heat traits in place of a common trait.

### Weapon upgrades

Each serial fired earns mission Credits as XP, plus 10% of that pay per mastery level, plus one XP
per round up to 100 rounds per mission. Each full 1,000 XP bar waits for the player to upgrade the gun.
XP past a full bar is kept for the levels after it. The mastery track remains separate.

| Target | What each step costs | Damage increase per step |
|---|---|---|
| Levels 2–10 | 8–20 Materials, 120 in total | 1% of base |
| Levels 11–20 | 1–4 High Grade Materials, 22 in total | 1% of base |
| +1 to +4 | 1 Anomalous Material per attempt | 3% of base |
| +5 to +8 | 2 Anomalous Materials per attempt | 3% of base |
| +9 to +10 | 3 Anomalous Materials per attempt | 3% of base |

The first attempt at +1 has a 90% chance. Subtract seven percentage points for each rank already gained.
Failure spends the listed cost and keeps the rank. Add ten percentage points per miss at that rank.
The fifth attempt always succeeds. Success clears the miss count. The ten ranks take 33 Anomalous Materials on
average. Level 20 at +10 adds 49% of base damage.

Dismantling an unassigned, unlocked weapon returns its mounted parts and 1 to 5 Materials by rarity. Rare, Legendary
and Isotope also return 1, 1 or 2 High Grade Materials, and Isotope one Anomalous Material. An attachment gives 1, 1,
2, 2 or 3 Materials, one attachment at a time, aboard too. Scrap gives 1 Material, a Seized motor 2 and a Broken pump
3. Each supply returns one Material, and so does a pile of Credits, Alloy or Shards. Trade goods, skins and the
upgrade materials themselves cannot be dismantled. Broken down in the field, a thing leaves its materials in its
place, to be carried out like anything else. Upgrades are done aboard alone.
Weapon purchases and hires that issue a new gun require space within the 300-gun limit, including
unclaimed paid weapons. An emergency loan can still keep the crew available. When a field find exceeds
300 guns, the least valuable unused spare becomes materials. Purchased, assigned,
loaned, fitted, trained or skinned guns stay safe. If the incoming find is the spare, the report shows its
material return.

### How long it takes

Set to Helldivers 2's pace ([[Everything a Commander Earns Is a Long Grind]]), in missions won, at about four an hour.
They count a commander who brings home seven in ten of the finds on the ground and sells the salvage: 184 Credits a win
on Normal and 521 on Grim. Searched containers, enemy drops and mastery's bonus shorten them.
`economyPace.test.ts` holds the pace, so that a changed price or find cannot move it unseen.

| To have | Asks | On Normal | On Grim |
|---|---|---|---|
| First level of any module | 20 Alloy | 3 | 2 |
| All nine module levels | 690 Alloy | 99 | 42 |
| The whole vessel | 4,440 Alloy | 635 | 265 |
| Every berth and supply upgrade | 2,330 Credits, including about 435 from the intro | 11 | 4 |
| A Rare Inferno and a Rare Vortex | 1,800 Credits | 10 | 4 |
| One weapon at level 20, before mastery | 19,000 experience, firing 1–100 rounds per win, 120 Materials and 22 High Grade | 95–189 | 46–60 |
| One weapon model mastered | 55,000 experience and 5,500 Credits | 550 | 172 |
| A Veteran | 100 service points, 2 to 4 a mission: ranks come at 10, 30, 60 and 100 | 50 | 25 |
| A Black Market Isotope | 2,000 Credits | 11 | 4 |
| Commander level 100 | 451,440 experience: 150 for level 2, then 90 more each | 4,511 | 1,410 |
| All Market outfits and banner glyphs | 900 Shards | 514 | 514 |

A crew from before is counted up once as it is read (`crewPace.ts`), so its ranks, weapon levels and mastery stay as far
along as they were.

### What a mission pays

| Won on | Easy | Normal | Hard | Brutal | Grim |
|---|---|---|---|---|---|
| Credits, to each player | 80 | 100 | 140 | 200 | 320 |
| Alloy in deposits of 2 | 8 | 10 | 16 | 22 | 24 |
| Shards on the ground of one mission in four, in one find | 10 | 10 | 10 | 10 | 10 |
| Weapon cases per commander | 2 | 2 | 3 | 3 | 4 |

- The primary objective pays the full stipend on a win and a quarter when nobody gets out. An unfinished objective
  pays nothing. Leaving before the end forfeits the pay.
- **Everything found takes space in the field.** The Alloy and Shards in the squad's packs are everyone's once anyone
  gets out, whoever carried them and whoever was left behind. What two commanders both took from one deposit or satchel
  counts once. If nobody gets out, they are lost.
- **Credits, guns, supplies and goods are each commander's own.** They come home only in that commander's own
  extracted packs, on a win, with the commander still there ([[The Crew Between Missions]]).
- The ground has two possible sites for Shards. The mission places one satchel at one of them one time in four.
  One kill in 100 leaves 5 Credits, or 10 from a Major or stronger. These also need room in a pack.
- **Every container draws from one list** (`spoils/containers.rs`), whatever it looks like, in a grid of 5 × 4 with one
  to three things. Each thing rolls how rare it is by the mission's difficulty, and then which of that row it is. The
  rows and all they hold are in [[Any Container Can Hold Anything, and Difficulty Makes It Better]].
- Each commander has their own roll at every container, and the commander's soldiers share what it holds. Leaving and
  coming back preserves what was left. A commander sees four guns from containers on a mission at most.
- Alloy or Shards in a container are one roll for the whole squad. Whoever opens it sees the same pile, counted once.
- An Expedition's sealed safe holds three things, all Rare or better. Its hidden crate holds two, the first Rare or
  better.

### What twenty containers give

One commander's share, all of it carried home and sold, by simulation.

| Found | Normal | Grim |
|---|---|---|
| Credits, once all is sold | 58 | 84 |
| Materials, scrap's included | 24 | 24 |
| Medpatches, and as many to throw | 1.2 | 2.5 |
| Repair Tools | 0.3 | 1.3 |
| Guns | 0.16 | 0.4 |

### What the intro pays

Measured on 24 December 2026: every kill the intro pays for, 73 of them, rolled for 1,000 different commanders.

| Found by a commander who picks up everything | Least | One in ten has less | Middle | One in ten has more | Most |
|---|---|---|---|---|---|
| Credits | 249 | 363 | 435 | 508 | 612 |

- 90 to 120 of the Credits are the Bulwark's. The middle commander finds 3 Medpatches, and nobody more than 9.
- The scripted player, who fights through without searching, left with 273.
- So the intro buys three or four recruits. About four in ten leave it with the 450 Credits a Black Market weapon
  starts at: missions pay for the rest.

## Limits

- **Medpatches are some ten times rarer in containers than before, and Normal has more guards.** Nobody has played the
  two together yet.
- **What a kill pays on a mission has to stay small**: at the intro's rates a hundred Husks would leave about 700
  Credits, seven times what a Normal mission pays. At a mission's they leave 5.
- **An outfit bought while playing alone cannot be worn yet**: the accounts add it to a commander's wardrobe online only
  ([[Sol Court Market Walk]]).
- **Playing alone with no account pays no mission rewards.** A commander without Shards cannot buy cosmetics.
- **A room that stops for good before it has told the accounts** pays nothing for its mission, and nobody in the crew is
  hurt on it.
- **Pay that takes the accounts more than 6 s to keep** shows aboard only when the campaign is next joined.
- **Thorn's Needle Field has some 850 containers**, where other places have 20 to 110. A pack's room bounds what they
  give.
- No person has won a mission for its pay yet. A mission left early was played through local rooms and accounts, and a
  won one was written into them as the room would, and read right in the game.
