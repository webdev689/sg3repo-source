---
type: decision
date: 2026-12-21
status: in force
---
# Riflemen Hold Their Distance Instead of Overwhelming the Player

> "Soldiers are prone to advancing a little too much, overwhelming your position"

> "Enemies flicker in place sometimes"

## What it settles

A Dorset rifleman who knows where the player is keeps his firing distance from that place, whether he still sees the
player or not. Before, a rifleman who lost sight walked straight onto the player's last known place, and a step into
cover turned him back out of it at his next thought, five times a second, his sprite turning about each time.

## Claude's calls

| Call | Why |
| --- | --- |
| Out of sight, a rifleman with a sighting (his own or a section mate's) moves as one in sight does: he closes or backs off to his firing band (12, 16 or 22 m, by rifleman) and sweeps to one side. Only a rifleman with no sighting walks to the rally point, routed around walls | One rule for a known place, seen or remembered, removes both the march onto the player and the turn back out of cover. The firing bands, the sweep and the rally were the riflemen's already, and stay as they were. |
| Measured offline, a minute standing still in the yard's middle at Siege: riflemen inside 6 m of the player went from 338 ticks to none, the nearest from 4.0 m to 14.4 m, and about-turns from 157 to 110. At Pad's start, about-turns went from 942 to 104. They fired as often as before (74 bursts against 66 at Siege, 214 against 203 at Pad) | The test `riflemen_hold_their_distance_and_do_not_turn_on_the_spot` (`crates/mission/tests/faction.rs`) holds it. The about-turns left are the sweep changing side every 4.25 s, which the riflemen did already. |

Related: [[The Hollow Orbit's Parts]], [[The Intro Stays Contained, and Its Systems Carry Over]]
