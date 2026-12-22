---
type: decision
date: 2026-12-22
status: in force
---
# Enemy Sounds Come From the Enemy, and Reloads Are Quieter

After playing with the new recordings in, the owner:

> "Reload is a little too loud. Enemy sounds should come from the enemy, currently it's from anywhere"

The cry of a Husk or a Skitterling played in the middle wherever it stood, and every other enemy sound had a side but
no distance, fixed as it began, so it turned with the player's head.

## Claude's calls

| Call | Value | Why |
| --- | --- | --- |
| How an enemy's sound is placed | At the enemy's point in the world, heard from the player's place and look while it plays | No Shores places its world's sounds so (its `listener.ts`, `combat/worldSounds.ts`) |
| Heard whole within | 4 m, half as loud at twice that | No Shores' own, for its blows |
| A rifle, a Flicker, the Bulwark, its armor and its roar, and a blow on a vent or a door | Whole within 16 m | They warn or carry; the Bulwark's footsteps already carry so |
| A reload's share, in the player's hands | 2.1, from 3 | 3 dB quieter, between what the owner heard too low on 21 December and too loud now |

Each gun's reload has its own trim since, so that all are heard about as loud
([[The Vessel Has Its Own Theme, and Every Sound Is Checked]]).

A sound right behind the player is heard as one right ahead is, as in No Shores.

Links: [[Every Sound Is Levelled by One Rule and Held Under One Ceiling, as No Shores']], [[Changing a Sound]],
[[Porting from No Shores]]
