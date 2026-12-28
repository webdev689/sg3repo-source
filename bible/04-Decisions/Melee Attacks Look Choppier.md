---
type: decision
date: 2026-12-21
status: in force
---
# Melee Attacks Look Choppier

> "Can we also make melee attacks more choppy, less smooth"

## What it settles

The Honorblade's attacks are drawn with fewer, longer-held poses, in first and third person alike
([[The Armory and the Honorblade]]). Only the look changes: the room's timing, contact and damage are as they were.

## Claude's calls

| Call | Why |
| --- | --- |
| Each pose holds for 66 ms: a 15 fps clock, about half of each swing's poses | The R5 art changes pose every 15–30 ms; 15 fps is a common sprite rate, and every swing still reaches its contact pose. |
| The settle after a cut and the view's pan follow the same clock; idle, walk, draw and sheathe do not | They are part of the attack; the rest is not an attack. |

Later: the view no longer follows that clock ([[Swings and Rides Shake the View Much Less]]);
[[The Honorblade Has a New Model, and Its Attacks Open Up]]; and the throws and climbs hold their pictures the
same way ([[The Climb, the Ledge and the Wrist Map Take the New Hands, and the Throws Are Choppier]]).
