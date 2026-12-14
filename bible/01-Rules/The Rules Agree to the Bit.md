---
type: rule
status: in force
---
# The Rules Agree to the Bit

The rules give the same result to the bit wherever they run: in the room, and as WebAssembly in every browser. The
rules are every crate that steps the game: [[The Walker]], [[Combat]] and [[Flight]], at [[The Rules]]' tick.

They use addition, subtraction, multiplication, division and square roots, which every machine rounds the same, and
`libm` for any other maths, with its `arch` feature off. They read no clock, no random number and nothing of their
platform; time is counted in ticks. Controls are held to range where they enter. No hash map is walked, as its order
changes from one run to the next.

## Why

The browser predicts with the same rules the room runs. When the two agree to the bit, a prediction made with the
same inputs is never corrected, and a correction always means something real, such as another player or a lost input
([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]).

## How it is checked

- The crates that step build without the standard library and depend on `libm` and the rules' crate alone (the
  crates check), so a clock, a hash map or the platform's maths does not compile in them.
- Clippy refuses, across the workspace, the float methods a platform may round its own way, the float `min` and
  `max` (which zero they give for `-0.0` and `0.0` is the platform's; `clamp` is not), the clocks, and `HashMap` and
  `HashSet` (`clippy.toml`).
- Each crate's agreement test steps a scripted run that drives every way it acts and a seeded sweep of states far from
  it, and checks their fingerprint against its own `agreed.txt`. Its door's test checks the same through the door. The
  walker's and combat's fingerprints are part of the protocol's version, with the course the room steps them on, so a
  page that predicts with another walker or other combat is turned away ([[The Walker]], [[Combat]], [[Messages]]).
- A page's test drives combat's agreement, as the page's own messages, through the room's WebAssembly from the
  course's start, and holds each snapshot's fighter to the page's combat stepping the same controls, to the bit
  ([[The Room]]).
