---
type: system
status: live
code:
  - crates/mission/src/soldier.rs
  - crates/mission/src/soldier/field.rs
  - crates/mission/src/soldier_tests.rs
  - crates/mission/src/second_wind.rs
  - crates/mission/src/armory/perks.rs
  - crates/mission/src/armory/perks_tests.rs
  - crates/mission/src/foes/well.rs
  - shared/fieldSoldier.ts
  - shared/crew/fieldSources.ts
  - client/src/platform/fieldSoldier.ts
  - client/src/platform/fieldSoldier.test.ts
  - client/src/platform/fieldEffects.ts
  - client/src/platform/fieldEffects.test.ts
  - client/src/platform/armoryReadout.ts
  - client/src/mission/scene/well.ts
  - client/src/mission/scene/fieldGuide.ts
  - client/src/mission/scene/fieldGuide.test.ts
---
# Starfarers in the Field

What a soldier's traits, drills, bionic limbs and passing effects do on a mission, and what the perks of their gun do
([[Training, Injuries and Bionics Are Wired In, and Every Trait and Perk Works]]). How they come by drills, limbs and
effects is in [[The Crew Between Missions]].

## Field controls

The short field lessons from [[First Contact]] continue on deployments. On a mission, hold a ready
Orbital row while aiming, then release it to throw. On touch, drag from that row. The opening throws
on selection. On a controller, hold RB for the rows after the first four. A spent Fletcher can go
back to rearm.

With a crew, tap T or D-pad down to refill from a pack. Holding the same control gives orders to
the soldier’s own crew. Aim at the ground to move the squad, or at an enemy to focus fire. Hold RB for the
second group on a controller. Order 4 sends a helper to revive and order 8 sends one to carry. When the pool
runs out, order 4 becomes Carry. Close to another soldier, hold Use to revive or aim and press Use to lift.
Touch has a separate Carry button. See [[Operations]] for all eight orders.

A Medpatch prompt needs a wound it can treat and a patch in the utility slot. A drawn Honorblade
allows a patch between strikes. During a swing, climb or throw, optional field lessons wait.
Reload and vent prompts use the room’s count after a reload. An exhausted weapon points to the
next usable weapon by name, even when two guns share a foundry.

Defense guidance reads the gate kits and the breaker. Pack guidance counts new finds,
including supplies stacked with those brought from the vessel. The soldier must extract with
personal finds. One escape shares Alloy and Shards.
The final call to enter the ring takes priority over nearby equipment.

## How it works

- **The rules own every number.** `soldier.rs` holds each trait, drill and effect, and `armory/perks.rs` the eleven
  perks. The page and the room run the same code, so neither can disagree ([[The Room]]).
- **The words are the source.** `fieldSources.ts` and `marketWeapon.ts` hold what the player reads. A test in Rust
  reads both files and fails if a number there and in the rules differ. `fieldEffects.test.ts` does the same for the
  gun's buff tiles.
- **The recruit of the intro** draws the same traits in the rules as on their card, from the run's seed. Both languages
  are held to one list of seeds.
- **The state says who the soldier is** (`shared/fieldSoldier.ts`): the most health and stamina they can have, whether
  they are low, a bionic arm, the damage taken and healed, and how Second Wind stands. The bars, the red edge, the
  heartbeat, the portrait and the pause card read it, so a Sturdy soldier's bar is full at 110.
- **Keeps Count** turns the ammo gold at a quarter left, and marks the nearest known rounds on the compass and the
  wrist's map in blue.
- **A bionic arm** shows in first person, and its soldier cannot use a Medpatch
  ([[Utilities and Throwables Have Three Grades]]).
- **The gun's buffs** show over the ammo while each perk is at work, and say why when one waits
  (`armoryReadout.ts`).
- **Red Planet's gravity well** is an enemy effect of its own (`foes/well.rs`), drawn from the rules' clock (`well.ts`).
  It opens on the floor its enemy fell on, and pulls and harms on that floor only. A Vortex opens one like it on the
  floor it bursts over, and the two can work at once. A roof is such a floor, whether or not stairs lead to it
  (`Land::roof`, and `deckContact.ts` for the picture; [[A Vortex on a Roof Pulls Those on the Roof]]). An Inferno's
  fuel falls to the floor under its burst ([[Inferno and Vortex Are Bought or Found, and Recruits Roll Their Kit]]).

## On a mission

Every soldier on one of [[Operations]]' missions goes down as who they are, alone or in a Company: the player, their
crew beside them, and each commander of a shared mission with theirs ([[The Shared Mission]]). The rules keep one
soldier to each body, so whoever a player goes on as in Last Stand has their own.

- `shared/crew/muster.ts` reads the crew, and `fieldRecord` (`shared/crew/starfarer.ts`) is what is sent of each.
- First Responder and the Rescue drill shorten a revive and a lift, Quartermaster the opening of a camp's supplies.
  Light Footed and Careful Return let a soldier walk nearer to a guard in a crouch.
- Scavenger takes a quarter more from the ammo enemies drop ([[Scavenger Takes a Quarter More From Dropped Ammo]]).
- The intro's recruit has traits and no drills, limbs or perks.

| What does less there | Why |
| --- | --- |
| What is about stamina, Second Wind or a perk, for a squadmate nobody plays | They spend no stamina and heal by a rule of their own |
