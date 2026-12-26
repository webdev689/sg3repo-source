---
type: decision
date: 2026-12-18
status: in force
---
# The Mission Fills Every Screen

> "You can change the layout. Make the best decisions"

The owner's answer to whether The Hollow Orbit keeps ChatGPT's fixed 16∶9 picture, with bars on a phone held
upright, or fills the screen ([[Every Screen Size and Mobile From the Start]]). The owner left the layout to Claude.

## What it settles

- **The mission fills the screen**, at any size held sideways, with no bars. The title's poster and the opening film
  cover it, cut only a little at their edges, and a soft, dim copy of the picture fills what they leave. Held upright
  it is fitted, with bars ([[The Game Plays in Landscape Only]]).
- **The world** is drawn at the screen's own shape, and always shows at least all that ChatGPT's 16∶9 view shows: a
  wider screen sees more at the sides, a taller one more above and below.
- **The HUD and the touch controls** keep ChatGPT's look, words, colours and timing, and only move: each sits by the
  screen's edge or corner it sits by in ChatGPT's view, inside the safe area, at ChatGPT's size against the 16∶9 picture
  that fits the screen, so all of it fits. Whatever covers ChatGPT's whole view (a fade, a vignette, a flash) covers the
  whole screen.
- **The menus** fill the screen, sized by its shorter side.
- The mission first comes over exactly as ChatGPT built it and is held to the reference; the layout changes come
  after, on top.

## Claude's calls

| Call | Where |
|---|---|
| The picture always holds the whole 768×432: 432 high on a screen wider than 16∶9, 768 wide on a narrower one, so a 4∶3 tablet's HUD fits rather than overlapping | `client/src/mission/scene/screen.ts` |
| The title's poster and the opening film cover the screen, cut by at most 7.5% of their height at the top and the bottom or 5% of their width at each side, so the film's captions, the logo and its start stay whole; a soft, dim copy of the picture fills what is left, in place of the bars the owner saw ("I notice the title screen has black bars on each side") | [[The Screen and the Menus]], [[The Opening]] |
| The menus are sized by the screen's height, never wider than the screen | [[The Screen and the Menus]] |

Links: [[ChatGPT Builds, and Claude Integrates Its Pull Requests]], [[The Screen and the Menus]]
