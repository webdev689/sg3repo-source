# The guns drawn in code

This source kit draws the first-person views, hands, shot, reload or vent, flat inventory art and R5 soldier sprites. The workbench uses
the game's frame order. It has two frames per weapon plus a hidden test fixture. Mission integration is separate.

| Family        | Dorset       | Crimson   | Jovian    |
| ------------- | ------------ | --------- | --------- |
| Carbine       | Sentry (M16) | Claret    | Horizon   |
| Heavy carbine | Barrage      | Sanguine  | Firmament |
| Sniper        | Longwatch    | Rouge     | Oracle    |
| Shotgun       | Breacher     | Insurgent | Warden    |
| Handgun       | Marshal      | Carmine   | Undertow  |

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
| `node inventory.cjs`            | Rebuild all flat loadouts at both inventory sizes                                               |
| `node attachments/build.cjs`    | Rebuild the individual fitting sprites and the slot map                                         |
| `node standalone.cjs`           | Bundle a single offline workbench at `out/workbench.html` with the optional local range         |
| `node serve.cjs`                | Serves the page, and says where: pick a gun, its parts, its colour, move the hand, fire, reload |
| `./check.sh longwatch`          | Builds the guns named, then runs every check. It ends "every check passed", or with what failed |

`out/` and `page/guns/` are built, and not in git. CI checks the code's layout and lint, and does not draw the guns.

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
  position means the bare mount. Longwatch’s first position is the fitted scope. Marshal’s cylinders and Undertow’s
  reservoirs follow the frame. Crimson uses fixed thermal cores. Handguns keep their integral sights.
- `kit/crimson-sights.js` defines Claret's glass for the foundry. Dorset shares the original `kit/parts` sights.
- The Jovian V and front fibre are in `kit/parts/jovian/iron.glsl` with a shared eye in `kit/jovian-iron.js`.
  Run `node build.cjs horizon firmament warden oracle` after changes to these parts.
- Horizon, Firmament, Warden and Oracle share the Tide red dot, Sounder 2×, barrel and grip fittings from `kit/jovian-sights.js`.
  Each has three reservoirs. Horizon feeds behind the firing hand and keeps its forward block fixed. Firmament feeds
  in front of the firing hand. Warden's ceramic upper hinges open for a single horizontal pressure cartridge.
  Oracle accepts the Parallax 2.25× scope and feeds from the shoulder behind the grip.
  The reload and both inventory sizes use the same socket on each gun. Hold the receiver still while the support
  hand exchanges the reservoir. Both the workbench and range sample those drawings at 15 Hz.
- Oracle uses the Powered and Tempered sniper frames. Rebuild with `node build.cjs oracle`.
  Run `node check/oracle.cjs` for timing and receiver holds, then `node check/play.cjs oracle` for the range.
- Undertow uses the handgun grip, holographic sight and shared Jovian barrel fittings. The High caliber and
  Quickdraw frames load six- and nine-round reservoirs through the top saddle. Rebuild with `node build.cjs undertow`.
  Run `node check/undertow.cjs` for timing and registration, then `node check/play.cjs undertow` for the range.
- The Firmament LMG uses the Impact and Aggressive heavy carbine frames. Rebuild with `node build.cjs firmament`.
  Run `node check/firmament.cjs` for reload timing, `node check/hydraulic.cjs` for the shot effects and
  `node check/play.cjs firmament` for the firing range.
- The Warden shotgun uses the Rifled and Concussion frames. Rebuild with `node build.cjs warden`.
  Run `node check/warden.cjs` for hinge travel and sound timing, `node check/show.cjs warden` to inspect the
  reload and `node check/play.cjs warden` for the firing range.
- `page/guns/` holds generated programs, including the interactive paint layers and inventory buttons.

## Third-person sprites

Run these from `tools/guns`. Set `ARMORY` to the original Armory R5 HTML listed under `armory` in
`tools/stargrim/packs.tsv`. The bank encoder needs Python 3.10+ and Node 24. The build verifies the pack
and embedded renderer before using them. The HTML, generated data and live art stay outside Git.

```sh
node field/build.cjs
python3 -B field/actors.py "$ARMORY" --check
python3 -B field/actors.py "$ARMORY" --output out/field/actors.bin
```

Rebuild after model or fitting changes. The field build samples the inventory layers from six directions.
The R5 pass uses the existing garments, joint tracks, muzzle lights and pose clocks. Reloads use the
weapon's held frames. A detached magazine follows the support hand. Add `--samples` to the check for
base64 RGBA previews in the JSON report. The check covers 807 loadouts and eight directions for each of six actions.

The mission bank has 56 keys. It selects a gun and sight, or the cylinder size on Marshal. The five
Saturnian guns keep the native artwork. The other 15 use the new models. To encode one compressed chunk
for a specific inventory combination, pass the four inventory indices in sight, barrel, grip, magazine order.

```sh
python3 -B field/actors.py "$ARMORY" --key Horizon/1 --fit 1-1-2-0 --output out/field/horizon-fit.bin
```

The workbench can render all attachments. Selecting every combination in a live mission would require a
wider client lookup than the current bank supports. The scripts write local files only.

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
