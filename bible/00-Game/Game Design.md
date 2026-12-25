---
type: game
---
# Stargrim | Game design

**Revision 0.75 · December 25, 2026 · Internal design and story reference**

Humanity continued to advance after the loss of Sol. In Andromeda, you command a vessel, pledge to one of four factions
and choose where to send your soldiers. On the ground you play one of them. A single survivor can finish the mission.
How you bring your soldiers home shapes their chances of returning to duty.

## How to use this document

Sections 1–5 record the owner’s stated design and approved decisions. Section 6 contains proposals. Section 7 tracks
open questions. When using this file with Claude, preserve those distinctions. Flag any assumption that would change a
confirmed rule. Treat the creative references as context for tone and gameplay.

**Story access.** The author appendix at the end contains spoilers. Keep it out of player-facing material, including
introductions, briefings, dialogue, codex entries and previews. Section 1 separates events from faction beliefs. It
provides context for the design team without prescribing what the opening mission reveals.

## 1. Setting and creative direction

| Reference | What it contributes |
| --- | --- |
| *Hamburger Hill* | The visual feel of an exhausting ground campaign. Mud, smoke, worn equipment and the human cost of holding ground. |
| *Helldivers* | Deployments for one to four players, support call-ins during missions and a shared war effort. |
| *XCOM* | A roster of individual soldiers whose promotions, injuries and deaths carry across missions. |

The war persists across play sessions. Players decide which conflict deserves their attention. A faction can gain
territory over time while individual commanders lose soldiers they have trained for dozens of missions.

### From Earth to Andromeda

**The collapse of Earth.** In the far future, technological advances brought humanity a period of prosperity. When
Earth’s magnetic field was disrupted, corporations hoarded their wealth and fled. Most of humanity died. The Terra
Foundry took charge of what remained on Earth.

**The foundries of Sol.** Corporations established foundries across the Solar System. Mars grew into its most powerful
colony. As conditions on Earth deteriorated, Terra finally sought refuge on Mars. Francis Hill, Terra’s original leader,
was assassinated as the foundry sought refuge.

**The loss of Sol.** A black hole formed deep inside Mars and consumed the Solar System. The surviving foundries fled
into deep space. In Andromeda they found a habitable planet where humanity could begin again. They named it **Raum** in
honor of Mateo Raum, the former leader of the Crimson Foundry.

### The Deep Reach vessels

Long after humanity settled on Raum, Deep Reach vessels tore out of hyperspace. They collided with ships in orbit and
crashed into the planet. Every vessel was empty. None of the Deep Reach people were aboard.

A deep, resonant hum filled the wrecks. Contact brought corruption and eventually death. The wrecks were declared off
limits. As crystal and flesh spread across Raum, the surviving population gathered in one central location.

### The Axis and the Lattice

The **Axis** is an otherworldly entity that appeared long after settlement. When it manifests, a wave of energy spreads
outward. Within its radius, the Axis consumes and remakes the surrounding environment. Alien plants, other species and
humans caught in the wave become its creations, collectively called the **Lattice**.

Deep Reach interprets the Axis as divine judgment. The fate of the missing crews and the relationship between the hum,
the wrecks and the Axis remain unresolved. Keep the order of events distinct from any explanation of their cause.

### Foundries of Sol

Six foundries shaped the history of Sol. On Raum, commanders can pledge to **four factions**.

| Available for pledging | Origin |
| --- | --- |
| Crimson Foundry | Mars |
| Jovian Syndicate | Jupiter |
| Saturnian Collective | Saturn |
| Dorset Consortium | Mercury and Venus |

Terra Foundry and Deep Reach remain part of the story. Neither accepts player pledges.

#### Terra Foundry · Earth

Francis Hill led the foundry that governed the remains of Earth. He was assassinated when Terra sought refuge on Mars.
The earlier identity and philosophy entries are deprecated. Terra’s present status is unresolved.

#### Crimson Foundry · Mars

Mateo Raum led a disciplined, authoritarian military-industrial power. Its emphasis on resources and industry made Mars
the strongest colony in Sol. Raum disappeared in the destruction of Mars.

> Strength through unity. Survival through control.

#### Jovian Syndicate · Jupiter

A decentralized corporate council governs the Syndicate. Ambassador Yuki Tanaka’s descendants retain influence. The
Syndicate built its wealth on fuel refineries, deep-space mining and trade. Its leaders approach survival as a
negotiation.

> Everything has a price. Even survival.

#### Saturnian Collective · Saturn

Agricultural councils govern the Collective. Its vast orbital farms once fed the colonies of Sol. Its members practice
agrarian socialism, organize around their communities and value cooperation and equality.

> We grow together, or we starve alone.

#### Dorset Consortium · Mercury and Venus

Commander Elise Voss’s descendants retain control through a military chain of command. Dorset’s elite forces provided
security and enforcement across the colonies. The Consortium guards its independence and distrusts outsiders.

> Trust no one. Defend everything.

#### Deep Reach · Uranus

A theocratic council leads Deep Reach. Its followers saw the destruction of Earth as cosmic punishment and isolated
themselves during the Sol era. They later interpreted the Axis as divine judgment.

> We are the forsaken. Redemption lies in suffering.

### Technology in the setting

Humanity continued developing new technology through the exodus and settlement of Andromeda. The grounded visual style
describes the experience of soldiers in the field. It places no historical limit on their technology.

| Scale | Established capabilities | Still to define |
| --- | --- | --- |
| Civilization | Humanity built orbital farms, fuel refineries, deep-space mining operations and fleets capable of hyperspace travel. Development continued after Sol. | Which technologies outside the equipment roster are standard across the foundries. |
| Vessel | A commander can explore the vessel, view the galaxy grid at its command panel and upgrade the vessel to unlock orbital support. | Which upgrades unlock each option, the maximum slot count and the exact cooldowns and charge counts. |
| Soldier | Injured veterans can return to duty with bionic arms or legs. Squadmates can revive or carry them in the field. | What a recruit receives as standard equipment, and what requires specialist facilities, training or progression. |

### Shared designs and faction technology

The four playable factions adapt common equipment and support designs. Start with the same underlying design and give
each faction its own version. Keep the role of each design recognizable across factions.

| Faction | Weapon technology |
| --- | --- |
| Crimson Foundry | Photonic energy |
| Jovian Syndicate | Fluid mechanics |
| Saturnian Collective | Beam technology |
| Dorset Consortium | Classic projectiles |

Squadmates can share equipment delivered through orbital support, including in mixed-faction squads. Gameplay
differences between variants and permanent access to another faction’s designs remain open.

### Galaxy grid and territorial control

Each sector contains multiple planetary systems. Each system contains planets and other destinations. Planets are
divided into regions that factions can capture independently.

Missions contribute influence toward control of the region where they take place. A faction gains **planetary control**
when it holds **more than half of the planet’s regions**. Other factions keep their regional footholds and can continue
to contest the planet.

For example, on a planet with five regions, Crimson Foundry takes planetary control by capturing its third region. If
the Jovian Syndicate and Saturnian Collective each hold one of the other two regions, they retain those holdings. On a
six-region planet, a faction needs four regions to gain control.

### Planetary control states

Use all regions on the planet, including unclaimed regions, when calculating a majority.

| State | Condition |
| --- | --- |
| Unclaimed | No faction holds a region. |
| Contested | At least two factions hold regions and none holds more than half. |
| Controlled | One faction holds more than half of the regions but fewer than all of them. |
| Dominated | One faction holds every region. |

A faction loses planetary control as soon as it loses its majority. If multiple factions hold territory and no faction
has a majority, the planet immediately becomes **Contested**. The former controller has no grace period.

For example, if Crimson Foundry holds all six regions, the planet is Dominated. Losing one region to a rival makes it
Controlled. At a three-to-three split, the planet immediately becomes Contested. The first faction to hold four regions
gains control.

The first capture on an unclaimed planet can leave only one faction holding territory without a majority. Q10 tracks how
to label that case.

## 2. From basic training to the war

1. **Introduction.** The opening mission tells the settlers’ account of the flight from Sol and arrival in Andromeda. It
   introduces the player as one of many vessel commanders.
2. **Basic training.** The commander completes training and travels to Raum.
3. **Raum.** At the shared social hub, the commander meets representatives of the four playable factions, pledges to one
   and begins recruiting its soldiers.
4. **Orbit.** The commander returns to their vessel above Raum. Players can see other players in planetary orbit. Each
   commander can walk around and upgrade their own vessel.
5. **Galaxy grid.** The ship’s command panel shows faction holdings, enemy-controlled zones and active conflicts. The
   player chooses a front, travels to the contested planet and selects a region for deployment.
6. **Deployment.** From orbit, the player chooses an activity and how many soldiers to deploy. Each commander selects a
   personal orbital support loadout before launch. Activities include entering an open zone, completing objectives and
   exploring dungeons. Operations can involve rival factions or other enemy forces.
7. **Extraction.** Once the squad completes the primary objective, any active player can activate the transmitter at a
   designated extraction point. Activation immediately starts the arrival countdown. Regroup inside the marked circle
   before the evacuation countdown ends. At least one soldier must extract standing for the mission to succeed.
8. **Debrief.** Review the mission result, each soldier’s medical outcome and which equipment returned to the armory.
   Prepare the roster and vessel for the next deployment.

## 3. Commander, soldiers and fireteam

**Starfarer** is the in-universe name for an enlisted soldier. The plural is **Starfarers**. Recruit remains the
initial service rank.
The mission-only **Starfarer** tab shows the soldier currently under player control. Select their ID to inspect their
birthplace, personality, handling, field skill, habit and conditioning. The Commander tab keeps the
vessel commander's record.

A Starfarer's **origin** means their place of birth. Each new Starfarer has a birthplace on Raum, recorded separately
from their recruiting post, former trade and faction. Older service records without a birthplace show “Unrecorded”.

| Role | Player control | Persistence |
| --- | --- | --- |
| Vessel commander | The player’s visible avatar on Raum and aboard the vessel. | The commander survives every deployment. |
| Starfarer | Each player controls one soldier at a time. Only the Last Stand rule below allows a change of soldier. | Soldiers have individual attributes, equipment loadouts, ranks and perks. They can suffer lasting injuries or die permanently. |

### Squad member personalities and effects

Each candidate has **one core personality** and **three randomly assigned traits**. The commander can see all four
**before recruitment**. The core personality and all three traits are **permanent**. Two soldiers with the same core
personality can have different combinations of traits.

Experiences can add short-term and long-term effects to a soldier’s separate effects list. The soldier’s personality
determines **which effects they can develop** and influences **how likely each effect is to occur** and **how long it
lasts**.

For example, two soldiers who each receive a bionic arm may develop different effects. Even if both develop the same
effect, it may last longer for one soldier than the other. Q45 covers the specific effects of limb loss and bionic
replacement.

### Soldier equipment

The commander assigns equipment from the vessel’s armory to individual soldiers. Each enlisted soldier has **five
equipment slots**.

| Slot | Loadout label |
| ---: | --- |
| 1 | Weapon |
| 2 | Throwable |
| 3 | Utility |
| 4 | Armor |
| 5 | Helm |

Soldiers who lose a limb automatically receive a free bionic replacement during recovery (section 5). The replacement
occupies no equipment slot. The commander’s orbital support loadout is separate (section 4).

#### Weapon rarity, progression and mastery

**The commander owns mastery.** Each weapon model has its own mastery track. Mastery accelerates leveling for copies of
that model across the commander’s roster, including those assigned to new recruits. Mastery persists through soldier
deaths and equipment loss.

**Every weapon has 10 upgrade points across all stats, with a maximum of 5 points per stat.** These limits and the
starting base stats are identical for every rarity from Common through Isotope. Rarity determines perk capacity only.

At the vessel’s armory, commanders choose which stats to improve. Each successive upgrade costs more recovered
resources. Each copy has its own budget, so spending points on one copy leaves every other copy’s allocation untouched.
Armory upgrades leave the item’s level and perk unlocks unchanged.

**Stat upgrades are permanent for each copy.** Once the commander spends a point, it stays on that stat for the lifetime
of the item. Commanders cannot reset an allocation or redistribute spent points. They can assign any unspent points
later within the existing limits.

For example, a 5/3/2 allocation uses all 10 points. The commander must use another copy to try a 4/4/2 allocation. A
6/2/2 allocation exceeds the limit on the first stat, even though it also totals 10.

**Gameplay earns weapon levels.** Each copy gains experience during play and can reach level 20. Leveling unlocks perks
and grants no stat points. Rarity is fixed at acquisition and sets the number of available perk slots. Perks activate in
slot order at levels 5, 10, 15 and 20, up to the item’s slot limit.

| Weapon rarity | Perk slots | Activation levels |
| --- | ---: | --- |
| Common | 0 | None |
| Uncommon | 1 | 5 |
| Rare | 2 | 5, 10 |
| Legendary | 3 | 5, 10, 15 |
| Isotope | 4 | 5, 10, 15, 20 |

**Perk rolls are permanent.** When a player acquires a weapon, the game randomly assigns a perk to each available slot
exactly once. Each copy keeps its original perks for its entire lifetime. Players cannot reroll or replace a perk, even
while it is locked.

**All perks are visible immediately.** Players can inspect each perk’s name, full effect and required level from
acquisition. Each perk remains locked and provides no benefit until that copy reaches the required level. It then
activates automatically.

For example, a level 8 Rare weapon has one active perk. Spending resources on that copy improves its stats while it
stays at level 8. Its second perk activates when gameplay brings it to level 10. Reaching levels 15 and 20 adds no
further perks to a Rare weapon.

Leveling, mastery and resource investment cannot raise rarity or increase the slot limit. Reassigning a recovered copy
to another soldier preserves its level, stat upgrades, assigned perks and unlock progress.

| Outcome | Individual weapon | Commander mastery |
| --- | --- | --- |
| Recovered at extraction | The copy keeps its level, stat upgrades and perks, even if its carrier dies at debrief. | Mastery for the model stays with the commander. |
| Left behind | The copy and its progress, including stat upgrades, are lost. A fresh replacement starts with the shared base stats. | Mastery for that model accelerates the replacement’s progression. |

For example, a recruit who inherits a recovered level 8 weapon receives that exact copy at level 8. If it was lost, a
fresh copy of the same model earns levels faster through the commander’s mastery. A different model draws on its own
mastery track.

The mastery bonus, resource types and exact upgrade costs remain open. See P7 for the proposed weapon service record.

### Equipment acquisition

Commanders have four ways to stock the armory.

| Method | How it works |
| --- | --- |
| Standard issue | The commander’s faction supplies basic equipment free of charge, with no limit on replacements. |
| Requisition | Commanders spend earned currency to purchase equipment. |
| Manufacturing | Commanders spend recovered resources aboard their vessel to produce Common, Uncommon or Rare equipment. |
| Field recovery | Equipment found during a mission joins the armory when it is brought out through extraction. |

#### Mission loot distribution

- **Equipment drops are personal.** Each player receives an independent equipment roll. Collecting your drop leaves
  every teammate’s drop available. Equipment found in the field must still reach extraction to enter the armory.
- **One successful extraction secures the full resource haul for everyone.** If at least one squad member extracts,
  every participating player receives the entire quantity of each resource collected by the squad, including players
  whose soldiers were left behind. If nobody extracts, every player loses the resources collected on that mission.
- **Orbital support remains shareable.** Squadmates can use equipment delivered through a commander’s support call-in.

**Higher mission difficulty improves the odds of rarer equipment drops.** Each step from Easy through Normal, Hard and
Brutal to Grim shifts the odds toward higher rarities. Grim offers the best odds. Difficulty affects new drops only.
Items already acquired keep their original rarity.

**Rare is the manufacturing cap.** Players must earn Legendary and Isotope equipment through gameplay. Because rarity is
fixed, upgrading a manufactured Rare item cannot turn it into a Legendary or Isotope item.

**Isotope is a rarity tier.** It has no required connection to the Axis or the Lattice. The tier carries no requirement
for a particular enemy, origin or visual theme. Specific reward sources remain open in Q30.

Even if a squad loses every item on a deployment, the commander can equip the next squad with standard issue at no cost.
The lost items stay lost. Replacing specialized equipment requires obtaining another copy.

### Cross-faction cooperation

| Setting | Who can participate |
| --- | --- |
| Missions against a common enemy | Commanders from any of the four playable factions can deploy together. |
| Direct conflict between factions | Only commanders from factions fighting on the same side of that conflict can deploy together. |
| Social hubs, including Raum | Players from all four playable factions can interact freely, even when their factions are at war. |

### Choosing squad size

Before launch, choose **one to four soldiers in total**, including every player’s soldier. Each player selects one
enlisted soldier before deployment and stays with that soldier unless the Last Stand conditions below are met.

AI fills only the positions within the selected squad size. One player can deploy alone or bring up to three AI
squadmates. Two players can deploy together or add one or two AI squadmates.

The table shows how many AI soldiers join each team. A dash means the team would have fewer slots than players.

| Human players | 1 soldier | 2 soldiers | 3 soldiers | 4 soldiers |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | 1 | 2 | 3 |
| 2 | – | 0 | 1 | 2 |
| 3 | – | – | 0 | 1 |
| 4 | – | – | – | 0 |

### AI squad commands

**Each commander directs the AI soldiers from their own roster.** This includes volunteers who fill vacant squad
positions. For example, when two commanders each contribute one AI soldier, each player can issue orders only to the
soldier they contributed.

Players keep direct control of their selected enlisted soldier while issuing these four commands.

| Command | AI response |
| --- | --- |
| Follow | Stay with the player as they move. |
| Hold Position | Stay at the current location. |
| Regroup | Return to the player’s location. |
| Revive | Attempt to revive an incapacitated squadmate if a shared charge is available. |

Issuing Revive costs nothing. Only a completed revive spends a shared charge. During Last Stand, no charges remain and
Revive is unavailable. Section 4 covers the full revival rules.

#### AI recovery after player elimination

When a player enters spectator mode, AI soldiers from that commander’s roster first try to recover the player’s fallen
soldier, then regroup with the survivors. They act autonomously while under AI control. The squad leader does not
inherit command of them.

During Last Stand, recovery means carrying the incapacitated soldier. The soldier remains out of play. To count as
extracted, the carrier and casualty must be inside the transmitter circle when evacuation ends. Section 5 determines the
casualty’s outcome and equipment recovery.

#### Taking control during Last Stand

**When all player-controlled soldiers are down and the squad has zero revives left, a player can choose a standing AI
squadmate and take direct control.** If any revives remain, a standing AI squadmate can revive a fallen soldier instead.
If no soldier is standing, the mission ends in failure.

If multiple players choose the same AI soldier, **the soldier’s original commander has priority**. This is the commander
whose roster the soldier belongs to, including when that commander volunteered the soldier for the mission.

The player who takes control regains access to their own vessel’s orbital support (section 4). They can finish the
primary objective and activate the extraction transmitter under the usual rules. The chosen soldier keeps their
equipment and roster record. The original soldier remains down, can still be carried out and receives a separate
assessment at debrief. Any soldiers still under AI control continue their recovery duties.

### Roster ownership and volunteers

Commanders can volunteer soldiers from their own rosters for open AI positions before deployment. Each soldier stays on
the contributing commander’s roster. Experience, promotions, injuries and permanent deaths all apply to that soldier’s
record, including when the AI controls them.

| Players | AI positions requested | Who supplies the soldiers by default |
| ---: | ---: | --- |
| 1 | 1–3 | The player’s own roster supplies all requested squadmates. |
| 2 | 1 | Either commander may volunteer a soldier. The fallback remains undecided (Q7). |
| 2 | 2 | Each commander supplies one soldier. |
| 3 | 1 | The squad leader supplies one soldier. |

## 4. Ground missions, extraction and faction influence

### Orbital support

During a ground mission, players can request supplies, equipment including unique weapons, airstrikes, vehicles and
heavy orbital support. All four factions use this system and adapt the same base designs. For example, a vehicle
available to all four factions can have a distinct Crimson, Jovian, Saturnian and Dorset version.

| Stage | Rule |
| --- | --- |
| Vessel upgrades | Upgrades can unlock new support options, add orbital support slots, shorten cooldowns and increase available charges. |
| Before deployment | Each commander starts with **four support slots** and chooses a personal loadout from the options unlocked on their vessel. |
| On the ground | A player can request orbital support only while the soldier they currently control is alive in the field. Squadmates can share delivered equipment. |
| While spectating | Spectators cannot request support, even if their vessel has charges left. |
| Last Stand takeover | Taking control of a surviving AI soldier restores access to the player’s own vessel, even if another commander supplied the soldier. The player keeps their support loadout, remaining charges and current cooldowns. |
| After a casualty | The vessel retains its support unlocks even if the deployed soldier dies permanently. |

#### Individual support management

Each vessel tracks its own support cooldowns and remaining charges. Commanders can bring identical support options. A
vessel upgrade affects only its commander’s support capabilities. The squad shares delivered equipment and keeps a
separate, shared pool of revive charges.

For example, two commanders bring the same supply drop. When the first requests supplies, only that vessel starts its
cooldown. The second commander can still request a drop immediately. The whole squad can use supplies from either
delivery.

#### Support limits

Slots determine what a commander brings. Cooldowns and charges determine how often a support option can be requested
during a mission.

| Support category | Cooldown | Limited charges |
| --- | --- | --- |
| Supply drops | Yes | No |
| Equipment drops | Yes | No |
| Airstrikes | Yes | Yes |
| Vehicles | Yes | Yes |
| Heavy orbital support | Yes | No |

A vehicle’s gun has limited ammunition in the field.

An option with both limits becomes available again only when its cooldown ends and at least one charge remains. The
exact timers, charge counts and maximum number of upgraded slots remain open.

### Fixed difficulty

The five difficulties are **Easy, Normal, Hard, Brutal and Grim**. Mission difficulty stays fixed regardless of squad
size. A solo soldier faces the same Grim mission as a squad of four.

Each mission sets its own shared revive allowance.

### Reviving a squadmate

A standing player or AI squadmate can revive any incapacitated teammate while the squad has charges left. Each completed
revive spends one shared charge. Starting a revive or interrupting it costs nothing.

| Event | Confirmed result |
| --- | --- |
| The squad completes its final available revive. | The revived soldier returns to play. Last Stand begins with zero charges remaining. |
| A soldier is down during Last Stand. | The soldier can still be carried to extraction but cannot return to play this mission. |
| Only AI squadmates remain standing and no revives remain. | A player chooses a standing AI soldier to control under the Last Stand rule in section 3. |
| One soldier remains standing. | That soldier can finish the objective and extract alone. |
| Every deployed soldier is incapacitated. | The mission immediately fails, even with unused charges. Nobody is standing to perform a revive. |

**Solo deployment.** Under the standing-teammate rule, the first incapacitation ends a one-soldier mission. The soldier
still receives an individual assessment at debrief. A player who brings an AI squadmate has someone who can revive them.

### Extraction requirements

**Extraction stays locked until the squad completes the primary objective.** This rule applies to solo deployments, full
and partial squads, and missions in open zones. Last Stand grants no early exit. Optional objectives can remain
unfinished.

If the squad wipes before completing the primary objective, the mission fails. Nobody extracts, so the squad loses the
resources it collected and leaves its field equipment behind. Each deployed soldier still receives an individual
casualty assessment.

Completing the primary objective unlocks the transmitter. Players can continue exploring, gathering resources and
completing optional objectives until someone activates it.

#### Transmitter sequence

1. **Activate the transmitter.** Any active player at a designated extraction point can activate the transmitter
   directly. A circular marker appears around the device to show where soldiers must be when evacuation ends.
2. **Start the arrival countdown.** The countdown begins immediately on activation and runs continuously, even if the
   entire squad leaves the circle. Leaving or returning never pauses or resets it.
3. **Survive the wait.** Enemy activity intensifies during the arrival countdown.
4. **Regroup for evacuation.** When the arrival timer reaches zero, the transmitter automatically starts a separate
   evacuation countdown, even if the circle is empty.
5. **Resolve extraction.** When the evacuation timer expires, soldiers inside the circle extract. A squadmate carried
   into the circle extracts incapacitated. Anyone left outside receives the standard left-behind assessment at debrief
   and loses their assigned equipment (section 5).

#### Squad-wide extraction alerts

Activating the transmitter immediately alerts every player in the squad, including those outside the extraction circle.

- **Radio announcement.** The squad hears a radio call announcing that extraction has started.
- **Persistent HUD countdown.** The HUD shows time until arrival, then switches to the 15-second evacuation countdown.
  It labels each phase so players know when they need to be inside the circle.
- **Extraction waypoint.** A waypoint marks the active transmitter and shows each player their current distance to it.

#### Extraction timings for the first playtest

Difficulty determines the arrival countdown. The squad then has **15 seconds** to regroup inside the circle on every
difficulty. The total runs from transmitter activation until evacuation.

| Difficulty | Arrival countdown | Evacuation countdown | Total elapsed time |
| --- | ---: | ---: | ---: |
| Easy | 30 s | 15 s | 45 s |
| Normal | 45 s | 15 s | 60 s |
| Hard | 60 s | 15 s | 75 s |
| Brutal | 90 s | 15 s | 105 s |
| Grim | 120 s | 15 s | 135 s |

The squad must still get at least one standing soldier out to secure the mission and its shared resources. Equipment
recovery depends on what actually reaches extraction (section 5).

### Carrying and spectating

Players can carry incapacitated squadmates to extraction even during Last Stand. AI squadmates can also carry their
commander’s fallen soldier as described in section 3. Carrying requires no revive charge. A soldier carried out remains
incapacitated. Carrying them to safety reduces their chance of permanent death from 50% to **10%** (section 5).

Once a soldier can no longer return to play, the player spectates surviving squadmates. Spectators cannot request
orbital support. They can return to play only by choosing a surviving AI soldier under the Last Stand rule in section 3.
The debrief still determines whether the fallen soldier survives.

**Four-soldier example.** With no revives left, three soldiers fall. The fourth finishes the primary objective and
carries one squadmate out. The mission succeeds. At debrief, the soldier who walked out has no risk of permanent death.
The squadmate they carried out has a 10% chance of permanent death. Each of the two left behind has a separate 50%
chance. The commanders retain the gear of both extracted soldiers and lose the gear of the two left behind. If four
players collected 100 resources between them, each player receives 100, including the two whose soldiers were left
behind.

**Art coordination.** The owner will coordinate the carry animation in the separate art session.

### Faction influence

Calculate faction influence **once per mission**. For the same mission and outcome, a solo soldier and a four-soldier
squad contribute the same amount. Divide the award among factions in proportion to their participating human commanders.
AI squadmates have no effect on the split. If the squad completes the primary objective but nobody extracts, halve the
mission’s influence **before** dividing it among factions.

**Faction share** = mission influence × human commanders from that faction ÷ all participating human commanders.

For example, a mission worth 100 influence splits as follows.

| Faction | Human commanders | Influence |
| --- | ---: | ---: |
| Crimson Foundry | 2 | 50 |
| Jovian Syndicate | 1 | 25 |
| Saturnian Collective | 1 | 25 |
| **Total** | **4** | **100** |

With one human commander and three AI soldiers, the commander’s faction receives the entire award.

### Primary objective complete, extraction failed

If the squad completes the primary objective and nobody extracts, the debrief records two outcomes.

| Outcome | Result |
| --- | --- |
| Personal | The mission counts as a failure. Each player receives **25% of normal personal mission rewards** and loses all resources collected in the field. Each soldier left behind has a **50% chance of permanent death**. |
| Faction | The mission earns **50% of normal faction influence**. A mission normally worth 100 influence awards 50 in total. |

Each soldier still receives an individual assessment. If the squad completes the primary objective and even one soldier
extracts standing, the mission succeeds.

## 5. Casualties, equipment recovery and service history

Every deployed soldier receives an individual assessment at mission end, whether the squad succeeds or fails. Falling in
the field does not automatically kill a soldier permanently. Even after a full wipe, some or all of the squad may
survive.

### Extraction status and equipment recovery

Each soldier’s extraction status determines whether their commander keeps the equipment assigned to that soldier.
Resolve recovery individually, regardless of overall mission success or the soldier’s eventual medical outcome. A
soldier revived earlier who walks out qualifies as standing.

At debrief, check for permanent death first. **Only survivors roll for limb loss.** Use the soldier’s extraction status
for both checks.

| Soldier status | Possible consequences | Permanent death | Limb loss among survivors | Assigned equipment |
| --- | --- | ---: | ---: | --- |
| Extracted standing | Unscathed or temporarily injured | **0%** | **0%** | The commander keeps the equipment. |
| Extracted incapacitated | Injury, limb loss or permanent death | **10%** | **10%** | The armory retains the equipment even if the soldier dies at debrief. |
| Left behind | Injury, limb loss or permanent death | **50%** | **25%** | The commander permanently loses the equipment even if the soldier survives. |

Across all soldiers in each group, the chance of surviving with limb loss is **9%** for those extracted incapacitated
(90% × 10%) and **12.5%** for those left behind (50% × 25%).

Resolve assigned gear using the table above. For equipment found in the field, only items brought out through extraction
enter the armory. Equipment stored aboard the vessel, access to standard issue and the commander’s orbital support
unlocks remain available after a wipe. Losing a deployed weapon removes that copy’s progress while preserving
accumulated mastery (section 3).

### Temporary injuries after a standing extraction

At debrief, calculate temporary injury risk separately for each soldier who extracts standing. Start at **0%** and cap
the result at **75%**.

- Add **2 percentage points per 10% of maximum HP lost** over the mission. Scale proportionally for partial amounts.
  Healing leaves prior HP loss in the total, so cumulative loss can exceed maximum HP.
- Add **15 percentage points per incapacitation**. Each incapacitation counts even after a revive.

**Temporary injury chance (%)** = `min(75, 20 × cumulative HP lost ÷ maximum HP + 15 × incapacitations)`

For example, a soldier with 100 maximum HP loses 100 HP, is revived once and extracts standing. Damage adds 20 points
and the incapacitation adds 15, for a **35%** chance of temporary injury. At the 75% cap, a soldier still has a 25%
chance of returning unscathed.

### Roster and service record

| Debrief outcome | Effect on the roster |
| --- | --- |
| Unscathed | The soldier is available for duty. |
| Temporary injury | The soldier returns to duty when recovery is complete. |
| Limb loss | The soldier automatically receives a bionic arm or leg during recovery at no cost to the commander. The soldier can return to duty after recovery. |
| Killed in action | The soldier dies permanently. Their service history remains aboard the vessel. |

**Recovery after a temporary injury or limb loss.** Both take **one hour of real time**, including time offline. Fitting
a bionic limb takes place within that hour. Each time the commander completes a mission with another soldier, **every
recovering soldier on that commander’s roster** gets the full **15-minute reduction**. Each soldier can return to duty
as soon as their timer reaches zero.

For example, when a commander completes a mission, one soldier has 40 minutes left after limb loss and another has 10
minutes left after a temporary injury. The first now has 25 minutes left. The second can return to duty immediately.

**Bionic replacements and effects.** The recovery timer determines when a soldier can deploy again. The soldier’s
effects list (section 3) tracks any short-term or long-term consequences of the injury and replacement.

Each soldier has a permanent service record covering enlistment date, missions completed, planets served on, campaign
participation, promotions, commendations, injuries and bionic replacements. For fallen soldiers, it also records the
cause and location of death. The vessel memorial preserves their names and histories.

## 6. Proposals awaiting approval

### P2. Starting values for shared revives

These are proposed playtest values. The mission determines the actual allowance.

| Easy | Normal | Hard | Brutal | Grim |
| ---: | ---: | ---: | ---: | ---: |
| 8 | 6 | 4 | 2 | 1 |

### P3. Casualty calculation and recovery

Individual resilience and vessel medical bay upgrades could affect the casualty assessment. Minor and severe injuries
could have different recovery times. These severity tiers and modifiers remain proposals. Section 5 defines how recovery
progresses.

### P4. Solo Grim commendation

A soldier who completes a Grim mission alone, without AI squadmates, could earn an exclusive commendation in their
service record.

### P5. Influence scoring

Mission difficulty and completed optional objectives could modify the influence award. Section 4 sets the award at 50%
of normal influence when the squad completes the primary objective but nobody extracts. Difficulty and optional
objective modifiers remain open.

### P6. Benefits of planetary control (deferred)

Planetary control could give commanders a reason to defend territory by providing a faction-wide benefit. Revisit the
choice of benefits after defining field gameplay, equipment, progression and the technology available to soldiers and
vessels.

The following examples are unapproved. They assume systems that may change or never enter the game.

| Planet type | Possible benefit | Design question to answer first |
| --- | --- | --- |
| Industrial | Lower manufacturing costs | How much should manufacturing cost relative to requisition? |
| Agricultural | Faster recovery | How would shortening the one-hour recovery period affect roster choices? |
| Mining | Greater resource yields | Which resources do players collect and spend during a campaign? |
| Research | Faster research | How does a commander gain access to new technology? Does it take time? |
| Military | More soldier experience | How do soldiers earn ranks and perks? |

The suggested 50% increase to a benefit under Domination is also unapproved. Evaluate whether a proposed bonus would
make it harder for a losing faction to recover.

### P7. Weapon service history

An individual weapon’s service record could track previous carriers, completed missions and campaigns.

For example, a soldier comes home incapacitated and dies at debrief. A recruit inherits the veteran’s level 8 Rare item
with its randomly assigned perks, current unlock progress and the names of its previous carriers. If the item had been
lost, the replacement would develop its own history under the mastery rule in section 3.

## 7. Open decisions

| ID | Question |
| --- | --- |
| Q6 | How should mission difficulty and completed optional objectives affect the normal influence award? How much influence changes control of a region? |
| Q7 | When two players request a single AI squadmate and neither volunteers a soldier, whose roster supplies the default? |
| Q10 | If only one faction holds territory and it controls half or fewer of the planet’s regions, should the planet count as Contested while the remaining regions are unclaimed? |
| Q11 | What can a new recruit do on deployment, and which additional actions come from equipment, experience or technology? |
| Q14 | How do faction variants of a common design differ in play? Can a commander permanently unlock another faction’s version? |
| Q24 | How much faster should a replacement of the same model progress as commander mastery grows? |
| Q27 | Which resources do upgrades consume, and how quickly do their costs rise? |
| Q29 | Within the Rare cap, how does manufacturing determine whether an item is Common, Uncommon or Rare? |
| Q30 | Which gameplay activities award Legendary and Isotope equipment, and how do players secure those rewards? |
| Q31 | What are the drop rates at each difficulty? Can every rarity drop on Easy, or do some tiers require a minimum difficulty? |
| Q45 | Which short-term and long-term effects can follow limb loss and bionic replacement? For each personality, which effects are possible, how likely is each one and how long does it last? |

## Revision history

| Revision | Date | Changes |
| --- | --- | --- |
| 0.1 | 2026-12-15 | Initial record through approval of Last Stand. |
| 0.2 | 2026-12-15 | Approved P1. Completing the primary objective without extraction yields partial faction influence despite personal mission failure, reduced rewards and increased casualty risk. |
| 0.3 | 2026-12-15 | Resolved Q2, Q3 and Q5. Approved player and AI revives, failure when everyone is down, extraction outcomes, carrying and spectator mode. |
| 0.4 | 2026-12-15 | Resolved Q4. Commanders choose a squad of one to four, can volunteer soldiers and retain roster ownership. The wipe rule applies to the deployed squad. Q7 covers the remaining default for two players taking one AI soldier. |
| 0.5 | 2026-12-15 | Approved fixed mission difficulty for all squad sizes. A solo Grim commendation remains a proposal. |
| 0.6 | 2026-12-15 | Approved one faction influence calculation per mission, independent of squad size. |
| 0.7 | 2026-12-15 | Approved cooperation across all factions against common enemies, allied squads in direct faction conflicts and unrestricted interaction in social hubs. |
| 0.8 | 2026-12-15 | Resolved Q8. Divide each mission’s influence in proportion to participating human commanders from each faction. AI soldiers have no effect on the split. |
| 0.9 | 2026-12-15 | Approved sectors, systems and planets on the galaxy grid. Factions capture individual regions and gain planetary control with a majority. |
| 0.10 | 2026-12-15 | Resolved Q9. Approved Unclaimed, Contested, Controlled and Dominated. A faction loses control immediately when it loses its majority. |
| 0.11 | 2026-12-15 | Deferred planetary bonuses pending decisions about gameplay, equipment, progression and technology. The approved territorial rules remain unchanged. |
| 0.12 | 2026-12-15 | Added the history of Sol and Raum, six foundry profiles, the Deep Reach incident, the Axis and the Lattice, and a separate author appendix. The pledge roster and technological direction were left open in this revision. |
| 0.13 | 2026-12-15 | Confirmed continued technological advancement after Sol. Resolved Q12 for pledging. Crimson, Jovian, Saturnian and Dorset are playable. Terra and Deep Reach remain in the story. |
| 0.14 | 2026-12-15 | Recorded the four weapon technologies and shared designs for Q13. Added vehicle, airstrike and unique weapon call-ins during ground missions. |
| 0.15 | 2026-12-15 | Resolved Q15. Vessel upgrades unlock orbital support. Each commander brings a personal loadout, can share delivered equipment and retains unlocks after a soldier dies. |
| 0.16 | 2026-12-15 | Resolved Q16. Each commander starts with four support slots. Added limits by category and vessel upgrades for slots, cooldowns and charges. |
| 0.17 | 2026-12-15 | Resolved Q17. Commanders can bring identical support options. Each vessel tracks its own cooldowns, charges and upgrades. Squadmates can share delivered equipment. |
| 0.18 | 2026-12-15 | Orbital support requires a living soldier in the field. Eliminated players can only spectate. |
| 0.19 | 2026-12-15 | Defined five soldier equipment slots. Bionic replacements and orbital support remain separate. |
| 0.20 | 2026-12-15 | Resolved Q18. Commanders assign equipment from their armory. Extraction preserves assigned gear, and leaving a soldier behind permanently costs that soldier’s gear. |
| 0.21 | 2026-12-15 | Resolved Q19. Added unlimited free standard issue, requisition, manufacturing aboard the vessel and field recovery through extraction. |
| 0.22 | 2026-12-15 | Recorded the direction for weapon rarity and progression. Individual item levels and service histories are proposals. Replacement progression remained open at this stage. |
| 0.23 | 2026-12-15 | Resolved Q21. Losing a weapon removes its individual progress. Accumulated mastery persists and speeds up progression on a replacement. |
| 0.24 | 2026-12-15 | Resolved Q23. Each commander tracks mastery independently for each model across the entire roster. Each copy retains its own level and perks. The bonus rate remains open in Q24. |
| 0.25 | 2026-12-15 | Resolved Q22. Fixed weapon rarity at acquisition and defined five perk capacities from Common (0) to Isotope (4). |
| 0.26 | 2026-12-15 | Confirmed random perk assignment and automatic unlocks through individual weapon levels. Unlock thresholds and visibility remain open. |
| 0.27 | 2026-12-15 | Resolved Q26. All assigned perks and their effects are visible at acquisition. Each perk activates automatically at its required level. |
| 0.28 | 2026-12-15 | Resolved Q25. All weapons share starting stats, support individual stat upgrades and cap at level 20. Perks activate at levels 5, 10, 15 and 20 as rarity allows. |
| 0.29 | 2026-12-15 | Confirmed that gameplay grants levels and unlocks perks. Commanders spend resources at the vessel’s armory to improve an individual copy’s stats. |
| 0.30 | 2026-12-15 | Confirmed that commanders choose which stats to improve within a limited budget for each weapon copy. |
| 0.31 | 2026-12-15 | Resolved Q28. Every rarity has 10 upgrade points per copy, with a cap of 5 per stat. Resource costs rise with successive upgrades. |
| 0.32 | 2026-12-15 | Confirmed permanent stat upgrades. Each point remains on its chosen stat for the lifetime of that copy. |
| 0.33 | 2026-12-15 | Confirmed permanent perk rolls. Each copy retains its original perks through leveling, upgrades and reassignment. |
| 0.34 | 2026-12-15 | Closed Q20. Removed blueprints from the game. Onboard manufacturing uses recovered resources. |
| 0.35 | 2026-12-15 | Capped manufacturing at Rare. Players earn Legendary and Isotope gear through gameplay. |
| 0.36 | 2026-12-15 | Confirmed that Isotope rarity is independent of the Axis and the Lattice. |
| 0.37 | 2026-12-15 | Each increase in mission difficulty improves the odds of higher-rarity equipment drops. Exact rates and minimum difficulty requirements remain open. |
| 0.38 | 2026-12-15 | Confirmed personal equipment drops and shared resource rewards. Field recovery still requires extraction, and orbital support equipment remains shareable. |
| 0.39 | 2026-12-15 | Resolved Q32. One successful extraction awards each player the full squad resource total. If nobody extracts, all resources collected during the mission are lost. |
| 0.40 | 2026-12-15 | Extraction requires completion of the primary objective. Squads cannot extract early, including during Last Stand. |
| 0.41 | 2026-12-15 | Players manually request pickup at a designated extraction point after completing the primary objective. The squad can keep exploring before the request. |
| 0.42 | 2026-12-15 | Added the transmitter circle, intensified enemy activity during the arrival countdown and a separate evacuation countdown triggered on arrival. |
| 0.43 | 2026-12-15 | The arrival countdown continues even if the extraction circle is empty. The evacuation countdown starts automatically when the arrival timer ends. |
| 0.44 | 2026-12-15 | Resolved Q33. Approved arrival countdowns by difficulty and a 15-second evacuation countdown for the first playtest. |
| 0.45 | 2026-12-15 | Any active player can request extraction by majority vote. Solo players and the last surviving player receive automatic approval on request. |
| 0.46 | 2026-12-15 | Approved four basic AI squad commands. Revive follows the existing shared charge and Last Stand rules. |
| 0.47 | 2026-12-15 | Resolved Q35. Each commander directs AI soldiers from their own roster, including volunteers. Q36 covers command after elimination. |
| 0.48 | 2026-12-15 | Resolved Q36. After player elimination, that commander’s AI soldiers prioritize recovering the fallen soldier before regrouping with survivors. |
| 0.49 | 2026-12-15 | Resolved Q37. When all player-controlled soldiers are down and no revives remain, a player can choose a standing AI soldier to control. This is the sole exception to the switching and spectator rules. |
| 0.50 | 2026-12-15 | Resolved Q38. The original commander has priority when multiple players choose the same AI soldier during Last Stand. |
| 0.51 | 2026-12-15 | Resolved Q39. Last Stand takeover restores the player’s own orbital support without resetting charges or cooldowns. |
| 0.52 | 2026-12-16 | Supersedes 0.45 and closes Q34. Removed extraction voting. After the primary objective is complete, any active player at an extraction point can activate the transmitter and start the arrival countdown immediately. |
| 0.53 | 2026-12-16 | Transmitter activation alerts the whole squad with a radio announcement, a persistent HUD countdown and a waypoint showing distance to extraction. |
| 0.54 | 2026-12-16 | Resolved the influence portion of Q1. If the squad completes the primary objective but nobody extracts, award 50% of normal mission influence before splitting it among factions. |
| 0.55 | 2026-12-16 | Resolved the personal reward portion of Q1. When the squad completes the primary objective but nobody extracts, each player receives 25% of normal personal mission rewards. All field resources are still lost. |
| 0.56 | 2026-12-16 | Closed Q1. Each soldier left behind has a 50% chance of permanent death, even if the rest of the squad extracts. |
| 0.57 | 2026-12-16 | Resolved Q40. Each soldier extracted while incapacitated has a 10% chance of permanent death at debrief. |
| 0.58 | 2026-12-16 | Set limb loss chances among survivors at 10% for soldiers extracted incapacitated and 25% for soldiers left behind. |
| 0.59 | 2026-12-16 | For soldiers who extract standing, temporary injury risk rises with damage taken and the number of incapacitations during the mission. |
| 0.60 | 2026-12-16 | Capped temporary injury risk at 75% for soldiers who extract standing. |
| 0.61 | 2026-12-16 | Resolved Q41. For standing extractions, temporary injury risk starts at 0% and rises by 2 percentage points per 10% of maximum HP lost across the mission and 15 points per incapacitation, up to 75%. |
| 0.62 | 2026-12-16 | Temporary injuries heal in real time, including offline. Completing missions with other soldiers speeds up recovery. |
| 0.63 | 2026-12-16 | Resolved Q42. Temporary injuries heal in one hour, including offline time. Each mission completed with another soldier reduces the remaining time by 15 minutes. |
| 0.64 | 2026-12-16 | Resolved Q43. Every soldier recovering from a temporary injury on the commander’s roster receives the full 15-minute reduction per completed mission. |
| 0.65 | 2026-12-16 | Bionic arms and legs are installed automatically during recovery at no cost. |
| 0.66 | 2026-12-16 | Resolved Q44. Recovery after limb loss takes one hour, including offline time and bionic fitting. Each completed mission reduces the remaining time by 15 minutes. |
| 0.67 | 2026-12-16 | Added individual squad member personalities and lists of short-term and long-term effects. Limb loss and bionic replacement can contribute to those effects. |
| 0.68 | 2026-12-16 | Personality determines which effects a soldier can develop and influences the likelihood and duration of each effect. |
| 0.69 | 2026-12-16 | Each soldier has one core personality and additional randomly assigned traits. |
| 0.70 | 2026-12-16 | Resolved Q46. Each soldier starts with three randomly assigned traits in addition to their core personality. |
| 0.71 | 2026-12-16 | Confirmed that each soldier keeps their core personality and all three traits for life. Experiences can produce separate short-term and long-term effects. |
| 0.72 | 2026-12-16 | Commanders can see each candidate’s core personality and all three traits before recruitment. |
| 0.73 | 2026-12-24 | Vehicles have a cooldown as well as limited charges. |
| 0.74 | 2026-12-24 | Heavy orbital support has a cooldown and no limit on its number. |
| 0.75 | 2026-12-25 | A vehicle’s gun has limited ammunition in the field. |


## Author appendix · Internal spoilers

**Keep this appendix out of all player-facing material.** The two entries have different limits on what characters and
players know.

### Mateo Raum and the destruction of Sol

Mateo Raum assassinated Francis Hill when the Terra Foundry sought refuge on Mars. He later masterminded the creation of
a black hole deep inside Mars. It consumed him and all of Sol.

The settlers who named their new home after him did not know he had caused the catastrophe. Their tribute was sincere.
Whether anyone later learns the truth, or knows who killed Hill, has yet to be established.

### What the Axis preserves

**Keep this truth hidden from players.** When the Axis takes a human, it transforms the body into one of the Lattice. It
transfers the person’s consciousness to a peaceful world deep inside the Axis. There, that person experiences no harm
and no war. The emotional reference is the profound peace some people describe in near-death experiences.

The horror visible to the squad belongs to the transformed body. The person experiences peace. Preserve that distinction
when writing the Axis. The truth here concerns humans taken by the Axis. A casualty report alone cannot establish that
the Axis took a soldier. The fate of the missing Deep Reach crews remains unknown.
