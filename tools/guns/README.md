# The guns drawn in code

The kit that draws Stargrim's coded guns, and the four guns made with it: the M16, Barrage, Longwatch (the sniper) and
a plain test gun. Every picture comes from code: the gun at the ready with the hands on it, the aimed views, the reload,
the shot and the inventory picture. None of it is in the game yet.

Read these first. They hold what the owner has settled, in the owner's words, and what has been turned down:

- `bible/01-Rules/How a Gun Is Drawn in Code.md`, `How Dorset's Guns Are Shaded.md` and `Weapon Perspective.md`
- the gun lines of `bible/Hand-off.md`, for what is approved and what still waits

## Running it

It needs Node, and Playwright with its Chromium, which are no part of the game: `npm install --no-save playwright` and
`npx playwright install chromium` where they are missing. It draws in software, so no graphics card is needed.
From this folder:

| Command                         | What it does                                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------------------------- |
| `node build.cjs longwatch`      | Draws every picture of one gun, in two or three minutes. With no name, all of them              |
| `node check/show.cjs longwatch` | Two sheets in `out/show/`: the gun with each part on, and its whole reload                      |
| `node serve.cjs`                | Serves the page, and says where: pick a gun, its parts, its colour, move the hand, fire, reload |
| `./check.sh longwatch`          | Builds the guns named, then runs every check. It ends "every check passed", or with what failed |

`out/` and `page/guns/` are built, and not in git. CI checks the code's layout and lint, and does not draw the guns.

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
- `icon.js`: the inventory picture, a list of parts from back to front, made of the shapes in `page/src/icon.js`, which
  lights them all alike and draws the small picture from the same parts. The bore runs along row 19, or a row of the
  gun's own that `check/icons.cjs` is told, with two pixels free all round.

Only where it differs from the rifle, named in `gun.js`:

- `mag`, its own magazines (`mag.glsl`), and `clasps`, how the hand takes each.
- `moves`, its own reload (`moves.js`): where the gun and the magazine stand in each picture, and for how long. A stand
  with `pull` has the bolt's handle hauled that far back, as `solid.glsl` draws it.
- `scope`, a sniper's scope in place of the iron sight, with `glass.js`, its ink on the gun, and `aim.js`, what the eye
  sees through it.
- `variant`, which of the game's guns it plays as: 0 and 1 the Sentry, 2 and 3 Barrage, 4 and 5 Longwatch.

The kit gives the rest without a line written: the camera, the light, every sight, barrel, grip and magazine with their
aimed views, both hands, the reload, the colours and designs, the shot, and an inventory picture.

## What is where

- `kit/`: `view.js` the one camera, for every weapon; `bake.*` the solid seen through it, 192 by 108, and 8 rows below
  the screen's edge; `form.js` the light on a gun in the hand; `ink.js` the pens for detail placed by hand; `aimed.js`
  and `shade.js` the aimed views and their light; `planes.js` one tone to a plate, for a gun of flat plates; `film.js`
  and `poses.js` the reload; `parts/` each part once, for every gun; `straight.js` the perspective check, which stops the
  build where a face that runs along the gun is not quite along the bore.
- `page/`: the page, and in `src/` what it draws live: the hand (`skeleton.js`, `grip.js`, `gun.js`, `hand.js`,
  `moves.js`, `shader.js`), the layers (`stack.js`), the colours and designs (`skin.js`, `finish.js`, `live.js`), the
  shot (`shot.js`), the inventory picture (`icon.js`) and the controls (`page.js`).
- `page/range/`: the play area, the game's own rules running the gun. It holds the game's art and sounds, so it is not in
  git, and the page says so in its place. `check/play.cjs` and `check/rigid.*` need it, and Python with NumPy and Pillow.
- `check/`:

| Check             | What it holds                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| `touch`, `steady` | No finger sunk in or off the metal, and no thumb that jumps as the hand slides                          |
| `holes`, `arm`    | Nothing shows through the hand, and the gun and arm run off the screen's bottom in every picture        |
| `frozen`          | Every approved picture is the one kept in `frozen.json`                                                 |
| `adjust`          | Every slider over its whole travel, and dragging, on each gun, grip and hand                            |
| `fire`, `laser`   | Nothing of a shot on the crosshair, and a beam that leaves the lens on the gun's own lines and is short |
| `icons`           | Every inventory picture a gun can have                                                                  |
| `page`            | Desktop and phone sizes: every choice changes the picture, and holds are kept                           |
| `play`, `rigid`   | In the play area, the gun shoots, reloads and runs, and its sight moves with it                         |
