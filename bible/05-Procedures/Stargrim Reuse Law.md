---
type: procedure
---
# Stargrim Reuse Law

**Use the approved system wherever the feature appears.** This applies to gameplay, UI, animation, art,
audio, effects, tools, previews and ports. A missing connection is an integration task.
For every interface change, also apply [[Stargrim UI Consistency Law]].

## Before building

1. Trace the feature from its live state to the code that draws, plays or applies it. Check the game bible,
   existing call sites, approved source packs, patch history and the latest project handoff.
2. Identify the owner of the data, the implementation, its authored assets and the existing tests. Check every
   relevant view, including first person, third person, portraits, menus and mobile layouts.
3. If the source is missing, locate the approved package or ask for the exact missing input. Keep unrelated work
   moving. Leave the affected feature explicitly unavailable until its source is verified.

## During implementation

- Follow [[Consumables Follow the Medpatch in First Person]] for first-person consumables.
  Compare the approved carry timing and the weapon movement with each new sprite.
- Fix the connection at the source. Share or extract the original implementation. Keep one authoritative definition
  for each rule, renderer, animation, rig, timing, palette and progression curve.
- Preserve authored poses, directional frames, hand placement, expressions, effects and attachment points.
  Use a thin adapter only to translate data or coordinates. Document each lossy conversion.
- Read the controlled actor's live state. Keep owner, active character, spectator and selected roster slot distinct.
  Preserve unknowns on older saves. A display must never create a medical result, reward or character identity.
- Keep fixtures isolated. A preview may supply a test roster or recorded input. It must run the production
  implementation. Keep alternate renderers, substitute graphics and demo-only rules out of the review path.
- For genuinely new behavior, extend the owning system. Replacing or bypassing approved work requires the
  owner's explicit direction. Record the reason and the affected views.

## Shared mission systems

For each new mechanic, check [[Conquest]], open [[Operations]], Defense and Expedition. Record where
it changes play and where it would conflict with the objective. Put the rule in the simulation and
let each mode supply its sites, limits and stakes. Use one interaction, one clock and the same live
state for the world, radio, wrist, briefing and debrief.

A room freezes the regional conditions for its squad. Only a result observed by that room can change
[[The War]]. Test a failed extraction, an interrupted objective, a returning player and a repeated
report. Keep drills local. A new assignment needs a reachable ending on every site where it can roll.

## Before approval

Use [[Stargrim Release Law]] to record the scope and preserve each approved revision outside scratch.

Name the source files and assets reused, the connection that changed and the tests run. Demonstrate a real
state change in each affected view. Compare with the approved original, including edge states and a phone-sized
viewport. Add a regression test that fails if the shared source is disconnected. Identify any unverified state.

A visual resemblance alone cannot pass review. An unverified substitute blocks sign-off.

## Starfarer reference

- The service tab and ID read the deployed member. Last Stand changes control. A spectator never replaces the lead.
- The HUD, pause portrait and ID share the field portrait, expression rules and rank painter. A whole-body sprite
  belongs in the body slot. The saved head index selects the closest authored look for older roster sprites.
- Sol Court, debrief and both experience bars read the same service ranks. A weapon's XP belongs to that weapon.
- The medical record separates live damage, prior injuries, fitted bionics and active effects. The field calculator
  supplies trait, drill and effect descriptions. Only the debrief settles new injuries and service points.
