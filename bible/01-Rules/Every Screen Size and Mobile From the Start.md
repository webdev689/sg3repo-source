---
type: rule
status: in force
---
# Every Screen Size and Mobile From the Start

The game and its UI work on every screen, from a phone held sideways to a wide desktop, and on mobile, from the
change that brings them, never in a later pass:

- **The game fills the screen** at the screen's own pixels, at any size and pixel ratio, and follows each resize and
  each turn of a phone ([[The Game Thread]]). Held upright, it shows the landscape picture fitted, with bars
  ([[The Game Plays in Landscape Only]]).
- **The page is the game's**: a finger never scrolls, zooms, refreshes or selects it, and it follows a phone
  browser's bars as they come and go (`client/index.html`).
- **What the game or the page shows is placed by the screen**, its size and its safe area, clear of a notch, rounded
  corners and a home bar; never by fixed pixels made for one screen.
- **Touch plays the game**: what a player does with keys, a mouse or a pad, a player on a phone can do by touch, as
  ChatGPT's mission has it ([[The Hollow Orbit's Parts]]), and every screen sees at least the mission's wide view
  ([[The Mission Fills Every Screen]]).

## Why

The owner's decision ([[The Game Is Built for Every Screen Size and Mobile From the Ground Up]]): what is built for
one screen now is built again later.

## How it is checked

- The canvas's size and the safe area the page reads, by the unit tests of `page/canvasView.ts` and
  `platform/canvasSize.ts`; the mission's layout on each shape, by those of `mission/scene/screen.ts`, its field of
  view by `mission/render/geometry.test.ts`, and a finger on each control where it is drawn, by `game/shell.test.ts`.
- At each integration, Claude opens the game in a headless browser as a phone held sideways, a tablet, a desktop
  and a wide screen, and sees it fill each without scrolling or errors ([[Integrating a ChatGPT Pull Request]]).
  CI opens a browser for the pixels' check alone ([[Running the Checks]]), and at no phone's or tablet's size yet.
