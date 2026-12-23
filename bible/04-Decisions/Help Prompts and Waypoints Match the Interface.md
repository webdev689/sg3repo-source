---
type: decision
date: 2026-12-22
status: in force
---
# Help Prompts and Waypoints Match the Interface

The owner's words:

> "The help ui (press to interact, etc) is still basic and not updated to our UI standards. Also give the compass
> waypoints a better design"

## What it settles

- Every prompt that says what a key does follows [[Stargrim UI Consistency Law]], in the field, on the vessel's deck
  and in Sol Court: its directory, its people and the Reyes family's photo.
- The compass's waypoints have a new design. The slim band they sit in stays as it was.

## Claude's calls

Each is the owner's to change.

| Call | Where |
|---|---|
| A prompt is the command strip's beveled plate: a raised key, what it does, then a detail, a reading and a rail | `mission/scene/prompt.ts` |
| On a touch screen the key is the outlined shape of the button it names | `mission/scene/prompt.ts` |
| Teal marks an action, amber a hint with no key | `mission/scene/prompt.ts` |
| A control has one name, the Controls list's: Drag left, Left stick | `scene/hud.ts`, `scene/rescueHud.ts`, `game/vesselHud.ts` |
| As on the wrist map, the nearest numbered station is solid and the other hollow | `mission/scene/compassPin.ts` |
| A tracked waypoint has a second frame, a threat an exclamation mark, a place without a number a target | `mission/scene/compassPin.ts` |
| A tail stands on the true bearing, and the sight takes the waypoint's color once the player faces it | `mission/scene/compass.ts` |

Links: [[The Hollow Orbit's Parts]], [[Sol Court Market Walk]], [[Breakables Use Visual Cues]]
