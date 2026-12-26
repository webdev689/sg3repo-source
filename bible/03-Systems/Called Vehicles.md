---
type: system
status: live
code:
  - crates/mission/src/ordnance/motors.rs
  - crates/mission/src/squad/riders.rs
  - crates/mission/src/vehicle/arms.rs
  - crates/mission/src/vehicle/boom.rs
  - crates/mission/src/vehicle/condition.rs
  - crates/mission/src/vehicle/crash.rs
  - crates/mission/src/vehicle/driver.rs
  - crates/mission/src/vehicle/roam.rs
  - crates/mission/src/vehicle/seats.rs
  - crates/mission/src/vehicle/springs.rs
  - crates/mission/src/vehicle/tail.rs
  - crates/mission/src/vehicle/tumble.rs
  - client/src/game/seatControls.ts
  - client/src/game/motorTrack.ts
  - client/src/mission/mount.ts
  - client/src/mission/vehicles/cabin.ts
  - client/src/mission/vehicles/rounds.ts
  - client/src/mission/vehicles/supplyRack.ts
  - client/src/mission/scene/calledVehicles.ts
  - client/src/mission/scene/calledHud.ts
  - client/src/mission/render/wornModels.ts
  - client/src/mission/render/wornMask.ts
  - client/src/page/vehicleLoops.ts
---
# Called Vehicles

The Panther and the Meerkat's three types as a commander calls them down and drives them anywhere on a mission, each as
its private page has it ([[All the Ordnance Goes Into the Game as Its Pages Have It]]). They are pieces of [[Ordnance]]
on the hulls, models and drivelines of [[Vehicles]].

| Piece | Who it holds | Its gun | Rounds |
|---|---|---|---|
| Panther | A driver, a gunner and two riders | The roof gun: a fast round that is there at once, and it overheats | 600 |
| Panther Supply | A driver and three riders | None: a rack of 8 supplies at its back | None |
| Meerkat Autocannon | One, who drives and shoots | Six rounds a second at 150 m/s, and it overheats | 200 |
| Meerkat Cannon | One | A shell every 2.1 s, with a burst of its own | 31 |
| Meerkat Launcher | One | Lobbed rounds with the Lobber's burst, one every 0.62 s | 48 |

Nothing in the field gives one more rounds ([[Vehicles Have Limited Ammo in the Field]]).

Each can be called 3 times in a mission, 7 minutes apart ([[Ordnance Takes Its Numbers From Helldivers 2]]), is unlocked
in the Ordnance tab, and then stands in the hangar. Ranks 2 to 4 give more hull, more rounds or supplies, and a shorter
wait ([[Every Piece of Ordnance Has Four Ranks, and Field Supplies Wait Three Minutes]]).

## Getting in and driving

| | Keys | Pad | Touch |
|---|---|---|---|
| Get in, or out | Hold E | Hold A, or Y inside | Hold Use, or Out |
| Take the Panther's gun, or ride | G, or J and K | RB, or D-pad left and right | Gun, or Ride |
| Mend its hull, on foot, with a Repair Tool | F, then hold click | D-pad left, then hold RT | The utility slot, then hold Repair |
| Ride in front of a Panther Supply | G | RB | Front |
| Take from its rack, short of something | E | A | Use |
| Drive the Panther | W A S D | Left stick and triggers | Left thumb |
| Drive a Meerkat | W A S D | Left stick | Left thumb |
| Brake, slide | Space, Shift | A, X | Brake, Slide |
| Look behind, in a Panther | Q | LB | Back |
| Aim, aim closer, fire | Mouse, right button, left button | Right stick, LT, RT | Right thumb, Aim, Fire |
| Repair, while it stands | Hold X | Hold RB, or LB in a Meerkat | Fix |
| Put it back on its wheels | R | R3 | Stuck |

Beside a damaged Panther with a Repair Tool, the prompt has the pad's D-pad left take the tool out, and that is what it
does. Once the tool is out, the same button takes the left seat.

The view is always from outside ([[Vehicles Are Only Seen From Outside]]). Each gun's sight has two marks: the
crosshair is where its gunner looks, and the ring is where a round fired now would land, however the hull stands. A
Meerkat's ring turns green when they meet, and the Panther's goes.

## How it works

- **It arrives in the drop frame** (`motors.rs`, `dropFrame.ts`), timed as
  [[Vehicles Come Down From Orbit as the Meerkat Does]] says. Everyone sees the count over the place, and "Stand clear"
  if they are under it.
- **It drives in the rules** (`roam.rs`): the page's driveline over the mission's own ground, with a spring at each
  wheel, slides, jumps, rolls and dust. `crash.rs` finds what a hull meets. It breaks what a vehicle that fast would,
  pushes other hulls aside and stops at the rest.
- **It climbs what a soldier can walk up** (`drive.rs`), from a standstill and with a full crew. A low range takes over
  half of the hill off it, and its brakes hold it until its engine pulls.
- **It shows its wear** (`condition.rs`, `wornShader.ts`): mud, torn paint, bent plates, cracked glass and dead lamps,
  on the side that took the blow.
- **Its rounds are real** (`arms.rs`): each flies and drops, hits what it meets and leaves the hole its page makes.
- **The Panther Supply** ([[The Panther Supply Is a Panther Without a Turret]]) is the Panther's hull with a hatch and a
  rack in place of the turret (`supplyRack.ts`). `tail.rs` has who can reach the rack, from behind it as it stands, and
  each supply is a share of Field supplies. Whoever rides sees how many are left.
- **The Panther's windows are clear** (`cabin.ts`): through them are the seats, a soldier in each one somebody has, the
  belts of the others, the wheel as its driver turns it and the speed on the dash. Past 70 m they are dark, as the
  parked and the enemies' are.
- **The Meerkat's own parts move**: the hatch lifts for whoever walks up, the sight head turns ahead of the turret, and
  each road wheel swings on its arm.
- **Enemies fight the vehicle.** They bite and shoot the hull, which stops most of what would reach those inside.
- **The squad shares it.** Anyone can take a free seat, and everyone sees and hears it drive, fire and burn.
- **The AI squad rides too** (`riders.rs`): they get in with the commander they follow and fire the roof gun, and never
  drive ([[The Squad Rides in a Called Vehicle, and It Climbs What a Soldier Can]]).
- **Its sounds** (`motorTrack.ts`, `vehicleLoops.ts`): engine, belts, turret motor and rattle follow the load, the
  ground and the damage. The rest are on the sheet ([[Changing a Sound]]).

What the pages left open is in [[What the Vehicles Still Need Settled]]. To try one:
`?operation=hold&seed=3&bring=panther,meerkatAuto,meerkatCannon,meerkatLauncher`.
