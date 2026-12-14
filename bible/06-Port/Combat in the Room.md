---
type: pick
status: ported
area: architecture
from:
  - crates/combat/src/fighter.rs
  - crates/combat/src/step.rs
  - crates/combat/src/arms.rs
  - crates/combat/src/draw.rs
  - crates/combat/src/strike.rs
  - crates/combat/src/shots.rs
  - crates/combat/src/moves.rs
  - crates/combat/src/floats.rs
  - crates/room/src/stepping.rs
  - crates/protocol/src/pack.rs
  - client/src/net/prediction.ts
commit: 22d1dc55bfac06a3a84378ba83d5f8e4fb7b4dcd
---
# Combat in the Room

No Shores' room judges combat as it judges movement: a fighter steps by whole ticks with the movement rules, so the
room and a page predicting its own player step it alike, and who a blow reaches is the host's to ask
([[What No Shores Already Has Comes Over Whole, Without Asking]]).

## What comes over

- **The architecture, whole** ([[Combat]]): a `no_std` crate both the room and the page run, stepping each player's
  weapons and look by whole ticks after their walker's body, as one fighter; pinned by a fingerprint of a scripted
  run, which is part of the protocol's version; and reached by the page through one WebAssembly door that holds the
  walker too.
- **The room steps every player's fighter** from their inputs and sends it in their snapshots, their own always and
  others' as they change ([[The Room]], [[Messages]]).
- **The page predicts its own fighter** and steps its inputs again on the room's word, as it did its body
  ([[Prediction]]); others are drawn with their real weapon, swing, shot and aim ([[Testground]]).
- **A place for the room to ask** who a blow or a shot reaches, where it steps each player.

## What changes

- What combat does is the testground's own, moved from the page into Rust with its numbers unchanged: its two
  weapons, the blade's swing chain, the rifle's fire, magazine and sights, and the aim. None of No Shores' own combat
  comes: its six directions, guard and parry, Grace, statuses, stagger and foes.
- Every time is a count of ticks, where the page counted seconds; the draw's frames are fixed in Rust, not read from
  the forge's index.
- The input carries the look's tilt, an ask and the buttons as bits; the snapshot's fighter carries everything the
  arms hold, exact, and nothing they read as.

## What stays behind

- What a blow or a shot hits: nothing, until the owner answers [[What a Blow or a Shot Can Hit]].
- No Shores' combat design, as above, and its judging of hits, which waits on that answer.
- The pure presentation stays on the page, fed by the stepped state: the camera's kick, the effects, the arcs drawn and
  the sounds to come ([[Weapon Feel]]).
