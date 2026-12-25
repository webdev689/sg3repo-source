---
type: system
status: live
code:
  - crates/mission/src/vehicle.rs
  - crates/mission/src/vehicle/drive.rs
  - crates/mission/src/vehicle/road.rs
  - crates/mission/src/pursuit.rs
  - crates/mission/src/pursuit/raider.rs
  - crates/mission/src/repairs.rs
  - crates/mission/src/allies.rs
  - client/src/rules/vehicles.ts
  - client/src/mission/vehicles/motorPool.ts
  - client/src/mission/vehicles/vehicle.ts
  - client/src/mission/vehicles/dropFrame.ts
  - client/src/mission/vehicles/pursuitWorld.ts
  - client/src/mission/scene/rideCamera.ts
  - client/src/mission/scene/rideHud.ts
  - client/src/mission/repairs.ts
  - client/src/mission/crew/trooper.ts
  - client/src/game/heldTrack.ts
  - client/src/page/heldSound.ts
  - tools/stargrim/derive_meerkat.py
---
# Vehicles

The Panther and the Meerkat as the owner approved them, in the shared rules, so any mission can field one. The intro was
the first that did ([[The Intro's Finale]]). Those a commander calls down and drives are in [[Called Vehicles]].

## How it works

- **A vehicle is part of the run** (`Run::vehicles`): its frame, whose colours it wears, its place, hull, turret and
  motion. `Run::field` puts one down. It stops shots and bodies on foot like any other solid thing.
- **How each drives comes from its approved trial**: the four-speed driveline, the shared grip, the Panther's steered
  wheels and the Meerkat's two belts (`drive.rs`). A driver of the rules' own and a player's sticks give the same
  `Controls`, so a player at the wheel needs no second model.
- **A road** is a sum of a few waves (`road.rs`), so any place on it costs a few sines and both languages lay the same
  one. A driver keeps to it with `Road::follow`.
- **A pursuit** (`pursuit.rs`) is a fight from the turret of a vehicle someone else drives. The mission's script says
  who joins (`join_chase`), who is called down (`call_down`) and when it ends. `raider.rs` drives and fights those who
  do.
- **The camera is the rules'**, outside the hull ([[Vehicles Are Only Seen From Outside]]): the shot starts from the
  same eye the player sees through, so the crosshair and the gun agree.
- **Hulls are solid to each other**: `Vehicle::way_out` is the shortest way out of an overlap, and says when a ram
  lands. Raiders steer round wrecks and each other, and supplies called from orbit never land inside a hull.
- **The page draws between ticks**, so it hangs the camera from the turret itself (`boom`, `tilt`), as the rules do. An
  eye left where the last tick had it swings the hull to and fro on a fast screen.
- **A call from orbit** follows the Meerkat's page to the second
  ([[Vehicles Come Down From Orbit as the Meerkat Does]]), and `dropFrame.ts` draws it for either frame. The vehicle is
  on the field, to be seen on the HUD and shot at, only from the moment it lands.
- **The Repair Tool** (`repairs.rs`) mends any vehicle with hull missing while Interact is held within 2.1 m of it.
  It shows in the utility slot as soon as it is carried, behind a Medpatch that would heal.
- **Recruits** (`allies.rs`) run to a post, shoot at what they can see, and climb aboard. Nobody aims at them.
- **Its look**: `motorPool.ts` loads both hulls once, and `vehicle.ts` draws one as the rules posed it: springs, wheels
  or belts, lamps, dust, damage and wreck. A hull is blacker the more it is beaten. The Panther's hull is the approved
  v13 exterior. No pack holds the Meerkat, so `derive_meerkat.py` models it again from its page's source
  ([[Checking the Stargrim Builds]]). It is drawn 1.8 times its model's size, as the rules measure it (`MEERKAT_SCALE`,
  [[The Meerkat Is Slower Than the Panther and Larger Than It]]).
- **The Meerkat's hatch, sight head and wheel arms are parts of their own**. Each moves where a commander has the tank,
  and rests elsewhere.
- **Its sound**: `heldTrack.ts` tells the page each tick which motors run and how hard; `heldSound.ts` plays each for as
  long as it is named, on a loop with no seam. A sound left out fades, so none is ever left running.

## Adding to it

| To add | Do |
| --- | --- |
| A mission with a vehicle in it | Call `Run::field` as the step begins. The scene draws, sounds and mends it with nothing more |
| Another frame | A `Frame` with its hull, size and mount, its driveline in `drive.rs`, its picture in `motorPool.ts`, its motor in `heldTrack.ts` |
| Another chase | A `Road` and a script of its own. Set the stage's `mounted` for its step |

## Limits

- The Autocannon and the Launcher types of the Meerkat only come when they are called ([[Called Vehicles]]).
- Recruits cannot fall, and a second player cannot ride along: a run is still one player's ([[The Room]]).
- A vehicle does not follow the routes that soldiers walk ([[Adaptive Navigation]]).
