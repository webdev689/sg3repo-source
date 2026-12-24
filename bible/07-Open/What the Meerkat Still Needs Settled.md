---
type: question
status: open
---
# What the Meerkat Still Needs Settled

**Where do players first drive a Meerkat, and what can stop it?**

The owner settled what it is ([[The Meerkat Comes in Three Types, One for Each Gun]]) and how it drives
([[The Meerkat Is Slower Than the Panther and Larger Than It]]), and approved it. These wait until every piece of
ordnance is developed, when the owner talks integration through
([[Each Ordnance Is Developed Before Any Is Integrated]]):

- **Where players first drive it**: the relay yard in the intro, a practice ground, or the first mission after the
  intro. The hold ([[Operations]]) and the yard are the places that call support outdoors today. The yard is 88 by 52
  metres; the walk to the relay has no clock, and the fight there lasts 23 seconds.
- **How many times each can be called** in a mission, and whether there is a wait between. The [[Game Design]] gives a
  vehicle a set number and no wait. Helldivers 2, the reference for ordnance's numbers
  ([[Ordnance Takes Its Numbers From Helldivers 2]]), has a wait on every vehicle: 3 in a mission, 7 minutes apart, for
  its one-person walkers.
- **Damage**: how much it takes, and what happens to the one inside when it is lost.
- **The four factions' versions**: whether they differ by more than paint. The [[Game Design]] has all four adapt the
  same base designs.
- **Squadmates**: whether they can ride on the outside.

## What the game already answers

| Question | Answer |
| --- | --- |
| What a type costs to bring | One of the commander's four support slots, picked before deployment. A vehicle has charges and no cooldown, and each vessel counts its own ([[Game Design]]). That each type is an option of its own is Claude's reading of "all 3 as their own types" |
| How it is called down | From the wrist, with the beacon, as every support is, and [[Vehicles Come Down From Orbit as the Meerkat Does\|in its drop frame]] |
| Who can use it | Anyone in the squad: delivered equipment is shared ([[Game Design]]) |
| What enemies do about it | They already aim at the player's place, and every hit on the player goes through one rule (`Run::harm`), where the tank can take it first |
| How it is mended | With the Repair Tool. It mends any vehicle in the field ([[Vehicles]]), as it does the Panther in the intro |

## What has to be built

Its driving, its picture, its drop frame and its sounds are in the game, and the Cannon type fights in the intro
([[Vehicles]]). For a player to have one:

- **Getting in and driving**: the rules drive it from the same `Controls` a player's sticks would give, and nothing yet
  gives them.
- **Its call-down**: charges for each type, and a landing place clear for a body 4 metres wide and 6.3 long.
- **The Autocannon and the Launcher**: their guns in the rules.
- **Its controls.** What a tick holds already carries the move, the look, aim and fire, and a tick's acts are JSON, so
  choosing a type and climbing in or out need no new message ([[Messages]]).
- **Its camera** for a driver, from outside. The one over the Panther's turret is in the rules (`pursuit.rs`).
- **Its places on the wrist's menu and the HUD**: each type's name and charges, its hull, and its gun's heat or reload.
- **Its sounds**, if the owner wants others than the recordings it has now ([[Using the Sound Board]]).
- **The loadout screen** before deployment, which nothing has yet: the intro hands out its own four.
- **Seeing a squadmate's**: each player's run is still their own ([[The Room]]), so this waits for missions of four.
