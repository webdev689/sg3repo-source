---
type: system
status: live
code:
  - crates/mission/src/vehicle.rs
  - crates/mission/src/fire.rs
  - crates/mission/src/vehicle/balance_tests.rs
  - crates/mission/src/vehicle/drive.rs
  - crates/mission/src/vehicle/leaves.rs
  - crates/mission/src/conquest/armour/pilot.rs
  - crates/mission/src/conquest/armour/route.rs
  - crates/mission/src/conquest/armour/route/wheels.rs
  - crates/mission/src/vehicle/road.rs
  - crates/mission/src/vehicle/turret.rs
  - crates/mission/src/vehicle/gunner.rs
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
  - client/src/mission/arms/repairTool.ts
  - client/src/mission/crew/trooper.ts
  - client/src/game/heldTrack.ts
  - client/src/page/heldSound.ts
  - tools/stargrim/derive_meerkat.py
---
# Vehicles

The Panther and the Meerkat as the owner approved them, in the shared rules, so any mission can field one. Two do: the
intro ([[The Intro's Finale]]) and every battle for command posts ([[Conquest]]). Those a commander calls down and
drives are in [[Called Vehicles]].

## How it works

- **A vehicle is part of the run** (`Run::vehicles`): its frame, whose colours it wears, its place, hull, turret and
  motion. `Run::field` puts one down. It stops shots and bodies on foot like any other solid thing.
- **How each drives comes from its approved trial**: the four-speed driveline, the shared grip, the Panther's steered
  wheels and the Meerkat's two belts (`drive.rs`). A driver of the rules' own and a player's sticks give the same
  `Controls`, so a player at the wheel needs no second model.
- **A road** is a sum of a few waves (`road.rs`), so any place on it costs a few sines and both languages lay the same
  one. A driver keeps to it with `Road::follow`.
- **On open ground**, an army crew in [[Conquest]] and a relief crew in [[Operations]] prefer a landing
  with a road their hull fits. The Panther plans forward and reverse arcs from its current heading
  ([[Adaptive Navigation]]). Its driver brakes for a corner or a change of direction. A fresh obstruction
  inside stopping distance interrupts the plan. The Meerkat can pivot and the Mastiff can step sideways.
- **A pursuit** (`pursuit.rs`) is a fight from the turret of a vehicle someone else drives. The mission's script says
  who joins (`join_chase`), who is called down (`call_down`) and when it ends. `raider.rs` drives and fights those who
  do.
- **The camera is the rules'**, outside the hull ([[Vehicles Are Only Seen From Outside]]): the shot starts from the
  same eye the player sees through, so the crosshair and the gun agree. Every shake of the view in a
  vehicle is a quarter of its full strength ([[Swings and Rides Shake the View Much Less]]).
- **Hulls are solid to each other**: `Vehicle::way_out` is the shortest way out of an overlap, and says when a ram
  lands. Raiders steer round wrecks and each other, and supplies called from orbit never land inside a hull.
- **The page draws between ticks**, so it hangs the camera from the turret itself (`boom`, `tilt`), as the rules do. An
  eye left where the last tick had it swings the hull to and fro on a fast screen.
- **A call from orbit** follows the Meerkat's page to the second
  ([[Vehicles Come Down From Orbit as the Meerkat Does]]), and `dropFrame.ts` draws it for either frame. The vehicle is
  on the field, to be seen on the HUD and shot at, only from the moment it lands.
- **The Repair Tool** (`repairs.rs`) is taken in the hand by the utility slot's key, in the gun's place, and mends the
  hull of any friendly vehicle within 2.1 m while the trigger is held
  ([[The Repair Tool Is a Utility a Starfarer Equips]]). On a mission it goes down with the soldiers whose slot holds
  it, who have no Medpatches (`Run::fill_slot`), and in the intro the ring brings it. The page's half is
  `client/src/mission/repairs.ts`: its prompts. `repairTool.ts` draws it in the hand
  ([[The Repair Tool Is Drawn in Code, and Held in One Hand]]).
- **Recruits** (`allies.rs`) run to a post, shoot at what they can see, and climb aboard. Nobody aims at them.
- **Its look**: `motorPool.ts` loads both hulls once, and `vehicle.ts` draws one as the rules posed it: springs, wheels
  or belts, lamps, dust, damage and wreck. A hull is blacker the more it is beaten. The Panther's hull is the approved
  v13 exterior. No pack holds the Meerkat, so `derive_meerkat.py` models it again from its page's source
  ([[Checking the Stargrim Builds]]). It is drawn 1.8 times its model's size, as the rules measure it (`MEERKAT_SCALE`,
  [[The Meerkat Is Slower Than the Panther and Larger Than It]]).
- **The Meerkat's hatch, sight head and wheel arms are parts of their own**. Each moves where a commander has the tank,
  and rests elsewhere.
- **A gun on open ground** (`gunner.rs`) is a commander's from beside the hull, E, and shoots soldiers as well as hulls.
  It shares its aim and its heat with the chase's (`turret.rs`). Whoever has it has the wheel as well, and steers it
  where they like. It has the rounds a called vehicle's does ([[Vehicles Have Limited Ammo in the Field]]).
- **What harms a hull** is the armory's points, 14 to one of the hull's: a rifle does little, a frag a good deal, and
  the Kinetic strike all of a Panther. Of the vessel's ordnance the railcannon finishes any vehicle and picks one before
  a soldier, the beam follows one and is through a Meerkat in seven seconds, and the jet's rounds do little. A grenade
  of the Lobber takes up to 40, a Meerkat grenade up to 28, a shell from its cannon up to 90, and a whole tank
  of the Flamethrower's fuel some 170, about one Panther. No side's fire harms its own.
- **Aimed shots** check the nearest hull and body, then all the cover and terrain up to that contact. The 60 m
  length applies to an empty tracer. Longwatch, Rouge, Oracle and Solstice retain their own falloff and the
  target's armour. Hull damage uses the distance the shot travels to the point of impact, including elevation.
  The same contact drives the tracer, impact, damage event and hit marker. Wrecks and friendly hulls block
  a shot without taking damage.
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
- Recruits cannot fall, and nobody rides beside the gunner of one that was not called down.
- A hull road is a guide. A severed crossing or a bend too tight even with reversing can still stop a crew.
  The Panther checks a limited distance ahead. Steering lag, damage and loose ground can change the actual turn.
- How the Repair Tool goes on a mission's vehicle with a real pad or on a real phone, no one has said.
