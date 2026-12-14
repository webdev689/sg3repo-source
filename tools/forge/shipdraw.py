"""Drawing a ship's frame: the ship turned to a view under the ships' stage (shipstage.py), one layer's objects alone
rendered, their depth rastered from the same meshes, the colour laid on the palette, and each group of the layer (a
leg, a door) cut to the box it fills. A layer that is all light of its own (a plume, a puff) is not rendered at all: a
glow is drawn at its base step whichever way it faces, so the raster alone gives every pixel its colour, each object
drawn over the ones before it, as a flame's core shows through it.

Each pixel also carries its paint (`paint_byte`): the channel the page may recolour (vesper.py `CHANNELS`) in the low
three bits, and in the five over them whether each pattern (vesper.py `PATTERNS`) swaps its paint, read from where on
the ship the pixel lies."""
import bpy
import numpy as np

import drawing
import materials
import palette
import raster
import shipstage
import stage
from body import coords


class Cloud:
    """A rigid object's triangles split small once, with each one's material id; `mesh` gives them as it stands."""

    def __init__(self, ob, part):
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        me.calc_loop_triangles()
        tris = np.zeros(len(me.loop_triangles) * 3, np.int64)
        me.loop_triangles.foreach_get('vertices', tris)
        slot = np.zeros(len(me.loop_triangles), np.int64)
        me.loop_triangles.foreach_get('material_index', slot)
        names = [drawing._material(ob, k) for k in range(max(1, len(ob.material_slots)))]
        of_slot = np.array([materials.ids()[name] for name in names], np.int16)
        self.co, self.tris, self.cls, _ = raster.triangles(coords(me), tris.reshape(-1, 3), of_slot[slot])
        self.part = np.full(len(self.tris), part, np.int16)
        self.glow = all(materials.LOOKS[name].glow for name in names)

    def mesh(self, ob):
        """The world vertices, triangles, material ids and parts of `ob` as it stands."""
        M = np.array(ob.matrix_world)
        return self.co @ M[:3, :3].T + M[:3, 3], self.tris, self.cls, self.part


class Drawer:
    """Draws frames of named layers, each a list of groups of objects, all turned to a view by one root."""

    def __init__(self, layers, light, tmp, paint, patterns):
        """`layers`: {name: [[objects] a group]}; `light`: drawing.measure_light's; `paint`: {look: channel};
        `patterns`: masks over the ship's frame, each a pattern's bit in its place."""
        self.layers, self.light, self.tmp, self.patterns = layers, light, tmp, patterns
        materials.glow(light)
        self.root = bpy.data.objects.new('ship_root', None)
        self.root.rotation_mode = 'YXZ'
        bpy.context.scene.collection.objects.link(self.root)
        for groups in layers.values():
            for ob in (ob for group in groups for ob in group):
                top = ob
                while top.parent is not None:
                    top = top.parent
                if top is not self.root:
                    top.parent = self.root
        self.clouds = {name: [[Cloud(ob, k + 1) for ob in group] for k, group in enumerate(groups)]
                       for name, groups in layers.items()}
        self.table = materials.table()
        self.base = {k: palette.ramps()[ramp][step] for k, (ramp, step, _) in self.table.items()}
        self.channel = np.zeros(max(self.table) + 1, np.uint8)
        for name, k in materials.ids().items():
            self.channel[k] = paint.get(name, 0)
        self.turn = np.eye(3)

    def view(self, view):
        """Turn the ship to `view` (yaw, pitch, roll in degrees)."""
        self.root.rotation_euler = shipstage.euler(view)
        bpy.context.view_layer.update()
        self.turn = shipstage.turned(view)

    def frame(self, layer, what):
        """Layer `layer` as posed in the view: for each of its groups, (colour, depth, paint, x0, y0) cut to the box
        it fills, its corner on the work frame, or None where it draws nothing."""
        groups, clouds = self.layers[layer], self.clouds[layer]
        h, w = stage.WORK_H, stage.WORK_W
        pairs = [(c, ob) for cs, group in zip(clouds, groups) for c, ob in zip(cs, group)]
        if all(c.glow for c, _ in pairs):
            ids, zs, part = np.zeros((h, w), np.int16), np.full((h, w), np.inf), np.zeros((h, w), np.int16)
            for c, ob in pairs:
                i, z, p = raster.lay((h, w), [c.mesh(ob)], 1.0)
                on = i > 0
                ids, zs, part = np.where(on, i, ids), np.where(on, z, zs), np.where(on, p, part)
            on = ids > 0
            work = np.zeros((h, w, 4), np.uint8)
            for k in np.unique(ids[on]):
                work[ids == k, :3] = self.base[int(k)]
            work[on, 3] = 255
        else:
            mine = {ob for _, ob in pairs}
            for ob in bpy.data.objects:
                if ob.type == 'MESH':
                    ob.hide_render = ob not in mine
            work = stage.render_rgba(self.tmp)
            on = work[..., 3] > 0
            ids, zs, part = raster.lay((h, w), [c.mesh(ob) for c, ob in pairs], 1.0)
            if on.any():
                ids, zs, part = drawing.fill(on, ids, zs, part, what)
                work = palette.grade(work, ids, self.table, self.light)
        painted = self.paint_byte(ids, zs, on)
        cuts = []
        for k in range(1, len(groups) + 1):
            mine = on & (part == k) if len(groups) > 1 else on
            if not mine.any():
                cuts.append(None)
                continue
            ys, xs = np.nonzero(mine)
            cut = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
            rgba = np.where(mine[..., None], work, 0)[cut]
            cuts.append((rgba, np.where(mine, zs, np.inf)[cut], np.where(mine, painted, 0)[cut], int(xs.min()),
                         int(ys.min())))
        return cuts

    def paint_byte(self, ids, zs, on):
        """Each drawn pixel's paint: its channel, and over it the bit of each pattern that swaps its paint there."""
        channel = self.channel[ids]
        out = np.where(on, channel, 0).astype(np.uint8)
        swaps = on & ((channel == 1) | (channel == 2)) & np.isfinite(zs)
        if swaps.any() and self.patterns:
            ys, xs = np.nonzero(swaps)
            at = shipstage.unproject(xs + 0.5, ys + 0.5, zs[ys, xs]) @ self.turn
            for bit, mask in enumerate(self.patterns):
                held = mask(at)
                out[ys[held], xs[held]] |= np.uint8(1 << (3 + bit))
        return out
