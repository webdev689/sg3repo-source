"""The forge's materials. Each names a palette ramp and a base step (`Look`) and is rendered in that step's colour, so
the grade (palette.py) lays it back on its ramp with the light the render gave it. Patterns read each mesh's rest
position (`rest`), so a painted line rides its part and never swims.

A module that brings a garment or a weapon adds its own looks with `add` before the figure is built (this module needs
no Blender until a material is made, so a look may be added when its module is imported); the layers that show them are
graded by the same table. `tone` marks what the page may recolour: the skin, whose ramp it swaps for another skin's, the
hair, and a blade's element, whose colour may change later. A `glow` look is light of its own, kept at its base step
whichever way it faces; a `hole` look draws nothing, and nothing behind it, so the page shows what it draws there."""
from collections import namedtuple

import palette
from strips import TONES

Look = namedtuple('Look', 'ramp step rough metal spec tone glow hole finish curve',
                  defaults=(0.5, 0.0, 0.5, None, False, False, None, 'cloth'))
# a gun's finishes: (metallic, roughness, specular, sky tint, sky strength, edge radius in metres, how dark a crevice
# goes). Its metal and its stock are dressed for the eye (`dress`); a bore is dark and plain. A mirror of a dark room
# is black, so the metal reflects a sky over the eye: a top reads bright, a flank mid, a belly dark. The stock is
# matte, so a lamp by the eye never glares off it
FINISH = {'steel': (0.55, 0.28, 0.5, (0.46, 0.58, 0.92), 0.36, 0.0010, 0.40),
          'stock': (0.0, 1.0, 0.0, (1.0, 0.70, 0.45), 0.08, 0.0012, 0.55),
          'bore': (0.0, 0.9, 0.1, None, 0.0, 0.0, 1.0)}
PLACEHOLDER_HAIR_RAMP = 'umber'   # the hair's colour until the owner names one; the page may recolour it
LOOKS = {
    'skin': Look('skin_mid', 9, rough=0.9, spec=0.08, tone='skin', curve='skin'),
    'hair': Look(PLACEHOLDER_HAIR_RAMP, 6, rough=0.55, spec=0.35, tone='hair', curve='hair'),
}


def add(name, look):
    """Register material `name`'s look; a name taken twice is a mistake."""
    assert name not in LOOKS, f'material {name} is already registered'
    LOOKS[name] = look


def ids():
    """Each material's id in the material pass, by name, counted from 1 (0 is none)."""
    return {name: k + 1 for k, name in enumerate(sorted(LOOKS))}


def table():
    """Each material id's (ramp, base step, class), as the grade reads them (palette.py `grade`): its `curve`, the
    skin's, the hair's, what the figure wears ('cloth', unless a look says otherwise) or a gun's; a light of its own
    has none and is graded as rendered."""
    return {ids()[name]: (look.ramp, look.step, None if look.glow else look.curve) for name, look in LOOKS.items()}


def tone_of():
    """Each material id's recolour mark (`TONES`), 0 for none."""
    return {ids()[name]: TONES.get(look.tone, 0) for name, look in LOOKS.items()}


def principled(name, colour=None, look=None):
    """A material of `look` (by default the registered one of `name`), rendered in its base step's colour or in
    `colour` (linear); a glow as that colour's light, a hole as nothing."""
    look = look or LOOKS[name.split('.')[0]]
    import bpy
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    c = (*(colour or palette.base_colour(look.ramp, look.step)), 1)
    b.inputs['Base Color'].default_value = (0, 0, 0, 1) if look.glow else c
    metal, rough, spec, *dressed = FINISH[look.finish] if look.finish else (look.metal, look.rough, look.spec, None)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = 0.0 if look.glow else spec
    if dressed[0]:
        dress(m, *dressed)
    if look.glow:
        b.inputs['Emission Color'].default_value = c
        b.inputs['Emission Strength'].default_value = GLOW[0]
    if look.hole:
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        nt.links.new(nt.nodes.new('ShaderNodeHoldout').outputs[0], out.inputs['Surface'])
    return m


def _socket(node, name, kind):
    return next(s for s in node.inputs if s.name == name and s.type == kind)


def _multiply(nt, a, b):
    """A colour mix node multiplying `a` by `b`, each a socket or a colour; gives its colour output."""
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    for k, v in (('A', a), ('B', b)):
        if isinstance(v, tuple):
            _socket(mix, k, 'RGBA').default_value = v
        else:
            nt.links.new(v, _socket(mix, k, 'RGBA'))
    return next(s for s in mix.outputs if s.type == 'RGBA')


# the sky the metal reflects, by how far up the reflected ray looks ((z + 1) / 2): dark below, a glint at the horizon
SKY = ((0.0, 0.02), (0.48, 0.05), (0.5, 0.62), (0.53, 0.24), (0.75, 0.42), (1.0, 0.78))


def dress(m, tint, sky, edge, cavity):
    """Material `m` dressed for the eye: its edges rounded in the shader (`edge` metres), so they catch the lamps;
    its colour darkened toward `cavity` in its crevices (a coil's grooves, a fin's roots); and a sky in `tint`
    reflected at `sky`'s strength that only the eye sees, which lights nothing round it."""
    nt = m.node_tree
    L = nt.links
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    bevel = nt.nodes.new('ShaderNodeBevel')
    bevel.samples = 6
    bevel.inputs['Radius'].default_value = edge
    L.new(bevel.outputs['Normal'], b.inputs['Normal'])
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.samples = 8
    ao.inputs['Distance'].default_value = 0.006
    occ = nt.nodes.new('ShaderNodeMapRange')
    occ.inputs['To Min'].default_value = cavity
    L.new(ao.outputs['AO'], occ.inputs['Value'])
    base = b.inputs['Base Color']
    L.new(_multiply(nt, base.links[0].from_socket if base.is_linked else tuple(base.default_value),
                    occ.outputs['Result']), base)
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    L.new(nt.nodes.new('ShaderNodeTexCoord').outputs['Reflection'], sep.inputs['Vector'])
    up = nt.nodes.new('ShaderNodeMapRange')
    up.inputs['From Min'].default_value = -1.0
    L.new(sep.outputs['Z'], up.inputs['Value'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    els = ramp.color_ramp.elements
    for at, val in SKY:
        e = els.new(at) if at not in (0.0, 1.0) else (els[0] if at == 0.0 else els[-1])
        e.position, e.color = at, (val, val, val, 1.0)
    L.new(up.outputs['Result'], ramp.inputs['Fac'])
    em = nt.nodes.new('ShaderNodeEmission')
    L.new(_multiply(nt, _multiply(nt, ramp.outputs['Color'], occ.outputs['Result']), (*tint, 1.0)), em.inputs['Color'])
    eye = math_op(nt, 'MULTIPLY', nt.nodes.new('ShaderNodeLightPath').outputs['Is Camera Ray'], float(sky))
    L.new(eye, em.inputs['Strength'])
    add = nt.nodes.new('ShaderNodeAddShader')
    L.new(b.outputs['BSDF'], add.inputs[0])
    L.new(em.outputs['Emission'], add.inputs[1])
    L.new(add.outputs['Shader'], out.inputs['Surface'])
    return m


GLOW = [1.0]   # the glows' strength: the stage's light, as `drawing.measure_light` gives it


def glow(light):
    """Every glowing material's strength set to the stage's `light`, so a glow renders as its base step does facing
    the camera, and the grade lays it there."""
    import bpy
    GLOW[0] = light
    for m in bpy.data.materials:
        look = LOOKS.get(m.name.split('.')[0])
        if look is not None and look.glow and m.node_tree:
            m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = light


def rest_coords(nt):
    """The mesh's rest position (body.py): a pattern read from it stays put however the mesh is posed."""
    at = nt.nodes.new('ShaderNodeAttribute')
    at.attribute_type = 'GEOMETRY'
    at.attribute_name = 'rest'
    return at.outputs['Vector']


def scaled_rest(m, scale):
    """The rest position scaled by `scale` (x, y, z), for a pattern's texture."""
    nt = m.node_tree
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = scale
    nt.links.new(rest_coords(nt), mp.inputs['Vector'])
    return mp.outputs['Vector']


def math_op(nt, kind, a, b=0.0, clamp=False):
    """A math node's output: `kind` of `a` and `b`, each a number or a socket."""
    n = nt.nodes.new('ShaderNodeMath')
    n.operation = kind
    n.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if isinstance(v, float):
            n.inputs[i].default_value = v
        else:
            nt.links.new(v, n.inputs[i])
    return n.outputs[0]


def paint(m, marks):
    """Lay painted shading on material `m`: each mark (x, z, half-width, half-height, depth, side[, soft]) a patch at
    rest (x, z), darkened by `depth` (lit, where below 0), on the body's front (`side` -1, rest Y toward the viewer)
    or its back (+1): a line's, firm to near its edge, or with `soft` a bell's, fading from its middle, for a broad
    shade. Nine tenths of it at most is taken away."""
    nt = m.node_tree
    L = nt.links
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    for e in ramp.color_ramp.elements:
        e.color = tuple(b.inputs['Base Color'].default_value)
    xyz = nt.nodes.new('ShaderNodeSeparateXYZ')
    L.new(rest_coords(nt), xyz.inputs[0])

    def op(kind, a, b_=0.0, clamp=False):
        return math_op(nt, kind, a, b_, clamp)
    gates = {side: op('DIVIDE', op('MULTIPLY', xyz.outputs['Y'], float(side)), 0.03, clamp=True) for side in (-1, 1)}
    dark = 0.0
    for x, z, hx, hz, depth, side, *soft in marks:
        dx = op('POWER', op('DIVIDE', op('SUBTRACT', xyz.outputs['X'], float(x)), float(hx)), 2.0)
        dz = op('POWER', op('DIVIDE', op('SUBTRACT', xyz.outputs['Z'], float(z)), float(hz)), 2.0)
        inside = op('SUBTRACT', 1.0, op('ADD', dx, dz))
        shape = (op('POWER', op('MAXIMUM', inside, 0.0), 2.0) if soft and soft[0]
                 else op('MULTIPLY', inside, 2.0, clamp=True))
        patch = op('MULTIPLY', shape, gates[side])
        term = op('MULTIPLY', patch, float(depth))
        dark = term if isinstance(dark, float) else op('ADD', dark, term)
    keep = op('SUBTRACT', 1.0, op('MINIMUM', dark, 0.9))
    mul = nt.nodes.new('ShaderNodeVectorMath')
    mul.operation = 'SCALE'
    L.new(ramp.outputs['Color'], mul.inputs[0])
    L.new(keep, mul.inputs['Scale'])
    L.new(mul.outputs['Vector'], b.inputs['Base Color'])
    return m


def made():
    """Every registered material made, by name: what the figure's builders take."""
    return {name: principled(name) for name in LOOKS}
