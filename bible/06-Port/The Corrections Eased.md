---
type: pick
status: ported
area: architecture
from:
  - client/src/player/settle.ts
  - client/src/player/player.ts
commit: 22d1dc55bfac06a3a84378ba83d5f8e4fb7b4dcd
---
# The Corrections Eased

No Shores' page draws the player's own body, the camera with it, gliding over the room's corrections
([[What No Shores Already Has Comes Over Whole, Without Asking]]).

## What comes over

- **The tick before moves with a correction** (`settledPlayer`): a correction that lands on the last tick moves the
  tick before with it, so the body drawn between them never jumps ([[Prediction]]).
- **The body drawn where the link draws it, the camera with it** (`shownBody`) ([[Prediction]]).

## What stays behind

- The corrections held until the next tick (`Corrections`): Stargrim's link corrects at the room's word.
- The dress passed on to everyone else, and every piece of No Shores' own dress: Stargrim draws no dress
  ([[Space Combat Goes, and the Codebase Is Cleaned Up for the Turn]]).
