---
type: procedure
code:
  - tools/forge/render.py
  - tools/forge/cache.py
  - tools/forge/madeof.py
  - tools/forge/fprender.py
  - tools/forge/shiprender.py
  - tools/forge/meshspec.py
  - tools/forge/pack.py
  - tools/forge/publish.py
  - tools/forge/r2.py
---
# Rendering the Forge

How to draw the figure's and first person's strips with the [[Sprite Forge]], and the starship's sheets with the
[[Ship Forge]], and check them.

## Install

- Python 3.13 and Blender as a Python module, in a virtual environment of its own:
  `python3.13 -m venv ~/.bpy-venv`, then `~/.bpy-venv/bin/pip install` the packages the site's workflow pins
  (`.github/workflows/testspace.yml`). The forge needs no Blender install beside it. A new pin may draw strips
  differently: raise the drawing version with it.
- The tests need only numpy and Pillow, on any Python 3: `python3 -I -m unittest discover -s tools/forge`. The check
  on every pull request runs them. Under the venv's Python they also mesh and close the hand. `cargo xtask repo`
  compiles every script, Blender's too, and refuses a name none defines ([[Running the Checks]]).

## Draw

From the repository's root, with the venv's Python, `python -I tools/forge/render.py` and:

| Flags | What it draws |
|---|---|
| `--all --out forge-out` | Both bodies, every layer in every move it is drawn in, first person and the items |
| `--fp --out forge-out` | First person alone, into `forge-out/fp/` |
| `--items --out forge-out` | The weapons' item pictures alone, into `forge-out/items/` |
| `--body unisex --moves idle,walk --layers body` | What is named, comma-separated |

`--layers` with `--items` picks among the item layers.

- `--threads` sets the cores Cycles uses, 2 by default; `--samples` its samples, 64 by default. `--force` draws what
  is asked for even where it is kept.
- Each move prints its layers drawn and kept, its cell and its time as it ends; its strips and the index are written
  then, so a run stopped part way keeps what it finished, and the next run carries on from there.
- `forge-out/` is generated, and git does not hold it. `--all` drops from it, and from the index, a body the forge no
  longer draws, left by a run before the change.
- First person draws a weapon only once its hands pass. Before it draws anything, a run of first person checks the
  hands on every first-person hold in every frame they are drawn in (`handaudit.py`); with any finding it prints them
  and stops, nothing drawn, and no flag skips it. A body's holds are not checked by a run. A pass is kept in
  `forge-out/hands.json` with each hold's key, what the check measures of it (its weapons and hands in each frame) and
  the check's own code, so a hold is checked again only when one of those changes.
  `python -I tools/forge/handaudit.py --fp` runs it alone; `--body unisex` measures the figure's holds and only
  reports.

## The suits

The suits' pieces are in the repository; the owner's `.glb` is not. A new export of a suit is cut into them with
`python -I tools/forge/modelcut.py <the suit's module: patrol or meridian> <model.glb>`, then
`npx prettier --write tools/forge/models` ([[Outfits]]). It prints each piece's share of each paint class.
The photon rifle's paint is cut the same way from the owner's painted rifle, with `riflepaint` as the module: only
its faces' paint classes are kept, the rifle's shapes staying the forge's ([[Forge Weapons and Sights]]).

## The ship

- `python -I tools/forge/shiprender.py --out forge-out` draws Vesper 07 in every view, and the effects once, into
  `forge-out/ships/`: its sheets and their index, `ships.json`. `--quick` draws the grid's corners and middle alone;
  `--threads` and `--samples` as for the figure, 2 and 32 by default. The ship is not in the cache: each run draws it
  all.
- On four threads it draws 441 views, 20,305 frames on five pages, in sixteen to twenty minutes.
- The model's spec is in the repository; the owner's `.glb` is not. A new export of it is turned into the spec with
  `python -I tools/forge/meshspec.py <model.glb> tools/forge/specs/vesper-mesh.json --name vesper --turn 180`, then
  `npx prettier --write` on the spec.

## The cache

A strip is kept while its key holds: what its frames are made of, the grade, the stage and its light, the samples and
the drawing version ([[Sprite Forge]] says what each key reads). A change to one weapon draws only the strips and the
item that show it; a change to one move, only that move; a change to the grade (`palette.py` or
`shared/palette.json`), the stage or its light, everything. While the forge's code, specs and palette stand as they
were, a run builds nothing and keeps every strip it has; after any change it builds each body once to read the keys,
then draws only what moved.

A change to the code that turns what a key reads into pixels (`CORE` in `cache.py`) fails `test_output.py` until it
is settled: `python3 tools/forge/cache.py --record` where it draws nothing new, `--raise` where it draws strips
differently, which draws every strip again.

## How long it takes

A full render draws 9,414 frames: the body's 8,965 (380 strips, each its move's frames in five views) and first
person's 449. On the site's workflow, four threads, it took 6,842 seconds, under two hours ([[Testspace]]); a run of it
again keeps them all in a second.
Building a body takes under ten seconds; a frame of one layer in one view about a second, first person's about two
and a half. An item picture takes seconds once the body is built. After a change to the forge's code, a run reads
every key before it draws: about fifteen seconds a body, 45 for first person's strips and eight for the hand check's
holds; a hold the change moved is measured again, the rifle's two in over a minute. A change to the rifle's shape then
draws only what shows it: 900 frames of each body (the rifle in hand and on the back), first person's 57 and three
items.

## Publishing

`python3 -I tools/forge/publish.py --forge forge-out`, with Pillow, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`,
publishes the figure and first person to R2 ([[Publishing and Fetching the Renders]]). `pack.py` re-encodes every
strip the indexes list as lossless WebP, its texels exact, laid end to end in packs of at most 19 MiB, a strip
beside its depth and a move's strips together, and indexes each picture's pack, offset and length. The packs, their
index and the two indexes go to R2 named by the hash of their bytes, so what is there already is not sent again, and
each is checked served. It writes `forge-out/renders.json`, the manifest the site carries. The site's workflow
publishes on each push to main, and a publish that fails leaves the site reading its own copies, as before R2;
`test_publish.py` checks a pack round trip offline.

## Check

- Every pixel is a palette colour and alpha is 0 or 255: the tests check the grade, and a strip can be checked with
  the palette in `shared/palette.json`.
- The picture is checked by eye: a sheet of each move's frames for each body, at game size and at three times.
