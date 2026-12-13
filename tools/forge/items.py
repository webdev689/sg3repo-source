"""Each weapon drawn large for the page's inventory slots: a held layer registered as an item (layers.py `item`), its
model alone as the man's hand holds it, at four times the man's pixels a metre, laid level with its business end to
the right and its edge or belly down, seen square from the front. It is lit by the stage's lights, its edges hard and
its alpha cut at a half as the strips' are, its colour laid on the palette as the figure's is (palette.py), and cut to
what it draws. A muzzle flash (held on `flash`) is left out.

Writes `<out>/items/<layer>.png`. An item whose inputs did not change is kept, as a strip is (cache.py), its keys in
`<out>/items/keys-items.json`."""
import math
import os
import time

import numpy as np

import cache
import layers
import palette
import raster
import strips

BODY = 'man'   # the hand whose layer is drawn: the man's, whose size the weapon is made at
SIZE = 4   # times the man's pixels a metre
MARGIN = 2   # clear pixels round the weapon in the work render, so nothing it draws touches the frame's edge
# the held thing's frame onto the world's (rows x, y, z; the eye looks along +Y, +X its right, +Z up): the business
# end (+Z) to the right, the edge or belly (+X) down, the flat to the eye
LEVEL = ((0.0, 0.0, 1.0), (0.0, 1.0, 0.0), (-1.0, 0.0, 0.0))
PROBE = 0.1   # half the light probe's side, metres: a square facing the eye in the middle of the frame


def names():
    """Every item layer, in the registry's order."""
    return [n for n, ly in layers.LAYERS.items() if ly.item]


def item_key(code, settings, layer):
    """An item's key: the code's digest, the render settings, and the layer."""
    return cache.strip_key(code, settings, BODY, layer, 'item')


def framed(points, pixels_a_metre, margin=MARGIN):
    """The work frame round world `points` seen along +Y: its even width and height in pixels, and the world point
    its middle looks at."""
    low, high = points.min(axis=0), points.max(axis=0)
    width = 2 * math.ceil(((high[0] - low[0]) * pixels_a_metre + 2 * margin) / 2)
    height = 2 * math.ceil(((high[2] - low[2]) * pixels_a_metre + 2 * margin) / 2)
    return width, height, (low + high) / 2


def cut(work):
    """`work` cut to the box its drawn pixels fill."""
    ys, xs = np.nonzero(work[..., 3])
    return work[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def run(args):
    """Draw every item asked for (`args.layers` among the item layers, or all of them) that is not kept into
    `<args.out>/items/`; gives how many were drawn."""
    out = os.path.join(args.out, 'items')
    os.makedirs(out, exist_ok=True)
    asked = names() if args.all or not args.layers else [n for n in names() if n in args.layers.split(',')]
    code, settings = cache.code_key(), {'samples': args.samples}
    manifest = cache.Manifest(out, 'items')
    stale = {}
    for layer in asked:
        key = item_key(code, settings, layer)
        if args.force or not manifest.fresh(layer, key, [os.path.join(out, f'{layer}.png')]):
            stale[layer] = key
    print(f'items: {len(asked) - len(stale)} kept, {len(stale)} to draw', flush=True)
    if stale:
        _draw(stale, args, manifest, out)
    return len(stale)


def _draw(stale, args, manifest, out):
    """Build the man with the `stale` item layers ({layer: key}) and draw each into `out`, its key kept as it is
    written; the picture's size is kept as its cell."""
    import bpy
    import drawing
    import materials
    import shape
    import stage
    from mathx import Matrix
    bpy.ops.wm.read_factory_settings(use_empty=True)
    shape.load_shape(shape.path_of(BODY))
    stage.PX_PER_M = stage.BASE_PX_PER_M * shape.SHAPE['scale'] * SIZE
    stage.ELEVATION = 0.0
    stage.setup(args.samples, args.threads)
    side = 8 * round(PROBE * stage.PX_PER_M)
    stage.resize(side, side, below=side // 2)
    corners = [(x * PROBE, 0, z * PROBE) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    light = drawing.measure_light(args.frame, corners)
    built = layers.build(BODY, list(stale))
    materials.glow(light)
    table = materials.table()
    turn = Matrix([list(row) + [0.0] for row in LEVEL] + [[0.0, 0.0, 0.0, 1.0]])
    for layer, key in stale.items():
        t0 = time.time()
        figure, obs = built[layer]
        flash = set(figure.held.get('flash', ()))
        mine = [ob for ob in obs if ob not in flash]
        for ob in bpy.data.objects:
            if ob.type == 'MESH':
                ob.hide_render = ob not in mine
        for ob in mine:
            ob.matrix_world = turn @ ob.matrix_world
        clouds = [drawing.Cloud(ob, figure, layers.LAYERS[layer].part) for ob in mine]
        width, height, middle = framed(np.concatenate([c.mesh(ob)[0] for c, ob in zip(clouds, mine)]), stage.PX_PER_M)
        for ob in mine:
            ob.matrix_world = Matrix.Translation([-float(v) for v in middle]) @ ob.matrix_world
        stage.resize(width, height, below=height // 2)
        work = stage.render_rgba(args.frame)
        on = work[..., 3] > 0
        if not on.any():
            raise ValueError(f'item {layer} drew nothing')
        ids, zs, part = raster.lay(work.shape[:2], [c.mesh(ob) for c, ob in zip(clouds, mine)], 1.0)
        ids, _, _ = drawing.fill(on, ids, zs, part, f'item {layer}')
        picture = cut(palette.grade(work, ids, table, light))
        strips.write_png(os.path.join(out, f'{layer}.png'), picture)
        manifest.put(layer, key, ((picture.shape[1], picture.shape[0]), (0, 0)))
        manifest.write()
        print(f'item {layer}: {picture.shape[1]} x {picture.shape[0]}, {time.time() - t0:.0f} s', flush=True)
