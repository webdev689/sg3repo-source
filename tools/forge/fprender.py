"""First person: every first-person layer drawn in its moves, a strip a layer and move, into `<out>/fp/` with an index
of its own (`<out>/fp/looks.json`).

A frame is drawn as the figure's are (drawing.py): the layer's meshes rendered, the hold's other layers by them
unseen but shading them (`unseen`), its depth (metres before the eye), material and part rastered from its own
meshes, its colour laid on the palette under the hold's light, cut to its box. A strip is one row, a cell a frame.
A move's cell fits every frame; its root is where the screen's top left corner lies in it, so the page lays a cell
with its root on that corner. Strips whose inputs did not change are kept."""
import os
import time
from functools import partial

import numpy as np

import cache
import fpheld
import fplayers
import fpstage
import madeof
import strips

BODY = 'fp'   # the cache's name for first person's strips
ROOT_PX = (fpstage.OX, fpstage.OY)   # the screen's top left on the canvas
RIFLE, SIGHT = 'rifle', 'sight_'   # the rifle's layer, and the start of each of its sights' (fp_weapons.py)


def wanted(args):
    """The first-person layers and moves asked for: all with `--all`, or with `--fp` and none named."""
    names, move_names = list(fplayers.LAYERS), fplayers.moves()
    if not args.all and args.layers:
        names = [n for n in names if n in args.layers.split(',')]
    if not args.all and args.moves:
        move_names = [m for m in move_names if m in args.moves.split(',')]
    return names, move_names


def index_run(move, entries):
    """The index's part of one move's strips: `entries`, {layer: (move's (cell, root), own (cell, root) or None)}."""
    (cell, root), _ = next(iter(entries.values()))
    name = fpheld.hold_of(move)
    run = {'moves': {move: {'frames': len(fpheld.holds()[name]['moves'][move]), 'cell': list(cell),
                            'root': list(root), 'hold': name, **fplayers.marks(move)}},
           'strips': [(layer, move, own) for layer, (_, own) in entries.items()],
           'set': {'screen': list(fpstage.SCREEN)},
           'hides': {n: list(fplayers.LAYERS[n].hides) for n in entries if fplayers.LAYERS[n].hides}}
    return run


def write_index(out, move, entries):
    strips.write_index(out, None, index_run(move, entries), fplayers.moves())


def placed(layer, move, frame):
    """Layer `layer`'s meshes in frame `frame` of `move` before the eye: the part-to-camera matrix, and for each mesh
    with anything left once cut at the eye, (its number, part, v, t, material, its vertices' canvas u, v, depth)."""
    h = fpheld.holds()[fpheld.hold_of(move)]
    M, _ = fpstage.pose_matrix(h['moves'][move][frame], h['shape'], h['length'])
    got = []
    for i, (part, v, t, mat) in enumerate(fplayers.meshes(layer, move, frame)):
        v, t = fpstage.clip(v, t, v @ M[1, :3] + M[1, 3])   # what reaches behind the eye cut off at it
        if len(t):
            got.append((i, part, v, t, mat, fpstage.project(v @ M[:3, :3].T + M[:3, 3], h['shape'])))
    return M, got


def unseen(layer, move):
    """The layers that shade layer `layer` in `move` unseen, as they lie by it: a held part the arms (the bare arm and
    what it wears), a sight the rifle too, the arms the held parts; a sight only where the move draws it alone, as the
    page shows one sight at a time."""
    drawn = [n for n in fplayers.LAYERS if n != layer and fplayers.draws(n, move)]
    sights = [n for n in drawn if n.startswith(SIGHT)]
    if not fplayers.LAYERS[layer].make:
        return [n for n in drawn if fplayers.LAYERS[n].make and (n not in sights or len(sights) == 1)]
    arms = [n for n in drawn if not fplayers.LAYERS[n].make]
    return arms + [n for n in drawn if layer.startswith(SIGHT) and n == RIFLE]


def rastered(got):
    """`placed`'s meshes rastered on the canvas: each pixel's triangle (-1 where none), its depth, and each
    triangle's mesh in `got`."""
    tris, at = [], 0
    for g in got:
        tris.append(g[3] + at)
        at += len(g[2])
    index, depth = fpstage.raster(*(np.concatenate([g[5][k] for g in got]) for k in range(3)), np.concatenate(tris))
    return index, depth, np.concatenate([np.full(len(g[3]), k) for k, g in enumerate(got)])


def cell_of(boxes):
    """The cell fitting `boxes` (x0, y0, x1, y1 on the canvas, exclusive ends) and the screen corner's place in it."""
    x0, y0 = min(b[0] for b in boxes), min(b[1] for b in boxes)
    x1, y1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
    return [x1 - x0, y1 - y0], [ROOT_PX[0] - x0, ROOT_PX[1] - y0]


class Eye:
    """Draws first-person frames: one Blender object a mesh of a layer, its vertices set for each frame."""

    def __init__(self, tmp):
        import bpy
        import materials
        self.bpy, self.tmp = bpy, tmp
        self.M = materials.made()
        self.ids, self.table = materials.ids(), materials.table()
        tone = materials.tone_of()
        self.tone = np.zeros(max(tone) + 1, np.int64)
        for k, t in tone.items():
            self.tone[k] = t
        self.obs, self.light, self.hold = {}, {}, None

    def use(self, name):
        """Aim the eye and light the scene for hold `name`, its light measured the first time: on a square facing the
        eye in the middle of the screen, as far off as the hold's poses are at their median."""
        h = fpheld.holds()[name]
        fpstage.aim(h['shape']['focal'])
        fpstage.set_lights(h['light'])
        self.hold = name
        if name not in self.light:
            import drawing
            depth = float(np.median([p['depth'] for frames in h['moves'].values() for p in frames]))
            c = fpstage.unproject(fpstage.CX, fpstage.CY, depth, h['shape'])
            s = 0.05 * depth
            corners = [tuple(c + np.array(d)) for d in ((-s, 0, -s), (s, 0, -s), (s, 0, s), (-s, 0, s))]
            self.light[name] = drawing.measure_light(self.tmp, corners)
        import materials
        materials.glow(self.light[name])

    def _object(self, key, v, t, mat):
        """The object for mesh `key`, made or remade with `t`'s triangles, its vertices `v`."""
        bpy = self.bpy
        ob = self.obs.get(key)
        if ob is None or len(ob.data.vertices) != len(v) or len(ob.data.polygons) != len(t):
            if ob is not None:
                bpy.data.objects.remove(ob, do_unlink=True)
            me = bpy.data.meshes.new(key)
            me.from_pydata(v.tolist(), [], t.tolist())
            me.materials.append(self.M[mat])
            me.shade_smooth()
            ob = self.obs[key] = bpy.data.objects.new(key, me)
            bpy.context.scene.collection.objects.link(ob)
        else:
            ob.data.vertices.foreach_set('co', np.ascontiguousarray(v, np.float32).ravel())
            ob.data.update()
        return ob

    def frame(self, layer, move, frame, shaded=True):
        """Layer `layer`'s frame `frame` of `move`: (colour, depth, x0, y0, part byte) cut to the box it fills, the
        box's corner on the canvas; None where it draws nothing. `shaded`: with the layers `unseen` by it."""
        import drawing
        import palette
        import stage
        from mathutils import Matrix
        M, got = placed(layer, move, frame)
        shown, hidden = set(), set()
        for name in [layer, *(unseen(layer, move) if shaded else ())]:
            for i, _, v, t, mat, _ in got if name == layer else placed(name, move, frame)[1]:
                ob = self._object(f'{name}.{self.hold}.{i}', v, t, mat)
                ob.matrix_world = Matrix(M.tolist())
                (shown if name == layer else hidden).add(ob.name)
        for ob in self.bpy.data.objects:
            if ob.type == 'MESH':
                ob.hide_render = ob.name not in shown | hidden
                ob.visible_camera = ob.name not in hidden
        work = stage.render_rgba(self.tmp)
        on = work[..., 3] > 0
        if not on.any():
            return None
        index, depth, which = rastered(got)
        hit = index >= 0
        mesh = np.where(hit, which[np.maximum(index, 0)], 0)
        ids = np.where(hit, np.array([self.ids[g[4]] for g in got])[mesh], 0)
        part = np.where(hit, np.array([g[1] for g in got])[mesh], 0)
        ids, depth, part = drawing.fill(on, ids, depth, part, f'fp {layer} {move} frame {frame}')
        work = palette.grade(work, ids, self.table, self.light[self.hold], fpheld.holds()[self.hold]['figure'])
        ys, xs = np.nonzero(on)
        cut = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
        return (work[cut], np.where(on, depth, np.inf)[cut], int(xs.min()), int(ys.min()),
                strips.part_byte(part, self.tone[ids])[cut])


def run(args):
    """Draw the first-person strips asked for that are not kept; gives the frames drawn."""
    out = os.path.join(args.out, 'fp')
    os.makedirs(out, exist_ok=True)
    names, move_names = wanted(args)
    code, settings = cache.code_key(), {'samples': args.samples}
    manifest = cache.Manifest(out, BODY, code, settings)
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)   # the keys build the weapons in the scene they are drawn in
    fpstage.setup(args.samples, args.threads)
    made = madeof.Eye(args.samples)
    stale, kept = {}, {}
    for move in move_names:
        for layer in names:
            if not fplayers.draws(layer, move):
                continue
            key = partial(made.strip, layer, move)
            got = None if args.force else manifest.fresh(f'{layer}_{move}', key, cache.files_of(out, layer, move))
            (kept if got else stale).setdefault(move, {})[layer] = got or key()
    manifest.write()
    for move, got in kept.items():
        if move not in stale:
            write_index(out, move, {n: (e['move'], e['own']) for n, e in got.items()})
    print(f'fp: {sum(map(len, kept.values()))} strips kept, {sum(map(len, stale.values()))} to draw', flush=True)
    if not stale:
        return 0
    eye, frames = Eye(args.frame), 0
    for move in [m for m in fplayers.moves() if m in stale]:
        t0 = time.time()
        eye.use(fpheld.hold_of(move))
        n = len(fpheld.holds()[eye.hold]['moves'][move])
        works = {layer: [[eye.frame(layer, move, f) for f in range(n)]] for layer in stale[move]}
        frames += n * len(works)
        standing = manifest.standing(out, move, works, fplayers.LAYERS)
        boxes = [(x0, y0, x0 + w.shape[1], y0 + w.shape[0]) for rows in works.values() for got in rows[0] if got
                 for w, _, x0, y0, _ in [got]]
        cell, root = standing or cell_of(boxes or [(ROOT_PX[0], ROOT_PX[1], ROOT_PX[0] + 1, ROOT_PX[1] + 1)])
        entries = {name: (e['move'], e['own']) for name, e in kept.get(move, {}).items()}
        for layer, rows in works.items():
            own = strips.grown(rows, cell, root, ROOT_PX)
            rgba, zimg = strips.strip(rows, *(own or (cell, root)), ROOT_PX)
            colour, depth = cache.files_of(out, layer, move)
            strips.write_png(colour, rgba)
            strips.write_png(depth, zimg)
            manifest.put(f'{layer}_{move}', stale[move][layer], (cell, root), own)
            entries[layer] = ((cell, root), own and [list(v) for v in own])
        manifest.write()
        write_index(out, move, entries)
        print(f'fp {move}: {len(works)} layers drawn, cell {cell}, {time.time() - t0:.0f} s', flush=True)
    return frames
