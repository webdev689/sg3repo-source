"""The USC patrol attire, the watch suit (`outfit_usc_patrol`), and its open-faced helmet (`helmet_usc_patrol`): their
looks, the body's parts each hides (every part but the head, and none), and their layers' makers. The parts are the
owner's painted model (suitmodel.py) over the under-suit (patrolsuit.py), the blade's clamp and the gloves
(patrolgear.py), and on the first-person arm patrolfp.py. Every object of every suit wears every suit's materials in
one order (`SLOTS`), so a face names its material alike in each. The parts made here wear the looks of `PARTS`, their
wear in each look's own pattern, coarser than a sprite's pixel so it reads as use, not dirt."""
import math

import materials
import paint
import raster
from materials import Look
from paint import FINISH

ATTIRE, HELMET = 'outfit_usc_patrol', 'helmet_usc_patrol'
HIDES = {ATTIRE: tuple(p for p in raster.PIECES if p != 'skull'), HELMET: ()}   # the face shows in the helmet
ORDER = 0.035   # metres: the attire and helmet drawn this much nearer where they meet the body on one part
# name: (ramp, base step, finish)
PARTS = {
    'usc_plate': ('ceramic', 12, 'satin'),     # the off-white plates
    'usc_suit': ('slate', 6, 'cloth'),         # the charcoal under-suit, ribbed
    'usc_pad': ('slate', 7, 'cloth'),          # the padding
    'usc_glove': ('slate', 5, 'leather'),      # the gloves
    'usc_metal': ('gunmetal', 8, 'metal'),     # the fittings: buckles, snaps, the blade's clamp
}
DYES = {'usc_plate': 'main', 'usc_suit': 'second'}   # its colour channels (paint.py `DYES`)
SLOTS = tuple(PARTS) + paint.NAMES   # every object's material slots: a face picks its material by name (`slot`)
for _name, (_ramp, _step, _finish) in PARTS.items():
    _rough, _metal, _spec = FINISH[_finish]
    materials.add(_name, Look(_ramp, _step, rough=_rough, metal=_metal, spec=_spec, tone=DYES.get(_name)))
SUIT = 'usc'   # its paint (paint.py) and its model's folder (models/usc/)
ARMS, LEGS = ['arm_L', 'arm_R'], ['leg_L', 'leg_R']
# the model's pieces: (object, file, the body's pieces it lies on, whether it keeps its height: a boot's sole)
PIECES = [('usc_layer', 'pressure-layer', ['torso'] + ARMS, False),
          ('usc_trousers', 'trousers-fitted', ['torso'] + LEGS, False),
          ('usc_seams', 'trouser-seams', ['torso'] + LEGS, False), ('usc_gorget', 'gorget', ['torso'], False),
          ('usc_carapace', 'carapace', ['torso'], False), ('usc_carrier', 'front-carrier', ['torso'], False),
          ('usc_belt', 'belt', ['torso'], False)]
for _s in 'LR':
    _f = _s.lower()
    PIECES += [(f'usc_sleeve_{_s}', f'sleeve-{_f}', [f'arm_{_s}'], False),
               (f'usc_pauldron_{_s}', f'pauldron-{_f}', [f'arm_{_s}', 'torso'], False),
               (f'usc_bracer_{_s}', f'bracers-{_f}', [f'arm_{_s}'], False),
               (f'usc_thigh_{_s}', f'thigh-gear-{_f}', [f'leg_{_s}'], False),
               (f'usc_knee_{_s}', f'knee-{_f}', [f'leg_{_s}'], False),
               (f'usc_greave_{_s}', f'greave-{_f}', [f'leg_{_s}'], False),
               (f'usc_boot_{_s}', f'boots-{_f}', [f'leg_{_s}', f'barefoot_{_s}'], True)]
HELMET_FILE = 'helmet-open-face'
# the light taken at most: by a crevice's occlusion, a hollow's, a scuff, a chip, cloth's wear and a rib's middle
SEAM, GRIME, SCUFF, CHIP, MOTTLE, RIB = 0.4, 0.3, 0.2, 0.45, 0.16, 0.32
SEAM_REACH, GRIME_REACH = 0.025, 0.12   # metres: how near a crevice's walls and a hollow's lie
BEVEL = 0.004   # metres: a plate's edges rounded in the light, so each catches a rim of it, and where it chips
SCUFFED, RIBBED = ('satin', 'metal', 'leather'), ('usc_suit',)
RIB_EVERY = 0.05   # metres up the body at rest


def slot(name):
    """The material slot of material `name` on every object of the attire."""
    return SLOTS.index(name)


def material(name):
    """Material `name` made in Blender with its wear (`SEAM`, `GRIME`, `SCUFF`, `CHIP`, `MOTTLE`, `RIB`)."""
    m = materials.principled(f'{name}.patrol', look=materials.LOOKS[name])
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    finish = PARTS[name][2]

    def op(kind, a, b_=0.0):
        return materials.math_op(nt, kind, a, b_)

    def less(by, share):   # the tone taken down by `by` (0 to 1) times `share`
        return op('SUBTRACT', 1.0, op('MULTIPLY', by, share))

    def noise(scale, detail=3.0):
        n = nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = scale, detail
        nt.links.new(materials.rest_coords(nt), n.inputs['Vector'])
        return n.outputs['Fac']

    def occlusion(reach):
        ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
        ao.inputs['Distance'].default_value, ao.samples = reach, 8
        return op('SUBTRACT', 1.0, ao.outputs['AO'])
    tone = op('MULTIPLY', less(occlusion(SEAM_REACH), SEAM), less(occlusion(GRIME_REACH), GRIME))
    if finish in SCUFFED:
        tone = op('MULTIPLY', tone, less(op('GREATER_THAN', noise(9.0), 0.7), SCUFF))
    if finish == 'satin':
        bevel = nt.nodes.new('ShaderNodeBevel')
        bevel.inputs['Radius'].default_value, bevel.samples = BEVEL, 8
        nt.links.new(bevel.outputs['Normal'], b.inputs['Normal'])
        turn = nt.nodes.new('ShaderNodeVectorMath')   # how far the rounded light turns from the face: its edges
        turn.operation = 'DOT_PRODUCT'
        nt.links.new(bevel.outputs['Normal'], turn.inputs[0])
        nt.links.new(nt.nodes.new('ShaderNodeNewGeometry').outputs['Normal'], turn.inputs[1])
        edge = op('LESS_THAN', turn.outputs['Value'], 0.97)
        tone = op('MULTIPLY', tone, less(op('MULTIPLY', edge, op('GREATER_THAN', noise(30.0), 0.58)), CHIP))
    if finish == 'cloth':
        tone = op('MULTIPLY', tone, less(op('MAXIMUM', op('SUBTRACT', noise(6.0, 2.0), 0.45), 0.0), MOTTLE / 0.55))
    if name in RIBBED:
        xyz = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(materials.rest_coords(nt), xyz.inputs[0])
        rib = op('POWER', op('ABSOLUTE', op('SINE', op('MULTIPLY', xyz.outputs['Z'], math.pi / RIB_EVERY))), 6.0)
        tone = op('MULTIPLY', tone, less(rib, RIB))
    scale = nt.nodes.new('ShaderNodeVectorMath')
    scale.operation = 'SCALE'
    scale.inputs[0].default_value = b.inputs['Base Color'].default_value[:3]
    nt.links.new(tone, scale.inputs['Scale'])
    nt.links.new(scale.outputs['Vector'], b.inputs['Base Color'])
    return m


def made():
    """Every material of the suits made, in slot order: what each of their objects wears."""
    return [material(name) if name in PARTS else paint.material(name) for name in SLOTS]


def attire(figure):
    """The attire on shaped `figure`: the under-suit, the owner's model over it, the blade's clamp on its belt, the
    gloves and their cuffs. Gives its objects."""
    import patrolgear
    import patrolsuit
    import suitmodel
    fit = patrolsuit.Fit(figure)
    return (patrolsuit.undersuit(fit) + suitmodel.attire(fit, SUIT, PIECES) + patrolgear.belt_clamp(fit)
            + patrolgear.cuffs(fit) + patrolgear.gloves(fit))


def helmet(figure):
    """The helmet on shaped `figure`, hung on its head. Gives its objects."""
    import patrolsuit
    import suitmodel
    return suitmodel.helmet(patrolsuit.Fit(figure), SUIT, 'usc_helmet', HELMET_FILE)
