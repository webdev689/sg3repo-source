---
type: decision
date: 2026-12-20
status: in force
---
# The Slide Carries Farther and Eases Down

> "Can you make the sliding more smooth ingame? Currently it doesnt travel far and feels stiff"

The owner's ask on Traversal v5's slide, which carried a pilot about 4.8 m in 1.25 s on a speed that dropped in steps,
locked to the heading it began on, and left a sprinting pilot crouched at its end. The owner left how to Claude.

## What it settles

- **A slide carries about 7.5 m.** It starts with a burst past a run and eases down to a jog, with no step in its speed.
  A run still covers ground faster than a run of slides.
- **It turns toward where the pilot looks**, a little at a time, so it can be steered but stays a slide.
- **Still sprinting at its end, the pilot rises into the run**; let go of sprint, and the pilot stays low, as before.
- **A jump out of a slide** keeps the slide's speed where that is the faster.
- Its length, 1.25 s, stays, so ChatGPT's first-person and third-person slide animations play as they were.

## Claude's calls

| Call | Where |
|---|---|
| The speed eases from 9 m/s to 3 m/s over the slide's 75 ticks: 7.5 m on the flat, at 6 m/s on average, under a run's 6.25 m/s, so slides one after another never outpace a run | `crates/mission/src/traversal.rs` |
| The slide turns toward the look at up to 1.8 radians a second | `crates/mission/src/traversal.rs` |
| A jump out of a slide leaves at the slide's speed or Traversal v5's 6.85 m/s, the faster | `crates/mission/src/traversal.rs` |

Links: [[The Soldier's Body and Moves]]
