---
type: decision
date: 2026-12-21
status: in force
---
# The Intro Stays Contained, and Its Systems Carry Over

> "Got it. So one thing im really hoping doesnt happen is that the intro mission becomes a contained area and as we
> build new systems, things dont carry over how they should"

> "I mean, yes. The intro is more of a contained experienced"

> "Do it all"

## What it settles

The intro, The Hollow Orbit ([[The Hollow Orbit's Parts]]), is a contained experience: its map, its steps, its script
and its scripted moments are its own. Every system it uses carries over to the missions after it: the guns, the
armory and the Honorblade ([[The Armory and the Honorblade]]), grenades, foes and their pathing, loot, orbital support,
movement and traversal, outfits, and the HUD, pause and inventory.

A shared system never asks which of the intro's steps the run is at. The mission tells each system what it wants, and
the intro does so from its own script, as each mission after it will from its own.

"Do it all" answered Claude's plan:

1. This rule, which Claude checks every ChatGPT pull request against
   ([[Integrating a ChatGPT Pull Request]]).
2. A check that a shared system gains no new tie to the intro's steps ([[Running the Checks]]).
3. Untie what is tied already, one system to a pull request, with the game playing as before.
4. A test mission that runs the systems with none of the intro's code.

## Claude's calls

| Call | Why |
| --- | --- |
| The check counts, in each file of the rules and the page, each `Step::` and each step compared by name or looked up; a file's count may only fall | Those are the ways a system asks for the intro's step; counting stops new ties without blocking work while the old ones are untied. |
| The intro's own files are its table of steps (`tables.rs`, `rules/mission.ts`), its script (`steps.rs`) and its scripted pilot (`agreement.rs`) | They are the intro, so they name its steps freely. |
| The untying goes grenades, loot, orbital support, foes, movement, then the HUD and the menus, after ChatGPT's open pull requests are in | It starts with the smallest systems, and it touches the files ChatGPT is changing. |
| The game must play exactly as before: the scripted pilot's fingerprint (`crates/mission/agreed.txt`) stays as it is | The fingerprint covers every tick of the whole campaign, so an untying that changes play shows at once. |
