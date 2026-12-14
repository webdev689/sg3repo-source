---
type: system
status: live
code:
  - crates/flight/src/lib.rs
  - crates/flight/src/frame.rs
  - crates/flight/src/craft.rs
  - crates/flight/src/weapons.rs
  - crates/flight/src/targets.rs
  - crates/flight/src/step.rs
  - crates/flight/src/layout.rs
  - crates/flight/src/agreement.rs
  - crates/flight/tests/agree.rs
  - crates/flight/agreed.txt
  - crates/flight-wasm/src/lib.rs
  - crates/xtask/src/flight_ts.rs
  - client/src/rules/flight.ts
---
# Flight

How a starship flies and fights: freely in every direction, arcade style, not a simulation
([[Starships Are Forged Like the Figure and Flown Freely, Arcade Style, Seen From Behind]]). It goes where it points,
and it gives the same result to the bit natively and in the page ([[The Rules Agree to the Bit]]).

## How it works

- `flight::step(world, controls)` returns the world one tick on, at the rules' tick ([[The Rules]]). The world is the
  craft, the bolts and missiles flying, the practice drones and the tick's hits. It is pure, without the standard
  library, on `libm` alone.
- World axes: x east, y north, z up. The craft's turn takes its body to the world: +X its right, +Y its nose, +Z its
  top. It starts level, facing north, gear down.
- **The controls** are forward and back, strafe, lift, yaw, pitch and roll, each -1 to 1, and boost, gear, blaster,
  missile and phaser held. An axis past its range counts as its end, one that is no number as none.
- **Turning**: each turn's rate eases toward the stick's. With the gear more than half down, turns go at 0.6 of their
  rate.
- **Thrust**: forward pushes along the nose, low or, boosted, high; back fires the retro; strafe and lift fire the
  jets. The flight assist damps the drift on each axis let go of, so the craft goes where it points. Speed has a soft
  cap: thrust never pushes past it, and speed over it bleeds away.
- **What it shows**, written each tick for the page and never read back: its engines' thrust (none, low, high), its
  twelve jets as bits (the jets of each push and turn; a turn whose rate changes fires its own), the gear's and the
  missile doors' shares down and open, and the beam's length.
- **Blasters**: held, the two guns fire by turns from their muzzles. A bolt flies straight along the nose.
- **Missiles**: held, the doors open; each launch, with the doors full open, takes one from the rack and locks onto
  the nearest drone within its reach and angle of the nose, if any. A locked missile turns toward its drone and
  bursts near it; its blast hurts each drone it reaches. Let go, the doors shut after a while and the rack reloads
  one by one.
- **Phaser**: held, a beam from the lens along the nose, stopped by the first drone in reach, which it burns. It heats
  while it fires and cools when it does not; at full heat it locks until it has cooled.
- **Drones**: six, holding still at homes ahead of where a flight starts. Shot down, one waits three seconds, then
  comes back whole. Each hit is kept for the page: a spark, a blast, a drone down, or a burn.
- The muzzles, the tubes and the lens sit where the ship's art has them ([[Ship Forge]]); a test holds the jets' names
  to the forge's.

### Its numbers

Claude's calls until the owner sets them.

| Number | Value |
|---|---|
| Turn rates, at full stick | yaw 1.9, pitch 1.7, roll 2.6 rad/s; eased at 9 rad/s² |
| Engines | low 24, high 46 m/s²; retro, strafe, lift 18 m/s² |
| Speed caps | cruise 45, boost 80, gear down 15 m/s; over the cap bleeds at 1.8 a second |
| Gear | 1.4 s down or up |
| Blasters | a bolt each 7 ticks; 190 m/s over the craft's; 1.4 s; 1 damage |
| Missiles | a rack of 4, a launch each 0.35 s, 1.6 s to reload each; 120 m/s; lock in 400 m, 25°; blast 8 m, 6 |
| Phaser | 220 m; 4 damage a second; full heat in 2 s of firing; cools to unlock at a quarter |
| Drones | 6; struck within 3 m of the middle; 10 strength; back in 3 s |

### Its API

- In the page (`client/src/rules/flight.ts`): `loadFlight()` fetches and checks `flight.wasm`; `start()` makes the
  world; `flight.step(world, held)` steps it; `readCraft`, `readBolts`, `readMissiles`, `readDrones` and `readHits`
  read it. The world is one array of numbers whose layout `cargo xtask schema` writes from the crate's.

## Limits

- One craft; no collision with anything; drones neither move nor shoot.
- Nothing lands: the gear only slows the craft.
