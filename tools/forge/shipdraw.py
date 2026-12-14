"""Drawing a ship's or an effect's frame: its objects turned to a heading under the ships' stage (shipstage.py), the
layer's objects alone rendered, their depth rastered from the same meshes, the colour laid on the palette, cut to the
box it fills. A layer that is all light of its own (a plume, a bolt) is not rendered at all: a glow is drawn at its
base step whichever way it faces, so the raster alone gives every pixel its colour."""
import bpy
import numpy as np

import drawing
import materials
import palette
import raster
import stage
from body import coords


class Cloud:
    """A rigid object's triangles split small once, with each one's material id; `mesh` gives them as it stands."""

    def __init__(self, ob):
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        me.calc_loop_triangles()
        tris = np.zeros(len(me.loop_triangles) * 3, np.int64)
        me.loop_triangles.foreach_get('vertices', tris)
        slot = np.zeros(len(me.loop_triangles), np.int64)
        me.loop_triangles.foreach_get('material_index', slot)
        ids = materials.ids()
        of_slot = np.array([ids[drawing._material(ob, k)] for k in range(max(1, len(ob.material_slots)))], np.int16)
        self.co, self.tris, self.cls, _ = raster.triangles(coords(me), tris.reshape(-1, 3), of_slot[slot])
        self.glow = all(materials.LOOKS[drawing._material(ob, k)].glow for k in range(max(1, len(ob.material_slots))))

    def mesh(self, ob):
        """The world vertices, triangles, material ids and parts (none) of `ob` as it stands."""
        M = np.array(ob.matrix_world)
        return self.co @ M[:3, :3].T + M[:3, 3], self.tris, self.cls, np.zeros(len(self.tris), np.int16)


class Drawer:
    """Draws frames of named layers, each a list of objects, all turned about the origin by one root."""

    def __init__(self, layers, light, tmp):
        """`layers`: {name: [objects]}, every object under the stage's origin; `light`: drawing.measure_light's."""
        self.layers, self.light, self.tmp = layers, light, tmp
        materials.glow(light)
        self.root = bpy.data.objects.new('ship_root', None)
        bpy.context.scene.collection.objects.link(self.root)
        for obs in layers.values():
            for ob in obs:
                top = ob
                while top.parent is not None:
                    top = top.parent
                if top is not self.root:
                    top.parent = self.root
        self.clouds = {name: [Cloud(ob) for ob in obs] for name, obs in layers.items()}
        self.table = materials.table()
        self.base = {k: palette.ramps()[ramp][step] for k, (ramp, step, _) in self.table.items()}

    def frame(self, layer, yaw, what):
        """Layer `layer`'s frame as posed, turned `yaw` radians about +Z: (colour, depth, x0, y0) cut to the box it
        fills, its corner on the work frame; None where it draws nothing."""
        self.root.rotation_euler = (0.0, 0.0, yaw)
        bpy.context.view_layer.update()
        obs = self.layers[layer]
        meshes = [c.mesh(ob) for c, ob in zip(self.clouds[layer], obs)]
        h, w = stage.WORK_H, stage.WORK_W
        ids, zs, _ = raster.lay((h, w), meshes, 1.0)
        if all(c.glow for c in self.clouds[layer]):
            on = ids > 0
            if not on.any():
                return None
            work = np.zeros((h, w, 4), np.uint8)
            for k in np.unique(ids[on]):
                work[ids == k, :3] = self.base[int(k)]
            work[on, 3] = 255
        else:
            mine = set(obs)
            for ob in bpy.data.objects:
                if ob.type == 'MESH':
                    ob.hide_render = ob not in mine
            work = stage.render_rgba(self.tmp)
            on = work[..., 3] > 0
            if not on.any():
                return None
            ids, zs, _ = drawing.fill(on, ids, zs, np.zeros((h, w), np.int16), what)
            work = palette.grade(work, ids, self.table, self.light)
        ys, xs = np.nonzero(on)
        cut = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
        return work[cut], np.where(on, zs, np.inf)[cut], int(xs.min()), int(ys.min())
