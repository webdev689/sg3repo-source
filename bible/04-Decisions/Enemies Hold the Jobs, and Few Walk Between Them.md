---
type: decision
date: 2026-12-25
status: in force
---
# Enemies Hold the Jobs, and Few Walk Between Them

The owner, after playing a mission on Grim with others:

> "We played Grim Difficulty, and the only true hard part was the end transmatting out. Like Helldivers 2, there's not
> much enemy presence outside of objectives, some but not much. I really want to match how helldivers 2 handles this."

> "Please take autonomy, be as detailed as possible"

## What it settles

- A hard mission is hard at its jobs, and not only at the way out.
- Between them there are some enemies, but not many, as in Helldivers 2.
- How Helldivers 2 does it is the measure.

## What was missing

[[Drop Points and Enemy Spawns Follow Helldivers 2]] had already found that guards stand at a job there from the start.
In Stargrim none did: the machine, the cell and its cradle stood empty, eight guard posts on Grim stood between them,
and the cell was carried past almost nobody. Every pack came at the end instead.

In Helldivers 2, as its players measured it at its patch 1.001.104, a place still guarded hurries patrols by up to half
within 50 m, and less out to 150 m. The way out hurries them as well once the main job is done: from 250 m off, and by
5.4 times within 100 m.

## Claude's calls

Each is in the game ([[Operations]]), and the owner's to change. The numbers are in `sortie/level.rs` and `sortie.rs`.

| What | Call | Why |
| --- | --- | --- |
| Who holds a job | 5 on Easy, 8, 10, 12, and 14 on Grim, at the machine, at the cell and at its cradle. From Hard up a Major leads them | A guard post has 3 to 7, and a job is worth more than one |
| Posts elsewhere | 1 on Easy, 2, and 3 on Grim. It was 3 to 8 | They moved to the jobs |
| Carrying the cell | A pack comes 3 seconds after it is lifted, and every 22 seconds it is carried. None while it lies | It was the emptiest part of a mission. Setting it down to fight costs time, and not a bigger fight |
| Patrols | 4 to 8 strong, and it was 7 to 13. They come as often as before | One is met on most walks, and is not the fight |
| Calls for help | A patrol needs 5 seconds after it sees somebody, and guards 1.6 as before | A squad that deals with a patrol at once keeps it from calling |
| The way out | It hurries patrols more the nearer it is, from 250 m to 100 m, and its packs come every 12 seconds at first and every 6 at the end, not 10 and 5 | It is still the hardest minute, and no longer the only hard one |
| The landing map | A held job glows red, and the panel says that guards hold every job | Ground that looks clear and is not is what Helldivers 2's players complain of most |

Links: [[Operations]], [[Drop Points and Enemy Spawns Follow Helldivers 2]],
[[Missions Are a Horde, Met as Helldivers 2 Meets Its Enemies]], [[Open Areas Have Set Jobs, Like Helldivers]]
