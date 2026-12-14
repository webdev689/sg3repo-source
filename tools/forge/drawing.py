"""Drawing one layer's frame: the figure posed, the layer's objects alone rendered, its depth and part rastered from
the same meshes, its colour laid on the palette, cut to the box it fills.

The grade needs the stage's light (`measure_light`): what a surface facing the camera shows over its own colour,
rendered once a run. A pixel the render draws but the raster misses (an edge the render softens past the raster)
takes the depth, part and material of the raster's pixel nearest it, up to `HOLE` pixels away; past that, it lies on
nothing the raster has (a line too thin to raster) and is drawn over all as a held thing."""
import bpy
import numpy as np

import materials
import moves
import palette
import raster
import stage
from body import coords
from strips import DEPTH_BASE, part_byte

WORK = (360, 240)   # the work frame: room for a body fallen its length and a weapon raised overhead
HOLE = 3


class Cloud:
    """An object's triangles split small once (raster.py), with each triangle's material id and part; `mesh` gives
    them as the object stands. A skin, and what is laid afresh each frame, is read from its vertices as they stand, a
    rigid object from its frame."""

    def __init__(self, ob, figure, part=None):
        skins = {sk.ob.name: sk for sk in figure.skins}
        self.skin = skins.get(ob.name)
        self.live = self.skin is not None or ob in figure.remade
        joint = {o.name: j for o, j in figure.parts}.get(ob.name)
        held = any(ob in obs for obs in figure.held.values())
        me = ob.data if self.live else ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        me.calc_loop_triangles()
        tris = np.zeros(len(me.loop_triangles) * 3, np.int64)
        me.loop_triangles.foreach_get('vertices', tris)
        slot = np.zeros(len(me.loop_triangles), np.int64)
        me.loop_triangles.foreach_get('material_index', slot)
        ids = materials.ids()
        of_slot = np.array([ids[_material(ob, k)] for k in range(max(1, len(ob.material_slots)))], np.int16)
        cls = of_slot[slot]
        alpha = self.skin.alpha if self.skin is not None else None
        self.splits = []
        co, self.tris, self.cls, ex = raster.triangles(coords(me), tris.reshape(-1, 3), cls, alpha, self.splits)
        if part is not None:
            self.part = np.full(len(self.tris), part, np.int16)
        elif alpha is not None:
            self.part = (ex[self.tris].mean(axis=1).argmax(axis=1) + 1).astype(np.int16)
        else:
            p = raster.HELD_PART if held else raster.PIECE_OF.get(joint, raster.FREE_PART)
            self.part = np.full(len(self.tris), p, np.int16)
        self.rest = None if self.live else co

    def mesh(self, ob):
        """The world vertices, triangles, material ids and parts of `ob` as it stands."""
        co = raster.replay(coords(ob.data), self.splits) if self.live else self.rest
        M = np.array(ob.matrix_world)
        return co @ M[:3, :3].T + M[:3, 3], self.tris, self.cls, self.part


def _material(ob, k):
    """The registered material name of `ob`'s slot `k`: Blender's own suffix (`.001`) and a variant's (`hair.brows`)
    dropped. A material the forge has not registered (materials.py) is a mistake."""
    if not ob.material_slots or ob.material_slots[k].material is None:
        raise ValueError(f'{ob.name} has no material in slot {k}')
    name = ob.material_slots[k].material.name.split('.')[0]
    if name not in materials.LOOKS:
        raise ValueError(f'{ob.name} wears material {name}, which names no palette ramp')
    return name


def measure_light(tmp, corners=None):
    """The stage's light on the grade's terms: a camera-facing matte surface's brightness over its colour's. The
    surface is a square before the body turned to the camera, or the four `corners` given."""
    grey = 0.18
    shown = [ob for ob in bpy.data.objects if ob.type == 'MESH' and not ob.hide_render]
    for ob in shown:
        ob.hide_render = True
    me = bpy.data.meshes.new('light_probe')
    s = 0.6
    square = [(-s, 0, 0.3), (s, 0, 0.3), (s, 0, 0.3 + 2 * s), (-s, 0, 0.3 + 2 * s)]
    me.from_pydata(corners or square, [], [(0, 1, 2, 3)])
    ob = bpy.data.objects.new('light_probe', me)
    bpy.context.scene.collection.objects.link(ob)
    if corners is None:
        ob.rotation_euler = (-np.radians(stage.ELEVATION), 0, 0)   # square to the camera's look
    m = bpy.data.materials.new('light_probe')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (grey, grey, grey, 1)
    b.inputs['Roughness'].default_value = 1.0
    b.inputs['Specular IOR Level'].default_value = 0.0
    me.materials.append(m)
    try:
        work = stage.render_rgba(tmp)
    finally:
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.meshes.remove(me)
        bpy.data.materials.remove(m)
        for o in shown:
            o.hide_render = False
    on = work[..., 3] > 0
    assert on.sum() > 100, 'the light probe drew nothing'
    y = palette.luminance(palette.to_linear(np.median(work[on][:, :3], axis=0)))
    return float(y / grey)


class Drawer:
    """Draws frames of a figure's layers, each layer's clouds made once."""

    def __init__(self, built, light, tmp):
        """`built`: {layer: (figure, objects)} (layers.build); `light`: `measure_light`'s."""
        import layers
        self.built, self.light, self.tmp = built, light, tmp
        materials.glow(light)
        self.clouds = {name: [Cloud(ob, fig, layers.LAYERS[name].part) for ob in obs]
                       for name, (fig, obs) in built.items()}
        self.table = materials.table()
        tone = materials.tone_of()
        self.tone = np.zeros(max(tone) + 1, np.int64)
        for k, t in tone.items():
            self.tone[k] = t
        self.everything = {ob for _, obs in built.values() for ob in obs}

    def frame(self, layer, move, frame, view):
        """Layer `layer`'s frame `frame` of `move` in `view`: (colour, depth, x0, y0, part byte) cut to the box it
        fills, the box's corner on the work frame; None where it draws nothing."""
        figure, obs = self.built[layer]
        pose, gear = moves.pose(move, frame, view, moves.VIEW_YAW[view])
        for ob in obs:
            ob.hide_render = False
        figure.place(pose, gear)
        mine = set(obs)
        for ob in bpy.data.objects:
            if ob.type == 'MESH' and ob not in mine:
                ob.hide_render = True
        work = stage.render_rgba(self.tmp)
        on = work[..., 3] > 0
        if not on.any():
            return None
        meshes = [c.mesh(ob) for c, ob in zip(self.clouds[layer], obs) if not ob.hide_render]
        ids, zs, part = raster.lay(work.shape[:2], meshes, 1.0)
        ids, zs, part = fill(on, ids, zs, part, f'{layer} {move} frame {frame} view {view}')
        work = palette.grade(work, ids, self.table, self.light)
        tone = self.tone[ids]
        ys, xs = np.nonzero(on)
        cut = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
        return (work[cut], np.where(on, zs, np.inf)[cut], int(xs.min()), int(ys.min()),
                part_byte(part, tone)[cut])


def fill(on, ids, zs, part, what):
    """Each drawn pixel the raster missed given the depth, part and material of the raster's nearest, up to HOLE
    pixels away; one farther takes the nearest material alone, is drawn over all, and is reported."""
    hole = on & np.isinf(zs)
    if not hole.any():
        return ids, zs, part
    from scipy import ndimage
    missing = np.isinf(zs)
    if missing.all():
        raise ValueError(f'{what}: drawn, but the raster has none of it')
    dist, (iy, ix) = ndimage.distance_transform_edt(missing, return_indices=True)
    near = hole & (dist <= HOLE)
    zs, part = np.where(near, zs[iy, ix], zs), np.where(near, part[iy, ix], part)
    ids = np.where(hole, ids[iy, ix], ids)
    far = on & np.isinf(zs)
    if far.any():
        print(f'drawing: {what}: {int(far.sum())} pixels past the raster, drawn over all', flush=True)
        part = np.where(far, raster.HELD_PART, part)
        zs = np.where(far, DEPTH_BASE, zs)
    return ids, zs, part
