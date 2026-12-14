"""What a picture is made of, as its key reads it (cache.py). Needs Blender.

A layer is read as built: each object's mesh, modifiers, materials and place, a skin's joints and weights, the joint a
hung part rides and the hand that holds a held one. A frame adds each object's place and whether it shows, and the
joints the layer's skins are weighted to, so a frame changes only where something in it moved. The grade (palette.py
and the palette), the stage, its light and the drawing version go into every key. First person (`Eye`) reads the
meshes the eye draws; the hand check (`unchecked`) a hold's weapons and hands as it measures them."""
import os
import re

import numpy as np

import cache

_SUFFIX = re.compile(r'(\.\d{3,})+$')
# a node's settings that place or show it in the editor alone
_SKIP = {'rna_type', 'name', 'location', 'width', 'height', 'select', 'show_options', 'show_preview', 'hide', 'mute',
         'label', 'parent', 'color', 'use_custom_color', 'dimensions'}
# the grade: the code that lays every pixel on the palette, and the palette
GRADE = (os.path.join(cache.HERE, 'palette.py'), cache.PALETTE)
_READ = {'FLOAT': ('value', 1, np.float32), 'INT': ('value', 1, np.int32), 'BOOLEAN': ('value', 1, bool),
         'FLOAT2': ('vector', 2, np.float32), 'FLOAT_VECTOR': ('vector', 3, np.float32),
         'FLOAT_COLOR': ('color', 4, np.float32)}


def plain(name):
    """A Blender name without the `.001` Blender adds where the name is taken, so a thing keeps its key whatever else
    its run built beside it."""
    return _SUFFIX.sub('', name)


def _props(owner):
    """An RNA struct's own settings: each writable number, flag, choice or text it holds, by name."""
    out = {}
    for p in owner.bl_rna.properties:
        if p.identifier not in _SKIP and p.type in ('BOOLEAN', 'INT', 'FLOAT', 'ENUM', 'STRING') and not p.is_readonly:
            v = getattr(owner, p.identifier)
            out[p.identifier] = v if isinstance(v, (str, set)) or not hasattr(v, '__len__') else tuple(v)
    return out


def material_digest(m):
    """A material as it draws: its node tree, each node's settings and unlinked inputs, and its links. A glow's
    strength is left out: it is the stage's light (materials.py `glow`), which the stage's key holds."""
    import materials
    if m is None:
        return None
    look = materials.LOOKS.get(plain(m.name).split('.')[0])
    nt, parts = m.node_tree, []
    for n in sorted(nt.nodes, key=lambda n: (plain(n.name), n.name)) if nt else ():
        parts.append([n.bl_idname, plain(n.name), _props(n)])
        if n.bl_idname == 'ShaderNodeValToRGB':
            parts.append([n.color_ramp.interpolation, [(e.position, tuple(e.color)) for e in n.color_ramp.elements]])
        parts += [[i.identifier, i.default_value] for i in n.inputs if not i.is_linked and hasattr(i, 'default_value')
                  and not (look and look.glow and i.identifier == 'Emission Strength')]
    parts += [[plain(k.from_node.name), k.from_socket.identifier, plain(k.to_node.name), k.to_socket.identifier]
              for k in (nt.links if nt else ())]
    return cache.digest(plain(m.name), parts)


def mesh_digest(me):
    """A mesh as built: every attribute it holds (its points, its faces' materials and smoothing, its maps, its rest)
    and the corners of each face."""
    attrs = []
    for a in sorted(me.attributes, key=lambda a: a.name):
        if not a.name.startswith('.') and a.data_type in _READ:
            key, width, kind = _READ[a.data_type]
            arr = np.empty(len(a.data) * width, kind)
            a.data.foreach_get(key, arr)
            attrs.append([a.name, a.domain, arr])
    corners, sizes = np.empty(len(me.loops), np.int32), np.empty(len(me.polygons), np.int32)
    me.loops.foreach_get('vertex_index', corners)
    me.polygons.foreach_get('loop_total', sizes)
    return cache.digest(attrs, corners, sizes)


def _stage(samples, *more):
    """What every picture of a run is drawn under: the drawing version, the samples, the grade (`GRADE`), and `more`,
    the stage's own."""
    grade = []
    for path in GRADE:
        with open(path, 'rb') as f:
            grade.append(f.read())
    return cache.digest(cache.version()['draw'], samples, grade, *more)


def _grade(obs, part):
    """What the grade lays a layer's pixels by: its part, and the looks of the materials it is drawn in."""
    import materials
    names = sorted({plain(s.material.name).split('.')[0] for ob in obs for s in ob.material_slots if s.material})
    return [part, [(n, tuple(materials.LOOKS[n])) for n in names if n in materials.LOOKS]]


def _check():
    """The hand check's own code and the weapons' pieces it measures as solids (handaudit.py `named`)."""
    import handaudit
    return cache.digest(cache.code_key([os.path.join(cache.HERE, 'handaudit.py')]), handaudit.named())


class Figure:
    """A body's keys, its layers `names` built once when a key is first asked for, in a scene made factory-new then;
    each layer's make read as built, before anything is placed."""

    def __init__(self, body, names, samples):
        self.body, self.names, self.samples = body, tuple(names), samples
        self._built = None

    def _build(self):
        if self._built is None:
            import bpy
            import layers
            import shape
            bpy.ops.wm.read_factory_settings(use_empty=True)
            shape.load_shape(shape.path_of(self.body))
            self._built = layers.build(self.body, self.names)
            self._mats, self._at = {}, {}
            self.made = {n: cache.digest([self._object(ob, fig) for ob in obs])
                         for n, (fig, obs) in self._built.items()}
            # the joints each layer's skins are weighted to: a skin moves with them alone; what is laid afresh each
            # frame (hair that hangs) is laid off the whole body as it stands, so moves with every joint (`laid`)
            self.joints = {n: sorted({j for sk in fig.skins if sk.ob in obs for j, w in zip(sk.joints, sk.w.max(axis=0))
                                      if w > 0}) for n, (fig, obs) in self._built.items()}
            self.laid = {n: any(o in fig.remade for o in obs) for n, (fig, obs) in self._built.items()}
        return self._built

    def _material(self, m):
        if m is None:
            return None
        if m.as_pointer() not in self._mats:
            self._mats[m.as_pointer()] = material_digest(m)
        return self._mats[m.as_pointer()]

    def _object(self, ob, fig):
        """An object as its layer draws it: its mesh, modifiers and materials, its place, a skin's joints, weights and
        pieces, the joint a hung part rides and the hand that holds a held one; what is laid afresh each frame, the
        code that lays it and what it is laid clear of."""
        skin = next((sk for sk in fig.skins if sk.ob == ob), None)
        files, over = fig.remade.get(ob, (None, None))
        laid = [[cache.code_key(files), over and [self._object(o, over) for o in over.worn]]] if files else []
        return cache.digest(plain(ob.name), mesh_digest(ob.data) if ob.type == 'MESH' else ob.type,
                            [(m.type, _props(m)) for m in ob.modifiers],
                            [self._material(s.material) for s in ob.material_slots], ob.matrix_world,
                            next((j for o, j in fig.parts if o == ob), None),
                            next((k for k, obs in fig.held.items() if ob in obs), None),
                            skin and [skin.joints, skin.w, skin.heads, skin.alpha], *laid)

    def _placed(self, fig, move, f, v):
        """Figure `fig` placed at frame `f` of `move` in view `v` as a strip is drawn (drawing.py `Drawer.frame`): the
        frame's gear, and each object's place and whether it shows, by its pointer."""
        key = (id(fig), move, f, v)
        if key not in self._at:
            import moves
            pose, gear = moves.pose(move, f, v, moves.VIEW_YAW[v])
            obs = [ob for g, obs in self._built.values() if g is fig for ob in obs]
            for ob in obs:
                ob.hide_render = False
            # posing every skin each frame would take the keys a minute and a half a body; the joints the skin is
            # weighted to and its weights key it
            skins, fig.skins = fig.skins, []
            try:
                fig.place(pose, gear)
            finally:
                fig.skins = skins
            self._at[key] = (gear, fig.W, {ob.as_pointer(): (np.array(ob.matrix_world), ob.hide_render) for ob in obs})
        return self._at[key]

    def frame(self, layer, move, f, v):
        """Layer `layer`'s frame `f` of `move` in view `v`: each of its objects' place and whether it shows, and the
        world matrices of the joints its skins are weighted to, or of every joint where it lays something afresh."""
        fig, obs = self._build()[layer]
        _, W, at = self._placed(fig, move, f, v)
        joints = sorted(W) if self.laid[layer] else self.joints[layer]
        return cache.digest([at[ob.as_pointer()] for ob in obs], [W[j] for j in joints])

    def strip(self, layer, move):
        """Strip `layer`_`move`'s key: the stage, the layer's make and grade, and each frame of each view."""
        import drawing
        import layers
        import moves
        import shape
        import stage
        fig, obs = self._build()[layer]
        mv = moves.MOVES[move]
        run = _stage(self.samples, stage.LIGHT, stage.WORLD_COLOUR, stage.BASE_PX_PER_M, shape.SHAPE['scale'],
                     stage.ELEVATION, drawing.WORK, drawing.HOLE, mv.below)
        return cache.digest(run, self.made[layer], _grade(obs, layers.LAYERS[layer].part),
                            [[self.frame(layer, move, f, v) for f in range(mv.frames)]
                             for v in range(len(moves.VIEW_YAW))])

    def item(self, layer):
        """Item picture `layer`'s key: the stage at the item's size, laid level, and the layer's make and grade."""
        import items
        import layers
        import shape
        import stage
        fig, obs = self._build()[layer]
        run = _stage(self.samples, stage.LIGHT, stage.WORLD_COLOUR, stage.BASE_PX_PER_M, shape.SHAPE['scale'],
                     items.SIZE, items.MARGIN, items.LEVEL, items.PROBE)
        return cache.digest(run, self.made[layer], _grade(obs, layers.LAYERS[layer].part))


def fp_holds():
    """Each first-person hold's key for the hand check (handaudit.py `fp_audit`): the check's, the hold as its spec
    gives it, and each frame's weapons and hands, bare and gloved, as the check measures them."""
    import fp_weapons  # noqa: F401  the weapons' moves and holds registered
    import fpheld
    import fplayers
    import handaudit
    import patrol
    gloves = fplayers.LAYERS[patrol.ATTIRE].garments
    out = {}
    for hold, h in fpheld.holds().items():
        frames = [cache.digest([(s.name, s.a, s.e1, s.e2, s.R, s.at) for s in handaudit.fp_placed(hold, move, pose)],
                               handaudit.fp_hands(hold, move, pose, (), 'bare')
                               + handaudit.fp_hands(hold, move, pose, gloves, 'glove'))
                  for move, poses in h['moves'].items() for pose in poses]
        out[hold] = cache.digest(_check(), h, frames)
    return out


def unchecked(record):
    """The first-person holds whose make moved since `record` (the last pass: {'code', 'holds'}), and the record as it
    stands now: none and `record` while the code is as it was, nothing built."""
    code = cache.code_key()
    record = record if isinstance(record, dict) else {}
    if record.get('code') == code:
        return [], record
    keys = fp_holds()
    was = record.get('holds', {})
    return [h for h in keys if was.get(h) != keys[h]], {'code': code, 'holds': keys}


class Eye:
    """First person's keys: a frame is the meshes the eye draws (fprender.py `placed`), where they lie before it and
    the materials they are drawn in; a hold's, its eye and its light. Asked once the scene is set for the eye, as the
    weapons the meshes are read from are built in it."""

    def __init__(self, samples):
        self.samples = samples
        self._mats = {}

    def _material(self, name):
        """Material `name` as the eye makes it (materials.py `made`): its look and its node tree."""
        if name not in self._mats:
            import bpy
            import materials
            m = materials.principled(name)
            self._mats[name] = (tuple(materials.LOOKS[name]), material_digest(m))
            bpy.data.materials.remove(m)
        return self._mats[name]

    def strip(self, layer, move):
        """Strip `layer`_`move`'s key: the stage, the hold's eye and light (fprender.py `Eye.use`), and each frame."""
        import fpheld
        import fprender
        import fpstage
        h = fpheld.holds()[fpheld.hold_of(move)]
        depth = fpheld.lit_at(fpheld.hold_of(move))
        frames = []
        for f in range(len(h['moves'][move])):
            M, got = fprender.placed(layer, move, f)
            frames.append(cache.digest(M, [(part, v, t, self._material(mat)) for _, part, v, t, mat, _ in got]))
        return cache.digest(_stage(self.samples, fpstage.SCREEN, fpstage.ROOM, fpstage.CLIP),
                            h['shape'], h['light'], depth, frames)
