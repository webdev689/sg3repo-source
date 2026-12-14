---
type: system
status: live
code:
  - crates/combat/src/lib.rs
  - crates/combat/src/arms.rs
  - crates/combat/src/blade.rs
  - crates/combat/src/rifle.rs
  - crates/combat/src/aim.rs
  - crates/combat/src/layout.rs
  - crates/combat/src/agreement.rs
  - crates/combat/tests/agree.rs
  - crates/combat/agreed.txt
  - crates/combat-wasm/src/lib.rs
  - crates/xtask/src/combat_ts.rs
  - client/src/rules/combat.ts
---
# Combat

Each player's weapons and look, stepped by whole ticks with [[The Walker]], so the room and a page step a fighter
alike: the room judges every player's ([[The Room]]) and each page predicts its own ([[Prediction]]), as No Shores'
`combat` crate does ([[What No Shores Already Has Comes Over Whole, Without Asking]]). What it does is the testground's
own, as it played in the page, its numbers unchanged ([[Testground]], [[Weapon Feel]]).

## How it works

- **A fighter** is a walker's body and its arms. `combat::step(&fighter, &controls, &blocks)` steps the body first,
  keeping it where it was when the next would not be finite, then the arms, with the look's bearing and whether the
  body runs. Every time in it is a count of ticks, so nothing drifts between a room and a page.
- **The hands** (`arms.rs`): the weapon wanted, the last drawn, the one in hand and the one moving, drawn or
  holstered over its frames (the blade's 8, the rifle's 5, six ticks each). A weapon's own key, the ready key and the
  panel's choice ask for one; the next waits for the holster. A click with empty hands draws the last weapon, and is
  kept until it comes.
- **The blade** (`blade.rs`): a swing of 45 ticks over five strike frames, its blow landing at tick 18; held, the
  swings chain round its three ways, and a press in a swing's follow-through swings again; still for 60 ticks, the
  chain starts over.
- **The rifle** (`rifle.rs`): a round shows on the tick the trigger lets it go, a shot's frames five ticks each; held,
  the fire pulls again as each round settles; twelve rounds, changed over 114 ticks.
- **The aim** (`aim.rs`): held on the rifle, it rises to the sights over 20 ticks, and a run or a reload drops it. The
  look's bearing is wrapped, and its tilt held to 1.4 radians either way.
- **What a tick did**: a blow landed, a round shown, the trigger pulled, for the page's effects and sounds. Who a blow
  or a shot reaches is the room's to ask, where it steps each player; until the owner answers
  [[What a Blow or a Shot Can Hit]], they reach no one.

### Its API

- Natively: `Fighter { body, arms }`, `Arms::STOWED` (empty hands, the rifle loaded), `combat::step`; the arms read
  back through `ready()`, the blade's swing, the rifle's frames and the aim.
- In the page (`client/src/rules/combat.ts`): `loadCombat()` fetches and checks `combat.wasm`;
  `combat.setCourse(blocks)`; `armed(body)` makes a fighter of a walker's body; `combat.step(fighter, held)` steps it,
  leaving the one handed in as it was; `combat.fill(fighter)` writes what a fighter the page did not step reads as,
  what its tick did aside; `readArms(fighter)` reads the hands, the swing, the rifle, the aim and what the tick did;
  `sameBits(one, other)` compares two fighters' state to the bit.

## Agreement and the door

- `layout.rs` lays the arms (26 numbers) after the body's 23, and the arms' controls (8) after the walker's 6, as
  64-bit floats. What a tick did is written for the page and never read back. Arms with a number they cannot hold, a
  look out of range or more rounds gone than the magazine holds are refused where they enter.
- `agreement.rs` scripts the arms through every way they move: drawn, swung and chained, fired, held, reloaded mid-shot,
  aimed with the look turned and tilted, put away and wanted outright. Its fingerprint is pinned in
  `crates/combat/agreed.txt`, and is part of the protocol's version ([[Messages]]).
- `combat-wasm` is the page's one door to the walker and combat: it exports `reserve`, `release`, `combat_step`,
  `combat_fill`, `combat_course` and `combat_layout`, and imports nothing ([[The Doors Import Nothing]]).
  `cargo xtask wasm` builds it as `generated/wasm/combat.wasm`, and `cargo xtask schema` writes its layout and
  agreement for TypeScript (`combatLayout.ts`, `combatAgreement.ts`). The page's tests drive the walker's script and
  sweep and combat's script through it to their pinned fingerprints. Another walks a fighter onto the chest-high block,
  then drives combat's script, as the page's own messages, through the room's WebAssembly, and holds each snapshot's
  fighter to the page's, to the bit.

## Limits

- Blows and shots reach no one yet ([[What a Blow or a Shot Can Hit]]).
- A draw's frame time and the magazine's twelve rounds are placeholders ([[Testground]]).
