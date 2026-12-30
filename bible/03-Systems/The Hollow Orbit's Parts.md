---
type: system
status: live
code:
  - crates/mission/src/lib.rs
  - crates/mission/src/steps.rs
  - crates/mission/src/intro_actions.rs
  - crates/mission/src/profile.rs
  - crates/mission/tests/induction.rs
  - client/src/platform/fieldIdentity.ts
  - client/src/mission/scene/vesselFilm.ts
  - client/src/game/induction.test.ts
  - crates/mission/src/faction.rs
  - crates/mission/src/specimen.rs
  - crates/mission/src/flicker.rs
  - crates/mission/src/flicker/shift.rs
  - client/src/mission/scene/flicker.ts
  - client/src/mission/hostiles/flickerArt.ts
  - client/src/mission/hostiles/appearance.ts
  - tools/stargrim/derive_lattice.py
  - tools/stargrim/derive_flicker.py
  - tools/stargrim/derive_flicker_voice.py
  - crates/mission/src/rescue.rs
  - crates/mission/src/hollow.rs
  - crates/mission/tests/hollow.rs
  - client/src/mission/wreck/hollow.ts
  - client/src/mission/scene/hollowGuide.ts
  - crates/mission/agreed.txt
  - crates/mission-wasm/src/lib.rs
  - client/src/rules/mission.ts
  - client/src/mission/scene/burst.ts
  - client/src/mission/field/raum.ts
  - client/src/mission/wreck/wreck.ts
  - client/src/mission/wreck/compartments.ts
  - client/src/mission/wreck/cabinet.ts
  - client/src/mission/wreck/turbine.ts
  - client/src/mission/wreck/tornRoof.ts
  - client/src/mission/scene/echoes.ts
  - client/src/mission/field/wreckage.ts
  - client/src/mission/crew/crew.ts
  - crates/mission/src/commands.rs
  - crates/mission/src/tick.rs
  - crates/mission/src/script.rs
  - crates/mission/src/bounds.rs
  - tools/stargrim/derive.py
  - crates/mission/src/brood.rs
  - crates/mission/src/poses.rs
  - client/src/mission/scene/brood.ts
  - tools/stargrim/derive_bulwark.py
---
# The Hollow Orbit's Parts

The SG3 campaign started with the Hollow Orbit v3.3.1 reference. The current mission uses the
expanded wreck, approach cues and search team records, with the owner's Freesound picks, and the v3 takes where a
sound has none ([[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]). See [[First Contact]]
for the path through the wreck and [[Checking the Stargrim Builds]] for the original intake.

Notes of their own hold [[The Soldier's Body and Moves]], [[The Screen and the Menus]],
[[The Score and the Sounds]] and [[The Keel and Its Galaxy Map]]. How the world is drawn is in [[GPU Drawing]], the
loop in [[The Game Thread]], how soldiers fall in [[The Enemies]], and the arrival over Raum and the city after it in
[[Sol Court Market Walk]].

## The first deployment

The room rolls the Starfarer once at account confirmation and saves the seed in the version 3 file
under `intro`. The account belongs to the commander. The field callsign, face, hands and service
belong to the recruit, who rolls one to four traits ([[A Starfarer Rolls One to Four Traits]]).
Pause holds only Settings until Sol Court, where the recruit's ID and traits are first read. The
first radio contact shows a silhouette. The speaker key `Venn` selects the existing performance
without naming the uncreated commander.

| Part | What the player does | Resume point |
| --- | --- | --- |
| Search Four | Follow the landing, wake as the recruit and answer the radio. | Survey, then Search |
| Triage | Carry Hale and attempt the revive. Take his Honorblade. | Search remembers the rescue. |
| Ward | Cut two membranes. Find the source of a distress call. | Resume by Hale until the intake opens. |
| Observatory | Cut through the glassy growth and survive the breach. | The demolition lesson follows. |
| Intake | Blast the weld, choose a primary and swap it at either wall. | Search remembers the blast. The last primary stays with the recruit. |
| Pumps and archive | Survive the vents, restore power, meet the Flicker, copy both recordings. | Breach and Survivors |
| Vault | Call in the Gatling before crossing the pressure ring. Break the shoulders and destroy the exposed core. | Vault, then Exit |
| Surface | Link the relays and hold the ring for Fletcher. | Pad |
| The finale | Mend the Panther, take its turret, and stop Dorset's Panthers and the Meerkat ([[The Intro's Finale]]). | Repair, Chase, Tank, then Axis |
| The vessel | Hear the commander name the dead, and meet them on the bridge. | Boarding |
| Command | Set the commander's appearance and background. Name the vessel and choose its colors and pattern. | Create, then History |
| The Foundries | Hear the four talked over, choose one and confirm the pledge. The order to go on follows, the same for every player. | Foundries, then Orbit |

A charge on either weld, at the intake or in the west passage at z = 196, cuts a hole where it goes off
(`maze/breach.rs`). The hole always leaves the middle of the passage clear, whatever wall the charge bounced from. The
save keeps both cuts, so a reload shows the same holes.

At an occupied mount the room selects a weapon in reach and facing the player. Use takes it or swaps
the current primary for it. The former weapon returns to its own numbered mount with its sight.
Holding Use cannot cycle the wall. Returning to the intake before entering the vault keeps the same stock
and the active objective. The Gatling stays in its own slot.

The amber lane at the vault marks where the pilot can call the Gatling. The pilot can walk back into
the wreck at any point before crossing the pressure ring. Leaving the lane cancels an unthrown selection.
A committed delivery lands and stays in the lane until collected. The red interlock clears on collection.
The inner seal closes behind the pilot on entering the vault and stays closed during the exit.

The end of the film of the Axis banks the haul and saves Boarding. An interrupted return resumes at the start of the
film aboard. Reduced motion uses locked views, and skipping lands at the same editor.

[[Foundry Pledges Belong to Commander Creation]]. After the talk of the Foundries, the pledge
offers Crimson, Jovian, Saturnian and Dorset. Open each panel to read its history, see its weapons
in action and preview its insignia on the vessel just named. The demonstrations use the weapons
from [[The Armory and the Honorblade]]. Browsing leaves the crew and its equipment alone. The
commander's past, the weapon taken from the wreck and the ship's paint leave all four choices open.

The final confirmation makes the pledge permanent. The room keeps the background at History, accepts the
foundry in `Act::Pledge` at Pledge, and records the faction on the commander's profile. The local
recruit desk gives the returning Starfarer a free berth, a squad place and the foundry's standard
carbine. Their identity, service and personal kills carry over. Demonstration weapons stay in the
preview, and the pledge grants no additional perks. The last film leads to the first flight over Raum
([[Sol Court Market Walk]]).

[[The Commander Slots]] covers returning commanders. Files without `intro` keep the old creator
and path-based weapon, including a partially completed story. Drills stay separate.

A field kill goes on the recruit’s service record when the room advances the checkpoint.
A retry discards the unfinished attempt, even after picking up loot or changing a weapon.
Fletcher's air pass remains part of the battle tally. The soldier receives credit for
personal fire and their own support strikes. Service points follow the existing rank rules.

## How it works

- **The rules** (`crates/mission`) run at 60 Hz. The room and WebAssembly client use the same Rust code.
  Inputs include movement, aim, commands and form entries. The rules emit events and a JSON state each tick.
  The campaign fingerprint lives in `crates/mission/agreed.txt`. Check the pilot, drills and passage tests
  before regenerating the fingerprint. The client renders seeded sparks in `scene/burst.ts`.
- **Hale's rescue** starts when the player gains control after the radio check. The room advances
  `crates/mission/src/rescue.rs` on simulation ticks. Tap Use to lift Hale, then tap again in the marked shelter.
  Once he is down the conduit blows open the wall. Hold Use within 1.65 m for three uninterrupted
  seconds to attempt a revive. Releasing the control or walking out of reach clears the timer.
  The view stays under player control and the passage opens for movement as soon as the hold finishes.
  The scripted loss spends no shared charge. Only the
  completed rescue persists as `rescueDone`. The same clock drives the two-person rig
  ([[The Soldier's Body and Moves]]), the aperture, the voices and the sound in the bay, where Hale's
  breathing is a recording ([[Hale's Breathing Is the Recorded Breath, and Quieter]]). The carrying atlas
  comes from the 1.84.0 master through `tools/stargrim/derive_rescue.py`.
- **The ward** starts after the failed revive. The blast already shows the blade, unlit, and the first membrane; the
  blade lights once it can be taken. Use takes the Common Honorblade beside Hale. The first cut teaches distance. A
  second membrane closes off the rising passage into the ward. Beyond it two patients stir. The suit records Hale's
  pulse at 68 beats a minute, six hours before the crash. Across the observatory, the stars keep time with him. The
  last cut releases three more hosts. The visor carries the transmissions while the existing voices play. The route
  markers, live host count, physical barriers and contact sparks all take their state from the room.
  With the way clear, the locker supplies the demolition lesson. Reloading Search before the blast
  returns the recruit to the pickup after triage. The open intake retires this encounter. The blade
  is standard issue and the mission gives no saleable copy. See [[The Armory and the Honorblade]].
- **Raum** (`mission/field/`), the planet's exterior: its static batch cached and built from the reference's seed, the
  convoy and the smoke by the camera, the strike's clock, and two atlases from [[The Art]]. Held call for call and
  pixel for pixel until #56, which added a broken drive and deck frames outside the relay apron
  (`mission/field/wreckage.ts`) and varied the flight and convoy paths.
  For the system, observer and horizon rules, see [[Location Skies]].
- **The relay field** uses a Dorset detachment for this encounter. The survey patrols are scenery.
  The pilot can walk to the rear fence along both flanks of the beached frigate. The two banks of
  machinery leave the lock clear. The wrist map, drops and navigation follow this outline.
  The wreck and the Bulwark keep their own enemy sets.
  At the wreck exit the mission takes over sixteen soldiers, adds twelve guards per relay and sends three
  counterattacks of twenty, twenty-eight and forty, Light, Heavy and Scout ([[The Enemies]]).
  Sighting reports expire. A soldier keeps his firing distance
  from where he saw the player, in sight or not, and does not march onto it
  ([[Riflemen Hold Their Distance Instead of Overwhelming the Player]]). Aiming fixes a point in space
  before each burst, and a line shows it. Near misses suppress the shooter. Moving away, crouching behind cover or
  breaking a firing lane can spoil the shot. Both sides use the surviving pieces of each barricade.
  A close rush interrupts a burst inside 1.12 m and draws his Honorblade. The guard must disengage to 1.85 m to aim
  again. The exit film walks the sixteen guards to their starting positions without advancing their combat clocks.
  Fletcher tracks the remaining shooters until muzzle release. Its strike points stay fixed for as long as the yard is
  there. One stereo pass follows all 60 releases and impacts. The HUD and wrist mark the ring's inner circle during
  the flyover. The fight cuts the ring's coils, and the finale begins ([[The Intro's Finale]]).
  Death of the local player resets the encounter when the checkpoint reloads.
- **The Flicker** is a ranged Husk ([[The Enemies]]). One, a Minor, waits by the specimen glass on the way to the
  archive. The first descent past the bend cues the commander. The Flicker fires a harmless shot at the glass, shifts
  across the aisle, then tracks the player. The player can shoot throughout the introduction. Three hits in one charge
  stun it. The dashed line goes solid at tick 52 of 69, leaving 17 ticks to step aside. Cover clips the beam even after
  lock. Each live beam can hurt the player once. The shift protects the Flicker on ticks 4 through 23. The specimen
  stays on its deck and leaving it behind has no effect on the archive objectives, kills or loot.
  - The room sends the optional `flicker` state on an existing Husk. The client draws the lock,
    ray endpoint and shift from that state. No new input, save field or network command is needed.
  - The run seed and spawn number keep the same look through the fall. The game uses three
    crown and outfit pairings with varied pigments and mirroring. The bake uses the Husk v3 rig
    and the Flicker sources in `tools/stargrim/flicker`. The seven calls come from the v3 synthesizer.
    The same selector drives the Husk and Skitterling banks from their approved rigs.
- **Archive playback** starts on each completed transfer. Use inside a completed recorder’s circle replays the
  local copy without a room command or another patrol. Its signal cuts beyond 12 m. The wrist interrupts
  a recording until requested again. A live radio call continues on the mission clock behind the map.
- **The Panther assault** arrives on the service road behind the north fence. Two Panthers approach from
  the west and a third from the east. They stop at 19, 20 and 21 seconds into the 23-second defense.
  The field reuses the v13 exterior, four wheel pivots and two gun joints from the vehicle pack.
  The rear axle follows a curved path. Each wheel steers and rolls along its own arc. The rear tracks
  and the suspension follow the same clock through braking and impact. Each mesh stays on the GPU.
  The renderer skips parts outside the view. The distant survey keeps the convoy atlas.
  The commander calls out the Panthers as the vehicles close. The wave clock points to the moving lead until the
  last wave. The wrist uses the pilot's heading and position to give the order.
  Riflemen check the entry lane as they arrive and move to a free gate if another soldier occupies it.
  The first, eighth and fifteenth rounds of Fletcher's pass strike the three vehicles before they fire.
  The room reserves these targets before assigning the remaining rounds to the infantry.
  The wrecks stay outside the playable fence and award no kills. Engine, brake, turret and impact layers
  follow the same clock, including on a late join, retry or pause.
- **The wreck** (`mission/wreck/`), Deep Reach's interior: cached batches chosen by depth, with the lamps, sparks,
  vents, embers and motes each frame, and its panels painted once on 2D canvases. Held call for call and pixel for
  pixel until #56, which added each passage's landmark: the surgical island, the pump well and its bridge, the
  occupied isolation tank, and the Ossuary's torn roof with a cargo rack that falls through it
  (`mission/wreck/compartments.ts`, `mission/wreck/turbine.ts`, `mission/scene/echoes.ts`). The set pieces between the
  landmarks, the squad's marks and the growth are `mission/wreck/walk.ts` and the files it names ([[First Contact]]).
- **The crew** (`mission/crew/`): the comms portrait, the figure and the officer's close-up, painted on 2D canvases in
  the game's thread, every clock counted at 16 Hz. Held pixel for pixel.
- **The Bulwark's encounter**, from ChatGPT's standalone Lattice Bulwark v3.3 and none of its bundled older mission:
  the Vault uses the same articulated Bulwark as Expeditions (`mission/scene/guardian.ts`). The rig and the
  rules follow the same v3.3 organ and contact tracks, turned into the guardian's own axes
  (`crates/mission/src/poses.rs` reads `tools/stargrim/bulwark-poses.tsv` as it builds). Its brood of pods and
  Skitterlings (`crates/mission/src/brood.rs`, `scene/brood.ts`), the roar as the chest opens, the right-first
  death, the claws' contacts on the deck and the brood's count on the meter come with it. The pages and their
  table reach [[The Art]] through `tools/stargrim/derive_bulwark.py`. The approved mix covers both deaths. The
  scripted run flies the vault practice after the campaign, so its fingerprint covers the brood, the roar and both
  deaths. Tests hold the poses, clips and clock to the three tables. The 82 frames of v3.3.1's awakening move
  that same rig from its folded pose to idle (`mission/hostiles/guardianAwakening.ts`). The opening title and
  three-channel damage meter use the field faces, guardian status and dodge strip (`mission/scene/vault.ts`).
  The last shoulder callout refers to its amber light so the instruction holds when the Warden turns.
  Dodge warnings take precedence over the radio caption. Pod orders end with the fight.

## Limits

- Where the Bulwark v3.3 differs from v3.3.1 outside its encounter, v3.3.1 stays: the gate opens 2.9 s after the
  death (v3.3 opens it at once).
  Beside v3.3's own vault page, the brood, the roar and the right-first death land within a few hundredths of a
  second of it; the two were not compared pixel for pixel.
- Nothing in the game starts the throw drill or the vault practice
  ([[The Title Has No Test Shortcuts]]). The rules keep both, as their tests and the scripted run fly
  them, and the client still has the words and the drawing of each.
- The meeting and the orbit are not yet compared side by side with ChatGPT's build. No one has said how the rescue and
  the relay battle go on touch, how the alerts over the Bulwark's fight and the envoys' lines read in play, or whether
  the throw drill's trauma and director effects show at the wreck's height.
