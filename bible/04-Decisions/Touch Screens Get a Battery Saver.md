---
type: decision
date: 2026-12-18
status: in force
---
# Touch Screens Get a Battery Saver

Asked whether phones should get a battery saver setting in the menus that caps the game at 30 frames a second:

> "And go ahead and add the battery saver"

## What it settles

- **The pause menu's Settings offer a Battery saver** on a phone or a tablet, off at first and kept with the other
  settings.
- **On, the game draws at most 30 frames a second.**

## Claude's calls

| Call | Where |
|---|---|
| It is offered where the screen is touched (`pointer: coarse`), phones and tablets; a computer's settings stay as ChatGPT made them. | `page/menuPauseText.ts` |
| A frame between is skipped whole, as No Shores' frame pacing skips it: the rules step by the time that passed, input is heard at the next frame drawn, and the room's link runs on its own. | `game/frames.ts`, [[The Game Thread]] |

Links: [[Performance]], [[Every Screen Size and Mobile From the Start]]
