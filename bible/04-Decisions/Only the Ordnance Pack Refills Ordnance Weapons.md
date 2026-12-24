---
type: decision
date: 2026-12-24
status: in force
---
# Only the Ordnance Pack Refills Ordnance Weapons

Moving on from the airstrikes:

> "Now lets move onto a seperate set of ordiences.
>
> Boostpack is already developed
> Ordience Pack grants ordience weapons more ammo sense ammo packs/drops dont effect ordience weapons
>
> Next ordience weapon is the Flamethrower"

## What it settles

- The next set of ordnance is what the player carries. The Boost Pack is developed, as the game has it.
- The Ordnance Pack is a new piece of ordnance. It gives ordnance weapons more ammo.
- Ammo packs and ammo drops do nothing for ordnance weapons.
- The Flamethrower is an ordnance weapon, and is developed next
  ([[The Flamethrower Is an Ordnance Weapon, in Full Detail]]).

## Where the game stands

The game already keeps the second rule. Field supplies, the Ammo Crate and the ammo that enemies drop fill only the
commander's own guns, and the Gatling has its one magazine and no way to get more (`crates/mission/src/armory.rs`,
`crates/mission/src/loot.rs`). The Ordnance Pack is what the Gatling has been missing too.

## Claude's calls

Each is the owner's to change. They are what the Flamethrower's private page on claude.ai was built with.

| Call | Value |
| --- | --- |
| What it looks like | A dark blue backpack with four lit tanks and gold bands, worn as the Boost Pack is |
| How it arrives | As the Gatling and the Boost Pack do: a beacon is thrown, and the delivery link brings it down |
| What it holds | Four refills. The display shows how many are left |
| A refill | One press and 1.25 seconds with the weapon lowered. It fills every spare tank at once |
| When it says no | The spares are full, or the pack is empty. Nothing is used up |
| At a supply crate | The player is told the crate doesn't fit the Flamethrower, and keeps what they have |

Whether it can be worn with the Boost Pack, and what it gives the Gatling, are in
[[What the Flamethrower Still Needs Settled]].

Links: [[Ordnance Takes Its Numbers From Helldivers 2]],
[[Each Ordnance Is Developed Before Any Is Integrated]], [[Enemies in the Intro Rarely Drop Ammo]]
