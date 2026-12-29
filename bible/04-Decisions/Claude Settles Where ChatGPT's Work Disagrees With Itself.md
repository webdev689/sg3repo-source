---
type: decision
date: 2026-12-19
status: in force
---
# Claude Settles Where ChatGPT's Work Disagrees With Itself

Asked whether the pause menu's archive steps should match #56's new HUD (climb to the west recorder, follow the east
recorder's carrier) or keep their old words, the owner answered:

> "Yes. Make the best decisions"

## What it settles

- **Where two parts of ChatGPT's work disagree, Claude settles which holds** and records the call here; the owner is
  no longer asked each time ([[Integrating a ChatGPT Pull Request]]).

## Claude's calls

| Call | Where |
|---|---|
| The pause menu's archive steps say what the HUD says: climb the yellow ledge to the west recorder and hold position, follow the east recorder's carrier | `client/src/page/introObjective.ts` |
| The rules follow what the player sees: the room's ceiling is open under the Ossuary's torn roof, so a shot or frag goes up through the hole | `crates/mission/src/passages.rs`, [[First Contact]] |
| Only a change of geometry or rally order drops the foes' route, as its comments say: a pilot standing against cover roots the route on the nearest open cell | `crates/mission/src/foes/routing.rs`, [[Adaptive Navigation]] |
| A tile arriving keeps the routes made, as the tile map's comment says only a resident tile changing or leaving drops them: near foes keep their route while a far wave's tiles load | `crates/mission/src/navigation/tiles.rs`, [[Adaptive Navigation]] |
| Thirteen of the intro's lines stay as the owner typed them on the text board, where ChatGPT's #406 has other words for them | `client/src/mission/dialogue.ts`, `client/src/mission/passageDialogue.ts`, [[Using the Text Board]] |

Links: [[ChatGPT Builds, and Claude Integrates Its Pull Requests]], [[The Hollow Orbit's Parts]]
