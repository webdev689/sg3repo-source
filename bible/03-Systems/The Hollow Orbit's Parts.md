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
  - crates/mission/src/casualty.rs
  - crates/mission/src/specimen.rs
  - crates/mission/src/flicker.rs
  - crates/mission/src/flicker/shift.rs
  - client/src/mission/scene/flicker.ts
  - client/src/mission/hostiles/flickerArt.ts
  - client/src/mission/hostiles/appearance.ts
  - tools/stargrim/derive_lattice.py
  - tools/stargrim/derive_flicker.py
  - tools/stargrim/derive_flicker_voice.py
  - tools/stargrim/derive_vessel.py
  - crates/mission/src/rescue.rs
  - crates/rules/src/recovery.rs
  - client/src/mission/recovery.ts
  - client/src/mission/hostiles/soldier.ts
  - client/src/mission/hostiles/aftermath.ts
  - client/src/mission/hostiles/lying.test.ts
  - client/src/game/fallTrack.ts
  - client/src/game/momentTrack.ts
  - client/src/game/earTrack.ts
  - client/src/page/placedSound.ts
  - tools/stargrim/dorset-impact.tsv
  - crates/mission/agreed.txt
  - crates/mission-wasm/src/lib.rs
  - client/src/rules/mission.ts
  - client/src/mission/scene/paint.ts
  - client/src/mission/scene/frame.ts
  - client/src/mission/crew/rescueCarry.ts
  - client/src/mission/scene/perspective.ts
  - client/src/mission/scene/burst.ts
  - client/src/mission/scene/screen.ts
  - client/src/mission/keel/keel.ts
  - client/src/game/galaxyRoute.ts
  - client/src/game/galaxyTable.ts
  - client/src/game/conquest.ts
  - client/src/gpu/conquestPass.ts
  - tools/stargrim/derive_chart.py
  - crates/mission/src/deck.rs
  - client/src/mission/keel/renderer.ts
  - tools/stargrim/derive_bridge.py
  - tools/stargrim/bake_conquest_bridge.py
  - tools/stargrim/bake_conquest_worlds.py
  - tools/stargrim/derive_keel.py
  - tools/stargrim/mission_deck.py
  - client/src/mission/render/g.ts
  - client/src/mission/render/renderer.ts
  - client/src/mission/render/shader.ts
  - client/src/mission/field/raum.ts
  - client/src/mission/wreck/wreck.ts
  - client/src/mission/wreck/compartments.ts
  - client/src/mission/wreck/cabinet.ts
  - client/src/mission/captions.ts
  - client/src/mission/wreck/turbine.ts
  - client/src/mission/wreck/tornRoof.ts
  - client/src/mission/scene/echoes.ts
  - client/src/mission/field/wreckage.ts
  - client/src/mission/crew/crew.ts
  - client/src/page/score.ts
  - client/src/page/scoreTables.ts
  - client/src/page/audioBank.ts
  - client/src/page/contactSound.ts
  - client/src/game/threatMusic.ts
  - client/src/page/sound.ts
  - client/src/page/panelSound.ts
  - client/src/page/homeScore.ts
  - client/src/page/scoreMixer.ts
  - client/src/page/blurb.ts
  - client/src/speech/delivery.ts
  - client/src/page/dialogueEffects.ts
  - client/src/speech/nameVoice.ts
  - client/src/platform/soundSheet.ts
  - client/src/platform/sounds.json
  - client/src/platform/directions.ts
  - client/src/game/speechTrack.ts
  - client/src/game/homeRoute.ts
  - crates/mission/src/commands.rs
  - crates/mission/src/tick.rs
  - crates/mission/src/second_wind.rs
  - crates/mission/src/script.rs
  - crates/mission/src/bounds.rs
  - client/src/page/menu.ts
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
| Triage | Carry Hale and attempt the revive. Follow the signal to the sealed intake. | Search remembers the rescue |
| Intake | Blast the weld, choose a primary and swap it at either wall. | Search remembers the blast. The last primary stays with the recruit. |
| Pumps and archive | Survive the vents, restore power, meet the Flicker, copy both recordings. | Breach and Survivors |
| Vault | Call in the Gatling before crossing the pressure ring. Break the shoulders and destroy the exposed core. | Vault, then Exit |
| Surface | Link the relays and hold the ring for Fletcher. | Pad |
| The finale | Mend the Panther, take its turret, and stop Dorset's Panthers and the Meerkat ([[The Intro's Finale]]). | Repair, Chase, Tank, then Axis |
| The vessel | Hear the commander name the dead, and meet them on the bridge. | Boarding |
| Command | Set the commander's appearance and background. Name the vessel and choose its colors and pattern. | Create, then History |
| The Foundries | Hear the four talked over, choose one and confirm the pledge. The order to go on follows, the same for every player. | Foundries, then Orbit |

At an occupied mount the room selects a weapon in reach and facing the player. Use takes it or swaps
the current primary for it. The former weapon returns to its own numbered mount with its sight.
Holding Use cannot cycle the wall. Returning to the intake during Breach, Survivors or Vault keeps
the same stock and the active objective. The Gatling stays in its own slot.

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
preview, and the pledge grants no additional perks. The last film leads to the first flight over Raum.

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
- **Squad recovery** uses `rules::recovery::Recovery` for each downed teammate. A standing player
  or AI can carry them or revive them where they fell. A lift takes 126 ticks and set-down takes 114.
  Picking someone up, carrying them and setting them down leave them incapacitated and cost no charges.
  Hold Interact in reach for three seconds. Release, leaving reach or a new helper breaks the hold.
  Only `Event::Revived` returns the teammate to play and spends one charge from the shared pool.
  With zero charges, carrying remains available for extraction under [[Game Design]].
- **Future mission integration** needs the room to pair a standing helper with one casualty, check
  the pickup distance after movement, validate set-down space, follow the carrier and place a dropped
  teammate at the last legal point. Tick each casualty once, in stable order, against the same pool.
  Send the pair's identities, position, action and age, and the available charges to the client.
  The existing room only runs the scripted rescue. The field rules are covered in `crates/rules/tests/recovery.rs`.
- **Shared presentation** takes the teammate's name, the pickup or landing point, floor height and
  action age. Use the same paired rig and carry camera in every mission. During a revive the view
  stays in the helper's eyes, with the hold bar alone.
  Only the wreck supplies Hale's marks, the light from the conduit, the blast and the failed attempt.
- **Hale's rescue** starts when the player gains control after the radio check. The room advances
  `crates/mission/src/rescue.rs` on simulation ticks. Tap Use to lift Hale, then tap again in the marked shelter.
  Once he is down the conduit blows open the wall. Hold Use within 1.65 m for three uninterrupted
  seconds to attempt a revive. Releasing the control or walking out of reach clears the timer.
  The view stays under player control and the passage opens for movement as soon as the hold finishes.
  The scripted loss spends no shared charge. Only the
  completed rescue persists as `rescueDone`. The same clock drives the two-person rig,
  the aperture, the voices and the sound in the bay, where Hale's breathing is a recording
  ([[Hale's Breathing Is the Recorded Breath, and Quieter]]). The carrying atlas comes from the 1.84.0 master
  through `tools/stargrim/derive_rescue.py`.
- **Carrying someone** is always seen from outside ([[Carrying Someone Is Always in Third Person]]). As the lift
  starts the lens leaves the pilot's eyes and settles behind the pair. As the set-down ends it comes back
  into them, on the blast's first frame. Backed against a wall it swings around the pair through the open side
  and draws in before a corner, so neither of them leaves the view (`CarryCamera` in `scene/perspective.ts`).
  The codex opens over the same view. Up close the pair is drawn at three times the resolution from the
  same rig, and reduced motion holds the resting walk pose (`crew/rescueCarry.ts`).
- **Health** comes back on its own only for a recruit who rolled Second Wind
  ([[Only Second Wind Gives Health Back on Its Own]]). The room rolls that trait from the recruit's saved
  seed just as the page does (`second_wind.rs`), and a test on each side holds both to one list of seeds.
- **The player camera** is the commander's own eyes, but for a carry. The room owns the line of fire and the hit,
  and look, movement and guidance use the same heading in both views. A single shot kicks the view a little;
  automatic fire lifts it steadily instead, the Gatling least
  ([[Firing Shakes the View a Little Less, the Gatling Least]], `arms/kick.ts`).
- **Jump and Boost Pack** share Traversal v5's timing. Each pose lasts three room ticks.
  Both moves start at frame 5, the one that leaves the ground, so the feet rise on the tick
  after the press; v5's crouch before it is not played ([[Jumping Is Instant]]). On level ground
  a jump lands at 17 and a boost at 26. A second tap switches to the boost track from the current
  height. Fired from the deck the pack carries 11 m unsteered, and at the top of a jump 12.9 m.
  Actual ground contact starts each move's own recovery.
  The body, pack, hands, horizon and wind read the same frame in `arms/jump.ts`.
  The room's flight samples also drive the low-wave warning. Regenerate the passive pack
  with the rack bake from `Stargrim-Traversal-v5.zip` for all 24 jump poses.
  The fitted pack sits above the weapon panels and active effects. It shares the Orbitals
  pack icon and the vitals rail. READY lights up when a second tap can fire the pack.
  The jets light during thrust. The timer rounds the room's remaining charge ticks up to
  the next tenth of a second. An amber lightning bolt beside LOW means the soldier lacks
  stamina for the jump and boost, or for the boost alone in midair (`scene/boostGauge.ts`).
- **The armed soldier seen from outside** is how other players see an armed player
  ([[The Armed Soldier Stays, for Other Players to See]]). `squadWorld.ts` draws the rest of the squad with it on a
  mission.
  It uses the eight facings from [[The Armory and the Honorblade]] and HipFire 1.84.0.
  Ready, hip and shoulder fire, sprint and reload retain the authored weapon, hands, exposure times and muzzle
  coordinates. The room determines the shot. The player's head, skin and outfit
  follow the same pose while the equipped weapon loads and after it arrives. Traversal v5 supplies the low stance,
  crouch walk, slide ([[The Slide Carries Farther and Eases Down]]), jump, boost and ledge
  animations. For Sentry and Furrow, which came after Traversal v5, the bake passes its movement into the matching
  1.84.0 actor. Both use free hands on the ledge. Claret, Horizon and Gatling have matching standing and crouched sling
  transfers. All five use the original hip-lowering timing and separate moving and planted aim releases. Source packages
  are verified before any of their renderers run.
- **Animation reuse** starts with the source rig, including its facings, exposure times, anchors
  and gait. Use the matching clip whenever it exists. Check the source package before adding a
  pose. Keep the existing Commander interactions for the revive and the actual throwing motion.
  The weapon transitions on either side of a throw use that weapon's own strips when available.
  To verify against the baked art, set `STARGRIM_REFERENCE` to the staged art directory for tests.
- **Other actors** share these timing rules. The Sentry guard's aim, shot, recoil and muzzle
  flash use the same direction. The four fireteams use their own weapon timings and muzzles.
  Husk and Skitterling walks follow the actual path, with a short pause before returning to idle.
  Attacks, wounds, deaths and scripted entrances keep their authored timing. In Sol Court a
  resident starts talking on interaction and the body and shadow use the same frame and facing.
- **The scenes, effects and HUD** (`mission/scene/`), `paint.js` and its companions line for line: the cameras, the
  world through `G`, and the 2D layer over it. `frame.ts` holds what the reference's globals held; `paint(frame)`
  returns what the page shows. Held call for call on 6,194 run states, and pixel for pixel on the same kind of
  canvas.
- **The Keel** (`mission/keel/`), ChatGPT's Keel Yard whole over WebGPU: the account screen's ship, the crossing's
  close broadside, and the deck at the meeting and in orbit, drawn at the world's size under the 2D layer.
  The hull, passage, Operations and hangar use the original meshes from `tools/stargrim/derive_keel.py`.
  The command bay uses the round bridge from Conquest WebGPU 2.1. Its aft hatch opens into the existing
  passage. The four transmat pads, by which a squad will go down to its mission
  ([[Soldiers Go Down by the Vessel's Transmat Pads]]), sit 4.75 m from the table under the window rafters,
  numbered 01 to 04 from port to starboard at −72°, −36°, +36° and +72° from the bow. The matching emitters sit above
  the scanner clearance. The center window stays open. The table sits at vessel z = −11.8 m. Its glass
  shows the Conquest chart once loaded, with the Keel `screenMap` pane as a fallback.
  The windows follow [[Location Skies]].
  `tools/stargrim/derive_bridge.py` supplies the mesh, Keel Yard atlas and Conquest world atlas through
  [[The Art]]. The deck and bridge share the Keel's depth and lighting targets. The room's `deck.rs`
  and the camera clearance checks follow the circular rail, table and opening. They keep the passage
  and rear furniture from `tools/stargrim/mission_deck.py` and exclude the former command fixtures.
- **Field prompts** (`scene/prompt.ts`) share one plate, the command strip's bevel with a raised key. A line is written
  as the wrist writes it, `E   Resupply · Health + frags`; `hud.ts#hint` places it between the loadout and the right
  thumb's controls. The rescue, the deck's first tips and the city directory draw theirs with the same plate
  ([[Help Prompts and Waypoints Match the Interface]]).
- **The compass's waypoints** (`scene/compassPin.ts`) differ by shape as well as color: solid for the nearest station,
  hollow for the other, framed when tracked, an exclamation mark for a threat, a target for a place with no number.
- **The galaxy map**, one of [[The Vessel's Stations]], opens the Conquest WebGPU 2.1 chart in the same worker. The
  mission sets vessel access. The meeting shows the glass, and free movement on the cleared deck
  enables the controls at the long edge facing the passage. Stand within the width of the glass,
  at most 2 m from that edge, facing within 45 degrees of its center. The prompt and all inputs
  use the commander's position and look. E, M, controller A, a tap on
  the glass or the Galaxy Map control moves the lens in over 0.82 seconds.
  The same chart draws onto the four projected glass corners, then expands to the viewport.
  Returning keeps the inspected view on the glass while the lens reverses over 0.70 seconds.
  Escape or B during approach reverses from the current position. Reduced motion switches directly.
  The ship and chart share the world atlas. The chart draws at native resolution, including its
  own touch and controller targets. The mission keeps the player’s step, position, camera and orbit.
  The Bridge control or B on the keyboard returns to the deck. Escape or controller B backs out a level.
  The glass, chart and list of planets share the Starfarer inventory’s colours and typography through
  `platform/kitSurface.ts`. The chart uses the same header art and inspection grid as the kit.
  Amber marks a selection. The control strip stays neutral without a report of [[The War]].
  Closing the list of planets or the map key restores the briefing at its previous scroll position.
  A planet's landing sites are on its globe, each in its own region, and the panel names the one picked
  ([[Landing Sites Are Picked on the Planet, Not From a List]]). Over a planet with ground the action opens
  the planning screen for that site, over the chart. The site then says Chosen, and Locked in once it is, and the
  transmat pads go down to it ([[The Vessel's Stations]]). A planet's globe opens only where the
  vessel is: over another, the action warps there
  ([[A Vessel Warps to a Planet Before It Can Be Used]]). Who holds what, the fronts and the Lattice come from the
  accounts ([[The War]]). The chart contains no local war simulation or fabricated results.
- **One way to draw** (`mission/render/`). Every part draws through `G`, the reference's own calls (`tri`, `quad`,
  `box`, `rod`, `tile`, `sprite`, `glow`, `model`), over WebGPU in place of its WebGL 2: the same 32-byte vertex, the
  same lighting on the CPU, six modes, and cached and streamed batches. All that is solid is drawn first, then the sky
  where nothing solid stands, then what blends with what is behind it, as a leaf's edge does, and last glow, added
  without depth writes. A picture's texture is let go once the picture goes 600 frames undrawn, and made again if it
  is drawn again; all that is kept of a mission goes at once as the player leaves it. Its shader, and the
  wreck's and Raum's light, are WGSL translations. The draws match the reference bit for bit; a few pixels differ
  where an edge lies exactly on pixel centres, which the two APIs give to opposite triangles, and where grain rounds.
- **Raum** (`mission/field/`), the planet's exterior: its static batch cached and built from the reference's seed, the
  convoy and the smoke by the camera, the strike's clock, and two atlases from [[The Art]]. Held call for call and
  pixel for pixel until #56, which added a broken drive and deck frames outside the relay apron
  (`mission/field/wreckage.ts`) and varied the flight and convoy paths.
- **The relay field** uses a Dorset detachment for this encounter. The survey patrols are scenery.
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
  last wave. The wrist and pause menu use the pilot's heading and position to give the same order.
  Riflemen check the entry lane as they arrive and move to a free gate if another soldier occupies it.
  The first, eighth and fifteenth rounds of Fletcher's pass strike the three vehicles before they fire.
  The room reserves these targets before assigning the remaining rounds to the infantry.
  The wrecks stay outside the playable fence and award no kills. Engine, brake, turret and impact layers
  follow the same clock, including on a late join, retry or pause.
- **Dorset casualties** start with the mission's impact location and damage. The Sentry rig hands off to
  one of sixteen Deaths v2 motions in eight directions at 20 Hz. A second hit during a long reaction uses
  the moving joints from `tools/stargrim/dorset-impact.tsv`. It can end the reaction once, while the Sentry
  follows its original throw. Which motion plays, and in whose armour: [[The Enemies]]. The mission owns settled drips.
  The renderer handles wounds and wet boot prints. With Blood effects off, the kit's own bloodless drawing of each fall
  plays instead, a file fetched only then, and a finishing shot takes no limb
  ([[With Blood Effects Off, Soldiers Fall Whole]]).
  A soldier's picture lies over his blood and over the highest ground it covers, a crater's rim or the transmat's pad,
  while his shadow and the blood follow the ground itself (`footed`, `rising` and `groundAt` in `scene/level.ts`).
  The part of a fallen soldier's picture below its ground line is folded out over the ground (`billboard` in
  `render/geometry.ts`), so his blood, rifle and limbs lie flat from any distance. The dead Lattice lie the same way.
  A fall's sound is the owner's pick, played from the body
  ([[The Enemies, the Guns, the Kit and the Recorders Play the Owner's Second Picks]]). Death of the local player resets
  the encounter when the checkpoint reloads. The wreck and the Bulwark keep their own enemy sets.
- **The wreck** (`mission/wreck/`), Deep Reach's interior: cached batches chosen by depth, with the lamps, sparks,
  vents, embers and motes each frame, and its panels painted once on 2D canvases. Held call for call and pixel for
  pixel until #56, which added each passage's landmark: the surgical island, the pump well and its bridge, the
  occupied isolation tank, and the Ossuary's torn roof with a cargo rack that falls through it
  (`mission/wreck/compartments.ts`, `mission/wreck/turbine.ts`, `mission/scene/echoes.ts`). The set pieces between the
  landmarks, the squad's marks and the growth are `mission/wreck/walk.ts` and the files it names ([[First Contact]]).
- **The crew** (`mission/crew/`): the comms portrait, the figure and the officer's close-up, painted on 2D canvases in
  the game's thread, every clock counted at 16 Hz. Held pixel for pixel.
- **The score** plays the takes of the owner's v3 mix where a sound has no Freesound pick
  ([[The Game Plays the Owner's 66 Picked Takes, the Audio v3 Mix]], back by
  [[We Make Stargrim's Sound Ourselves, Back on the Original Theme]]) on the page's
  shared audio context, from `audio-v3/index` (`client/src/page/audioBank.ts`). The first gesture wakes the mixer.
  The music is The Hollow Orbit's first album ([[The Game's Music Goes Back to the First Album]]):
  `tools/stargrim/derive_album.py` takes each place's loop from the mission pack, as `album/<cue>`, and the page cuts
  each to its whole bars and plays a fight's with its drums, a second file (`page/passage.ts`). Triage and Ossuary
  play their room bed alone. Pumps and Quarantine play their track once from its first bar, and it fades into the
  room after 19.2 seconds ([[The Pumps and the Deep Wreck Play The Unheard and Empty Chapel]]). A fight plays its own
  track, and the area's comes back after it. Losing the room or the music leaves the other playing.
  The opening's film plays The fifth light, from the opening's own pack. The opening and descent keep their picture
  clocks.
  The Iron Vow plays the vessel's own theme, `music/vessel`, made as the game is deployed
  ([[Enemies Have Varied Sounds, and the Iron Vow's Music Is Made Again]]). The finale's seven pieces are made the same
  way ([[The Intro's Finale]]). A cue comes in where its `starts` on the sheet says; one without it keeps the place in
  the bar of the music before it.
  The flight over Raum is the owner's pick of ChatGPT's change
  ([[The Flight Over Raum and a Landing Take ChatGPT's Change, the Rest Stays]]):
  its room is the open air the owner picked on Freesound, at the level and the 25.6-second loop of the studio's outdoor
  recording it takes the place of, through a 620 Hz low-pass filter. It falls back to the v3 wind while the pick fails,
  retrying on the next press. Its music is quieter. The camera's escort, convoy, firefight and hull arcs are heard as it
  passes them, on the Ambience slider, and stop at the cut to the wreck: the game sends their positions through
  `game/surveyTrack.ts`, and `page/surveySound.ts` plays them under the shared voice limit.
  Each sound's recording, level, timing and what stops it, each piece of music's and each room's are one line of
  `platform/sounds.json` ([[Using the Sound Board]]).
  One ceiling limits the mix
  ([[Every Sound Is Levelled by One Rule and Held Under One Ceiling, as No Shores']], `page/soundMeasure.ts`,
  `page/scoreMixer.ts`); the music and the loops keep their takes' levels. Mono takes play 3 dB up, to make up for
  what the centred panner takes. The sounds the owner picked on Freesound ([[Picking Sounds on Freesound]]) play in
  place of their takes, as `freesound/<cue>` from the art's table.
  - What no rule sends a sound for is heard from the run's own state in the client: enemies' steps, calls and
    cries, a round passing close, low health, the fall, a crouch, orbital calls and landing loot
    (`game/momentTrack.ts`). The menus' sounds play on a context of their own, as pause suspends the game's
    (`page/panelSound.ts`).
  - An enemy's sound plays from where the enemy stands, and the ear follows the player's place and look while it does
    ([[Enemy Sounds Come From the Enemy, and Reloads Are Quieter]]): the rules say it `at` a point
    (`Run::enemy_sound`), `game/earTrack.ts` tells the ear and `page/placedSound.ts` places both. A soldier's fall
    plays from the body the same way (`game/fallTrack.ts`).
  - In the wreck a visible threat after the shutter opens is a fight, which leaves the music there playing; with none,
    the cue follows the passage the player is in: Triage, Pumps, Quarantine or Ossuary. Walls, sealed plates and
    bends break the sightline. See `game/threatMusic.ts`.
  - At the relays a fight brings in Siege's loop, and 6.4 s of quiet the sky's theme again, from its first bar
    ([[The Sky's Music Starts Over After Each Skirmish, as Before]]). The wreck holds its fight as long.
  - A fight and the quiet turn into each other over a bar, on the beat (`page/musicChange.ts`;
    [[The Intro's Music and Its Fights Turn Into Each Other]]).
  - A motor, the ground under it and the Axis overhead are heard for as long as they last ([[Vehicles]]).
  - Seventeen contact sounds follow the wreck, ducts and door. The v3 mix has no takes for them: fifteen are the owner's
    Freesound picks, and the wire's snap and the nest's rustle come from the v15 studio (`studio/index`).
    Walking alternates feet on each surface's take. A jump, ledge grab, slide, hard landing and boost have separate
    sounds. Aim and ready stay silent.
  - **The dialogue's sounds and the player's name**, ChatGPT's v21 (`page/dialogueEffects.ts`, `platform/directions.ts`,
    `speech/delivery.ts`, `game/speechTrack.ts`): each line of Search Four, the archive and the talk aboard goes to
    `Score.blurb` as one take with its transcript, so its caption, the mouth and its effects keep one clock through a
    pause, a seek or an interruption; the pause menu keeps the whole text. A thread of its own makes the voice
    (`speech/speechWorker.ts`), and the page plays it from as far in as the caption is by then (`page/blurb.ts`). The
    page makes it itself until that thread has answered once, and where it fails. Its effects are the game's own
    sounds, cut short (`platform/sounds.json`): the v3 mix's, the owner's Freesound picks in their place, the radio
    static, the lattice and the two cries among them, and the wreck's door hit and breach. The commander says the
    recruit’s callsign by radio and aboard ship, made with the line from English spelling (`speech/nameVoice.ts`); one
    with no Latin letter or digit is said as Four. The speech volume sets the voices; the effects play under the sound
    effects volume.
  - The rules send magazine removal at reload start for Dorset, Jovian and the Gatling. The second sound
    plays when the magazine fills. A switch before that point cancels it. Crimson and Saturnian each
    sound once at the start, as does any fitted Armory weapon. Both practice and the room use these rules.
- **The Bulwark's encounter**, from ChatGPT's standalone Lattice Bulwark v3.3 and none of its bundled older mission:
  the fight draws the Bulwark from that package's two pages, and the rules hit each organ where its cel shows it
  (`crates/mission/src/poses.rs` reads `tools/stargrim/bulwark-poses.tsv` as it builds). Its brood of pods and
  Skitterlings (`crates/mission/src/brood.rs`, `scene/brood.ts`), the roar as the chest opens, the right-first
  death, the claws' contacts on the deck and the brood's count on the meter come with it. The pages and their
  table reach [[The Art]] through `tools/stargrim/derive_bulwark.py`. The approved mix covers both deaths. The
  scripted run flies the vault practice after the campaign, so its fingerprint covers the brood, the roar and both
  deaths; tests hold the poses, clips and clock to the three tables. The awakening stays v3.3.1's.
- **The menus** (`page/menu*.ts`): the reference's markup and style kept whole, on a stage over the game's canvas.
  On a screen wider than tall the stage fills it, each length ChatGPT measured by its 16∶9 stage's width measured by
  the 16∶9 picture that fits the screen, and what sits by an edge stays inside the safe area; on one taller than wide
  the stage is ChatGPT's 16∶9 box. The game opens each menu with what it shows; the page sends back each choice and
  the settings, which stay in the browser. The account screen registers, or signs a returning player in, through
  [[Accounts]] ([[The Account Screen Speaks of Real Accounts]], [[A Returning Player Signs In on Any Device]]): its
  button says so while they answer and takes no second press, and a refusal gives it back with the callsign kept.

- **The layout** (`scene/screen.ts`, [[The Mission Fills Every Screen]]): on a screen wider than tall the mission takes
  its shape and holds the reference's whole 768×432 logical pixels: 432 high on a screen wider than 16∶9, 768 wide on a
  narrower one, so at 16∶9 each frame is ChatGPT's. The world, the Keel and Raum's sky see more at the sides of a wider
  screen than 16∶9 and more above and below a narrower one, such as a tablet's 4∶3 (`zoom`); the films' bars, fades,
  vignette and eyelids cover the screen, and the title's poster and film cover it as the opening's film does, a soft,
  dim copy of them filling what they leave (`draw.ts` `titleBox`, `surround`). Each piece of the HUD, the hands and the
  touch controls keeps its size and moves by an offset (`edge`) to the edge or corner of the safe area it sits by in the
  reference; the hands and the reticle by the screen's middle and foot. A finger is placed by the same offsets, and the
  left thumb steers on the reference's share of the width. The menus' style gives the safe area to the game as the
  canvas's scroll margins. A screen taller than wide shows the 16∶9 picture across its width, with bars.
- **The loop** (`game/shell.ts`, ChatGPT's `game.js`): keys, the mouse, a pad and fingers made into the run's acts;
  the menus' routing; the run's hooks to the score and the menus. Beside it are `game/controls.ts` (the input, with
  ChatGPT's fingers among it), `game/menuState.ts`, `game/sparks.ts` (the particles) and `game/layers.ts` (the stacked
  canvases, [[GPU Drawing]]). `page/film.ts` plays the title film and posts its frames to the game. Each player's run
  is stepped by [[The Room]] too, and the page's is held to it ([[Prediction]]).

## Return to Raum

The end of the mission hands the ship to Homecoming. The arrival flight, transfer and walkable Sol Court share
the same game worker (`game/homecoming.ts`, `game/homeRoute.ts`, `game/homeInput.ts`). Four faction districts open off
the court, each built in `gpu/districts.ts` and the `gpu/district*.ts` beside it. Each envoy works behind the original
desk at the end of the district street. The four workshops face their gates. Open promenades with benches and planting
take their former places beside the square. High Market's west row
houses the Black Market and Convenience Market, with the Armory and Tailor across the memorial in the east.
The sellers and envoys use the same conversation camera and inspection controls. The Armory checks
the commander's pledge before showing or selling weapons. The Black Market sells throwables.
Only these eight staffed counters and the commander's own gathering take an interaction (`game/courtResidents.ts`).
`gpu/courtLife.ts` assigns each original local once. Sixteen civilians work around the square and four more
in each district. Each faction posts four uniformed staff alongside its envoy. Four people work along the
north span and lookout. Six more civilians rest on the original garden benches, promenade seats and orchard rim.
With the four market sellers the scene has 66 people before the commander's party.
`game/courtCrowd.ts` samples each track once per frame for the actor, contact shadow and incidental speech.
See [[Sol Court Market Walk]] for the shift assignments, counter bindings, daily display source and remaining room work.

Online, the other commanders in the city stand and walk in it on the crew rig, each under a plate with their name,
level and title (`game/commanderPlates.ts`, `game/courtActors.ts`, `gpu/courtFigures.ts`, `gpu/courtSight.ts`), as the
room says ([[The Shared City]]). The route to each district (`game/courtGuide.ts`) leads the compass's pin
([[Sol Court Market Walk]]).

The first flight shows the commissioned vessel's name, colors, pattern and confirmed insignia on the
orbital carrier. The separate Kestrel shuttle takes the commander down to Arrivals automatically.
Walk between the markets, lookout and districts. The envoys read the pledge for recruitment.
Hold N for 1.25 seconds anywhere in Sol Court to board the named vessel. Hold N again on the deck to transmat back
to Arrivals. On a pad, hold Y. On touch, hold the destination button. Each trip requires a fresh hold
(`game/travelHold.ts` and `game/boardHold.ts`). Releasing early cancels it.

On first boarding the client sends one `boardVessel` act. The room mounts the orbit checkpoint only for a living,
debriefed commander on a paused, cleared run saved at orbit outside practice. A refusal releases the scan.
Repeat trips in the same visit keep the commander's place on the deck. See [[Location Skies]] for
the position of the moon. The standalone Recruits v2 desk and its squad saves are review fixtures. Keep account
and room authority in SG3 when connecting that desk. See [[Checking the Stargrim Builds]].

## Earlier comparison limits

- Side by side with ChatGPT's build at 1280×720, the beats from the search to the extract differ in under 0.3% of
  their pixels. The title and the crossing differ where the film plays in real time, the account screen where its
  words are Stargrim's own, and the survey by about a tick, its cause unchecked. The boss, the meeting and the orbit
  were not compared. Other shapes than 16∶9 have no reference to hold to: ChatGPT drew only 16∶9.
- No part has been drawn on a real GPU; every check so far ran on Chromium's software WebGPU.
- Where the Bulwark v3.3 differs from v3.3.1 outside its encounter, v3.3.1 stays: the gate opens 2.9 s after the
  death (v3.3 opens it at once). The boss's caption also comes from v3.3.1. The
  awakening ends on v3.3.1's page and the fight starts on v3.3's, in the same view: the body visibly changes there.
  Beside v3.3's own vault page, the brood, the roar and the right-first death land within a few hundredths of a
  second of it; the two were not compared pixel for pixel.

For the system, observer and horizon rules, see [[Location Skies]].

The playable intake and current route are described in [[First Contact]].
