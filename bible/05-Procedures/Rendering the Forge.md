---
type: procedure
code:
  - tools/forge/render.py
  - tools/forge/cache.py
  - tools/forge/fprender.py
---
# Rendering the Forge

How to draw the figure's and first person's strips with the [[Sprite Forge]] and check them.

## Install

- Python 3.13 and Blender as a Python module, in a virtual environment of its own:
  `python3.13 -m venv ~/.bpy-venv`, then `~/.bpy-venv/bin/pip install bpy==5.2.3 scipy scikit-image`. bpy brings
  numpy. The forge needs no Blender install beside it.
- The tests need only numpy, on any Python 3: `python3 -I -m unittest discover -s tools/forge`. Under the venv's
  Python they also mesh and close the hand.

## Draw

From the repository's root, with the venv's Python, `python -I tools/forge/render.py` and:

| Flags | What it draws |
|---|---|
| `--all --out forge-out` | Both bodies, every layer in every move it is drawn in, first person and the items |
| `--fp --out forge-out` | First person alone, into `forge-out/fp/` |
| `--items --out forge-out` | The weapons' item pictures alone, into `forge-out/items/` |
| `--body man --moves idle,walk --layers body` | What is named, comma-separated |

`--layers` with `--items` picks among the item layers.

- `--threads` sets the cores Cycles uses, 2 by default; `--samples` its samples, 64 by default. `--force` draws what
  is asked for even where it is kept.
- Each move prints its layers drawn and kept, its cell and its time as it ends; its strips and the index are written
  then, so a run stopped part way keeps what it finished, and the next run carries on from there.
- `forge-out/` is generated, and git does not hold it.
- First person draws a weapon only once its hands pass. Before it draws anything, a run of first person checks the
  hands on every first-person hold in every frame they are drawn in (`handaudit.py`); with any finding it prints them
  and stops, nothing drawn, and no flag skips it. A body's holds are not checked by a run. A pass is kept in
  `forge-out/hands.json` on the code's key, so the check runs again only when the forge's code changes.
  `python -I tools/forge/handaudit.py --fp` runs it alone; `--body man,woman` measures the figure's holds and only
  reports.

## The cache

A strip is kept while its key holds: the forge's code, its specs, the palette, the samples, and its body, layer and
move. A run whose strips are all kept says so and builds nothing. A change to any of the forge's Python files,
tests aside, draws every strip again, so a change is tried on one move first (`--moves idle --layers body`).

## How long it takes

On two threads, with other renders sharing the machine, a full render draws 4,436 frames (146 frames a view, five views
and three layers for each body, and first person's 56) in 72 minutes, and a run of it again keeps them all in a second.
Building a body takes under ten seconds; a frame of one layer in one view about a second, first person's about two
and a half. An item picture takes seconds once the man is built.

## Check

- Every pixel is a palette colour and alpha is 0 or 255: the tests check the grade, and a strip can be checked with
  the palette in `shared/palette.json`.
- The picture is checked by eye: a sheet of each move's frames for each body, at game size and at three times.
