"""The forge's one entry: draw the strips of the bodies' layers in their moves into a folder, with the index.

    python -I tools/forge/render.py --body unisex --moves idle,walk --layers body,hair_short --out forge-out
    python -I tools/forge/render.py --all --out forge-out

Needs Blender as a Python module (bpy 5.2.3 on Python 3.13). `--all` draws every registered layer in every move it is
drawn in, for both bodies, first person and the weapons' item pictures (`--fp` alone draws only first person, `--items`
only the item pictures, items.py). Strips go to `<out>/<body>/`, the index to `<out>/looks.json`; a strip whose inputs
did not change is kept (cache.py). Nothing is drawn while a hand fails its check (handaudit.py `gate`)."""
import argparse
import os
import sys
import tempfile
import time
from functools import partial

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import cache  # noqa: E402
import layers  # noqa: E402
import madeof  # noqa: E402
import moves  # noqa: E402
import strips  # noqa: E402

BODIES = ('unisex',)
VIEWS = len(moves.VIEW_YAW)


def wanted(args):
    """The bodies, layers and moves asked for."""
    bodies = BODIES if args.all or not args.body else tuple(args.body.split(','))
    names = tuple(layers.LAYERS) if args.all or not args.layers else tuple(args.layers.split(','))
    move_names = tuple(moves.MOVES) if args.all or not args.moves else tuple(args.moves.split(','))
    for b in bodies:
        assert b in BODIES, f'no body {b}'
    for n in names:
        assert n in layers.LAYERS, f'no layer {n}'
    for m in move_names:
        assert m in moves.MOVES, f'no move {m}'
    return bodies, names, move_names


def split(body, names, move_names, out, code, settings, force):
    """Each strip's key, and which are kept: ({move: {layer: key}}, {move: {layer: kept entry}})."""
    manifest = cache.Manifest(out, body, code, settings)
    made = madeof.Figure(body, names, settings['samples'])
    keys, kept = {}, {}
    for move in move_names:
        for layer in names:
            if not layers.draws(layer, move):
                continue
            key = partial(made.strip, layer, move)
            got = None if force else manifest.fresh(f'{layer}_{move}', key, cache.files_of(out, layer, move))
            if got:
                kept.setdefault(move, {})[layer] = got
            else:
                keys.setdefault(move, {})[layer] = key()
    manifest.write()
    return keys, kept


def index_run(move, entries, body=None):
    """The index's part of one move's strips: `entries`, {layer: (move's (cell, root), own (cell, root) or None)};
    with `body`, the marks its move carries (moves.py `marks`)."""
    (cell, root), _ = next(iter(entries.values()))
    marks = moves.marks(body, move, cell, root) if body else {}
    run = {'moves': {move: {'frames': moves.MOVES[move].frames, 'cell': list(cell), 'root': list(root), **marks}},
           'strips': [(layer, move, own) for layer, (_, own) in entries.items()]}
    for key in ('order', 'cover', 'under'):
        run[key] = {n: getattr(layers.LAYERS[n], key) for n in entries if getattr(layers.LAYERS[n], key)}
    run['hides'] = {n: list(layers.LAYERS[n].hides) for n in entries if layers.LAYERS[n].hides}
    return run


def draw_body(body, args, stale, kept, code, settings, out):
    """Build `body` and draw its stale strips, a move at a time, each move's keys and index written as it ends."""
    import bpy
    import drawing
    import shape
    import stage
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shape.load_shape(shape.path_of(body))
    stage.PX_PER_M = stage.BASE_PX_PER_M * shape.SHAPE['scale']
    stage.setup(args.samples, args.threads)
    stage.resize(*drawing.WORK)
    t0 = time.time()
    need = sorted({n for by in stale.values() for n in by}, key=list(layers.LAYERS).index)
    built = layers.build(body, need)
    drawer = drawing.Drawer(built, drawing.measure_light(args.frame), args.frame)
    print(f'{body}: built {", ".join(need)} in {time.time() - t0:.0f} s; light {drawer.light:.4f}', flush=True)
    manifest = cache.Manifest(out, body, code, settings)
    frames = 0
    for move in [m for m in moves.MOVES if m in stale]:
        t1 = time.time()
        mv = moves.MOVES[move]
        stage.resize(*drawing.WORK, below=mv.below)
        works = {layer: [[drawer.frame(layer, move, f, v) for f in range(mv.frames)] for v in range(VIEWS)]
                 for layer in stale[move]}
        frames += len(works) * VIEWS * mv.frames
        standing = manifest.standing(out, move, works, layers.LAYERS)
        if standing:
            cell, root = standing
        else:
            boxes = [(x0, y0, x0 + w.shape[1], y0 + w.shape[0]) for rows in works.values() for row in rows
                     for got in row if got for w, _, x0, y0, _ in [got]]
            cell, root = strips.cell_of(boxes, stage.ROOT_PX)
        entries = {n: (e['move'], e['own']) for n, e in kept.get(move, {}).items()}
        for layer, rows in works.items():
            own = strips.grown(rows, cell, root, stage.ROOT_PX)
            rgba, zimg = strips.strip(rows, *(own or (cell, root)), stage.ROOT_PX)
            colour, depth = cache.files_of(out, layer, move)
            strips.write_png(colour, rgba)
            strips.write_png(depth, zimg)
            manifest.put(f'{layer}_{move}', stale[move][layer], (cell, root), own)
            entries[layer] = ((cell, root), own and [list(v) for v in own])
        manifest.write()
        strips.write_index(args.out, body, index_run(move, entries, body), list(moves.MOVES))
        print(f'{body} {move}: {len(works)} layers drawn, {len(kept.get(move, {}))} kept, cell {cell}, '
              f'{time.time() - t1:.0f} s', flush=True)
    return frames



def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--body', default='', help='the body (unisex, the one there is)')
    ap.add_argument('--moves', default='', help='moves, comma-separated; all by default')
    ap.add_argument('--layers', default='', help='layers, comma-separated; all by default')
    ap.add_argument('--all', action='store_true', help='every body, layer and move, and first person')
    ap.add_argument('--fp', action='store_true', help='first person alone, into <out>/fp')
    ap.add_argument('--items', action='store_true', help="the weapons' item pictures alone, into <out>/items")
    ap.add_argument('--out', default='forge-out')
    ap.add_argument('--samples', type=int, default=64)
    ap.add_argument('--threads', type=int, default=2, help="the machine's cores Cycles may use")
    ap.add_argument('--force', action='store_true', help='draw every strip asked for, kept or not')
    args = ap.parse_args(argv)
    os.makedirs(args.out, exist_ok=True)
    started = time.time()
    with tempfile.TemporaryDirectory(prefix='forge-') as work:
        args.frame = os.path.join(work, 'frame.png')   # where Blender writes a frame before it is read back
        frames = draw(args)
    print(f'done: {frames} frames drawn in {time.time() - started:.0f} s', flush=True)


def draw(args):
    """Draw what `args` asks for that is not kept, once the hands pass their check on every weapon of what is asked
    (handaudit.py `gate`); gives the frames drawn."""
    import handaudit
    handaudit.gate(args.out, args.fp or args.all)
    frames = 0
    if args.fp or args.all:
        import fprender
        frames += fprender.run(args)
    if args.all or not (args.fp or args.items):
        frames += draw_bodies(args)
    if args.items or args.all:   # last: it lays the stage level and at its own scale
        import items
        frames += items.run(args)
    return frames


def draw_bodies(args):
    """Draw the figure's strips `args` asks for that are not kept; gives the frames drawn."""
    frames = 0
    code = cache.code_key()
    settings = {'samples': args.samples}
    bodies, names, move_names = wanted(args)
    if args.all:
        strips.keep_drawn(args.out, bodies, names, move_names)
    for body in bodies:
        out = os.path.join(args.out, body)
        os.makedirs(out, exist_ok=True)
        stale, kept = split(body, names, move_names, out, code, settings, args.force)
        for move, got in kept.items():   # the kept strips listed from their keys, whatever became of the index
            if move not in stale:
                entries = {n: (e['move'], e['own']) for n, e in got.items()}
                strips.write_index(args.out, body, index_run(move, entries, body), list(moves.MOVES))
        print(f'{body}: {sum(len(k) for k in kept.values())} strips kept, '
              f'{sum(len(k) for k in stale.values())} to draw', flush=True)
        if stale:
            frames += draw_body(body, args, stale, kept, code, settings, out)
    return frames


if __name__ == '__main__':
    main()
