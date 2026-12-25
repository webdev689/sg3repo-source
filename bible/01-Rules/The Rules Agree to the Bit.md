---
type: rule
status: in force
---
# The Rules Agree to the Bit

The rules give the same result to the bit wherever they run: in the room, and as WebAssembly in every browser. The
rules are every crate that steps the game: the mission ([[The Hollow Orbit's Parts]]), at [[The Rules]]' tick.

They use addition, subtraction, multiplication, division and square roots, which every machine rounds the same, and
`libm` for any other maths, with its `arch` feature off. They read no clock, no random number and nothing of their
platform; time is counted in ticks. Controls are held to range where they enter. No hash map is walked, as its order
changes from one run to the next.

## Why

The browser predicts with the same rules the room runs. When the two agree to the bit, a prediction made with the
same inputs is never corrected, and a correction always means something real, such as another player or a lost input
([[Claude Builds the Core Architecture From No Shores, Better Than It Was]]).

## How it is checked

- The crates that step build without the standard library and depend on `libm`, the rules' crate and `crates/roots`
  alone (the crates check), so a clock, a hash map or the platform's maths does not compile in them.
- `crates/roots` uses the standard library, for the machine's own square root and nothing else. Its test holds that to
  `libm`'s to the bit over a million numbers of every size, and to one NaN for what has no root.
- Clippy refuses, across the workspace, the float methods a platform may round its own way, the float `min` and
  `max` (which zero they give for `-0.0` and `0.0` is the platform's; `clamp` is not), the clocks, and `HashMap` and
  `HashSet` (`clippy.toml`).
- The mission's agreement test steps a scripted run of the campaign and checks its fingerprint against
  `crates/mission/agreed.txt`. Its door's test checks the same through the door. The fingerprint is part of the
  protocol's version, so a page that predicts with other rules is turned away ([[Messages]]).
- The room answers each input with its run's fingerprint, and closes a page whose run came out otherwise as disagreed
  ([[Prediction]], [[The Room]]).
