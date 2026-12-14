"""A model made outside the forge, kept as text: its points welded to the millimetre, its triangles, and each
triangle's material by the name the model gave it (`specs/<name>-mesh.json`). Git holds no model file, so a model
exported from another tool comes in through here once, and the forge builds it from the spec ever after.

    python -I tools/forge/meshspec.py model.glb tools/forge/specs/<name>-mesh.json --turn 180

`--turn` turns the model about +Z so its nose lies along +Y, the forge's forward. Needs Blender as a Python module."""
import argparse
import json
import math
import os

import numpy as np

MM = 1000.0


def weld(points, triangles):
    """The points rounded to the millimetre with each repeat dropped, and the triangles by the points kept:
    (points (n, 3) int millimetres, triangles (m, 3)). A triangle whose corners weld together is dropped."""
    mm = np.round(np.asarray(points, np.float64) * MM).astype(np.int64)
    kept, index = np.unique(mm, axis=0, return_inverse=True)
    tris = index.reshape(-1)[np.asarray(triangles, np.int64)]
    whole = (tris[:, 0] != tris[:, 1]) & (tris[:, 1] != tris[:, 2]) & (tris[:, 2] != tris[:, 0])
    return kept, tris, whole


def spec_of(name, points, triangles, materials, names, turn=0.0):
    """The spec of a model: its points turned `turn` degrees about +Z and welded, its triangles, and each one's
    material as an index into `names`."""
    a = math.radians(turn)
    c, s = math.cos(a), math.sin(a)
    p = np.asarray(points, np.float64)
    p = np.stack([p[:, 0] * c - p[:, 1] * s, p[:, 0] * s + p[:, 1] * c, p[:, 2]], axis=1)
    kept, tris, whole = weld(p, triangles)
    return {'name': name, 'materials': [' '.join(n.split()) for n in names], 'points': kept.reshape(-1).tolist(),
            'triangles': tris[whole].reshape(-1).tolist(), 'material': np.asarray(materials)[whole].tolist()}


def read(path):
    """A spec as arrays: (points (n, 3) metres, triangles (m, 3), materials (m,), material names)."""
    with open(path) as f:
        spec = json.load(f)
    points = np.asarray(spec['points'], np.float64).reshape(-1, 3) / MM
    return points, np.asarray(spec['triangles'], np.int64).reshape(-1, 3), np.asarray(spec['material']), \
        spec['materials']


def build(path, looks, name=None):
    """The model of spec `path` as one Blender object, each of its materials dressed as the forge material `looks`
    names for it, shaded smooth but where its faces meet sharply, as the weapons' kit shades a plate."""
    import bpy
    import weaponkit
    points, tris, mats, names = read(path)
    missing = [n for n in names if n not in looks]
    assert not missing, f'{path}: no forge material for {missing}'
    me = bpy.data.meshes.new(name or os.path.basename(path))
    me.from_pydata(points.tolist(), [], tris.tolist())
    slots = sorted({looks[n] for n in names})
    for look in slots:
        me.materials.append(weaponkit.material(look))
    me.polygons.foreach_set('material_index', [slots.index(looks[names[m]]) for m in mats])
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(weaponkit.SHARP))
    me.update()
    ob = bpy.data.objects.new(me.name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def export(model, out, name, turn):
    """Write the spec of the glTF model `model` (every mesh in it, as placed) to `out`."""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=model)
    names, points, tris, mats = [], [], [], []
    base = 0
    for ob in [o for o in bpy.data.objects if o.type == 'MESH']:
        me = ob.data
        me.calc_loop_triangles()
        co = np.array([ob.matrix_world @ v.co for v in me.vertices], np.float64)
        t = np.zeros(len(me.loop_triangles) * 3, np.int64)
        me.loop_triangles.foreach_get('vertices', t)
        slot = np.zeros(len(me.loop_triangles), np.int64)
        me.loop_triangles.foreach_get('material_index', slot)
        for m in me.materials:
            if m.name not in names:
                names.append(m.name)
        points.append(co)
        tris.append(t.reshape(-1, 3) + base)
        mats.append(np.array([names.index(me.materials[k].name) for k in slot], np.int64))
        base += len(co)
    spec = spec_of(name, np.concatenate(points), np.concatenate(tris), np.concatenate(mats), names, turn)
    with open(out, 'w') as f:
        json.dump(spec, f, separators=(',', ':'))
        f.write('\n')
    return spec


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('model')
    ap.add_argument('out')
    ap.add_argument('--name', default=None)
    ap.add_argument('--turn', type=float, default=0.0)
    args = ap.parse_args()
    spec = export(args.model, args.out, args.name or os.path.splitext(os.path.basename(args.model))[0], args.turn)
    print(f'{args.out}: {len(spec["points"]) // 3} points, {len(spec["material"])} triangles, '
          f'{len(spec["materials"])} materials')


if __name__ == '__main__':
    main()
