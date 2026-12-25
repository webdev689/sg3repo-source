---
type: system
status: live
code:
  - crates/mission/src/ordnance.rs
  - crates/mission/src/ordnance
  - crates/mission/src/support.rs
  - client/src/platform/ordnance.ts#ordnance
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
  - tools/stargrim/ordnance_soldier.py
---
# Ordnance

What a commander calls down on a mission. They bring four pieces, picked in the Ordnance tab of
[[The Vessel's Stations]], and each has [[Ordnance Takes Its Numbers From Helldivers 2|Helldivers 2's limits]]. What is
said here is of each at its first rank. Ranks 2 to 4 give more
([[Every Piece of Ordnance Has Four Ranks, and Field Supplies Wait Three Minutes]]), from the tables in
`ordnance/ranks.rs`. A faction that holds a Frost planet waits a tenth less for every piece, and for the Fletcher to
rearm, as it does for the rest of its vessel's support (`supplies.rs`). That it holds for ordnance too is Claude's call.

## Calling one

| | Keys | Pad | Touch |
|---|---|---|---|
| Open the orbitals | Hold Q | Hold D-pad up | Tap Orbitals |
| Aim | Hold the piece's number | Hold its face button | Hold its row, and slide |
| Throw | Let go | Let go | Lift the finger |
| Put it away | Right-click, Esc or a pause | Left trigger | A pause |

The hand holds the beacon up while it aims, and the ground is marked where the harm will end. A quick press throws at
once. `QuickCall` keeps what holds it, and the rules keep the hand (`hold_beacon`), so squadmates see it raised.
Before the first mission, the intro's own calls keep their one press, and its Kinetic strike stays there
([[The Intro's Own Orbitals Stay in the Intro]]).

## The strikes

| Piece | What it does |
|---|---|
| Artillery Strike | The Fletcher drops one bomb, 3.4 s after the throw |
| Strafing Run | The Fletcher fires 156 rounds down a lane 36 m long |
| Tactical Beam | The vessel burns the ground for 8 s, following the nearest enemy |
| Orbital Barrage | Fifteen shells, in five salvos, inside 36 m |
| Walking Barrage | Five salvos of three, each 25 m further from the player |
| Railcannon | One shot at the biggest enemy within 30 m |

## The weapons and the pack

A delivery link opens where the beacon lands and builds the piece, which waits there until someone takes it with E, A or
Use. A weapon goes in the second slot, beside the commander's own gun.

| Piece | What it is |
|---|---|
| Gatling | The intro's own, with two spare magazines on a mission |
| Flamethrower | 8 s of fuel a tank and two spares, 20 m, and fire that sticks, spreads and pools |
| Lobber | Six grenades a drum and two spares, set to go off on contact or to bounce first |
| Ordnance Pack | Worn, with four refills. Each fills both spares of the weapon in the hand |

| | Keys | Pad | Touch |
|---|---|---|---|
| Refill from the pack | T | D-pad down | Fill |
| Change the Lobber's fuse | V | D-pad right | Fuse |

With a squad to order, a tap of T or of D-pad down refills, and a hold opens the orders ([[Operations]]).

Ammo crates and drops do nothing for them ([[Only the Ordnance Pack Refills Ordnance Weapons]]).

- **The rules** (`ordnance/heavy.rs`, `flamer.rs`, `fire.rs`, `lobber.rs`) keep the tanks, the drums and the pack, fly
  each drop of fuel and each grenade, and burn what they touch. The Tactical Beam's fires are the same fire.
- **The hands** come from `arms/ordnanceArt.ts`, a sheet of layers with a small set of colours, so that the dial, the
  sight glass, the hot nozzle, the numbered drum and both skins are painted live. `arms/ordnanceHeld.ts` paints them.
  The gun stands by the middle of the screen on every shape of it, so its barrel always runs to the reticle.
- **The jet** (`stream.ts`) begins at the nozzle in the hand and is one body, made of the rules' own drops of fuel.
  **The ladder sight** (`scene/heavySight.ts`) runs the rules' own flight ahead, so its bead is where a grenade lands.
- **The soldier the others see** with either weapon is in `crew/heavySoldier.ts`, and the pack on his back in
  `crew/ordnancePack.ts` ([[The Armed Soldier Stays, for Other Players to See]]).
- **The art is baked** by `tools/stargrim/derive_ordnance.py` and `ordnance_soldier.py` from the pages' own models, with
  the hands and the soldier cut from the game's sheets.
- **The sounds** are on the sheet in the group "Ordnance weapons".

## The vehicles

The Panther, the Panther Supply and the Meerkat's Autocannon, Cannon and Launcher come down in their drop frame and are
driven anywhere: [[Called Vehicles]].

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
   (`refit.rs`) and in `platform/ordnance.ts`, whose lists a test holds to the rules'.
2. Give it its work in a file of its own in `crates/mission/src/ordnance`, its clock in `clock.ts`, its picture in
   `mission/ordnance` and its readout in `strikeCue.ts`.
3. Play it with `?operation=hold&seed=3&bring=` and four pieces' ids in the address.
