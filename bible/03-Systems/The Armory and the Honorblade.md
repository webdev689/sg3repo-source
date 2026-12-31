---
type: system
status: live
code:
  - crates/mission/src/armory.rs
  - crates/mission/src/armory/handling.rs
  - crates/mission/src/armory/pattern.rs
  - crates/mission/src/armory/pattern_tests.rs
  - client/src/mission/bore.ts
  - client/src/mission/bore.test.ts
  - crates/mission/src/tick.rs
  - crates/mission/src/armory/tests.rs
  - crates/mission/src/outgoing.rs
  - crates/mission/src/blade.rs
  - crates/mission/src/blade/stats.rs
  - crates/mission/src/blade/contact.rs
  - crates/mission/src/blade/tests.rs
  - shared/armory.ts
  - client/src/platform/armory.ts
  - client/src/page/fieldArmory.ts
  - client/src/page/fieldArmory.test.ts
  - client/src/page/armorySound.ts
  - client/src/page/armorySound.test.ts
  - client/src/platform/armory.test.ts
  - client/src/page/fittedArt.ts
  - client/src/page/fittedArt.test.ts
  - client/src/page/fittedLayers.ts
  - client/src/game/reloadTrack.ts
  - client/src/game/reloadTrack.test.ts
  - client/src/game/meleeDeployment.test.ts
  - client/src/game/bladeInput.test.ts
  - client/src/game/fieldLoadout.test.ts
  - client/src/mission/arms/firearms.ts
  - client/src/mission/arms/firearmAtlas.ts
  - client/src/mission/arms/firearmAtlas.test.ts
  - client/src/mission/arms/firearmMotion.ts
  - client/src/mission/arms/firearmMotion.test.ts
  - client/src/mission/arms/firearms.test.ts
  - client/src/mission/arms/sights.ts
  - client/src/mission/arms/opticPlate.ts
  - client/src/mission/arms/emitter.ts
  - client/src/mission/arms/offAxisGlass.ts
  - client/src/mission/arms/reloadLight.ts
  - client/src/mission/arms/sightMotion.ts
  - client/src/mission/arms/sightMotion.test.ts
  - client/src/mission/arms/reflex.ts
  - client/src/mission/arms/reflex.test.ts
  - client/src/mission/arms/ironArt.ts
  - client/src/mission/arms/ironGates.ts
  - client/src/mission/arms/ironRings.ts
  - client/src/mission/arms/ordnanceLight.ts
  - tools/guns/readyArt.cjs
  - client/src/mission/arms/readyPlate.ts
  - client/src/mission/arms/readyEdges.ts
  - client/src/mission/arms/readyEdges.test.ts
  - client/src/mission/arms/gunPack.test.ts
  - client/src/mission/arms/kick.ts
  - client/src/mission/arms/reload.ts
  - client/src/mission/arms/shotProjection.ts
  - client/src/mission/arms/shotProjection.test.ts
  - client/src/mission/scene/camera.ts
  - client/src/mission/scene/camera.test.ts
  - client/src/mission/scene/damageNumbers.ts
  - client/src/game/damageNumbers.test.ts
  - client/src/mission/scene/feedback.ts
  - client/src/mission/scene/weaponFire.ts
  - client/src/mission/scene/weaponFire.test.ts
  - client/src/mission/arms/bladeProfile.ts
  - client/src/mission/arms/bladeProfile.test.ts
  - client/src/platform/meleeArt.ts
  - client/src/mission/arms/blade.ts
  - client/src/mission/arms/bladeReach.ts
  - client/src/mission/arms/bladeMargin.ts
  - client/src/mission/arms/bladeMargin.test.ts
  - client/src/mission/arms/blade.test.ts
  - client/src/mission/arms/bladeAtlas.ts
  - client/src/mission/arms/bladeLight.ts
  - client/src/mission/arms/hands.ts
  - client/src/mission/arms/throws.ts
  - client/src/mission/crew/actorBank.ts
  - client/src/mission/crew/actorPose.ts
  - client/src/mission/crew/actorPose.test.ts
  - client/src/mission/crew/fieldPlayer.ts
  - client/src/mission/crew/bladeOutfit.ts
  - client/src/mission/crew/outfit.ts
  - client/src/mission/crew/outfit.test.ts
  - client/src/mission/crew/uniform.ts
  - client/src/mission/crew/attire.ts
  - tools/stargrim/derive_armory.py
  - tools/stargrim/test_derive_armory.py
  - tools/stargrim/pack_guns.py
  - tools/stargrim/test_pack_guns.py
  - tools/stargrim/armory.cjs.in
  - tools/stargrim/actor_armory.py
  - tools/stargrim/actor_armory.cjs.in
  - tools/stargrim/blade_art.py
  - tools/stargrim/blade.cjs.in
  - tools/guns/mission.cjs
  - tools/guns/mission.py
  - crates/mission/src/armory/frames.rs
  - crates/mission/src/armory/rack.rs
---
# The Armory and the Honorblade

A recruit carries a firearm and a blade. The twenty guns and the blades are drawn in code
([[How a Gun Is Drawn in Code]]). The sounds, the soldiers' bodies and the original Honorblade come from
ChatGPT's Armory v13 Handguns R5.

## How it works

- **Fitting a weapon.** Once the primary is recovered, Starfarer → Inspect opens the Armory. The player picks a
  foundry, a model, a variant and a sight, then **Equip & resume**. Twenty weapons, two variants each, 54 sight views
  and four handguns with projected stock sights. The starter keeps the campaign's tuning until the player fits a
  loadout. The Gatling keeps its own slot.
- **The room decides** ([[The Room]]): it checks each choice, keeps the ammunition across a swap, and owns firing,
  cooldowns, each foundry's effects, the blade's contact, its movement, combo timing and damage (`armory.rs`,
  `blade.rs`). The loadout is saved on the profile's v3 record. Haul and resupply follow the rules that already
  stand. The page sends the fitting before it unpauses (`game/shell.ts`).
- **Damage numbers** show enemy health removed by the player's attacks in Armory points. The mission emits
  a transient impact after mitigation and caps it at the health left. A blocked hit keeps its shield cue.
  Matching hits on the same enemy within 160 ms of the first add together before rounding. Weak points,
  breaks and kills have distinct shapes and share the reticle's colours. Numbers stay at the impact,
  respect the camera's sight line and expire on the mission clock. Reduced motion removes the lift and
  size change. The Gameplay switch defaults on and is independent of Hit markers.
- **Firearms** are played from one table, `firearms.json`: each gun with each of its sights, ready, aimed, through its
  shot from both, and through its reload, with the hand and arm of each of six skins and the bionic one as a layer of
  their own. The table shows the plain barrel, no grip and the basic magazine. Other fittings still count in the
  rules. The table also gives each gun's screen position, kick, muzzle and magnification. The workbench and the
  table use the same handgun sprite motion from `page/src/live.js` for ready fire. The muzzle follows each exposure.
  A long gun is shifted.
- **Raising or lowering the sights** takes the same time while firing as it does at rest. Each tick advances
  the soldier's aim before resolving the next shot. A round keeps the spread it had at ignition. Crossing the
  sight threshold during recoil uses the same exposure in the other view, without restarting the flash.
- **First-person reloads** step at the Honorblade's 15 pictures a second ([[Melee Attacks Look Choppier]]), over the
  time the fitted weapon takes in the rules. Each gun's reload is drawn to the sounds it had in the Armory's own kit.
  Its recording now ([[Every Gun and Ordnance Weapon Has Recorded Sounds of Its Own]]) keeps the reload's own length at
  its own pitch (`page/quickened.ts`), however quick the reload is. Third-person actors use their original clocks.
- **What is left in a Jovian gun shows on the lit strip along its back.** It goes dark from the back forward as the gun
  fires, and the reload lights it again.
- **Cross-Trained** lets a soldier carry two issued guns. Press 1 for the primary or 2 for the secondary. With
  the secondary drawn, press 2 again for a carried support weapon. Cycle also visits all three. The two issued guns
  keep independent magazines, reserves and heat. While both are issued, each gets three quarters of its usual
  reserve, rounded down. Magazine sizes stay the same. Crimson uses three quarters of its charge allowance.
  A support weapon keeps its own ammunition and never triggers this penalty.
- **Armory exchanges** use the existing Use action. The room keeps one empty mount for the primary,
  preserves the exact magazine and reserve fractions, and saves changed fittings against their original
  variants. A swap cannot cancel a reload, burst, vent or field treatment. Wall art and supports are
  89% of their former span. Reach, inventory icons and carried sprites keep their original sizes.
- **Recoil moves the next round.** The room resolves a shot along the current bore before applying its impulse.
  The first round from rest goes where the player aims. Subsequent rounds follow a repeatable pull for the foundry.
  The weapon family sets the rise, drift and return time. The cadence and actual spacing of rounds affect how far
  the gun can settle between shots. The handheld Gatling has a separate pattern. The gun settles from the last
  shot on the mission clock. A dry trigger contributes nothing.
- **Control** comes from pulling against the climb, aiming down sights and crouching. Movement increases the kick.
  The same handling value used by the spread system includes the recruit, Grip, Momentum, Entrenched and Jovian
  pressure at ignition. A kill can affect the next round. The selected copy owns the pattern, including in co-op.
  The vessel lanes keep their stock weapons. The score uses each confirmed shot's pre-impulse direction.
- **Camera shake** controls the extra jolt of a shot or impact. Reduced motion keeps a clear view of the actual
  bore. Neither setting changes the next hit. The first-person weapon moves back on firing, with the sight,
  scope mask and muzzle following the same pose. Raw look input stays independent, so rendering a second frame
  or receiving an absolute mouse update cannot double the force or erase it.
- **A sniper's scope blurs the world around it**
  ([[Sniper Scopes Blur the World Around Them, and First Person Sees Wider]]). The table holds each scope's
  glass. `camera.ts` hands it to the renderer from half aimed,
  the blur growing as the sight comes up, and the world outside it is drawn out of focus ([[GPU Drawing]]).
- **First person sees 103° across** on a 16:9 screen, one figure (`EYE_FOV`) for the mission, the rescue and the vessel.
  A plain sight narrows it by half again. A magnified one keeps its own magnification.
- **A muzzle flash burns on its own barrel**, from the hip and down the sights alike, behind the gun, the glass and the
  reticle. A shot whose barrel a sight hides comes up from under the lower edge of the glass.
- **Down the sights a gun shows its own sights and no crosshair**, the shotguns too. The Gatling and the Flamethrower,
  which stay at the shoulder, each show a ring of their own (`ordnanceHud.ts`), and the Lobber a scale of ranges
  (`lobber.ts`).
- **Aimed optics use the fitted model.** At equip time, `opticPlate.ts` separates the housing, glass and range
  marks from the exact aimed attachment in the weapon sheet. It clears the printed centre so `emitter.ts` can
  draw one live mark over the glass and weather. Room lighting reaches the metal. The reticle has a dark edge,
  three steps of glow and a bright pixel core. `sightMotion.ts` keeps the housing and mark on the same axis
  during recoil. The handguns keep their projected sights when the rail is bare.
- **A lowered magnified optic reflects its coating.** The five Saturnian prisms in R8 use the combiner material.
  `offAxisGlass.ts` reads the highlight on each Meridian to orient a stepped jade reflection as the gun rolls.
  The corrected kit seals the prism. Open reflex panes still transmit the scene through a visible coating.
- **The mount shares the gun's silhouette.** During equip, `mountLight.ts` resolves the housing against the rail
  at the same resolution as the receiver. The outer contour narrows to a half pixel and the foot casts a material
  shadow. The hand guards the join during a reload. Room light reaches the housing through a separate metal mask.
- **Fifteen guns carry physical iron sights.** Each has its own post, mount and gate in the material and shape of
  its ready sprite. The worker caches the metal and luminous inserts for the equipped weapon and finish. The point,
  field light and Warden's charge continue to change as the player aims. The four handguns project their marks.
  Longwatch carries its long scope as standard.
- **The light travels with the metal.** At equip, `readyPlate.ts` prepares the carry, aim, shot and reload
  tiles at twice the native resolution. A shared pose reuses the same tile. `weaponPixels.ts` maps the
  baked and moving receivers to the same steel, painted metal and grip tones before applying a skin.
  `weaponBevels.ts` groups shallow shade changes on the original grid and lights connected edges.
  `receiverLight.ts` follows two points on each receiver through the kit's poses, including the wrist arc
  of a firing pistol. Grooves interrupt the highlight. The kit's four bands of muzzle light remain separate.
  Hands, gauges and both reload clocks keep their original layers and timing.
  `receiverRidges.ts` stores the two ends and depths of each drawn edge. During the reload, `reloadCamera.ts`
  projects them into the moving pose. The finer lighting in `reloadPlate.ts` can only change matching metal.
  Only occupied hand pixels receive the hand's shadow.
- **Heavy ordnance reloads in held poses.** The Gatling, Flamethrower and Lobber use separate sprites for
  the braced body and the hand carrying the load. The drum counter moves with the drum. The room's
  release and seating times still determine when the hand lets go and the fresh load takes effect.
- **The gun and its scope share one skin** ([[A Scope's Frame Takes the Gun's Color]]). `opticInk.ts` separates the
  housing from the glass and markings before painting the frame. For an opaque lens seen from the side,
  the R8 sheet uses the same steel swatches for reflected light and some hardware. Those accents keep
  their original colour.
  Heavy ordnance lights its indexed metal at load time. The Honorblade guard uses short steel highlights.
- **Side views share the foundry colours.** `weaponEnamel.ts` supplies the material ramps for the
  first-person worker, inventory profiles and soldier build. `fieldAtlas.ts` recognises both the native
  metals in the R8 bank and the finished colours in new bakes. Each model uses its foundry's three ramps.
- **Small details stay on the pixel grid.** `weaponFacets.ts` groups isolated shade changes on broad
  plates and lights the lips of fixed luminous strips. The charge map controls moving bars. The steel
  wrist has its own eight shades and stays separate from the weapon finish.
- **A kick never lifts a gun clear of the foot of the screen**: the last row of the aimed cel runs on down
  (`firearms.ts`).
- **Each gun's shot has its own look** ([[Every Gun's Shot Has Its Own Look]]). `shotProjection.ts` gives it from the
  foundry, the class and the model: its colour, its weight, its pellets and its barrels. The field (`weaponFire.ts`) and
  the Foundry's range (`foundryReelRange.ts`) both light the muzzle and the hit from it, the muzzle where the barrel
  stood at ignition (`ignition` in `pose.ts`), before the kick. Nothing is drawn between the two
  ([[The Player's Guns Show No Tracers]]).
- **The Foundry's range shows a gun as the field does** (`foundryReel.ts`): it raises the sight, narrows the view by
  the same lens (`sightFov.ts`), counts rounds, heat and reserve, and reloads. With its sound on, each shot and the
  reload are heard, and a reload's sound ends with its loop (`foundryPlayback.ts`). It waits for its own Husk alone,
  not for the mission's other enemies.
- **The player's outfit** comes from the same Commander rig before and after pickup. The R5, HipFire and Traversal
  exports record each pose's joints and mark the visible cloth. The game fits the saved outfit to those joints,
  preserving the hands, weapon, muzzle and effects. Background soldiers retain their foundry uniforms.
- **On a mission everyone wears their faction's attire** ([[On a Mission Everyone Wears Their Faction's Attire]]):
  every commander sees each soldier, their own, another's and themselves in third person, in the uniform of the faction
  that soldier serves, the one the menu shows them in. `crew/attire.ts` holds the four, over the same joints and cloth
  as an outfit, and `fieldLook` (`shared/crew/portrait.ts`) says which a soldier wears. A soldier with no faction has
  the militia's fatigues. None of the four can be picked, bought or saved as an outfit.
- **Movement.** In first person every gun keeps the old guns' idle, walk and sprint
  ([[Every Gun Keeps the Old Walk and Sprint Movement]]): each old cel was the resting cel shifted by a few pixels,
  the same for every gun, and `firearmMotion.ts` shifts the gun by those pixels, one walk or sprint cycle per step.
  In third person the belt hilt is drawn on the R5 soldier alone and bobs with that soldier's own walk step or
  sprint frame (`hipBob()` in `blade.ts`), so it stays on the hip.
- **Melee.** The balanced Honorblade, the fast Shank, the heavy Cleaver and the long Estoc are equipped in the
  recruit's inventory as a gun is ([[Melee Weapons Are Treated Like Any Other Weapon]]). Each has its own damage,
  reach and timing for every move. The inventory reads `shared/crew/meleeStats.ts` and the room compiles the same table
  into `blade/stats.rs`. The choice travels with the recruit. Each pattern uses the same hand poses and its own edge,
  guard and point in both views. The Shank closes further on a lunge so a follow-up cut can reach.
  Common, Uncommon, Rare, Legendary and Isotope blades deal 100, 107, 115, 125 and 138 percent of
  the listed damage, rounded to the nearest integer. Grade leaves reach and timing alone.
  Each + of a blade adds 3 percent of the listed damage, up to +10 ([[Blades Upgrade to +10, as Armor Does]]).
  A blade cannot gain levels or take attachments.
  The opening recruit takes Hale's Common Honorblade on the way into the ward. A deployed crew
  carries the grade and pattern chosen in [[The Crew Between Missions]].
  Every attack uses one key ([[One Key for Every Melee Attack]]). Press **V** by default, tap B on a pad or use
  the strip on touch. Sheathed it is a quick cut; drawn, a plunge in the air, a lunge at a sprint, else the chain's next
  strike (cross, return, rising, then the heavy). The strip shows the active melee key. **3** by default (hold B
  on a pad) draws or sheathes. Drawn, the fire button strikes the same way and chains while held. Touch uses the strip's
  hit areas and buttons that follow what the player can do. While a press must wait, through a reload, a weapon switch,
  a throw, a climb or a sheathe, the two keys stay in place, dimmed. A boost pack takes nothing from the blade
  ([[The Blade Can Be Drawn With a Boost Pack On]]).
  A mantle interrupts the swing and frees the hands for the climb. A drawn blade returns on top,
  while a quick cut from the sheathed position leaves the gun selected.
  **F** stays Utility, and heals with the blade drawn ([[The Utility Slot Uses a Medpatch]]).
  Attacks are drawn on a 15 fps clock ([[Melee Attacks Look Choppier]]), `held()` in `bladeAtlas.ts`.
  In first person the blade, the hands and every move are drawn by the guns' kit
  ([[The Honorblade Has a New Model, and Its Attacks Open Up]]), and the view leans a little after each picture of an
  attack (`bladeLean`, eased by `scene/camera.ts`; [[Swings and Rides Shake the View Much Less]]).
  A throw leaves it still. It comes home as the wrist map or the Orbital list
  puts the blade out of view, and reduced motion keeps it level. The camera's `yaw` and `pitch` are then the picture's,
  and its `look` is the player's own, which a health bar, a store's label and a vessel's name go by. The spark waits
  for the room's hit and the first held contact pose. The sight and the room's aim stay in place.
  `blade_sheets.txt` and `blade_cels.json` hold the drawings, `blade_art.py` packs them with the soldiers' R5 blade.
  The resting grip stays at 3.5 logical pixels per texel across screen shapes. The point
  tapers above the old crop. At contact, a cut reaches out to 3 logical pixels per texel on a
  432-high screen. Taller views allow up to 3.5. Wider screens keep the same scale. The first
  contact drawing places a lit edge texel under the spark, nine texels below the eye for a
  swing and at the eye for a thrust. Where the original drawing ended, the wrists, point and trail
  continue in the same inks. The grip returns after the follow-through. When a linked cut reaches the ready drawing,
  its scale and position come back on that same frame. Check the release after two cuts
  and the switch from the Claret on a phone and a tablet.
  During a sprint, slide, jump or fall, the point lowers over 12 ticks, by thirds. A crouch lowers it halfway, drawn
  as the second third. The gun stride and landing tracks move the whole grip, and a thrust continues from the lowered
  position without delaying contact. The metal takes the foundry's colours and the hand its skin's.
  From outside, the soldier uses the R5 moves with the equipped blade. In the three rear views the body hides the
  parts of a strike
  that pass in front of it. The free hand follows the guard and recovery. Both views still use the same contact times
  and combo transitions. For the Honorblade, quick deals 36, cross 32, return 36, rising 52, heavy 84,
  lunge 54 and plunge 66 in armory units. A fresh Skitterling falls on the second light strike. A standard Husk or
  soldier falls on the third.
  Secondary targets in the sweep take 55% of the primary damage. On lethal hits, including sweeps, the room selects
  the soldier's anatomical fall or records the Husk or Skitterling's cut direction (`bladeCut`) and the attacker's
  bearing (`downYaw`). The client separates the affected part on the existing death frames and lands it on the deck.
  Turning the camera leaves the direction of the strike intact. Flickers keep their shatter and the Bulwark keeps its
  armour.
- **The art.** `tools/guns/mission.cjs` draws the twenty guns in a browser and `mission.py` packs them, with their
  side views for the inventory, into `firearms.json`. `outfitting.cjs` gathers each gun with its parts for the
  workshop, and `field/actors.py` puts the same guns in the hands of the Armory's soldiers. All three are the
  `coded-guns` pack ([[Checking the Stargrim Builds]]), made in a browser and pinned, because a deploy has none.
  `derive_armory.py` lays them out with the Armory's blade and sounds in `derived/armory/`, which the art Worker
  serves. In first person only the held gun's sheet is decoded. A skin is laid on its pixels then, and on the HUD's
  picture, in the colours the inventory shows (`skinned` in `platform/armory.ts`), as Safari has no filter for a
  canvas. The separate optic layer lets the frame take the finish while the glass keeps its coating.
  `gunPack.test.ts` holds the pinned pack: its table,
  its tiles, and a picture of the gun at every exposure, round count and moment of a reload.
  The third-person actors are how a mission draws the rest of the squad (`squadWorld.ts`,
  [[The Armed Soldier Stays, for Other Players to See]]). The commander's hands and the utility slot's pictures
  that fail are asked for again the same way.

## Limits

- The gun in the hand on a mission shows its sight but no fitted barrel, grip or other magazine. The soldiers' bank
  tells guns apart by gun and sight, or cylinder size on Marshal. A soldier's handgun uses its bare frame.
  The projected mark appears only in first-person ADS.
- The inventory, HUD and actor bank use the metal colours in the flattened profile to select the paint.
  A newly authored material outside those ramps needs its own entry in `weaponEnamel.ts`.
- The deploy reads `Stargrim-Armory-v13-Handguns-R5.html` from the `sg3-handoff-1` release and assembles
  `Stargrim-Coded-Guns-R9.zip` from the pinned parts on `assets/coded-guns-r9` ([[Checking the Stargrim Builds]]).
- The game's own code drew all twenty guns with each of their sights, ready, aimed, firing and at two moments of the
  reload, and moments of each blade move, throw and climb and of the wrist map's arm, on normal, wide and square screens
  and in steel. No one has said yet how any of it looks through a mission, on a phone or on a real graphics card.
- The damage numbers were tried in a local browser with a touch screen imitated. How they go with a controller, the
  blade, a grenade or online, no one has said.
- No one has said yet how these go in play: the one melee key ([[One Key for Every Melee Attack]]), a limb the blade
  severs, the lighter firing shake, a Medpatch raised from the slot, its film and its heal, the Honorblade's feel and a
  weapon swapped at the wreck's wall. The last two were tried in a local browser, the others offline.
