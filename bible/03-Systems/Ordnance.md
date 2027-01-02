---
type: system
status: live
code:
  - crates/mission/src/ordnance.rs
  - crates/mission/src/ordnance
  - crates/mission/src/support.rs
  - crates/mission/src/squad/support.rs
  - crates/mission/src/squad/support/marks.rs
  - crates/mission/src/land/flight.rs
  - client/src/mission/operations/flightGround.ts
  - client/src/platform/ordnance.ts#ordnance
  - client/src/platform/ordnancePrices.ts
  - client/src/platform/strikeSounds.ts#STRIKE_SOUNDS
  - client/src/game/quickCall.ts#QuickCall
  - client/src/game/strikeTrack.ts#StrikeTrack
  - client/src/game/heavyTrack.ts#HeavyTrack
  - client/src/mission/arms/ordnanceArt.ts#ordnanceArt
  - client/src/mission/crew/heavySoldier.ts#heavyPose
  - client/src/mission/ordnance
  - client/src/mission/ordnance/clock.ts#PIECE
  - client/src/mission/render/strikeLayer.ts
  - client/src/mission/render/strikeGround.ts
  - client/src/mission/scene/strikeCue.ts#strikeCue
  - client/src/mission/scene/strikeHud.ts#strikeHud
  - client/src/mission/scene/quickOrbitals.ts#drawOrbitals
  - client/src/mission/scene/landed.ts#drawLanded
  - client/src/mission/scene/heavySight.ts
  - client/src/page/strikeSound.ts#StrikeSounds
  - tools/stargrim/derive_ordnance.py
  - tools/stargrim/ordnance_drawing.py
  - tools/stargrim/ordnance_soldier.py
  - client/src/platform/ordnanceEmblems.ts
  - client/src/platform/ordnanceGear.ts
  - client/src/platform/ordnanceMotors.ts
  - client/src/platform/ordnancePlate.ts
  - client/src/platform/ordnanceStrikes.ts
---
# Ordnance

Commanders bring four pieces picked at [[The Vessel's Stations]]. The field has 21 choices across four ranks.
The original limits are recorded in [[Ordnance Takes Its Numbers From Helldivers 2]] and
[[Every Piece of Ordnance Has Four Ranks, and Field Supplies Wait Three Minutes]]. The current field values below
supersede those timings. The intro keeps its own two Kinetic strikes, 20 seconds apart, and its 18 s supply timer.

## Vessel previews

Operations shows the selected piece in action, even before it is unlocked. The list, loadout and squad briefing
use the same artwork. The watch and Boost gauge use its smaller cut. Kinetic strike is specific to the intro.

Each Mastiff has its own five-second film. The machine gun keeps its original demonstration. The autocannon
fires on a jump and again after landing. The siege gun fires twice from a brace. The grenadier fires two
three-round volleys. Each clip uses 75 frames from the fixed-step training range.

Only the current selection loads a film. Enlarge the preview to inspect a frame. Drag the slider, or press Up
from either button and step with Left and Right. Seeking pauses the film. Play resumes it from that frame.
Back closes the viewer and keeps the selected row. A failed preview can be retried without leaving Operations.
Steady mode and reduced motion wait for Play. The five-second loops are silent demonstrations on a training range.
Some sequences compress time or slow a landing to show the effect. Use the rank panel for mission timings.

## Unlocks

Every commander can call the Gatling, Boost pack, Field supplies and Artillery Strike from rank 1. Other pieces cost
Alloy at Operations. The price reflects what the piece can deliver at rank 1.

| Alloy | Piece | Role |
|---:|---|---|
| 10 | Ordnance Pack | Refills a heavy weapon the squad already brought |
| 15 | Flamethrower, Panther Supply | Close defense or an unarmed supply run |
| 20 | Lobber, Panther, Strafing Run | Grenades over cover, an armed squad car or repeated passes along a lane |
| 25 | All three Meerkats, all four Mastiffs, Orbital Barrage | Armored firepower or sustained area fire |
| 30 | Tactical Beam, Walking Barrage, Railcannon | Tracking fire, advancing salvos or a targeted anti-armor shot |

Ranks 2, 3 and 4 cost another 30, 50 and 80 Alloy after fitting the matching module at levels I, II and III.
Every purchase already made stays on the commander’s file. Rank 1 requires no module or commander level.
Revisit commander levels for the strongest pieces after testing their field performance.

## Field limits

Intervals below are seconds from the call. A Frost holding shortens call intervals and rearm by 10%.
A Storm holding adds one to each limited pool, including passes per rearm. The pack's refill count, vehicle stock
and Boost pack charge have their own rules.

| Piece | Rank 1 | Rank 2 | Rank 3 | Rank 4 | Capacity or effect |
|---|---:|---:|---:|---:|---|
| Gatling, Flamethrower, Lobber | 360 | 315 | 315 | 315 | Loaded, plus 2 / 2 / 3 / 4 spares |
| Ordnance Pack | 420 | 375 | 375 | 375 | 4 / 4 / 5 / 6 charges |
| Boost pack delivery | 420 | 375 | 375 | 375 | One pack at the beacon |
| Boost pack recharge | 3 | 2.5 | 2.5 | 2.25 | 14 / 14 / 12 / 12 stamina |
| Field supplies | 150 | 135 | 120 | 105 | Primary, grenades and 40 health per soldier |
| Panther | 300 | 300 | 300 | 240 | 3 calls |
| Panther Supply and all four Mastiffs | 360 | 360 | 360 | 270 | 3 calls each |
| All three Meerkats | 420 | 420 | 420 | 330 | 3 calls each |
| Artillery Strike rearm | 150 | 135 | 135 | 120 | 1 / 1 / 2 / 2 bombs |
| Strafing Run rearm | 150 | 135 | 135 | 135 | 3 / 3 / 4 / 4 runs |
| Tactical Beam | 270 | 240 | 240 | 210 | 3 / 3 / 4 / 4 calls |
| Orbital Barrage | 240 | 216 | 216 | 216 | 15 / 15 / 18 / 18 shells |
| Walking Barrage | 210 | 189 | 189 | 189 | 15 / 15 / 18 / 18 shells |
| Railcannon | 150 | 135 | 135 | 120 | Acquisition radius 30 / 30 / 40 / 40 m |

Both Fletcher payloads on one commander's wrist use one jet. Allow 15 s after a pass, or 12 s after a rank 4
strafing run. Once both racks are dry, rearm begins immediately. Asking for an empty rack also starts a rearm.
The crew works on expended racks together, so the slower of those sets the time. An unused rack has no effect.
A lone rank 4 jet carrying bombs can drop at 0 s, 15 s, 135 s and 150 s. The beam uses its own vessel timer.

## Calling one

| | Keys | Pad | Touch |
|---|---|---|---|
| Open the orbitals | Tap the Orbitals key (default Q) or hold it in Hold mode | Hold D-pad up | Tap Orbitals |
| Aim | Hold the piece's number | Hold its face button | Hold its row, and slide |
| Throw | Let go | Let go | Lift the finger |
| Put it away | Right-click, Esc or a pause | Left trigger | A pause |

In Settings → Key bindings, each keyboard preset remembers its own on-foot keys. Select an action and press
a key. If it belongs to another action, confirm the swap or cancel. Restore preset clears only the selected
preset's changes. The number row selects options while Orbitals or squad orders are open, so neither menu can
be assigned to a number.

The Ordnance menu setting applies across presets. Toggle is the default. Press the Orbitals key again to close
the list without calling anything. Hold keeps the list up until that key is released. Choosing a ready piece
closes the list in either mode. Hold the piece's number to aim and release it to throw. The intro can still arm
a beacon for a single tap of the Orbitals key. Controller and touch keep their own controls.

The hand holds the beacon up while it aims, and the ground is marked where the harm will end. A quick press throws at
once. `QuickCall` keeps what holds it, and the rules keep the hand (`hold_beacon`), so squadmates see it raised.
Opening the list takes the gun out of use and cuts a reload and its sound. A magazine already seated stays seated.
Before that point the rounds stay where they were. The list, the raised beacon and the throwing hand all keep
the gun from reloading. An empty gun can start one fresh reload when the hand is free, even with the beacon
still in flight. The room tracks this for each soldier separately. An ordnance weapon with nothing left clicks once
for each press of the trigger, however long it is held (`empty_trigger`).

Opening the list also interrupts an unfinished refill from the pack without taking a charge. The single-press
shortcut in the opening takes the gun hand even if the list never appears on screen. If a vehicle has no level
ground to land on, the beacon goes away and the call stays available.

Before the first mission, the intro's own calls keep their one press, and its Kinetic strike stays there
([[The Intro's Own Orbitals Stay in the Intro]]).

## Squad support

Use **Support** in the [[Operations]] squad orders. Aim at a visible enemy to request a strike, or aim clear
to ask for Field supplies when short. Point at a recruit to put that soldier on the radio. They choose a visible
contact of their own or a supply site. The squad reports a refused or interrupted request on the visor.

Each commander's recruits share a separate reserve of the six strike types and Field supplies equipped on that
commander's vessel. It follows the same ranks, planetary bonuses, aircraft rearm and use limits. A call leaves
the player's wrist charges untouched. Vehicle and equipment deliveries and Conquest loans stay with the commander.
One recruit can be on the radio at a time across a Company, with 18 seconds between confirmed calls.

After six seconds in the field, the recruits check every 0.8 seconds. They can request supplies for a commander
down to 40% health or below a quarter of their primary ammunition. In a fight they look for groups of four,
elites, nests and hostile vehicles. They check the spotter, target, line of sight and friendly positions again
after 0.65 seconds. A strike that passes those checks locks on the normal strike clock. Stay clear of its
warning area even after the call. A crate arrives on the field supply clock if the site remains accessible
and in the caller’s sight and range. As from the wrist, a crate left behind or already shared does not stop
another. Expeditions have no orbital support.

An AI commander calls the strikes and the Field supplies their own vessel brought, for themselves, by the same checks
and on the same channel. It spends nothing of a player's, and says nothing on the visor.

Losing the caller or disconnecting before confirmation frees the radio and costs nothing. Confirmed calls
keep their cost and cooldown through disconnects. Before firing, the squad checks the path of friendly
soldiers and vehicles, the actual impact point of each shell, and changes to a rail or beam target.
They withhold unsafe shots. A Fletcher that keeps its bomb flies on, and its warnings end. Rounds already in
flight and burning ground remain dangerous. Delayed burn kills from a recruit’s beam count for that recruit even
if they have since gone down.

## The strikes

| Piece | What it does |
|---|---|
| Artillery Strike | The Fletcher releases one bomb at 2.42 s. It hits at 3.4 s |
| Strafing Run | The Fletcher fires 156 rounds down a lane 36 m long |
| Tactical Beam | The vessel burns the ground for 8 s, following the nearest enemy |
| Orbital Barrage | Fifteen shells, in five salvos, inside 36 m |
| Walking Barrage | Five salvos of three, each 25 m further from the player |
| Railcannon | One shot at the biggest enemy within 30 m |

When a beacon locks or an army observer calls, the room plans the Fletcher's dive, attack and climbing bank.
The observer's earlier warning gives it a longer descent. The sweep covers both wings through the turn.
It includes water, steep ground, tree crowns, crystal spires, standing structures and mountains beyond the
squad's boundary. The jet holds its line through the attack. It banks clear of the beacon after the bomb pass
or after firing its last round. The bank curves the flight sideways. If clearance would require a higher
pass or steeper climb, the pilot checks the other exit and takes the lower route. A distant ridge can
steepen the approach or departure. An obstacle close to the beacon can also raise the attack.
The bomb still lands at the beacon, and the gun run still opens at 2.6 s. Each shot can travel far enough
from the raised aircraft to reach its aim. The first thing in the way still takes the hit.

The page and room append the same `AIR1` grid to the mission ground. It records high points in 16 m squares out to
512 m past the survey. The walking surface keeps its own resolution. The flight takes its position and pitch from
`ordnance/flight.rs`, and the page draws the original Fletcher at that pose. The intro keeps its scripted pass.

The room gives each jet's height at the beacon in `crossingY`. The flyby mix accounts for altitude. The first
round to finish its flight starts that lane's impact sound. Its warning remains until every round has
finished flying. The readout counts down to the guns opening, then shows rounds to fire and any still in
flight after the burst. Exhaust and wing trails follow recent positions.
A high pass leaves the ground quiet. In steady view there is no camera kick or flyby dust. Each of the four
commanders and the two armies can have a separate shadow under a low jet. Its outline follows pitch and bank,
and fades as the jet climbs.

Core / outer damage to creatures is 36 / 2.5 for a bomb, 24 / 2.5 for an orbital shell and 27 / 1.5 for a walking
shell. The walking pattern rewards lining up the salvo. Both patterns tighten by 15% at rank 4. A strafing round
does 5.5 on a direct hit and up to 1.9 as fragments. The beam does 23 / 7 per second before lingering fire.
The rail does 80 / 2 and retains its 900 hull hit. Friendly damage and the danger markings keep their own profiles.

## The weapons and packs

A delivery link opens where the beacon lands and builds the piece, which waits there until someone takes it with E, A or
Use. A weapon goes in the second slot, beside the commander's own gun.

A soldier deploys with an empty back. The Boost pack and Ordnance Pack share one place in the loadout and one
place on the soldier. Either pack can come from a squadmate. Taking a different pack replaces the one worn and
its benefits, even when it had no refills left. A weapon change, revive or reconnect keeps the pack. A new
soldier in Last Stand starts without one. The delivery timer runs separately from jump recharge.

The intro relay still fits its caller directly and remembers the pack through the combat checkpoints. It stays
behind on boarding. An old save in orbit gives no free boost, including on an Expedition where support is offline.

| Piece | What it is |
|---|---|
| Gatling | 72 rounds, 1.75 per body hit on missions and 1.5 in the intro |
| Flamethrower | 352 drops per tank, 0.10 per direct hit plus fire. Residual pressure also draws fuel |
| Lobber | Six grenades per drum with 8 core damage, set to go off on contact or to bounce first |
| Ordnance Pack | Worn, with four refills. Each adds up to two missing spares |
| Boost pack | Jump again in midair to fire the jets. The caller’s rank sets the recharge and stamina cost |

| | Keys | Pad | Touch |
|---|---|---|---|
| Refill from the pack | T, tapped | D-pad down, tapped | Fill |
| Change the Lobber's fuse | V | D-pad right | Fuse |

With a squad to order, a tap of T or of D-pad down refills, and a hold opens the orders ([[Operations]]).

One fully upgraded weapon and pack supply at most 17 magazine loads, counting the loaded one, four spares and
six pairs from the pack. Spending a charge with only one space left forfeits its second spare. A full belt and
an empty weapon trigger a normal reload without spending a charge.

Ammo crates and drops do nothing for them ([[Only the Ordnance Pack Refills Ordnance Weapons]]).

- **The rules** (`ordnance/heavy.rs`, `flamer.rs`, `fire.rs`, `lobber.rs`) keep the tanks, the drums and the pack, fly
  each drop of fuel and each grenade, and burn what they touch. The Tactical Beam's fires are the same fire.
- **The three in the hand** are drawn by the guns' kit in `tools/guns`
  ([[The Gatling, the Flamethrower and the Lobber Are Drawn in Code]]). `arms/ordnanceArt.ts` keeps each pixel as what
  it is made of and how light it is, so the counters, the dial, the fuel, the hot nozzle, the rounds in the drum and
  all seven arms are painted live. `arms/ordnanceHeld.ts` says which picture stands where, and `gatling.ts`,
  `flamethrower.ts` and `lobber.ts` paint each one's own parts. The gun stands by the middle of the screen on every
  shape of it, so its barrel always runs to the reticle.
- **The jet** (`stream.ts`) begins at the nozzle in the hand and is one body, made of the rules' own drops of fuel.
  **The ladder sight** (`scene/heavySight.ts`) runs the rules' own flight ahead, so its bead is where a grenade lands.
- **The soldier the others see** with either weapon is in `crew/heavySoldier.ts`, and the pack on his back in
  `crew/ordnancePack.ts` ([[The Armed Soldier Stays, for Other Players to See]]).
- **The art**: `tools/guns/ordnance.cjs` draws the three weapons, and `tools/stargrim/derive_ordnance.py` packs them.
  `ordnance_cels.cjs.in` draws each on a soldier, after those models. `ordnance_drawing.py` puts it in the soldier's
  own renderers, for the Gatling in `derive_field.py` and `derive_travel.py` and for the other two in
  `ordnance_soldier.py`.
- **The sounds** are on the sheet in the group "Ordnance weapons", from recordings of their own
  ([[Every Gun and Ordnance Weapon Has Recorded Sounds of Its Own]]). A Lobber set to bounce or to burst clicks apart
  from an empty one. A called vehicle's grenade and shell burst with a sound of theirs.

## The vehicles

Both Panthers, all three Meerkats and all four Mastiffs arrive in drop frames. See [[Called Vehicles]].

## With others on a mission

- **Each commander has their own four pieces**, at the ranks their own vessel was bought, with their own waits. A
  Company's strikes work side by side: two beams burn at once.
- **What a link brings lies there for whoever takes it first**, whoever called it, at its caller's rank. A weapon stays
  with its commander until another takes its place. In Last Stand it is left behind with the soldier who had it.
- **The others see and hear a commander's weapon**: it is in their soldier's hands and the pack on their back, each
  jet of fire is its own, and its sounds come from where they stand.
- **Everyone sees and hears every strike.** The other commanders have its marks, its warning to get clear and the name
  of the vessel it comes from. Only the one who called it has its readout.
- **A strike, a grenade or a fire hurts every commander alike**, the caller too. Squadmates nobody plays are spared.
- **Nests** are harmed by all of them, and never thrown or set alight. The beam seeks one only once nothing else is
  near, and the Railcannon passes over them.
- **The horde hears a strike** from 95 m. A camp whose guards are not there yet, past 170 m, does not.

## How it is made

- **The rules decide it all**: where each round, shell and slug lands, whom it harms or throws, what it breaks, digs
  and sets alight, and what a roof stops. They are the same on every machine, so a squad sees one strike. What each
  does to a building is under What breaks in [[Operations]].
- **The picture follows them.** `mission/ordnance` turns the run's `works` and its events into flames, smoke, debris,
  rounds, light and burnt ground, which the strike layer draws in the world. Scars stay as long as the ground does.
- **One clock**: `mission/ordnance/clock.ts` has when each call does what it does, for the picture, the readout and
  the sound.
- **The sounds** are on the sheet, in the group "Airstrikes and orbital fire" ([[Changing a Sound]]), and are loaded
  only on a mission whose commander brought a strike.
- **On a mission a room runs**, the pieces each commander brings come from the file the accounts keep, and a call
  crosses with their turn (`crates/company/src/turn.rs`). See [[The Shared Mission]].
- With shaking and flashing turned down there is no shimmer, no flash and no shake, and the beam does not flicker.

## Adding a piece

1. Give it the next number in `ordnance.rs`, its limit there, its ranks in `ordnance/ranks.rs`, its row in `ORDNANCE`
   (`refit.rs`) and in `platform/ordnancePrices.ts`. A test compares every price with the rules.
2. Give it its work in a file of its own in `crates/mission/src/ordnance`, its clock in `clock.ts`, its picture in
   `mission/ordnance` and its readout in `strikeCue.ts`.
3. Play it with `?operation=hold&seed=3&bring=` and four pieces' ids in the address.

## Limits

- A script used the strikes, the Flamethrower, the Lobber, the Ordnance Pack and the vehicles in the real mission,
  looked at frame by frame on a software GPU at a desktop's, a tablet's and a phone's size.
- A player has driven a called Panther, and what they reported is mended
  ([[The Squad Rides in a Called Vehicle, and It Climbs What a Soldier Can]]). No one has said yet how the rest go in a
  person's hands, how any goes with the pad's and the phone's own buttons, or how they sound in play. Their sounds are
  measured.
