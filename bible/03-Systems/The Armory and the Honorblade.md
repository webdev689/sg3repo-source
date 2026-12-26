---
type: system
status: live
code:
  - crates/mission/src/armory.rs
  - crates/mission/src/armory/handling.rs
  - crates/mission/src/armory/tests.rs
  - crates/mission/src/outgoing.rs
  - crates/mission/src/blade.rs
  - crates/mission/src/blade/contact.rs
  - crates/mission/src/blade/tests.rs
  - shared/armory.ts
  - client/src/platform/armory.ts
  - client/src/page/fieldArmory.ts
  - client/src/page/fieldArmory.test.ts
  - client/src/page/armorySound.ts
  - client/src/game/bladeInput.test.ts
  - client/src/game/fieldLoadout.test.ts
  - client/src/mission/arms/firearms.ts
  - client/src/mission/arms/firearmAtlas.ts
  - client/src/mission/arms/firearmMotion.ts
  - client/src/mission/arms/barrels.ts
  - client/src/mission/arms/muzzleFlash.ts
  - client/src/mission/arms/muzzleFlash.test.ts
  - client/src/mission/arms/firearmMotion.test.ts
  - client/src/mission/arms/handgunKick.ts
  - client/src/mission/arms/kick.ts
  - client/src/mission/arms/reload.ts
  - client/src/mission/arms/shotProjection.ts
  - client/src/mission/arms/shotProjection.test.ts
  - client/src/mission/arms/sightFlash.ts
  - client/src/mission/scene/camera.ts
  - client/src/mission/scene/camera.test.ts
  - client/src/mission/scene/damageNumbers.ts
  - client/src/game/damageNumbers.test.ts
  - client/src/mission/scene/feedback.ts
  - client/src/mission/scene/weaponFire.ts
  - client/src/mission/scene/weaponFire.test.ts
  - client/src/mission/arms/blade.ts
  - client/src/mission/arms/blade.test.ts
  - client/src/mission/arms/bladeAtlas.ts
  - client/src/mission/crew/actorBank.ts
  - client/src/mission/crew/actorPose.ts
  - client/src/mission/crew/actorPose.test.ts
  - client/src/mission/crew/fieldPlayer.ts
  - client/src/mission/crew/bladeOutfit.ts
  - client/src/mission/crew/outfit.ts
  - client/src/mission/crew/outfit.test.ts
  - client/src/mission/crew/uniform.ts
  - client/src/mission/crew/attire.ts
  - tools/stargrim/bake_barrage.py
  - tools/stargrim/bake_crimson.py
  - tools/stargrim/bake_handle.py
  - tools/stargrim/bake_scopes.py
  - tools/stargrim/barrage_hand.py
  - tools/stargrim/derive_armory.py
  - tools/stargrim/test_derive_armory.py
  - tools/stargrim/armory.cjs.in
  - tools/stargrim/actor_armory.py
  - tools/stargrim/actor_armory.cjs.in
  - tools/stargrim/blade_art.py
  - tools/stargrim/blade.cjs.in
---
# The Armory and the Honorblade

ChatGPT's Armory v13 Handguns R5 in the field: the player fits a primary weapon from a foundry and fights up close
with the Honorblade.

## How it works

- **Fitting a weapon.** Once the primary is recovered, Starfarer → Inspect opens the Armory. The player picks a
  foundry, a model, a variant and a sight, then **Equip & resume**. Twenty weapons, two variants each, 55 sight views
  and four handguns with iron sights only. The starter keeps the campaign's tuning until the player fits a loadout;
  the Gatling keeps its own slot.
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
- **Firearms** use the approved sprite hands, angled recoil, moving sights and effects anchored to the barrel.
  Handguns follow the first Sidearms prototype's wrist pivot, rear sight and muzzle over twelve exposures.
  The Marshal uses 75% of its original impulse in ready and the full stroke down the sights.
- **First-person reloads** hold the gun and hands together for four room ticks per pose, following the
  Honorblade's 15 fps timing. The fitted weapon still determines duration, ammo, belt and reservoir timing.
  Third-person actors and the sound cues use their original clocks. Barrage's reload is its own
  ([[Barrage Is Loaded Low, Round by Round]]).
- **Armory exchanges** use the existing Use action. The room keeps one empty mount for the primary,
  preserves the exact magazine and reserve fractions, and saves changed fittings against their original
  variants. A swap cannot cancel a reload, burst, vent or field treatment. Wall art and supports are
  89% of their former span. Reach, inventory icons and carried sprites keep their original sizes.
- **Camera shake** controls both firing and impacts. The first-person view and Foundry range share
  the same displacement at 768 × 432. Rifle and LMG fire builds to a steady lift of at most three pixels
  from ready and two down the sights. The Gatling peaks at two and one. The camera compensates for
  magnification. Reduced motion and zero shake both keep the view still. The room owns aim and hit resolution.
- **Aimed fire** registers the muzzle's light to the fitted barrel as the sights move. The Longwatch's
  lower rim reflection belongs only to its long scope. Local corrections run as the active sight is decoded,
  leaving the shared Armory sheets intact. The sniper scopes hide the barrel, all but Oracle's, so a shot down one
  lights up under the glass.
- **A sniper's scope blurs the world around it**
  ([[Sniper Scopes Blur the World Around Them, and First Person Sees Wider]]). `barrels.ts` holds each scope's glass,
  whose edge lies under the frame through every cel of the kick. `camera.ts` hands it to the renderer from half aimed,
  the blur growing as the sight comes up, and the world outside it is drawn out of focus ([[GPU Drawing]]).
- **First person sees 103° across** on a 16:9 screen, one figure (`EYE_FOV`) for the mission, the rescue and the vessel.
  A plain sight narrows it by half again. A magnified one keeps its own magnification.
- **A muzzle flash burns on its own barrel**, from the hip and down the sights alike. `barrels.ts` holds each long gun's
  muzzle and bore. The Jovian hip flashes sit off their muzzles in the art, and the aimed art of the Jovian and
  Saturnian long guns and the Breacher shows no flash or one off the bore. `muzzleFlash.ts` finds the core of each
  flash and puts the gun's own hip flash on the bore, behind the glass, the post and the reticle. A Saturnian beam
  runs straight ahead down the sights, so only its burst shows. The other guns' art already lines up. Every other shot
  turns the Crimson and Jovian hip flash over about its barrel, but for the handguns, which have no turned one.
- **No shot burns on a reticle.** The Saturnian and Dorset red dots and 2× optics hide the barrel, so their flash and
  smoke rise from under the lower edge of the glass, whose row `barrels.ts` holds (`sills`). The Crimson and Jovian
  optics show the barrel's tip, and the flash burns there.
- **Down the sights a gun shows its own sights and no crosshair**, the shotguns too. Only the Gatling, which has no
  sights, keeps one.
- **A kick never lifts a gun clear of the foot of the screen**: the last row of Oracle's and Longwatch's cels runs on
  down (`sightFlash.ts`).
- **Each gun's shot has its own look** ([[Every Gun's Shot Has Its Own Look]]). `shotProjection.ts` gives it from the
  foundry, the class and the model: its colour, its weight, its pellets and its barrels. The field (`weaponFire.ts`) and
  the Foundry's range (`foundryReelRange.ts`) both light the muzzle and the hit from it, the muzzle where the barrel
  stood at ignition (`ignition` in `pose.ts`), before the kick. Nothing is drawn between the two
  ([[The Player's Guns Show No Tracers]]).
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
  the same for every gun, and `firearmMotion.ts` shifts the R5 art by those pixels, one walk or sprint cycle per step.
  In third person the belt hilt is drawn on the R5 soldier alone and bobs with that soldier's own walk step or
  sprint frame (`hipBob()` in `blade.ts`), so it stays on the hip.
- **The Honorblade.** Every attack is on one key ([[One Key for Every Melee Attack]]): **B**, a tap of B on a pad, or
  the strip on touch. Sheathed it is a quick cut; drawn, a plunge in the air, a lunge at a sprint, else the chain's next
  strike (cross, return, rising, then the heavy). The field strip shows B with what it will do now, and **Z** (hold B
  on a pad) draws or sheathes. Drawn, the fire button strikes the same way and chains while held. Touch uses the strip's
  hit areas and buttons that follow what the player can do. While a press must wait, through a reload, a weapon switch,
  a throw, a climb or a sheathe, the two keys stay in place, dimmed. A boost pack takes nothing from the blade
  ([[The Blade Can Be Drawn With a Boost Pack On]]).
  **F** stays Utility, and heals with the blade drawn ([[The Utility Slot Uses a Medpatch]]).
  Attacks are drawn on a 15 fps clock ([[Melee Attacks Look Choppier]]), `held()` in `bladeAtlas.ts`.
  In first person the swing crosses at 9/16 of the screen height. The spark waits for the room's hit and
  the first held contact pose. The sight, the room's aim and the resting grip stay in place.
  `blade_art.py` reads R5's 192 × 108 `bladeFirstCell` sampling and its point corrections, preserving the thin
  powered edge between samples. The two grip drawings identify which metal belongs to the bionic hand.
  During a sprint, slide, jump or fall, the point lowers into the bottom half of the screen. The
  first-person guard moves through three existing R5 wind-up poses over 12 ticks. A crouch uses
  the middle pose. The gun stride and landing tracks move the whole grip. A thrust continues
  from the lowered position without replaying the upright wind-up or delaying contact.
  Idle and walk shift one drawing by the R5 grip offsets in whole screen pixels. Each cut keeps the
  bevel and its highlights registered to the guard. The shadow under the hilt stays in the hand palette.
  The blade uses the foundry's receiver shades. The bare grip uses the six handgun palettes. The bake
  replaces isolated metal glints on bare knuckles with nearby skin shades. Only the bionic hand gets
  the extra ridge and reflected highlights from the wrist's steel palette. Regenerate the blade from
  the same volume 13 with the armory bake.
  In the three rear views the body hides the parts of a strike that pass in front of it. The free hand follows
  the guard and recovery. Both views still use the same contact times and combo transitions.
  Quick deals 36, cross 32, return 36, rising 52, heavy 84, lunge 54 and plunge 66 in armory units.
  A fresh Skitterling falls on the second light strike. A standard Husk or soldier falls on the
  third. Secondary targets in the sweep take 55% of the primary damage.
  On lethal hits, including sweeps, the room selects the soldier's anatomical fall or records the
  Husk or Skitterling's cut direction (`bladeCut`) and the attacker's bearing (`downYaw`). The client
  separates the affected part on the existing death frames and lands it on the deck. Turning the camera
  leaves the direction of the strike intact. Flickers keep their shatter and the Bulwark keeps its armour.
- **The art** comes from the `armory` pack, volume 13 on the handoff's release: `derive_armory.py` and its Node and
  Python companions bake the weapons, icons, sights, cues, blade and third-person actors into `derived/armory/`, which
  the art Worker serves. The Armory's 51 long gun views have the bionic arm painted into the gun, so
  `derive_armory.py` adds the `long-gun-hands` pack, volume 15: a hand in each of the six skin tones over the steel
  one, for every frame, with the gun painted back in beside its thinner thumb. It refuses a pack that misses a view, a
  tone or a frame. The bionic hand draws nothing over the gun ([[The Long Guns Get Human Arms, Shaded by Claude]]).
  `bake_barrage.py` then draws Barrage's reload over its own cels in the pinned environment: one jointed solid gives
  the bionic hand and all six skins, the belt and the bolt's handle, for each sight and each count of rounds.
  `bake_crimson.py` takes the four Crimson long guns' painted flashes out of their cels and draws finer ones, behind the
  gun at the hip and behind the glass and the post down the sights. `bake_scopes.py` clears the black painted around
  Rouge's and Longwatch's scopes. `bake_handle.py` levels Barrage's carrying handle, which sloped down toward the eye,
  with the level one of its own reload. In first person only the fitted sight's pages are decoded, from one file.
  The third-person actors are how a mission draws the rest of the squad (`squadWorld.ts`,
  [[The Armed Soldier Stays, for Other Players to See]]). The commander's hands and the utility slot's pictures
  that fail are asked for again the same way.

## Limits

- The deploy needs `Stargrim-Armory-v13-Handguns-R5.html` on the `sg3-handoff-1` release
  ([[Checking the Stargrim Builds]]), and `Stargrim-Long-Gun-Hands-R1.zip` where the owner uploaded it, attached to
  that release's description: `ELSEWHERE` in `intake.py` names the address.
- The game's own code drew every frame of the long guns' human arms, of Barrage's reload and level handle, of each gun's
  shot and flash, and of the frag's and the beacon's throws, the throws on normal, wide and square screens and in steel
  on a square one. Four of the guns were played in a local browser. No one has said yet how any of it looks through a
  mission, on a phone or on a real graphics card.
- The damage numbers were tried in a local browser with a touch screen imitated. How they go with a controller, the
  blade, a grenade or online, no one has said.
- No one has said yet how these go in play: the one melee key ([[One Key for Every Melee Attack]]), a limb the blade
  severs, the lighter firing shake, a Medpatch raised from the slot, its film and its heal, the Honorblade's feel and a
  weapon swapped at the wreck's wall. The last two were tried in a local browser, the others offline.
