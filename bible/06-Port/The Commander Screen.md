---
type: pick
status: ported
area: interface
from:
  - client/src/game/characters/characterScreen.ts
  - client/src/game/characters/characterNodes.ts
  - client/src/game/characters/slotWords.ts
  - client/src/game/characters/slotFigures.ts
  - client/src/game/characters/characterScreen.test.ts
  - client/src/game/characters/slotWords.test.ts
  - server/accounts/slots.ts
  - server/accounts/migrations/20261126003000_character_slots.sql
commit: 2340a9c554595db03ebe50bafe4c38b51cdfcaba
---
# The Commander Screen

No Shores' character selection at the title, asked for by the owner
([[Four Separate Commander Slots Are Chosen at the Title]]). How it works here: [[The Commander Slots]].

## What comes over

- Four slots an account, listed beside the chosen one at full height; an empty slot offers a new character.
- The slot last played is chosen first.
- Choosing by moving, playing by a second press, and Delete held for two seconds with what it loses said.
- The room is joined with the slot in the ticket, so only the accounts say whose file it plays.
- Accounts that do not answer say so, with a way to try again and the way back always open.

## What is better

- **One frame.** The screen is the pause menu's frame, plates, hangar and banner glyphs, with one short style of its
  own for the layout.
- **One state.** The game sends the page the whole screen as one message, and a class of its own decides what a choice
  does; the page keeps only the hold.
- **No table of characters.** A slot is a save under its own name, so an account needs no row for one.
- **Alone too.** A player with no accounts has the same four slots in the browser's own store.

## What stays behind

- The shared vault, the test room, prestige and the houses, and Discord's sign-in (since brought over,
  [[Discord Sign-In and the Account's Own Acts]]).
- No Shores' look, its words for places, and its painted figures.
