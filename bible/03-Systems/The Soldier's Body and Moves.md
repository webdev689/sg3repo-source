---
type: system
status: live
code:
  - crates/rules/src/recovery.rs
  - crates/mission/src/second_wind.rs
  - crates/mission/src/squad/aid.rs
  - crates/mission/src/tick.rs
  - crates/mission/src/traversal.rs
  - crates/mission/tests/traversal.rs
  - crates/mission/tests/expedition.rs
  - client/src/game/controls.ts
  - client/src/game/shellAction.test.ts
  - client/src/mission/recovery.ts
  - client/src/mission/crew/rescueCarry.ts
  - client/src/mission/scene/perspective.ts
  - client/src/mission/scene/boostGauge.ts
  - client/src/game/commanderView.ts#CommanderView
  - client/src/game/commanderLens.ts#CommanderLens
  - client/src/mission/scene/squadWorld.ts
  - client/src/mission/arms/jump.ts
---
# The Soldier's Body and Moves

How a soldier moves, is seen and gets health back, and how one soldier lifts, carries and revives another.

## How it works

- **Squad recovery** uses `rules::recovery::Recovery` for each downed teammate. A standing player
  or AI can carry them or revive them where they fell. A lift takes 126 ticks and set-down takes 114.
  Picking someone up, carrying them and setting them down leave them incapacitated and cost no charges.
  Hold Interact in reach for three seconds. Release, leaving reach or a new helper breaks the hold.
  Only `Event::Revived` returns the teammate to play and spends one charge from the shared pool.
  With zero charges, carrying remains available for extraction under [[Game Design]].
  `crates/rules/tests/recovery.rs` covers it. `squad/aid.rs` runs it for everyone on a mission
  ([[Operations]], [[The Shared Mission]]), and the intro's rescue is scripted ([[The Hollow Orbit's Parts]]).
- **Shared presentation** takes the teammate's name, the pickup or landing point, floor height and
  action age. Use the same paired rig and carry camera in every mission. During a revive the view
  stays in the helper's eyes, with the hold bar alone.
  Only the wreck supplies Hale's marks, the light from the conduit, the blast and the failed attempt.
- **Carrying someone** is always seen from outside ([[Carrying Someone Is Always in Third Person]]). As the lift
  starts the lens leaves the pilot's eyes and settles behind the pair. As the set-down ends it comes back
  into them, on the blast's first frame. Backed against a wall it swings around the pair through the open side
  and draws in before a corner, so neither of them leaves the view (`CarryCamera` in `scene/perspective.ts`).
  The codex opens over the same view. Up close the pair is drawn at three times the resolution from the
  same rig, and reduced motion holds the resting walk pose (`crew/rescueCarry.ts`).
- **Health** comes back on its own only for a recruit who rolled Second Wind
  ([[Only Second Wind Gives Health Back on Its Own]]). The room rolls that trait from the recruit's saved
  seed just as the page does (`second_wind.rs`), and a test on each side holds both to one list of seeds.
- **The player camera** on a mission is the commander's own eyes, but for a carry. The room owns the line of fire and
  the hit, and look, movement and guidance use the same heading in both views. A single shot kicks the view a little;
  automatic fire lifts it steadily instead, the Gatling least
  ([[Firing Shakes the View a Little Less, the Gatling Least]], `arms/kick.ts`).
- **On the vessel and in Sol Court** the camera starts behind the commander. V, R3 or VIEW changes it to their own eyes
  and back, and both places keep the same choice until the commander changes. The body is the one others see: it keeps
  its heading while the player looks round on the spot, and turns to where it walks. What is in reach goes by the
  commander, and what they face by where the player looks. The camera draws in at once before a wall, a door, a counter
  or a slope, and comes back slowly. With no room behind the commander it is their eyes until there is
  (`game/commanderView.ts`, `game/commanderLens.ts`).
- **Taking damage.** Each direction has an outlined arc. Its size and hold reflect the loss
  from that direction during the room's 650 ms injury window. Total HP lost appears left
  of the sight, clear of the squad rows. Below 35% health the cross and LOW HP stay visible
  after the impact fades, including with flashes off. On touch, the warning and loss move
  together to clear the movement stick. Boarding and leaving reset recent hits so hull
  percentages never add to lost HP. Vehicle hulls keep the 25% warning.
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
- **Steering in the air.** Hold forward through a running jump to carry the approach speed. The run key
  can come up after takeoff. A jump from rest can build up to walking speed. Turning costs some speed,
  and a light stick makes a gentler correction. Pushing against a wall carries only the speed along the wall.
  Walking off a drop and getting thrown keep the usual fall response. Aiming, firing heavy weapons
  and carrying a casualty keep their own movement limits. Press toward a reachable ledge to catch it.
  A second jump press fires a ready Boost Pack first. An unavailable boost or a crouch tap in the air
  leaves the catch available on that tick.
- **Directional input.** On foot with sights down, stick travel sets speed and stick direction sets
  heading. Full diagonal travel reaches the same speed as straight ahead. A long touch drag keeps
  its angle and still calls for a sprint after 51 pixels forward.
- **Drops and grips.** On a deployment, a soldier can pull up onto the end of a panel, a turned rail or a
  vehicle roof. The rules check the full shoulder path and release a grip if its support disappears. A drop of up
  to 3 m is safe. Each extra metre costs 12 health, rounded to whole points before the usual story adjustment.
  A jump counts the drop from takeoff even under a low beam. A Boost Pack burn can brake a fall.
  Boosting on the way up preserves the free rise of the jump. Damage goes through
  the soldier's normal health, recovery and debrief as a Fall, with no attacker arrow. See [[Operations]] for
  the ground under a bridge.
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
  To verify against the baked art, set `STARGRIM_REFERENCE` to the staged art directory for tests. GitHub runs them
  on each pull request that changes the client ([[Running the Checks]]).
- **Other actors** share these timing rules. The Sentry guard's aim, shot, recoil and muzzle
  flash use the same direction. The four fireteams use their own weapon timings and muzzles.
  Husk and Skitterling walks follow the actual path, with a short pause before returning to idle.
  Attacks, wounds, deaths and scripted entrances keep their authored timing. In Sol Court a
  resident starts talking on interaction and the body and shadow use the same frame and facing.

## Limits

- The scripted pilot finishes the campaign with no health coming back but by Second Wind. How hard that is for a person,
  no one has said.
- The jump and the Boost Pack that leave on the press, and the Bulwark's jump cue timed to them, are tested offline. The
  Boost gauge was tried in a local browser with a touch screen imitated. How it goes with a controller or online, no one
  has said.
- Hale's carry from outside is tested offline, and was drawn in a browser outside the game.
