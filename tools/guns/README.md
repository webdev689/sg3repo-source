# The guns drawn in code

This source kit draws the first-person views, hands, shot, reload or vent, and flat inventory art. The workbench uses
the game's frame order. Each weapon has two frames. A separate test fixture stays hidden. Mission integration is separate.

| Family        | Dorset       | Crimson   | Saturnian |
| ------------- | ------------ | --------- | --------- |
| Carbine       | Sentry (M16) | Claret    | Furrow    |
| Heavy carbine | Barrage      | Sanguine  | Thresher  |
| Sniper        | Longwatch    | Rouge     | Solstice  |
| Shotgun       | Breacher     | Insurgent | Sickle    |
| Handgun       | Marshal      | Carmine   | Equinox   |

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

## Furrow

Furrow opens on the automatic frame with the open irons. The second frame fires three shots per burst.
The Arc red dot and Meridian 2× replace both posts. Choose any of the three cells to see its own handle,
recharge motion and timing. The rear lights show the stages of the recharge cycle.

After the first bake, use `node build.cjs furrow` and `node check/saturnian-fire.cjs` to check the emitter.
With the local range pack installed, use Node 24 to run `node check/saturnian.cjs` from an SG3 checkout.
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
the firing rate and recharge time. Both hands stay on the grip. The cylinder slides out, turns through one third of
a revolution and seats again. The upper bridge carries open irons and a broken ring that moves with the receiver.

Use `node build.cjs equinox` after the first bake. Run `node check/fire.cjs equinox` for the first shot and both
views. With the practice pack, use `node check/play.cjs equinox` to switch frames and `node check/rigid.cjs equinox`
followed by `python3 check/rigid.py` to compare the sights and receiver under recoil.

## Soldier sprites

Use Node 24, Python 3.11 or later and the original `Stargrim-Armory-v13-Handguns-R5.html` from
`tools/stargrim/packs.tsv`. Set `ARMORY` to its path. From this directory run `node field/build.cjs`, then
`python3 -B field/actors.py "$ARMORY" --check`. The encoder checks the pack, projects the inventory solids into the
R5 hand sockets and preserves the existing actor keys. Add `--samples` for 96 × 80 RGBA samples in the JSON output.
The five Jovian weapons keep their native R5 sprites in this branch.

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
  position means the bare mount. Longwatch's first position is the fitted scope. The Marshal and Equinox cylinders follow
  the frame. Crimson uses fixed thermal cores. Handguns keep their integral sights.
- `kit/crimson-sights.js` defines Claret's glass for the foundry. Dorset shares the original `kit/parts` sights.
- `kit/saturnian-sights.js` selects the Saturnian sights, muzzle parts and grips. Each weapon's cell portraits
  share a camera scale so their sizes remain comparable. The laser's mounting catch is visible in side profile.
- `page/guns/` holds generated programs, including the interactive paint layers and inventory buttons.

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
  with `pull` has the bolt's handle hauled that far back, as `solid.glsl` draws it.
- `scope`, a sniper's scope in place of the iron sight, with `glass.js`, its ink on the gun, and `aim.js`, what the eye
  sees through it.
- `variant`, which of the game's guns it plays as: 0–1 carbine, 2–3 heavy, 4–5 sniper, 6–7 shotgun, 8–9 handgun.

The kit gives the rest without a line written: the camera, the light, every sight, barrel, grip and magazine with their
aimed views, both hands, the reload, the colours and designs, the shot, and an inventory picture.

## What is where

- `kit/`: `view.js` the one camera, for every weapon; `bake.*` the solid seen through it, 192 by 108, and 8 rows below
  the screen's edge; `form.js` the light on a gun in the hand; `ink.js` the pens for detail placed by hand; `aimed.js`
  and `shade.js` the aimed views and their light; `planes.js` one tone to a plate, for the seven newest guns; `film.js`
  and `poses.js` the reload; `parts/` each part once, for every gun; `straight.js` the perspective check, which stops the
  build where a face that runs along the gun is not quite along the bore.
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
| `icons`                          | Legacy painted reference pictures                                                                       |
| `model-inventory`, `attachments` | Native sizes, silhouettes, finishes, mounts and exported PNG pixels                                     |
| `page`                           | Desktop and phone sizes: every choice changes the picture, and holds are kept                           |
| `play`, `rigid`                  | In the play area, the gun shoots, reloads and runs, and its sight moves with it                         |
