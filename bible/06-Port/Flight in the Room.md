---
type: pick
status: ported
area: architecture
from:
  - crates/room/src/lib.rs
  - crates/room/src/room_kind.rs
  - crates/room/src/sea.rs
  - crates/room/src/battle.rs
  - crates/room/src/battle_at_sea.rs
  - crates/room/src/battle_views.rs
  - crates/room/src/hostiles.rs
  - crates/naval/src/fight_step.rs
  - crates/protocol/messages.fbs
  - crates/protocol/src/pack.rs
  - crates/room/src/seeing.rs
  - client/src/network/prediction.ts
  - client/src/network/snapshots.ts
  - client/src/network/shipMessages.ts
  - client/src/network/seaFight.ts
  - client/src/network/localRoom.ts
commit: 22d1dc55bfac06a3a84378ba83d5f8e4fb7b4dcd
---
# Flight in the Room

No Shores' room steps the ships at sea and their fights as it steps players ashore: one room holds both, each ship
stepped from its inputs by the same crate its page predicts it with, and the room judges what its shots strike
([[What No Shores Already Has Comes Over Whole, Without Asking]]).

## What comes over

- **One room for both** ([[The Room]]): a player joins on foot or in a ship, as their page's hello says, and the room
  steps each with its own rules, the fighter by [[Combat]], the ship by the [[Flight]].
- **The room steps every ship** from its player's inputs, with its practice drones, bolts and missiles, and judges what
  they strike, as No Shores' room judges a fight at sea; a stalled ship is stepped holding nothing, as a stalled body
  is.
- **The page predicts its own ship** with the same flight, through its WebAssembly door, and steps its inputs again
  on the room's word, as it does a fighter ([[Prediction]]); a tick's shots and hits show once, as it plays.
- **Others' ships are drawn from snapshots**, a little behind, gliding between the room's places, as others' bodies
  are ([[Testspace]]).
- **Only what changed crosses**: built on a snapshot the page holds, a pilot's world and each other's craft send only
  the numbers that changed since, with a bit set for each, as No Shores sends a `Seen` (`pack.rs`'s `masked`).
- **A ship's correction is eased** as a walker's is ([[Prediction]]).
- **The flight's fingerprint** is part of the protocol's version, as combat's is ([[Messages]]).
- **Alone, a room on a thread of its own**; online, the rooms and accounts, as the [[Testground]] has them.

## What changes

- What a ship does is the testspace's own, its numbers unchanged: its flight, lock-on, homing bolts, straight
  missiles, phaser, damage and drones. None of No Shores' sailing or naval design comes: its hulls, sails, wind,
  boarding, hostiles' crews or fleets.
- Each pilot's drones are their own, stepped inside their world: a ship hits only its own practice drones
  ([[What a Blow or a Shot Can Hit]]).
- The numbers that changed go exact, as eight bytes each, not packed small as No Shores' are: the page predicts a
  world to the bit.
- A ship's inputs ride in a vector of their own beside a walker's; a message holds at most 8 of either kind.

## What stays behind

- Ships meeting: no collision, and no ship's shot reaches another, until the owner says otherwise.
- The pure presentation stays on the page, fed by the stepped state: the chase camera, the speed lines, the shots'
  effects, the readout and the sounds to come ([[Testspace]]).
