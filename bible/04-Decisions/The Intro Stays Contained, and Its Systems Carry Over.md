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
| The check refuses, in each shared file of the rules and the page, any `Step::` and any step compared by name or looked up, under the run's name for it or the file's own. The few files that still draw the intro's moments are each held to a count that only falls ([[Running the Checks]]) | Those are the ways a system asks for the intro's step. |
| The intro's own files are its table of steps (`tables.rs`, `rules/mission.ts`), its script (`steps.rs`, `script.rs`), its map (`maze.rs`, `bounds.rs`, `passages.rs`), its objectives and scripted fights (`route.rs`, `contact.rs`, `rescue.rs`), its scripted pilot (`agreement.rs`) and the sound of its opening flight (`game/surveyTrack.ts`) | They are the intro, so they name its steps freely. |
| The mission tells a system what it wants through its stage (`crates/mission/src/stage.rs`): plain settings the run carries, such as whether the player has the controls, whether frags are issued, or which drops are set. The intro's table fills one for each of its steps, and its script plays its own moments when a system reports one (the heavy weapon called or down, the boss felled) | A system reads what it is told and never which step it is; a mission after the intro fills its own stage. |
| The rules were untied first, in one pull request with a commit for each system: loot, grenades, orbital support, foes, the Dorset sections, movement, then the script itself out of the tick, the keys and the save. The page followed in its own | One commit for each system keeps each reviewable on its own, and the fingerprint proves each played as before. |
| The page has its own stage (`platform/missionStage.ts`), with the game's own screens around a mission (the title, the crossing, the debrief and the ship's deck) and the forms a mission opens; the intro's table fills it (`platform/introStage.ts`), in the platform layer that every part of the page may import. The page's files whose job is the intro's content (its dialogue, score, orders, guidance, props, first contact, first recovery and pause objectives) are the intro's own | A shared screen or HUD reads the stage; the intro's content stays in the intro's files, where the next mission puts its own. |
| Each mission numbers its drops on its own: the stage names the mission, and the save's claims remember the mission they were made in, so another mission's pickups never hide a drop of the same number. The intro numbers its encounters by its checkpoints (`Run::encounter` in `steps.rs`). What a kill pays follows its type and rank ([[The Enemies]]) | The owner: "fix it now. Its future proofing". The intro's numbers, odds and saved claims are as they were. |
| The test mission (`crates/mission/tests/carries_over.rs`) stays at the title, where the intro's script does nothing, and sets the stage itself: an open field under the sky with enemies, frags and the field's support. An enemy hunts the player and strikes, the gun kills and the kill drops loot, a frag bursts, and a kinetic strike kills | A system that comes to depend on the intro again fails it. |
| The game must play exactly as before: the scripted pilot's fingerprint (`crates/mission/agreed.txt`) stays as it is | The fingerprint covers every tick of the whole campaign, so an untying that changes play shows at once. |
