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
  - client/src/mission/ordnance
  - client/src/mission/ordnance/clock.ts#PIECE
  - client/src/mission/render/strikeLayer.ts
  - client/src/mission/render/strikeGround.ts
  - client/src/mission/scene/strikeCue.ts#strikeCue
  - client/src/mission/scene/strikeHud.ts#strikeHud
  - client/src/mission/scene/quickOrbitals.ts#drawOrbitals
  - client/src/page/strikeSound.ts#StrikeSounds
---
# Ordnance

What a commander calls down on a mission. They bring four pieces, picked in the Ordnance tab of
[[The Vessel's Stations]], and each has [[Ordnance Takes Its Numbers From Helldivers 2|Helldivers 2's limits]].

## Calling one

| | Keys | Pad | Touch |
|---|---|---|---|
| Open the orbitals | Hold Q | Hold D-pad up | Tap Orbitals |
| Aim | Hold the piece's number | Hold its face button | Hold its row, and slide |
| Throw | Let go | Let go | Lift the finger |
| Put it away | Right-click, Esc or a pause | Left trigger | A pause |

The hand holds the beacon up while it aims, and the ground is marked where the harm will end. A quick press throws at
once. `QuickCall` keeps what holds it, and the rules keep the hand (`hold_beacon`), so squadmates see it raised.
Before the first mission, the intro's own calls keep their one press.

## The strikes

| Piece | What it does |
|---|---|
| Artillery Strike | The Fletcher drops one bomb, 3.4 s after the throw |
| Strafing Run | The Fletcher fires 156 rounds down a lane 36 m long |
| Tactical Beam | The vessel burns the ground for 8 s, following the nearest enemy |
| Orbital Barrage | Fifteen shells, in five salvos, inside 36 m |
| Walking Barrage | Five salvos of three, each 25 m further from the player |
| Railcannon | One shot at the biggest enemy within 30 m |

## With others on a mission

- **Each commander has their own four pieces**, at the ranks their own vessel was bought, with their own waits. A
  Company's strikes work side by side: two beams burn at once.
- **Everyone sees and hears every strike.** The other commanders have its marks, its warning to get clear and the name
  of the vessel it comes from. Only the one who called it has its readout.
- **A strike hurts every commander alike**, the caller too. Squadmates nobody plays are spared.
- **Nests** are harmed by all of them, and never thrown or set alight. The beam seeks one only once nothing else is
  near, and the Railcannon passes over them.
- **The horde hears a strike** from 95 m. A camp whose guards are not there yet, past 170 m, does not.

## How it is made

- **The rules decide it all**: where each round, shell and slug lands, whom it harms or throws, what it breaks, digs
  and sets alight, and what a roof stops. They are the same on every machine, so a squad sees one strike.
- **The picture follows them.** `mission/ordnance` turns the run's `works` and its events into flames, smoke, debris,
  rounds, light and burnt ground, which the strike layer draws in the world. Scars stay as long as the ground does.
- **One clock**: `mission/ordnance/clock.ts` has when each call does what it does, for the picture, the readout and
  the sound.
- **The sounds** are on the sheet, in the group "Airstrikes and orbital fire" ([[Changing a Sound]]), and are loaded
  only on a mission whose commander brought a strike.
- **In a Company** the room is told the pieces each commander brings as they stand at the pads (`Say.brought`), and a
  call crosses with their turn (`crates/company/src/turn.rs`). See [[The Shared Mission]].
- With shaking and flashing turned down there is no shimmer, no flash and no shake, and the beam does not flicker.

## Adding a piece

1. Give it the next number in `ordnance.rs`, its limit there, its row in `ORDNANCE` (`refit.rs`) and in
   `platform/ordnance.ts`, whose lists a test holds to the rules'.
2. Give it its work in a file of its own in `crates/mission/src/ordnance`, its clock in `clock.ts`, its picture in
   `mission/ordnance` and its readout in `strikeCue.ts`.
3. Play it with `?operation=hold&seed=3&bring=` and four pieces' ids in the address.
