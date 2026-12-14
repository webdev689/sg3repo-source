---
type: system
status: live
code:
  - crates/walker/src/lib.rs
  - crates/walker/src/body.rs
  - crates/walker/src/step.rs
  - crates/walker/src/over.rs
  - crates/walker/src/blocks.rs
  - crates/walker/src/layout.rs
  - crates/walker/src/agreement.rs
  - crates/walker/src/course.rs
  - crates/walker/tests/agree.rs
  - crates/walker/agreed.txt
  - crates/walker-wasm/src/lib.rs
  - crates/xtask/src/walker_ts.rs
  - client/src/rules/walker.ts
---
# The Walker

How a body moves: it walks, runs and crouches, steps up and down, jumps and falls, and mantles or vaults a block in
reach. It never climbs a wall or hangs from a lip
([[The Testground Brings the Forge Over for One Human in Outfits, in Grim Sci-Fi]]). The room steps every player's body
with it, and each page steps its own again to predict it ([[The Room]], [[Prediction]]). It gives the same result to
the bit natively and in the page ([[The Rules Agree to the Bit]]).

## How it works

- `walker::step(body, controls, blocks)` returns the body one tick on, at the rules' tick ([[The Rules]]). It is pure:
  no clock, no random number, no platform maths. The crate builds without the standard library on `libm` alone.
- The world is flat open ground at height 0 and a list of blocks. A block is a footprint (x east, y south) with a top
  and an underside: at the ground for a block standing on it, over it for a slab, a floor or a roof a body walks
  under. Blocks are scanned in a list; a course of a few hundred blocks needs nothing quicker.
- The controls are forward and sideways, each -1 to 1, relative to the look's bearing (radians clockwise from north),
  and the run, the crouch and the jump held. An axis past its range counts as its end, and one that is no number as
  none, so a body never takes a NaN or an infinity from them.
- **On the ground** the body moves where the controls point, at a walk, a run or a crouch, one axis at a time, so it
  slides along a block's side. It steps up onto a block no higher than a step and follows the ground down a step;
  off a higher edge it falls. A body set down overlapping a block is pushed out the shortest way. It faces the way it
  moves.
- **The crouch** lowers the body to 1 m, its eye kept as far under its crown as standing, and slows it to the crouch's
  pace; the run does nothing while crouched. Under something too low to stand, the body stays crouched after the
  crouch is let go, and a jump there is refused. A jump from a crouch with room stands the body up as it leaves.
- **The jump** lifts the body once its feet have stood a tenth of a second after landing, so jumps cannot be chained
  without a pause; a jump held from landing lifts it on the tick they settle. It carries the body on a little faster
  than it moved. In the air it falls under a constant pull, worked exactly, so a jump's top never hangs on the tick.
  A head that meets a ceiling ends the rise there.
- **Going over a lip**: a jump pressed forward at a block whose top is within a mantle's reach of the feet vaults it
  when it is low and thin, and mantles onto it otherwise. In the air, pressing forward, the body catches a lip a little
  higher, as near its feet as a vault or as near the floor as a mantle reaches; a higher lip it falls past. A mantle
  sets the body down on the top just past the lip; a vault carries it clear past the far side. Neither goes ahead
  where the body would not fit at its end, where a block over the body leaves its head no way up to the lip, or, for
  a vault, where a taller block stands on the way. The way takes whole ticks, longer for a higher lip; a mantle rises
  before it goes over, so it never cuts the lip, and a vault arcs over it.
- **Pose**: each body reads as one of ten poses, each named by the move the forge draws for it: `idle`, `walk`,
  `run` (faster than 5.5 m/s), `crouch`, `crouch_walk`, `jump` (rising), `fall`, `land` (on its feet the tenth of a
  second it settles, after a mantle or a vault too), `mantle` and `vault`, with how far through the way it is, 0 to 1.

### Its numbers

| Number | Value |
|---|---|
| Walk, run | 4.43, 7.59 m/s |
| Crouch | half a walk, a placeholder until the owner sets it |
| Jump | 4.5 m/s up; the pull 20 m/s²; carried on at 1.05 times the ground speed |
| Body | 0.35 m radius; 1.8 m tall, eye 1.7 m; crouched 1 m tall |
| Step | 0.5 m up or down |
| Settling before a jump | 6 ticks (a tenth of a second) |
| Mantle's reach | 1.8 m over the feet, 0.15 m more in the air |
| Vault | a lip up to 1.2 m, a block up to 0.8 m deep; lands 0.2 m clear, arcs 0.2 m over the lip |
| Time over a lip | 0.2625 s and 0.231 s a metre of rise, in whole ticks |

### The course

`course.rs` holds the testground's course, which the room steps every body on: steps to walk up, a waist-high wall to
vault, a chest-high block to mantle onto, one too high to mantle, and a row of crates, north of an open field; and
`START`, where a body stands as it joins, facing north. `cargo xtask schema` writes both for the page as
`walkerCourse.ts`, which the testground draws and the room's link predicts on ([[Testground]]).

### Its API

- Natively: `standing(x, y, z, facing)` makes a body; `step(&body, &controls, &blocks)` steps it; `body.pose()`,
  `body.progress()`, `body.speed()` and `body.eye()` read it.
- In the page (`client/src/rules/walker.ts`): `loadWalker()` fetches and checks `walker.wasm`;
  `walker.setCourse(blocks)` hands it the course; `standingAt(x, y, z, facing)` makes a body; `walker.step(body,
  held)` steps it, leaving the body handed in as it was; `walker.fill(body)` writes what a body the walker did not
  step reads as, as the room's are; `readBody(body)` reads its place, facing, speed, pose, progress, eye and crouch;
  `sameBits(one, other)` compares two bodies' state to the bit, what they read as aside.

```ts
const walker = await loadWalker();
walker.setCourse([{ minX: -5, minY: -4, maxX: 5, maxY: -1, top: 1.7, bottom: 0 }]);
const held = { forward: 1, sideways: 0, yaw: 0, run: false, crouch: false, jump: true };
const body = walker.step(standingAt(0, -0.6, 0, 0), held);
readBody(body).pose; // 'mantle' at progress 0; 40 more steps carry it over, then it reads 'land' on the top
```

## Agreement and the door

- `layout.rs` lays a body (23 numbers), the controls (6) and a block (6) out as 64-bit floats. A body's last four,
  its pose, progress, speed and eye, are written for the page to read and never read back. A body with a number
  not finite, or a mode or count it cannot hold, is refused where it enters.
- `agreement.rs` holds its own course, a scripted run over it that shows every pose and goes over lips every way,
  and a sweep: rows at each edge where the walker compares, then 512 bodies and controls drawn from a fixed seed, in
  every mode, at far places and speeds. Their fingerprint is pinned in `crates/walker/agreed.txt`.
- `walker-wasm` exports `reserve`, `release`, `walker_step`, `walker_fill`, `walker_course` and `walker_layout`, and
  imports nothing ([[The Doors Import Nothing]]). It refuses a step whose next body would not be finite, so a body read
  back is always one. `cargo xtask wasm` builds it as `generated/wasm/walker.wasm`, and `cargo xtask schema` writes
  its layout and agreement for TypeScript (`walkerLayout.ts`, `walkerAgreement.ts`). The page's test drives the run
  and the sweep through the module to the pinned fingerprint. Another walks a body from the course's start onto the
  chest-high block, then drives the agreement's controls, through the room's WebAssembly and through the page's
  walker on the course, and holds each snapshot's body to the page's, to the bit.
- The pinned fingerprint and a fingerprint of the course are part of the protocol's version ([[Messages]]).

## Limits

- Flat ground only: no slopes or terrain. No climbing, hanging or shimmying.
- One course for every room.
- The crouch's pace is a placeholder.
