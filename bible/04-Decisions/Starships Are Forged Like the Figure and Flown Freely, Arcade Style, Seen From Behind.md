---
type: decision
date: 2026-12-13
status: replaced
---
# Starships Are Forged Like the Figure and Flown Freely, Arcade Style, Seen From Behind

Replaced by [[Space Combat Goes, and the Codebase Is Cleaned Up for the Turn]].

> "Here, I'd like to begin our first steps with starship and starship traversal.
>
> The testground is for character testing and the testspace I want you to develop will be used for starship
> testing. Eventually I'd like to link the two for transitioning but that can come later.
>
> Starships are going to be a core of Stargrim and will utilize the forge pipeline just like the character. A
> blender model baked to 2d.
>
> I want to develop our first starship model while also developing the animations that will follow.
>
> 0. No thrusters
> 1. Low power thrusters
> 2. High power thruster
> 3. Directional space nozzles (basically propels you in strafing and such)
> 4. Landing gear with retraction.
> 5. Weapon systems
> - Blasters
> - Missiles
> - Phaser beam
>
> For spaceflight, im going for an arcade and ergonomic feel, no simulation based.
>
> Everything should recieve proper shading and follow our color pallate.
>
> Take autonomy, be extremely detailed, research properly, and come back when this is 100% complete"

While the forge was being set up:

> "Btw im going to see what astra can do with a blender model. If It works, can I export it here for you to make
> edits on?"

The owner then sent a model made in Astra, Vesper 07, as the first starship. Later, with pictures of a ship seen from
its chase camera in Starfield:

> "Forgot to mention that it should be this perspective. Behind and slightly above the ship"

Asked whether the ship flies freely in every direction, climbing and diving, or stays on one level:

> "#1. Also the ship should be built with the ability to change patterns and colors"

## What it settles

- Starships are a core of Stargrim.
- A starship is a Blender model baked to 2D through the forge, as the figure is.
- The first starship is the owner's model, Vesper 07, made in Astra; Claude may edit it.
- The first starship comes with its animations: its thrusters off, at low power and at high power; directional
  nozzles that push it sideways and the like; landing gear that retracts; blasters, missiles and a phaser beam.
- The ship is seen from behind and a little above it.
- The ship flies freely in every direction, climbing and diving.
- Spaceflight feels arcade and ergonomic, not simulated.
- A ship's patterns and colours can be changed.
- Everything is properly shaded and keeps to the game's colour palette.
- A testspace is for testing starships, as the testground is for testing figures. Linking the two, to move from one
  to the other, comes later.

Links: [[Ship Forge]], [[Flight]], [[Testspace]], [[Sprite Forge]], [[Testground]],
[[The Ship Locks On and Homes, Its Jets Only Strafe and Lift, and It Lands on One Belly Gear]]

## Claude's calls

Each is the owner's to change.

| Call | Where |
|---|---|
| The Vesper's colours on the palette: its porcelain on sand, its cinnabar and oxblood on ember, its carbon, gunmetal and titanium on gunmetal, its brass on hazard, its ion glass and plasma on photon, its polarized glass on indigo | [[Ship Forge]] |
| What the forge adds to the model: a blaster on each nacelle's flank, a missile launcher under a door on each shoulder, a phaser under the chin, jet blocks at the nose and the tail, and three legs, one under the chin and a strut under each wingtip; the legs since changed by [[The Ship Locks On and Homes, Its Jets Only Strafe and Lift, and It Lands on One Belly Gear]] | [[Ship Forge]] |
| The ship is drawn at 245 views: turned up to 30° either way in steps of 10°, its nose up or down to 20° in steps of 10°, banked up to 45° in steps of 15°; the nose's steps since changed by [[The Ship Locks On and Homes, Its Jets Only Strafe and Lift, and It Lands on One Belly Gear]] | [[Ship Forge]] |
| The chasing camera looks down 12° at the ship, 10 pixels a metre | [[Ship Forge]] |
| The paint has four channels, the primary, the secondary, the trim and the engines' light, and five patterns that trade the primary and the secondary: stripes, chevrons, split, bands and camouflage; the patterns and colours since changed by [[The Ship Locks On and Homes, Its Jets Only Strafe and Lift, and It Lands on One Belly Gear]] | [[Ship Forge]] |
| The engines' plumes, the jets' puffs, the muzzles' flashes and the phaser's lens are drawn on the ship in every view; blasts, sparks, the phaser's burn, a missile's motor and the practice drone face the camera and are drawn once | [[Ship Forge]] |
| The flight's numbers: its turn rates, thrusts and speed caps, how the assist damps drift, the gear's slowing, and each weapon's rate, speed, reach and damage | [[Flight]] |
| A turn that changes its rate fires its jets, as a push does; since changed by [[The Ship Locks On and Homes, Its Jets Only Strafe and Lift, and It Lands on One Belly Gear]] | [[Flight]] |
| The blasters fire by turns, a bolt each 7 ticks; the missiles lock at launch onto the nearest drone ahead and home on it; the phaser overheats and locks until it cools; the lock and the damage since changed by [[The Ship Locks On and Homes, Its Jets Only Strafe and Lift, and It Lands on One Belly Gear]] | [[Flight]] |
| Six practice drones hold still ahead of where a flight starts and come back three seconds after they are shot down | [[Flight]] |
| The controls: W and S thrust and the retro, A and D strafe, R and F up and down, Q and E roll, the mouse as a stick that steers the nose, Shift boost, G the gear, the left button the blasters, the right the missiles, Space the phaser | [[Testspace]] |
| The camera stands 30 m behind the ship, eases after its turns, lets it run ahead or fall behind by up to 3 m, and shows its middle 62% down the view; its easing and its trail since changed by [[The Ship Locks On and Homes, Its Jets Only Strafe and Lift, and It Lands on One Belly Gear]] | [[Testspace]] |
| The view is drawn about 270 pixels tall and laid on the screen in whole pixels | [[Testspace]] |
| The readout: a ring where the guns point, a bracket about each drone, and the rack, the gear, the phaser's heat and the speed at the bottom left | [[Testspace]] |
| The bolts are ember, the beam photon, a missile's smoke void, the readout photon with hazard for drones and ember for a lock | [[Testspace]] |
