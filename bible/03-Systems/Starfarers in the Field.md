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
---
# Starfarers in the Field

What a soldier's traits, drills, bionic limbs and passing effects do on a mission, and what the perks of their gun do
([[Training, Injuries and Bionics Are Wired In, and Every Trait and Perk Works]]). How they come by drills, limbs and
effects is in [[The Crew Between Missions]].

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

## On a mission

Every soldier on one of [[Operations]]' missions goes down as who they are, alone or in a Company: the player, their
crew beside them, and each commander of a shared mission with theirs ([[The Shared Mission]]). The rules keep one
soldier to each body, so whoever a player goes on as in Last Stand has their own.

- `shared/crew/muster.ts` reads the crew, which the room asks the accounts for, and `fieldRecord`
  (`shared/crew/starfarer.ts`) is what the rules are given of each.
- First Responder and the Rescue drill shorten a revive and a lift, Quartermaster the opening of a camp's supplies.
  Light Footed and Careful Return let a soldier walk nearer to a guard in a crouch.
- The intro's recruit has traits and no drills, limbs or perks.

| What does less there | Why |
| --- | --- |
| The Scavenger perk | The one container there is, a camp's supplies, fills the gun already |
| What is about stamina, Second Wind or a perk, for a squadmate nobody plays | They spend no stamina and heal by a rule of their own |
| A weapon's bought upgrades | The rules do not read them on any mission yet |
