---
type: system
status: live
code:
  - crates/mission/src/ordnance/motors.rs
  - crates/mission/src/squad/riders.rs
  - crates/mission/src/squad/orders.rs
  - crates/mission/src/conquest/armour/relief_escort.rs
  - crates/mission/src/vehicle/arms.rs
  - crates/mission/src/vehicle/arms/flight.rs
  - crates/mission/src/vehicle/boom.rs
  - crates/mission/src/vehicle/boost.rs
  - crates/mission/src/vehicle/condition.rs
  - crates/mission/src/vehicle/crash.rs
  - crates/mission/src/vehicle/driver.rs
  - crates/mission/src/vehicle/leaves.rs
  - crates/mission/src/vehicle/roam.rs
  - crates/mission/src/vehicle/seats.rs
  - crates/mission/src/vehicle/springs.rs
  - crates/mission/src/vehicle/tail.rs
  - crates/mission/src/vehicle/tumble.rs
  - client/src/game/seatControls.ts
  - client/src/game/motorTrack.ts
  - client/src/mission/mount.ts
  - client/src/mission/vehicles/cabin.ts
  - client/src/mission/vehicles/pantherCrew.ts
  - client/src/mission/vehicles/seatedSoldier.ts
  - client/src/mission/vehicles/gunnerDeck.ts
  - client/src/mission/vehicles/mastiffSight.ts
  - client/src/mission/vehicles/pantherSeat.ts
  - client/src/mission/scene/gunSight.ts
  - client/src/mission/scene/vehicleOptics.ts
  - client/src/mission/scene/vehicleOpticsCase.ts
  - client/src/mission/scene/rideCamera.ts
  - client/src/mission/vehicles/mastiffRig.ts
  - client/src/mission/vehicles/mastiffJets.ts
  - client/src/mission/vehicles/mastiffArsenal.ts
  - client/src/mission/vehicles/mastiffGun.ts
  - client/src/mission/vehicles/mastiffHull.ts
  - client/src/mission/vehicles/mastiffMetal.ts
  - client/src/mission/vehicles/mastiffBrass.ts
  - client/src/mission/vehicles/rounds.ts
  - client/src/mission/vehicles/supplyRack.ts
  - client/src/mission/scene/calledVehicles.ts
  - client/src/mission/scene/calledHud.ts
  - client/src/mission/scene/rideHud.ts
  - client/src/platform/ordnance.ts
  - client/src/mission/render/wornModels.ts
  - client/src/mission/render/wornMask.ts
  - client/src/page/vehicleLoops.ts
  - client/src/page/mastiffSound.ts
  - client/src/page/audioBank.ts
  - tools/stargrim/derive_mastiff_voice.py
---
# Called Vehicles

Commanders can call down and drive Panthers, Meerkats and the Mastiff anywhere on a mission
([[All the Ordnance Goes Into the Game as Its Pages Have It]]). They are pieces of [[Ordnance]]
on the hulls, models and drivelines of [[Vehicles]].

| Piece | Who it holds | Its gun | Rounds |
|---|---|---|---|
| Panther | A driver, a gunner and two riders | The roof gun: a fast round that is there at once, and it overheats | 600 |
| Panther Supply | A driver and three riders | None: a rack of 8 supplies at its back | None |
| Meerkat Autocannon | One, who drives and shoots | Six rounds a second at 150 m/s, and it overheats | 200 |
| Meerkat Cannon | One | A shell every 2.1 s, with a burst of its own | 31 |
| Meerkat Launcher | One | Lobbed grenades with a lighter anti-armor charge, one every 0.62 s | 48 |
| Mastiff | One pilot | Right forearm machine gun, 12 rounds a second at 235 m/s | 240 |
| Mastiff Autocannon | One pilot | Direct fire at 195 m/s, five rounds a second | 120 |
| Mastiff Siege Gun | One pilot | Explosive shell at 125 m/s, 2.4 s cycle | 20 |
| Mastiff Grenadier | One pilot | Grenades at 34 m/s, one every 0.45 s | 36 |

Nothing in the field gives one more rounds ([[Vehicles Have Limited Ammo in the Field]]).

Each vehicle has three calls before world bonuses. Rank 2 adds 25% hull and rank 3 adds 50% stock, rounded down.
Rank 4 shortens the interval. See [[Ordnance]] for the exact timers. The armed Panther returns first, followed
by the supply carrier and walker, then the tanks. Ordinary gunfire aimed at a rider transfers 52% to the covered supply
carrier's hull and 60% to the armed Panther's hull.

In a 30 s hold from cold at 60 Hz, the roof gun fires 98 rounds, autocannon 143, cannon 15, launcher 44 and
Mastiff 171. Against a closed Meerkat, a direct cannon shell takes 90 hull, a launcher grenade 28. That gives
the cannon a 1,350 to 1,232 advantage in that window, assuming every shot hits dead center. The launcher
can spread those hits over a crowd. The first heat lock occurs at 15, 71, 33 and 47 rounds respectively for
the roof gun, autocannon, launcher and walker. The cannon cycles without heat.

## Mastiff

Choose the gun when equipping ordnance. Each variant has its own purchase, ranks and call timer. The gun
stays on the frame through delivery, pilot changes and repairs. The original machine gun keeps slot 19 and
its saved ranks. Slots 20, 21 and 22 call the Autocannon, Siege Gun and Grenadier.

- The machine gun covers a lane. Use short bursts to keep the belt moving.
- The Autocannon trades volume for direct hits against armor. Its bolt, belt and heat indicator move together.
- The Siege Gun takes a heavy shell. Plant both feet and brace to reduce spread by 90% and recoil by 80%.
  The breech slides open between shots. The counter uses the remaining load time.
- The Grenadier fires over cover. Each shot indexes the drum. Watch for `SHORT` when the round will land
  before the target. Give the gun time to cool between volleys.

The pilot moves relative to the sights. The hips turn to follow the gun, so the pilot can strafe past a doorway while
covering it. Walking speed on level ground is 6.5 m/s. A sprint reaches 10 m/s. A wall between the shoulder and
muzzle stops the round even if the barrel pokes through.

Hold Sprint while moving. The walker leans into the run and lifts both feet between strides. The cockpit
rolls a little with each footfall ([[Swings and Rides Shake the View Much Less]]). Aiming dampens the movement, and
the steady camera setting removes the extra motion.

Tap Boost with the feet down. The legs compress for a tenth of a second before the twin jets fire. A full-speed
leap carries the walker about 15 m across level ground with 4.2 m of rise. Keep firing on the way over. The gun
stays on its bearings as the knees tuck. Watch the recharge indicator for the next jump, five seconds after ignition.
The jets flare before contact and the legs absorb a normal jump. A deeper drop can still damage the hull.
A walker destroyed in the air comes straight down where it was lost.
Wait for ground contact to dismount. The pilot gets out beside the walker, on top of whatever it stands on.

Hold Brace until the brackets close around the crosshair. The feet must be down and the walker nearly still. Bracing
reduces spread by 68% and recoil by 60% on the three heat-limited guns. Holding fire
from cold locks the machine gun after 47 shots. Watch the cooling fins and heat gauge until the lock clears.

The right elbow carries the breech. The left fingers close around a fixed post behind the barrel jacket. The wrist
follows the recoiling receiver, while the barrel and bolt travel separately. The feet follow the terrain and take
the landing load. The drop, hangar and field all draw the same rig.

At rank 1 each Mastiff has 460 hull. Rank 2 raises the hull to 575. Rank 3 raises the four stocks to
360, 180, 30 and 54 respectively. Rank 4 cuts the wait between calls from six minutes to four and a half.

The machine gun pilot sees the belt beneath the heat gauge. The low-ammo warning appears at 20% remaining, or 48 rounds
on the base belt and 72 on the larger one. An empty gun shows a red sight and **NO AMMO**. The walker can
still move, brace and boost. Changing pilots, repairing the hull and taking supplies leave the count unchanged.
Each fresh drop comes with a full ammunition supply.

The drive changes pitch with speed and gun heat. The legs are silent in flight. The pilot hears a short
double clack as the count enters the last fifth of the belt, then the latch dropping open when the last round
leaves. Each projectile has one positional report. The other vehicles keep their own sounds. The page
fetches the walker's bank and builds its rig once its player has brought one, anyone in the mission calls one down or
an army has one sent to it.

The [Mastiff art and recordings](https://github.com/webdev689/sg3repo-source/tree/d764e6758cbe11cc607405c1ed34a0560c36892c/mastiff)
include the range, its source, the five original recordings and the 17 cues. The unmerged branch
`assets/mastiff-r4` holds them, so it must stay. The installer downloads only the 24 kHz bank if the asset server and
local cache both lack it. It checks the size and hash against the game table.
For offline staging, put `Stargrim-Mastiff-R4.bin` or the R4 or R3 range HTML in a cache outside the checkout.
Run `python3 -B tools/stargrim/derive.py "$CACHE" --only mastiff_voice`. This command uses local files only.

To try the walker locally, use
`?operation=hold&seed=7031&bring=mastiff,supply,artillery,boost`.

## Getting in and driving

| | Keys | Pad | Touch |
|---|---|---|---|
| Get in, or out | Hold E | Hold A, or Y inside | Hold Use, or Out |
| Open the Codex from any seat | M | View | Codex |
| Take the Panther's gun, or ride | G, or J and K | RB, or D-pad left and right | Gun, or Ride |
| Mend the hull and running gear on foot with a Repair Tool | F, then hold click | D-pad left, then hold RT | The utility slot, then hold Repair |
| Ride in front of a Panther Supply | G | RB | Front |
| Take from its rack, short of something | E | A | Use |
| Drive the Panther | W A S D | Left stick and triggers | Left thumb |
| Move and strafe in the Mastiff | W A S D | Left stick | Left thumb |
| Sprint in the Mastiff | Shift | X or left stick click | Run |
| Boost jump in the Mastiff | Space | A | Boost |
| Brace the Mastiff | C | B | Brace |
| Drive a Meerkat | W A S D | Left stick | Left thumb |
| Brake, slide | Space, Shift | A, X | Brake, Slide |
| Look behind, in a Panther | Q | LB | Back |
| Aim, aim closer, fire | Mouse, right button, left button | Right stick, LT, RT | Right thumb, Aim, Fire |
| Put it back on its wheels | R | R3 | Stuck |

The Codex shows the same map and tasks in a deployed vehicle, including a motor pool vehicle. Zoom in to see the
vehicle's diagram and hull. The mission carries on while the map is open. The vehicle coasts without driving input,
and its gun stays quiet. Close with M or Escape, View or B, or the corner cross. The opening chase has no field map.

To repair a vehicle, get out and use the equipped Repair Tool. Recovering a stuck vehicle leaves its damage in place.
Beside a damaged Panther with a Repair Tool, the prompt has the pad's D-pad left take the tool out, and that is what it
does. Once the tool is out, the same button takes the left seat. If only one rear seat is free, the
hatch shows just its key, J for the left or K for the right, or the matching D-pad direction.

The driver sees the Panther's dashboard, turning wheel and their own hands. Passengers can look out from
each occupied seat. The Panther gunner sees through the roof sight. The Meerkat has a periscope and the
Mastiff has a framed canopy. The Panther and Meerkat keep their full exterior scale and hull heading
beneath the gun. Looking across the roof reveals different parts of the armour as the turret turns.
The Mastiff pilot sees both arms on the fitted weapon. Look down to see the knees and hips beneath the cell.
A level or raised sight stays clear through a sprint, takeoff and landing.
The grip follows the moving receiver. A stride rocks the arms, the legs tuck in flight and the cell
compresses on impact. Zoom damps this movement. Steady or zero camera shake removes the extra sway.
From any seat, press V on a keyboard,
press D-pad right on a controller or tap VIEW to switch to third person. Use the same control to return.
The camera choice lasts until the game restarts ([[First Person in Every Vehicle]]).

Each gun has one crosshair where the gunner aims. Hit confirmations use the same point in both views.
Warnings about incoming fire stay around the centre of the screen. In the exterior view, side hits and airtime
appear to the left so they clear the sight at close range. A wrecked or overturned vehicle has no sight.
The tank and walker show the horizontal range to the predicted impact on the right. If a round will land short,
the range turns amber and the sight shows `SHORT` unless a higher priority warning is active.
The pitch scale comes up on zoom. A straight bar on the tank and an arc on the walker show breech progress,
low cooling reserve or a lockout. The lower panel keeps the round count and heat or loading progress visible
between shots. Bearing and elevation sit
above the phone's lower inset and dim before the panel slides away. An empty belt takes precedence
over loading or heat notices.

The first few seconds in a gun seat teach aim and fire. A hot lock or a loading breech takes the place
of the firing prompt. After the camera control, the tank and walker explain zoom and the five-degree
pitch marks. A projected short round takes priority over that lesson.

## How it works

- **It arrives in the drop frame** (`motors.rs`, `dropFrame.ts`), timed as
  [[Vehicles Come Down From Orbit as the Meerkat Does]] says. Everyone sees the count over the place, and "Stand clear"
  if they are under it.
- **It lands only where it can drive away** (`leaves.rs`): ahead or in reverse, along a clear way 10 m past its hull, to
  somewhere wide enough for it to turn. The throw is walked back toward its caller until there is such a place, and the
  wrist says so where there is none. The armies' own crews ask the same of the way they face (`deploy.rs`).
- **It drives in the rules** (`roam.rs`): the page's driveline over the mission's own ground, with a spring at each
  wheel, slides, jumps, rolls and dust. `crash.rs` finds what a hull meets. It breaks what a vehicle that fast would,
  pushes other hulls aside and stops at the rest.
- **Weight at the controls.** Called Panthers and Meerkats and their Conquest crews share the same two steps per
  tick. The first step takes the pedal and the wheel. Brake pressure builds as the front springs load. The Panther's
  front wheels, tread probes and steering share one turning circle. With the front axle in the air, turning the
  wheel moves the tyres but cannot add yaw until they touch down. The Meerkat takes longer to build a swing and
  keeps its full countersteer. A glancing hit loads the springs across the hull while it slides along the wall.
- **Ground contact.** The rules send a bit for each wheel that touches the ground (`down`, left then right from
  the nose), and the acceleration on the springs (`felt`, ahead and right). The running gear, prints and sound use
  those readings. A pivot can throw soil in opposite directions off the two tracks. A driving impact names the
  vehicle in the event. A landing keeps the heading and contact mask of the tick it was heard on. On a crest the
  planted section of each track prints the ground, even when neither end touches. A change of support starts
  a new mark. The wheels stay with the hull on the way down from the drop frame.
- **View and sound.** The outer camera follows the lean above the slope and the compression on the wheels.
  This motion fades away down the sights or with Camera shake at zero, and Steady removes it. The original gun
  bearings and driving controls still set the aim. The motor works under load before the hull gathers speed,
  and a pivot works the hydraulic drive. Hard compression sounds once across an axle. A touchdown takes the place
  of any suspension knock as that same vehicle settles. A nearby vehicle can still be heard landing.
- **It climbs what a soldier can walk up** (`drive.rs`), from a standstill and with a full crew. A low range takes over
  half of the hill off it, and its brakes hold it until its engine pulls.
- **It shows its wear** (`condition.rs`, `wornShader.ts`): mud, torn paint, bent plates, cracked glass and dead lamps,
  on the side that took the blow.
- **Its rounds are real** (`arms.rs`): each flies and drops, hits what it meets and leaves the hole its page makes.
- **The Panther Supply** ([[The Panther Supply Is a Panther Without a Turret]]) is the Panther's hull with a hatch and a
  rack in place of the turret (`supplyRack.ts`). `tail.rs` has who can reach the rack, from behind it as it stands, and
  each supply is a share of Field supplies. Whoever rides sees how many are left.
- **The Panther's crew** follows the room's occupied seats. The squad sends each rider's chair so that
  a seat change carries their face and uniform with them. Army drivers and gunners have stable appearances
  from their side until the vehicle is abandoned or taken over. From inside, only the viewer is hidden.
- **The Meerkat's own parts move**: the hatch lifts for whoever walks up, the sight head turns ahead of the turret, and
  each road wheel swings on its arm.
- **Enemies fight the vehicle.** Each side of the hull gives one creature room to strike, or two on a Meerkat
  outside story mode. All riders share that limit and one Flicker firing lane. A Minor Skitterling takes 7 hull,
  a Husk 13 and a Flicker beam 25. Rank still counts. The caller's current story setting applies to the hull
  even when someone else drives. A claw committed to the hull misses if the target dismounts. A locked beam
  strikes the first part of the vehicle in its path and stops at cover or terrain.
  Running over a Minor Husk costs 5 to 8 hull, increasing from just above 2 m/s to 11 m/s. A Skitterling costs
  62% of that. A wounded creature still counts until it dies. One continuous contact costs hull once, and contacts
  in the same tick give a single directional hit with their combined damage. A fatal impact disables the controls
  immediately, including the gun, and the wreck throws the crew clear.
  A Bulwark's warning then goes by the hull: **MOVE** until it is out of the lanes, or will be in the air on its jets
  as the blow lands, and then **CLEAR**.
- **The squad shares it.** Anyone can take a free seat, and everyone sees and hears it drive, fire and burn.
- **Squad riders** board with the commander and can take the Panther's roof gun. They leave the wheel
  free unless ordered to drive ([[The Squad Rides in a Called Vehicle, and It Climbs What a Soldier Can]]).
- **Assign a driver** while on foot. Aim down sights at your own empty, parked call from within 8 m
  and issue Regroup. A free recruit boards and escorts you. In an armed Panther a second available
  recruit can take the roof gun. In a Meerkat or Mastiff the driver also operates the gun. The supply
  carrier stays unarmed. Follow, Hold or taking back the wheel ends the assignment.
- **Its sounds** (`motorTrack.ts`, `vehicleLoops.ts`): engine, belts, turret motor and rattle follow the load, the
  ground and the damage. The rest are on the sheet ([[Changing a Sound]]).

What the pages left open is in [[What the Vehicles Still Need Settled]]. To try one:
`?operation=hold&seed=3&bring=panther,meerkatAuto,meerkatCannon,meerkatLauncher`.
