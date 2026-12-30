# Vessel firing range

The port door opposite Crew in the passage opens a private firing range. The illuminated target on the door
and the wall reader use the same interaction as Crew. A commander can visit between deployments, even on a
Company ship. First Watch points it out after Crew. Opening Operations continues the tour without a practice
requirement.

## What a visit changes

The commander stays on the vessel. The player drills as a fit Starfarer, or uses a training rig if the
roster has nobody to spare. Lane 02 issues stock weapons for the player's own Foundry. The weapons and
sights can be changed during free practice and between scored drills. Changing the selected drill, weapon or
sight clears the practice counters. Starting a drill refills the weapon and returns the aim to center.

The neighboring lane belongs to the player's crew. During the first 48 seconds of each 90-second interval,
offset by the roster, a fit recruit can already be firing when the door opens. The booking rotates through
the roster. A recruit stays for the visit unless removed from duty. Lane 01 has a teal target and its own
weapon clock. Its shots never score in lane 02. Looking across the divider engages the interlock. Turn
back and release the trigger to fire again. A late roster can fill both lanes. A reassignment or recovery
updates the participants without resetting the player's drill. Leaving the vessel closes the session.

Practice uses fresh instances of the existing mission rules, separate from the live vessel. The range reads
weapon state, discharges and sounds. It does not forward practice saves or player actions to the campaign.
No ammo, mastery, credits, wounds, faction influence, mission rewards or equipment changes carry back. The
only records are the optional tour step and local best scores by commander and drill. Leaving a drill early
discards that attempt.

## Drills

| Drill | Objective | Scoring |
| --- | --- | --- |
| Free practice | Try the fixed targets at 7, 12 and 20 meters. | Count shots, hits, centers and accuracy without a timer. |
| Dead center | Take ten shots in 40 seconds. | 100 for the inner 35% of the radius, 50 elsewhere on the plate. A miss spends a shot. |
| Crossfire | Follow a moving plate for 25 seconds. | Hits start at 50. Each consecutive hit adds 10 up to 100 per hit. A miss resets the streak. |
| Split second | Find the diamond in twelve two-second waves. | A diamond adds 100. A shield costs 75 down to a score of zero. A hit ends the wave. |

Each timed drill starts with a three-second countdown. Release a held trigger before firing. A new press
on the first live tick counts. Crossfire lets you keep tracking with the trigger held between plates.
While the carrier resets, the weapon holds fire and the streak survives. Split second shows the diamond
four times in each position. Each retry shuffles the order. Release the trigger between decisions.

Pausing, leaving the tab or losing mouse capture stops the clock. Disconnecting the controller during
a drill also pauses it if that was the active input. Results show the score, elapsed time, accuracy and
personal best alongside ring counts, peak streak or the outcome of each type of decision.

## Controls

| Action | Keyboard and mouse | Controller | Touch |
| --- | --- | --- | --- |
| Enter | E or click the door | A | Tap the door |
| Look | Mouse or arrow keys | Right stick | Drag |
| Aim and fire | Right and left mouse buttons, or K and J | LT and RT | Hold Aim and Fire |
| Reload or vent | R | X | Reload or Vent |
| Return to practice from results | R | X | Practice |
| Cycle drills | Q | LB | Drill |
| Cycle weapons | G | Y | Gun |
| Cycle sights | T | RB | Sight |
| Start, stop or retry | E | A | Start, Stop or Retry |
| Pause | Esc or P | Menu | Pause |
| Return to the door | X | B | Deck |

The source for the door is [rangeDoor.ts](../../client/src/mission/keel/rangeDoor.ts). The visit belongs to
[firingRange.ts](../../client/src/game/firingRange.ts).
[rangeSession.ts](../../client/src/game/rangeSession.ts) owns the practice runs and
[rangeDrills.ts](../../client/src/game/rangeDrills.ts) owns the courses, target geometry and records.
