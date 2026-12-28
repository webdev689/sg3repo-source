---
type: decision
date: 2026-12-28
status: in force
---
# Swings and Rides Shake the View Much Less

> "I want to remove the excessive screen shake with melee attacks and vehicles."

Asked how much should be left, the owner chose, of only the big hits, none at all, and all of it softer:

> "Keep all of it, much softer"

## What it settles

- A swing of the Honorblade still leans the view, about a quarter as far as it did.
- The view leans smoothly. The blade itself stays choppy ([[Melee Attacks Look Choppier]]).
- In a vehicle every shake stays, at about a quarter of its strength. The intro's Panther chase counts as a ride.
- On foot the kick of a gun, explosions and being hit shake the view as they did.

## Claude's calls

Each is the owner's to change.

| Call | Value |
| --- | --- |
| The share that is left, of a swing and a ride alike (`SOFT` in `rideCamera.ts`) | 25% |
| What a ride's share takes in | All that **Camera shake** governs in a vehicle: bumps, guns, hits, strikes nearby, and the Mastiff's steps, run and jump |
| A Panther's driving camera | It leans into turns and drops back with speed as it did |
| The time the view takes to catch up with the blade | About a tenth of a second |

Links: [[The Honorblade Has a New Model, and Its Attacks Open Up]], [[The Armory and the Honorblade]],
[[Called Vehicles]], [[Vehicles]], [[Firing Shakes the View a Little Less, the Gatling Least]]
