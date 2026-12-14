"""The photon rifle in the paint the owner had put on it (models/photon/, cut by modelcut.py from the painted glb):
its paint sorted into a few classes, each a gun's look on a palette ramp at the step nearest its colour and graded on
a gun's curve as the rifle's own looks are (`PAINT`). A piece the paint splits is remade from its cut, each face in its
class; a piece in one class (whole.json) keeps its mesh and takes that class. The side panels are drawn anew
(`REDRAWN`, riflepanels.py)."""
import json
import math
import os

import paint
import riflepanels
import weaponkit as wk

SUIT = 'photon'   # the paint's folder under models/, and its looks' prefix
KEPT = ()   # a rigid model: every piece cut but those kept as the forge makes them (modelcut.py), none
# the painted model's side panels, which the forge draws anew in the paint's looks (riflepanels.py): not cut
REDRAWN = ('rifle.front_panel', 'rifle.shroud_panel', 'rifle.stock_panel')
# cut finer than a suit, as first person shows the rifle a few millimetres a pixel: its stripes, lines and letters kept,
# its scratches not; a speck of shine taken into its paint only on a part as small as a bolt (modelcut.FINE)
# its points kept to a hundredth of a millimetre, so a cut along a bevel's narrowest strip keeps its two sides apart
CUT = {'split': 0.003, 'mixed': 0.04, 'mark': (2e-5, 0.0015), 'grid': 14, 'speck': 5e-4, 'scale': 1e5}
DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'models', SUIT)
# each class: (the colour its paint shows, sRGB; its ramp; how it takes the light, `KINDS`)
PAINT = {
    'navy': ('#36434e', 'gunmetal', 'metal'),    # the painted body: the receiver, the shroud, the stock
    'steel': ('#566269', 'gunmetal', 'bare'),    # bare metal: the rail's teeth, the fins, the pins and knobs
    'black': ('#1d2024', 'slate', 'matte'),      # the grip, its bands, the cheek, the pads, the darkest caps
    'white': ('#cac4b3', 'ceramic', 'matte'),    # the panels
    'orange': ('#cb8931', 'hazard', 'matte'),    # the hazard marks, the emitter's crown and coils
    'light': ('#5fe0e8', 'photon', 'light'),     # what the paint lights (its glow map)
}
DYES = {'navy': 'main', 'white': 'second', 'orange': 'accent', 'light': 'light'}   # its colour channels (strips.py)
KINDS = {'metal': (0.45, 0.6), 'bare': (0.4, 0.7), 'matte': (0.7, 0.0), 'light': (0.5, 0.0)}   # (roughness, metallic)
for _c, (_hex, _ramp, _kind) in PAINT.items():
    _rough, _metal = KINDS[_kind]
    wk.look(f'{SUIT}_{_c}', _ramp, paint.base_step(_hex, _ramp), _rough, _metal, glow=_kind == 'light',
            tone=DYES.get(_c), finish=wk.finish_of(_metal, _kind == 'light'))


def _load(file):
    """Cut piece `file`: its points (metres), triangles and each one's class."""
    with open(os.path.join(DIR, file + '.points.json')) as f:
        p = json.load(f)['points']
    with open(os.path.join(DIR, file + '.faces.json')) as f:
        faces = json.load(f)
    pts = [tuple(v / CUT['scale'] for v in p[i:i + 3]) for i in range(0, len(p), 3)]
    t = faces['triangles']
    return pts, [tuple(t[i:i + 3]) for i in range(0, len(t), 3)], [faces['classes'][k] for k in faces['class']]


def dress(obs):
    """Each of the rifle's objects `obs` (in its working space) in its paint, shading as the forge made it: a plate's
    hard edges split, a turned body smooth."""
    import bpy
    from modelcut import file_of
    with open(os.path.join(DIR, 'whole.json')) as f:
        whole = json.load(f)
    for ob in obs:
        file = file_of(ob.name)   # by file, so a second build's renamed pieces (`.001`) still match
        if ob.name.startswith(riflepanels.PREFIX):   # the side panels come in the paint's looks
            continue
        if file in whole:
            for k in range(len(ob.data.materials)):
                ob.data.materials[k] = wk.material(f'{SUIT}_{whole[file]}')
            continue
        old = ob.data
        sharp = old.attributes.get('sharp_edge')
        pts, tris, cls = _load(file)
        used = sorted(set(cls))
        me = bpy.data.meshes.new(ob.name)
        me.from_pydata(pts, [], tris)
        for c in used:
            me.materials.append(wk.material(f'{SUIT}_{c}'))
        me.polygons.foreach_set('material_index', [used.index(c) for c in cls])
        me.shade_smooth()
        if sharp is not None and any(e.value for e in sharp.data):
            me.set_sharp_from_angle(angle=math.radians(wk.SHARP))
        ob.data = me
        bpy.data.meshes.remove(old)
