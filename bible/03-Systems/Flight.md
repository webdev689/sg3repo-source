---
type: system
status: live
code:
  - crates/flight/src/lib.rs
  - crates/flight/src/frame.rs
  - crates/flight/src/craft.rs
  - crates/flight/src/weapons.rs
  - crates/flight/src/lock.rs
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
([[Starships Are Forged Like the Figure and Flown Freely, Arcade Style, Seen From Behind]], since tuned by
[[The Ship Locks On and Homes, Its Jets Only Strafe and Lift, and It Lands on One Belly Gear]] and
[[The Ship Lands on Three Smaller Gears, and Its Boost Is Faster With Camera Effects]]). It goes where it points, and it
gives the same result to the bit natively and in the page ([[The Rules Agree to the Bit]]).

## How it works

- `flight::step(world, controls)` returns the world one tick on, at the rules' tick ([[The Rules]]). The world is the
  craft, the bolts and missiles flying, the practice drones and the tick's hits. It is pure, without the standard
  library, on `libm` alone.
- World axes: x east, y north, z up. The craft's turn takes its body to the world: +X its right, +Y its nose, +Z its
  top. It starts level, facing north, gear down.
- **The controls** are forward and back, strafe, lift, yaw, pitch and roll, each -1 to 1, and boost, gear, blaster,
  missile and phaser held. An axis past its range counts as its end, one that is no number as none.
- **Turning**: each turn's rate eases toward the stick's, reaching it in about a twentieth of a second. With the gear
  more than half down, turns go at 0.6 of their rate.
- **Thrust**: forward pushes along the nose, low or, boosted, high; back fires the retro; strafe and lift fire the
  jets. The flight assist damps the drift on each axis let go of, so the craft goes where it points. Speed has a soft
  cap: thrust never pushes past it, and speed over it bleeds away.
- **What it shows**, written each tick for the page and never read back: its engines' thrust (none, low, high), its
  ten jets as bits (only a strafe or a lift fires jets: the nose's and the tail's that blow the other way, so a
  strafe right fires the left ones; the retro and the turns fire none), the gear's and the missile doors' shares
  down and open, and the beam's length.
- **The lock** (`lock.rs`): each tick the craft aims at the live drone nearest its nose, within its reach and a narrow
  angle. Held there for the lock's time, the drone is locked. The lock holds while the drone is up, within reach and
  within a wider angle of the nose; aiming at another as long locks that one instead.
- **Blasters**: held, the two guns fire by turns from their muzzles. A bolt leaves aimed at the locked drone and turns
  after it, at most at its turning rate; without a lock the two guns' bolts meet a set way ahead of the nose. A bolt
  whose drone goes down flies on straight.
- **Missiles**: held, the doors open; each launch, with the doors full open, takes one from the rack and takes the
  craft's lock, if any. A locked missile flies straight at its drone and bursts near it; one without a lock flies
  straight along the nose. Its blast hurts each drone it reaches. Let go, the doors shut after a while and the rack
  reloads one by one.
- **Phaser**: held, a beam from the lens along the nose, stopped by the first drone in reach, which it burns. It heats
  while it fires and cools when it does not; at full heat it is overheated until it has cooled.
- **Drones**: six, holding still at homes ahead of where a flight starts. Shot down, one waits three seconds, then
  comes back whole. Each hit is kept for the page: a spark, a blast, a drone down, or a burn.
- The muzzles, the tubes and the lens sit where the ship's art has them ([[Ship Forge]]); a test holds the jets' names
  to the forge's.

### Its numbers

Claude's calls until the owner sets them.

| Number | Value |
|---|---|
| Turn rates, at full stick | yaw 1.9, pitch 1.7, roll 2.6 rad/s; eased at 40 rad/s² |
| Engines | low 36, high 110 m/s²; retro, strafe, lift 30 m/s²; the assist damps at 5.2 a second |
| Speed caps | cruise 45, boost 130, gear down 15 m/s; over the cap bleeds at 1.8 a second |
| Gear | 1.4 s down or up |
| Lock | aimed within 6° and 400 m, held 0.75 s; kept within 30° and 400 m |
| Blasters | a bolt each 7 ticks; 240 m/s over the craft's; 1.8 s; 2.5 damage; turns at 3 rad/s; meet 200 m ahead |
| Missiles | a rack of 4, a launch each 0.35 s, 1.6 s to reload each; up to 150 m/s; blast 8 m, 6 |
| Phaser | 220 m; 10 damage a second; full heat in 2 s of firing; cools out of overheating at a quarter |
| Drones | 6; struck within 3 m of the middle; 10 strength; back in 3 s |

### Its API

- In the page (`client/src/rules/flight.ts`): `loadFlight()` fetches and checks `flight.wasm`; `start()` makes the
  world; `flight.step(world, held)` steps it; `readCraft`, `readBolts`, `readMissiles`, `readDrones` and `readHits`
  read it. The world is one array of numbers whose layout `cargo xtask schema` writes from the crate's. `sameWorld`
  holds two worlds to the bit in all the room sends of one.
- **In the room.** [[The Room]] steps each pilot's world with this step, from their inputs, so the room judges what
  their bolts, missiles and beam strike among their own drones; the page predicts the same world with the same step
  ([[Prediction]]). Its fingerprint is part of the protocol's version ([[Messages]]).

## Limits

- Each pilot flies among their own drones alone: no ship hits another, and none of another's shots show.
- No collision with anything; drones neither move nor shoot.
- Nothing lands: the gear only slows the craft.
