---
type: pick
status: ported
area: architecture
from:
  - crates/protocol/messages.fbs
  - crates/room/src/players.rs
  - crates/room/src/inputs.rs
  - crates/gear/src/cosmetics.rs
  - client/src/player/settle.ts
  - client/src/player/player.ts
commit: 22d1dc55bfac06a3a84378ba83d5f8e4fb7b4dcd
---
# Others' Dress and the Corrections Eased

No Shores' room passes each player's dress on to everyone else, and its page draws the player's own body, the camera
with it, gliding over the room's corrections
([[What No Shores Already Has Comes Over Whole, Without Asking]]).

## What comes over

- **The dress, passed on as the page wrote it** (`Dressed`): held to a size, shown at once the first time and then at
  most once every 60 ticks, a change sooner waiting its turn and the last sent the one shown, and refused when it is
  not one a page writes ([[The Room]], [[Messages]]).
- **The tick before moves with a correction** (`settledPlayer`): a correction that lands on the last tick moves the
  tick before with it, so the body drawn between them never jumps ([[Prediction]]).
- **The body drawn where the link draws it, the camera with it** (`shownBody`): on the testground, which drew the
  body predicted as it stood ([[Testground]]).

## What changes

- The dress is a message of its own, sent once welcomed and when it changes, not a field in every input.
- It rides each snapshot's base as the bodies do: a snapshot holds the dresses shown since the snapshot the page holds,
  and every dress when it holds none, so the welcome carries none and a dress lost with a snapshot comes again.
- The room reads none of the dress: it checks only its size, 256 bytes rather than 4,096, and that it is printable
  ASCII, so it needs no JSON reader. The page reads another's part by part, keeping only what it knows.

## What stays behind

- The room making the dress its own from the gear worn (`gear::cosmetics::dressed`): Stargrim has no gear yet.
- The corrections held until the next tick (`Corrections`): Stargrim's link corrects at the room's word.
- Plates, titles and every piece of No Shores' own dress.
