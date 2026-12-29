# The guns drawn in code

This source kit draws the first-person views, hands, shot, reload or vent, flat inventory art and R5 soldier sprites. The workbench uses
the game's frame order. Each weapon has two frames. A separate test fixture stays hidden.
The mission plays them too: see **Into the mission**.

| Family        | Dorset       | Crimson   | Jovian    | Saturnian |
| ------------- | ------------ | --------- | --------- | --------- |
| Carbine       | Sentry (M16) | Claret    | Horizon   | Furrow    |
| Heavy carbine | Barrage      | Sanguine  | Firmament | Thresher  |
| Sniper        | Longwatch    | Rouge     | Oracle    | Solstice  |
| Shotgun       | Breacher     | Insurgent | Warden    | Sickle    |
| Handgun       | Marshal      | Carmine   | Undertow  | Equinox   |

Read these first. They hold what the owner has settled, in the owner's words, and what has been turned down:

- `bible/01-Rules/How a Gun Is Drawn in Code.md`, `How Dorset's Guns Are Shaded.md` and `Weapon Perspective.md`
- the gun lines of `bible/Hand-off.md`, for what is approved and what still waits

## Running it

Use Node 22 or later and Playwright with Chromium. Install the local tool with
`npm install --no-save playwright` and `npx playwright install chromium`, or set `CHROMIUM` to an existing browser.
The flat portrait pass uses Python 3 and software GLES 3 on Linux (Mesa, `libEGL.so.1`, `libGLESv2.so.2`).
Set `MESA=1` to use that renderer for first-person views as well. It needs no GPU. The first bake builds the cache.
Run `node build.cjs` once for the entire workbench. Later builds can name the weapons that changed.

| Command                         | What it does                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------- |
| `node build.cjs longwatch`      | Build one gun and refresh the attachment catalog                                                |
| `node check/show.cjs longwatch` | Two sheets in `out/show/`: the gun with each part on, and its whole reload                      |
| `node inventory.cjs`            | Rebuild every loadout at both inventory sizes                                                   |
| `node attachments/build.cjs`    | Rebuild the individual fitting sprites and the slot map                                         |
| `node standalone.cjs`           | Bundle a single offline workbench at `out/workbench.html` with the optional local range         |
| `node serve.cjs`                | Serves the page, and says where: pick a gun, its parts, its colour, move the hand, fire, reload |
| `./check.sh longwatch`          | Builds the guns named, then runs every check. It ends "every check passed", or with what failed |

`out/` and `page/guns/` are built, and not in git. CI checks the code's layout and lint, and does not draw the guns.

## Handgun sights and ready fire

Stock pistols project their marks only in ADS. Each pattern in `page/src/projection.js` follows the
same reference point as the receiver under recoil. A fitted dot or optic replaces the projection.
Ready fire uses the twelve Armory R5 exposures of one sprite with both hands and fittings.
Check these with `node check/projected.cjs` and `node check/fire.cjs marshal carmine undertow equinox`.

The workbench Outline selector compares Dark, Soft and Off on first-person weapon edges.
It preserves internal seams, hands, glass and the silhouette. The mission export defaults to Dark.

## Lighting

The key light comes from the upper left. In first person, `kit/relief.js` reads the solid's normals,
depth and visibility after detail painting, before the glass and aiming marks. Steel takes a narrow
highlight, coated plate a broader one and polymer a soft edge. The viewer adds short contact shadows
when it fits separate parts and places the hand. Lamp and muzzle light use the remaining headroom in
each colour channel. Inventory art and the soldier's weapon use the same light direction at their own scale.

Run `node check/shading.cjs` for material response, contacts, glass and dynamic lighting. After changing
baked light, rebuild the guns, inventory, attachment portraits and field models before exporting.

## Reload lighting

After the ready bake, run these from the gun kit. Give the first command the ready atlas before installing the
result. It reads the same model cameras at 384 × 232 and writes one compressed lighting film per weapon.

```sh
node reloadArt.cjs out/coded-guns/firearms.json out/fine.json out/relief.json
node check/reloadArt.cjs out/fine.json
```

The third file can be reused with `node reloadArt.cjs out/coded-guns/firearms.json out/fine.json --merge out/relief.json`
while the kit and native poses remain unchanged. Package the checked result as `firearms.json`. Keep older
atlases playable through the material fallback. The optional film adds no hands, outlines or sights. The
worker uses the rig transforms and registered receiver edges for both paths. Ordinary bevels stay on
their material ramps. Only broad reflected bands pick up the colour of the emitter.

Heavy ordnance uses the separate indexed sheet. `ordnanceReload.ts` picks held poses at integer offsets,
and keeps the hand and load together during travel. The Lobber and Flamethrower use a single drawing
through contact and lock. The counter follows the drum, and the open ladder follows the Lobber in ready.

## Furrow

Furrow opens on the automatic frame with the open irons. The second frame fires three shots per burst.
The Arc red dot and Meridian 2× replace both posts. Choose any of the three cells to see its own handle,
recharge motion and timing. The rear lights show the stages of the recharge cycle.

After the first bake, use `node build.cjs furrow` and `node check/saturnian-fire.cjs` to check the emitter.
With the local range pack installed, run `node check/saturnian.cjs` from an SG3 checkout.
This compares the armory data and sounds with the mission simulation. Run `node check/play.cjs furrow`
for the interactive range and `node check/rigid.cjs furrow && python3 check/rigid.py` to check sight movement.

## Thresher

The Saturnian LMG opens on Aggressive. Switch to Impact for its slower, heavier shot. The two frames use the same
three drums, exposed charge links, Arc and Meridian. The drum drops, the feed pays out, and the assembly retracts
on the lock cue. The light drum shortens the whole movement by a quarter.

Use `node build.cjs thresher` after the first bake. Run `node check/play.cjs thresher` for both frames in the range
and `node check/rigid.cjs thresher && python3 check/rigid.py` for all three sights under recoil.

## Solstice

The Saturnian sniper starts on Powered with the Penumbra 2.25× long scope. Tempered uses the same hinged cell
and two moving collars. The short sights share Furrow's rail and iron posts. All four sight pictures move with
the weapon under recoil. In the compact WebGL practice room the camera's lens and the current recoil offset
place a masked blur behind the weapon. Taking the rifle off aim or fitting any short sight removes that blur.
Penumbra uses a smaller housing at rest and through the recharge while keeping the original rail contact,
aimed aperture and inventory profile.

After the first bake, run `node build.cjs solstice`. Use `node check/saturnian.cjs` for the three cells and
both firing rates, `node check/saturnian-fire.cjs` for the emitter, and `node check/play.cjs solstice` for
live aiming and attachment changes. Run `node check/rigid.cjs solstice && python3 check/rigid.py` to compare
the scope rim and receiver on the same firing frames. The range checks require the local practice room pack.

## Sickle

The Saturnian shotgun starts with open irons on the five-shot Rifled frame. Concussion has eight shots
and a wider flash. The upper tube emits the shot. The lower tube guides the hand slide, which exposes
the contacts under the jacket. Both the support hand and the optional vertical grip ride the slide.
The fixed charge bank comes in three sizes. A light bank cuts the recharge time by a quarter.

Run `node build.cjs sickle` after the initial bake. With the practice pack, use `node check/saturnian.cjs`
for cue alignment, `node check/play.cjs sickle` for the range and `node check/rigid.cjs sickle` followed by
`python3 check/rigid.py` for the three sights. The Sickle slot appears immediately after Solstice in the workbench.

## Equinox

High Caliber carries six charges and Quickdraw carries nine. Switching frames changes the visible cylinder as well as
the firing rate and recharge time. The left hand lets go. A flick throws the cylinder out, it spins, a flick shuts it
and the hand comes back. The green wings and amber point float above the bridge in ADS.

Use `node build.cjs equinox` after the first bake. Run `node check/fire.cjs equinox` for the first shot and both
views. With the practice pack, use `node check/play.cjs equinox` to switch frames and `node check/rigid.cjs equinox`
followed by `python3 check/rigid.py` to compare the sights and receiver under recoil.

## Soldier sprites

Use Node 22 or later, Python 3.11 or later and the original `Stargrim-Armory-v13-Handguns-R5.html` from
`tools/stargrim/packs.tsv`. Set `ARMORY` to its path. From this directory run `node field/build.cjs`, then
`python3 -B field/actors.py "$ARMORY" --check`. The encoder checks the pack, projects the inventory solids into the
R5 hand sockets and preserves the existing actor keys. Add `--samples` for 96 × 80 RGBA samples in the JSON output.

After both bakes, use `node standalone.cjs out/review.html "$ARMORY"` for the offline soldier inspector and
`node check/field-viewer.cjs out/review.html` to exercise it. Select a Saturnian weapon and open **Third-person fit**
below the firing controls. Turn through eight directions, change fittings or hands, and scrub the action.
The inspector uses the factory finish and the same 96 × 80 renderer as the encoder. The optional preview reads
the current fitting choices live. The stock bank stores only the mission's weapon and sight keys.

The stock bank has a single Equinox key. It uses High Caliber by default. To render a separate Quickdraw chunk, use
`python3 -B field/actors.py "$ARMORY" --key Equinox/0 --fit 0-0-0-1 --output out/field/quickdraw.bin`.
Use `--output out/field/actors.bin` alone in place of `--check` to generate the full bank for review.

## Inventory

`inventory.cjs` uses each receiver, fittings, magazines and their actual mount offsets. The camera looks at the side.
It resolves occlusion before sampling the 128 × 56 and 64 × 28 grids independently. An attachment can be hidden behind
the body in profile. Each part also has an unobstructed portrait. Finishes and designs use gun coordinates at runtime.

Sentry (`m16`), Longwatch and Barrage use `INSPECT` for side relief on their solids and `RIFLE_PROFILE` for the shared
grip sleeve and enlarged trigger opening. The isolated Longwatch scope also sees `INSPECT`. A fitted muzzle replaces
the factory brake on that rifle, whether the optic is on the rail or the factory scope is in place. These flags are
absent from the first-person bake. To refresh these three profiles and their part portraits, run
`node inventory.cjs m16 longwatch barrage` and `node attachments/build.cjs`.

- `out/inventory/<gun>/<sight>-<barrel>-<grip>-<mag>-<width>.png` holds the transparent factory images.
- `out/attachments/manifest.json` maps each gun and slot to the shared fitting IDs and both PNG paths. An empty
  position means the bare mount. Longwatch’s first position is the fitted scope. The Marshal and Equinox cylinders and
  Undertow’s reservoirs follow the frame. Crimson uses fixed thermal cores. A handgun
  takes the red dot and the 2× optic, and no grip.
- `kit/crimson-sights.js` defines Claret's glass for the foundry. Dorset shares the original `kit/parts` sights.
- The Jovian V and front fibre are in `kit/parts/jovian/iron.glsl` with a shared eye in `kit/jovian-iron.js`.
  Run `node build.cjs horizon firmament warden oracle` after changes to these parts.
- Horizon and Oracle wrap the rear rib of the reservoir. Firmament takes the leading edge to clear its skid.
  The thumb and four fingers must close on opposite faces and travel with the block until release.
  Run `node check/jovian-grip.cjs` to test all 14 fits against the reservoir shaders and `node check/undertow.cjs`
  to check wrist angles. Inspect the reach, seating and release in the workbench with both grip options.
- Horizon, Firmament, Warden and Oracle share the Tide red dot, Sounder 2×, barrel and grip fittings from `kit/jovian-sights.js`.
  Each has three reservoirs. Horizon feeds behind the firing hand and keeps its forward block fixed. Firmament feeds
  in front of the firing hand. Warden's ceramic upper hinges open for a single horizontal pressure cartridge.
  Oracle accepts the Parallax 2.25× scope and feeds from the shoulder behind the grip.
  The reload and both inventory sizes use the same socket on each gun. The receiver answers the support hand
  in a few whole stands, each held, and never drifts. Both the workbench and range sample those drawings at 15 Hz.
- Oracle uses the Powered and Tempered sniper frames. Rebuild with `node build.cjs oracle`.
  Run `node check/oracle.cjs` for timing and receiver holds, then `node check/play.cjs oracle` for the range.
- Undertow uses the handgun grip, holographic sight and shared Jovian barrel fittings. An overhand grip keeps the contacts pointing into the saddle. The High caliber and
  Quickdraw frames load six- and nine-round reservoirs through the top saddle. Rebuild with `node build.cjs undertow`.
  Run `node check/undertow.cjs` for timing and registration, then `node check/play.cjs undertow` for the range.
- The Firmament LMG uses the Impact and Aggressive heavy carbine frames. Rebuild with `node build.cjs firmament`.
  Run `node check/firmament.cjs` for reload timing, `node check/hydraulic.cjs` for the shot effects and
  `node check/play.cjs firmament` for the firing range.
- The Warden shotgun uses the Rifled and Concussion frames. Rebuild with `node build.cjs warden`.
  Run `node check/warden.cjs` for hinge travel and sound timing, `node check/show.cjs warden` to inspect the
  reload and `node check/play.cjs warden` for the firing range.
- `kit/saturnian-sights.js` selects the Saturnian sights, muzzle parts and grips. Each weapon's cell portraits
  share a camera scale so their sizes remain comparable. The laser's mounting catch is visible in side profile.
- `page/guns/` holds generated programs, including the interactive paint layers and inventory buttons.

## Receiver reflections

The marks in `reflectionTracks.cjs` locate the two ends of a highlight in the ready camera of each gun.
After changing a receiver, pose, wrist arc or reload clock, check the marks and regenerate the tracks
from the matching staged atlas. From the repository root, with `STAGE` set to the staged game, run

```sh
node tools/guns/reflectionTracks.cjs "$STAGE/derived/armory/firearms.json" > client/src/mission/arms/reflectionTracks.ts
STARGRIM_REFERENCE="$STAGE" node --test client/src/mission/arms/{receiverLight,gunPack}.test.ts
```

The client prepares reflections once per distinct exposure on equip. Check the glint through the
reload and pistol recoil. Aim uses the receiver under the sight with the original sight alignment.

## Third-person sprites

Run these from `tools/guns`. Set `ARMORY` to the original Armory R5 HTML listed under `armory` in
`tools/stargrim/packs.tsv`. The bank encoder needs Python 3.10+ and Node 22 or later. The build verifies the pack
and embedded renderer before using them. The HTML, generated data and live art stay outside Git.

```sh
node field/build.cjs
python3 -B field/actors.py "$ARMORY" --check
python3 -B field/actors.py "$ARMORY" --output out/field/actors.bin
```

Rebuild after model, fitting or material changes. Use Node 24 or a Node release with TypeScript stripping
enabled for the shared `client/src/platform/weaponEnamel.ts` palette. Run `node --test field/build.test.cjs`
to check the colour mapping without a bake. The field build samples the inventory layers from six directions.
Colour the steel, painted metal and grip here while the material IDs are available. The packed actor can
use one colour for the weapon, arm and effects. A palette change requires a fresh `actors.bin` in the pack.
The R5 pass uses the existing garments, joint tracks, muzzle lights and pose clocks. Reloads use the
weapon's held frames. A detached magazine follows the support hand. Add `--samples` to the check for
base64 RGBA previews in the JSON report. The check covers every loadout of each gun and eight directions for each of
six actions. `./check.sh` runs it too when `ARMORY` is set.

The mission bank has 55 keys. It selects a gun and sight, or the cylinder size on Marshal. All
twenty guns use the new models. To encode one compressed chunk for a specific inventory combination, pass the four inventory indices in sight, barrel, grip, magazine order.

```sh
python3 -B field/actors.py "$ARMORY" --key Horizon/1 --fit 1-1-2-0 --output out/field/horizon-fit.bin
```

The workbench can render all attachments. Selecting every combination in a live mission would require a
wider client lookup than the current bank supports. The scripts write local files only.

## Into the mission

The mission plays the guns from one table, `firearms.json`, and the soldiers' bank, `actors.bin`. The workshop and the
inventory show each gun with its parts from `fits.json`. A deploy has no browser, so all three are made here, hosted
together and pinned as the `coded-guns` pack in `tools/stargrim/packs.tsv`.

```sh
node build.cjs
node mission.cjs m16 barrage longwatch breacher marshal
mkdir -p out/coded-guns
python3 -B mission.py out/mission out/inventory out/native.json
MESA=1 node build.cjs --ready out/surfaces
node kit/ready.test.cjs out/surfaces
node readyArt.cjs out/native.json out/surfaces out/ready.json
node reloadArt.cjs out/ready.json out/coded-guns/firearms.json out/relief.json
node check/reloadArt.cjs out/coded-guns/firearms.json
node attachments/build.cjs
node outfitting.cjs out out/coded-guns/fits.json
node field/build.cjs
python3 -B field/actors.py "$ARMORY" --check
python3 -B field/actors.py "$ARMORY" --output out/coded-guns/actors.bin
PACK=out/Stargrim-Coded-Guns-R9.zip
python3 -B ../stargrim/pack_guns.py out/coded-guns "$PACK"
```

- `mission.cjs` takes the names of the guns to draw. All twenty are needed before `mission.py` packs them. Run it for
  three groups of guns at once: together they take some four minutes on four cores.
- For the R9 lighting pass, use the pinned R8 `firearms.json` as `out/ready.json` and copy the unchanged
  `fits.json` and `actors.bin` into `out/coded-guns/`. Run the two reload commands above and pack that directory.
  Regenerate the ready table and lighting whenever the models or poses change.
- The ready pass samples the kit's camera at twice the resolution. The stock receiver, bare rail and basic magazine
  use their own surfaces. The magazine stays seated. Paint in `handLight.cjs` follows the solid's material and
  depth. `finishLight.cjs` colours edge reflections before the kit casts the light of each shot. A sidearm uses
  the same wrist arc as the bench. Keep the skin, hand, glass and charge masks registered to the original tile.
- `readyArt.cjs` adds lossless body tiles below the native sheet and checks every original RGBA byte on decode.
  `gun.ready` maps each native body tile to its painted counterpart. The worker copies those tiles once at equip.
  Test the staged pack with `client/src/mission/arms/gunPack.test.ts` and `STARGRIM_REFERENCE` set to the stage.
- Bake the `optic` layer separately. Keep the original metal keys on the housing so the equipped finish
  follows the frame and mount. Preserve glass, reflections, illuminated inserts and projected marks.
- `mission.py` needs Pillow. The bank takes about 40 minutes. R4 was drawn on Ubuntu 24.04 with `MESA=1`,
  Node 22.24.0, Pillow 13.0.0 and Playwright 1.63.0.
- `pack_guns.py` makes the same zip of the same files and prints its rows for `tools/stargrim/packs.tsv` and
  `tools/stargrim/delivery.tsv`. Use the next number after the pinned pack (currently R9). The release keeps every pack.
- The R9 ZIP is in 18 parts on `assets/coded-guns-r9`. Keep this branch separate from main. The `SPLIT` table in
  `tools/stargrim/intake.py` pins its commit. Intake verifies the assembled archive against the delivery table.
  For a future single-file revision, upload the new ZIP with `gh release upload sg3-handoff-1 "$PACK"`.
- Then set the bytes and hashes of the files `derive_armory.py` makes of it in `client/src/platform/art.ts`
  (`bible/05-Procedures/Checking the Stargrim Builds.md`).

The Gatling, the Flamethrower and the Lobber go in by a way of their own, as their gauges are painted live. Their pack is
in the repository, so they need no new `coded-guns` one:

```sh
node build.cjs gatling flamethrower lobber
node ordnance.cjs gatling flamethrower lobber
python3 -B ordnance.py out ../stargrim
npx prettier --write ../stargrim/ordnance_cels.json
```

## Changing a gun

1. Change its folder in `guns/`, or the kit where every gun should have it.
2. Build it, look at both sheets, then run `./check.sh`.
3. `frozen` names each approved picture of the M16 and Barrage that changed. That is right for a change that was meant
   and wrong for any other. Once the owner has said yes to the new look, `node check/frozen.cjs keep` keeps it.
4. Send a pull request, with what the owner approved in it. Claude integrates it as it comes.

## A new gun

One folder in `guns/`. The test gun is the least there can be: a solid and `gun.js`.

- `solid.glsl`: the gun itself, with what only the reload's tilts show (its stock, grip and trigger), in metres on its
  own axes: +x right, +y up, +z to the muzzle, the bore on the axis, the sight line at y .0640.
- `gun.js`: its name; where the eye stands behind its own sight (`eye`); what a hand feels (`feel`); the hand's first
  holds (`starts`), how far it may slide (`span`) and how far off the bore the thumb lies (`thumb`); where the kit's
  parts stand on it (`mounts`); how far forward each barrel ends (`tips`); where a case leaves (`port`); a real taper
  (`slants`).

Only where its detail is placed by hand:

- `ink.js`: the ready view.
- The three legacy `icon.js` files remain references for the original artwork checks. The workbench gets new
  portraits from the solids. Register new models in `FOUNDERS` and the page script list.

Only where it differs from the rifle, named in `gun.js`:

- `mag`, its own magazines (`mag.glsl`), and `clasps`, how the hand takes each.
- `moves`, its own reload (`moves.js`): where the gun and the magazine stand in each picture, and for how long. A stand
  with `pull` has the bolt's handle hauled that far back, as `solid.glsl` draws it. An ordnance weapon writes its reload
  as tracks over forty pictures instead, one each for the gun, the load and the left hand (`kit/heavy.js`).
- `scope`, a sniper's scope in place of the iron sight, with `glass.js`, its ink on the gun, and `aim.js`, what the eye
  sees through it.
- `variant`, which of the game's guns it plays as: 0–1 carbine, 2–3 heavy, 4–5 sniper, 6–7 shotgun, 8–9 handgun.

The kit gives the rest without a line written: the camera, the light, every sight, barrel, grip and magazine with their
aimed views, both hands, the reload, the colours and designs, the shot, and an inventory picture.

## What is where

- `kit/`: `view.js` the one camera, for every weapon; `bake.*` the solid seen through it, 192 by 108, and 8 rows below
  the screen's edge; `form.js` the light on a gun in the hand; `ink.js` the pens for detail placed by hand; `aimed.js`
  and `shade.js` the aimed views and their light; `planes.js` one tone to a plate, for every gun of flat plates;
  `film.js` and `poses.js` what every reload shares; `purge.js` the Crimson guns' vent; `heavy.js` the reload of an
  ordnance weapon; `parts/` each part once, for every gun; `straight.js` the perspective check, which stops the build
  where a face that runs along the gun is not quite along the bore.
- `page/`: the page, and in `src/` what it draws live: the hand (`skeleton.js`, `grip.js`, `gun.js`, `hand.js`,
  `moves.js`, `shader.js`), the layers (`stack.js`), the colours and designs (`skin.js`, `finish.js`, `live.js`), the
  shot (`shot.js`), the inventory picture (`icon.js`) and the controls (`page.js`).
- `page/range/`: the play area, the game's own rules running the gun. It holds the game's art and sounds, so it is not in
  git, and the page says so in its place. `check/play.cjs` and `check/rigid.*` need it, and Python with NumPy and Pillow.
- `check/`:

| Check                            | What it holds                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `touch`, `steady`                | No finger sunk in or off the metal, and no thumb that jumps as the hand slides                          |
| `holes`, `arm`                   | Nothing shows through the hand, and the gun and arm run off the screen's bottom in every picture        |
| `frozen`                         | Every approved picture is the one kept in `frozen.json`                                                 |
| `adjust`                         | Every slider over its whole travel, and dragging, on each gun, grip and hand                            |
| `fire`, `laser`                  | Nothing of a shot on the crosshair, and a beam that leaves the lens on the gun's own lines and is short |
| `hydraulic`                      | Every picture of a Jovian shot, on the gun and on the soldier, in step with the kick, off the reticle   |
| `saturnian-fire`                 | Each Saturnian gun and frame has a shot of its own, out of the fitted muzzle and clear of the sights    |
| `horizon`, `firmament`, `oracle` | The reload keeps its timings and its sockets, and stays clear of the muzzle                             |
| `warden`, `undertow`             | The same, with Warden's hinge and both of Undertow's reservoirs                                         |
| `icons`                          | Legacy painted reference pictures                                                                       |
| `model-inventory`, `attachments` | Native sizes, silhouettes, finishes, mounts and exported PNG pixels                                     |
| `page`                           | Desktop and phone sizes: every choice changes the picture, and holds are kept                           |
| `play`, `rigid`                  | In the play area, the gun shoots, reloads and runs, and its sight moves with it                         |
| `saturnian`                      | With the play area's pack, each Saturnian gun's numbers, sounds and recharge are the game's own         |
| `field-viewer`                   | The offline page's soldier, on a phone. Run it by hand, as **Soldier sprites** says                     |
| `../field/check.cjs`             | The R5 soldier with every loadout, direction and recharge, through `field/actors.py --check`            |
