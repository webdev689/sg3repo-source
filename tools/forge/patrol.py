"""The USC patrol attire (`outfit_usc_patrol`) and its helmet (`helmet_usc_patrol`): their looks, the body's parts
each hides (every part but the head, and the head), and their layers' makers; the parts are patrolsuit.py,
patrolgear.py and patrolhelmet.py, and on the first-person arm patrolfp.py.

Wear lives in each material's own pattern, read off where it lies at rest: seams darker by their occlusion, a few
scuffs a step down, and a rib of darker cloth across the suit every few centimetres, each coarser than a pixel at the
sprites' size, so the grim reads as use, never as dirt laid over everything."""
import math

import materials
import raster
from materials import Look

ATTIRE, HELMET = 'outfit_usc_patrol', 'helmet_usc_patrol'
HIDES = {ATTIRE: tuple(p for p in raster.PIECES if p != 'skull'), HELMET: ('skull',)}
ORDER = 0.035   # metres: the attire and helmet drawn this much nearer where they meet the body on one part
# how each finish takes the light: (roughness, metallic, specular)
FINISH = {'satin': (0.42, 0.0, 0.5), 'cloth': (0.85, 0.0, 0.2), 'leather': (0.6, 0.0, 0.35),
          'rubber': (0.9, 0.0, 0.15), 'metal': (0.38, 0.35, 0.6), 'glass': (0.3, 0.0, 0.5), 'lamp': (0.5, 0.0, 0.3)}
# name: (ramp, base step, finish)
PARTS = {
    'usc_plate': ('ceramic', 12, 'satin'),     # the off-white panels
    'usc_seam': ('ceramic', 8, 'satin'),       # a panel's recessed line
    'usc_suit': ('slate', 6, 'cloth'),         # the charcoal under-suit, ribbed
    'usc_pad': ('slate', 7, 'cloth'),          # the padded collar, knees and ear pads
    'usc_glove': ('slate', 5, 'leather'),      # the gloves
    'usc_boot': ('slate', 4, 'leather'),       # the boots
    'usc_sole': ('void', 3, 'rubber'),         # the boots' soles
    'usc_web': ('olive', 6, 'cloth'),          # the belt's webbing and its pouches
    'usc_metal': ('gunmetal', 8, 'metal'),     # fittings: buckle, clamp, snaps, antenna
    'usc_badge': ('gunmetal', 4, 'metal'),     # the badge plate on the left breast
    'usc_lamp': ('hazard', 12, 'lamp'),        # the amber status light
    'usc_visor': ('indigo', 4, 'glass'),       # the smoked visor
    'usc_glint': ('photon', 12, 'lamp'),       # the visor's thin cyan line
    'usc_grille': ('void', 3, 'metal'),        # the breathing grille's slots
}
SLOTS = tuple(PARTS)   # every object's material slots, in this order: a face picks its material by name (`slot`)
for _name, (_ramp, _step, _finish) in PARTS.items():
    _rough, _metal, _spec = FINISH[_finish]
    materials.add(_name, Look(_ramp, _step, rough=_rough, metal=_metal, spec=_spec))
LAMP = 0.6   # a lamp's own light, so it reads as lit in shadow and from behind
SEAM, SCUFF, RIB = 0.4, 0.2, 0.32   # the light taken by a seam's occlusion at most, a scuff, a rib's middle
SCUFFED, RIBBED = ('satin', 'metal', 'leather'), ('usc_suit', 'usc_pad')
RIB_EVERY = 0.05   # metres up the body at rest


def slot(name):
    """The material slot of material `name` on every object of the attire."""
    return SLOTS.index(name)


def material(name):
    """Material `name` made in Blender with its wear: its base colour darkened by its seams, its scuffs and its ribs
    (`SEAM`, `SCUFF`, `RIB`), or for a lamp lit by its own light."""
    m = materials.principled(f'{name}.patrol', look=materials.LOOKS[name])
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    finish = PARTS[name][2]
    if finish == 'lamp':
        b.inputs['Emission Color'].default_value = b.inputs['Base Color'].default_value
        b.inputs['Emission Strength'].default_value = LAMP
        return m

    def op(kind, a, b_=0.0):
        return materials.math_op(nt, kind, a, b_)
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = 0.025
    ao.samples = 8
    tone = op('ADD', op('MULTIPLY', ao.outputs['AO'], SEAM), 1.0 - SEAM)
    if finish in SCUFFED:
        noise = nt.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 9.0
        noise.inputs['Detail'].default_value = 3.0
        nt.links.new(materials.rest_coords(nt), noise.inputs['Vector'])
        tone = op('MULTIPLY', tone, op('SUBTRACT', 1.0, op('MULTIPLY', op('GREATER_THAN', noise.outputs['Fac'], 0.7),
                                                             SCUFF)))
    if name in RIBBED:
        xyz = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(materials.rest_coords(nt), xyz.inputs[0])
        rib = op('POWER', op('ABSOLUTE', op('SINE', op('MULTIPLY', xyz.outputs['Z'], math.pi / RIB_EVERY))), 6.0)
        tone = op('MULTIPLY', tone, op('SUBTRACT', 1.0, op('MULTIPLY', rib, RIB)))
    scale = nt.nodes.new('ShaderNodeVectorMath')
    scale.operation = 'SCALE'
    scale.inputs[0].default_value = b.inputs['Base Color'].default_value[:3]
    nt.links.new(tone, scale.inputs['Scale'])
    nt.links.new(scale.outputs['Vector'], b.inputs['Base Color'])
    return m


def made():
    """Every material of the attire made, in slot order: what each of its objects wears."""
    return [material(name) for name in SLOTS]


def attire(figure):
    """The attire on shaped `figure`: the under-suit, its plates, its belt and clamp, its cuffs, gloves and boots.
    Gives its objects."""
    import patrolgear
    import patrolsuit
    fit = patrolsuit.Fit(figure)
    return (patrolsuit.undersuit(fit) + patrolsuit.chest(fit) + patrolsuit.arms(fit) + patrolsuit.legs(fit)
            + patrolgear.belt(fit) + patrolgear.cuffs(fit) + patrolgear.boots(fit) + patrolgear.gloves(fit))


def helmet(figure):
    """The helmet on shaped `figure`, hung on its head. Gives its objects."""
    import patrolhelmet
    import patrolsuit
    return patrolhelmet.helmet(patrolsuit.Fit(figure))
