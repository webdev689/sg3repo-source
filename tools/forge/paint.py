"""The suits the owner painted (models/<suit>/, cut by modelcut.py): each suit's paint sorted into a few classes, each
the colour its paint shows for one of its materials, the palette ramp that colour is graded on and how its finish
takes the light (`PAINT`). A face is drawn in its class's ramp: rendered in its own paint (each point's, `paint`) and
laid back on the ramp by the light it shows (palette.py `grade`), so the paint's wear and marks come through as steps
along the ramp. A class's base step is its ramp's step nearest its colour's lightness; its look `<suit>_<class>` a
part made here may wear in its base colour. A class may be dyed another colour than its paint's, on a piece or on all
(`DYED`, `SPLIT`), and in a colour channel the page may recolour (`DYES`, strips.py `CHANNELS`): the plates the main,
the cloth the second, the marks and trim the accent, the lit glass the light; leather, webbing, metal and gaps none."""
import numpy as np

import materials
import palette
from materials import Look

# how each finish takes the light: (roughness, metallic, specular)
FINISH = {'satin': (0.42, 0.0, 0.5), 'cloth': (0.85, 0.0, 0.2), 'leather': (0.6, 0.0, 0.35),
          'rubber': (0.9, 0.0, 0.15), 'metal': (0.38, 0.35, 0.6)}
# each suit's classes: (the colour its paint shows, sRGB; its ramp; its finish)
PAINT = {
    'usc': {   # the watch suit
        'white': ('#abaea5', 'ceramic', 'satin'),     # the off-white plates
        'grey': ('#7b7d79', 'ceramic', 'satin'),      # the light grey of the helmet's shell and the fittings
        'navy': ('#28323a', 'slate', 'cloth'),        # the cloth
        'black': ('#15191d', 'slate', 'leather'),     # the gorget, the gloves and the boots' leather
        'webbing': ('#464f51', 'gunmetal', 'cloth'),  # the carrier's and the thighs' webbing
        'pouch': ('#363632', 'ceramic', 'cloth'),     # the pouches and the belt
        'orange': ('#9c5d2d', 'rust', 'satin'),       # the orange marks
        'screen': ('#60ccc0', 'photon', 'satin'),     # the screens' light
    },
    'meridian': {   # the Meridian set
        'white': ('#cec5b0', 'ceramic', 'satin'),     # the plates, on the watch suit's white
        'cream': ('#ac9b82', 'ceramic', 'cloth'),     # the plates' cream, and the tunic's (`SPLIT`)
        'red': ('#60242a', 'ember', 'cloth'),         # the red cloth and its trim
        'maroon': ('#3f211f', 'umber', 'leather'),    # the girdle, the boots and the neck ring's leather
        'plum': ('#25181c', 'umber', 'leather'),      # the darkest leather (the gloves, the straps) and the gaps
        'gold': ('#937248', 'gunmetal', 'metal'),     # the trim, painted gilt and drawn steel
        'black': ('#121519', 'slate', 'cloth'),       # the under-layer and the trousers
        'teal': ('#275d66', 'photon', 'satin'),       # the visor
    },
}
# each suit's dyed classes: (the class whose paint it wears, the colour that paint is taken to, sRGB; its ramp; finish)
DYED = {'meridian': {'cloth': ('cream', '#a6272f', 'ember', 'cloth')}}   # the tunic and its tails, red
# the pieces whose faces of a class are drawn as another: the Meridian's tunic and tails, its cream their cloth
SPLIT = {('meridian', f): {'cream': 'cloth'} for f in ('crossed-tunic', 'tunic-tails-l', 'tunic-tails-r')}
DYES = {'usc': {'white': 'main', 'grey': 'main', 'navy': 'second', 'orange': 'accent', 'screen': 'light'},
        'meridian': {'white': 'main', 'cream': 'main', 'cloth': 'second', 'red': 'accent', 'teal': 'light'}}
NAMES = tuple(f'{suit}_{c}' for suit, classes in PAINT.items() for c in (*classes, *DYED.get(suit, ())))


def colour(hex_):
    """sRGB `#rrggbb` as 0-255."""
    return np.array([int(hex_[i:i + 2], 16) for i in (1, 3, 5)], float)


def base_step(hex_, ramp):
    """Ramp `ramp`'s step nearest colour `hex_` in lightness."""
    y = palette.lightness(palette.luminance(palette.to_linear(colour(hex_))))
    return int(np.abs(palette.lightness(palette.luminance(palette.to_linear(palette.ramps()[ramp]))) - y).argmin())


def _gain(suit, cls):
    """What dyed class `cls` of `suit` multiplies its paint by (linear, per channel), or None for a class not dyed."""
    if cls not in DYED.get(suit, {}):
        return None
    source, hex_, _, _ = DYED[suit][cls]
    return palette.to_linear(colour(hex_)) / palette.to_linear(colour(PAINT[suit][source][0]))


for _suit, _classes in PAINT.items():
    for _c, (_hex, _ramp, _finish) in [*_classes.items(), *((c, d[1:]) for c, d in DYED.get(_suit, {}).items())]:
        _rough, _metal, _spec = FINISH[_finish]
        materials.add(f'{_suit}_{_c}', Look(_ramp, base_step(_hex, _ramp), rough=_rough, metal=_metal, spec=_spec,
                                            tone=DYES[_suit].get(_c)))


def material(name):
    """Painted material `name` made in Blender: its look's finish, its colour each point's paint (taken to its colour
    if dyed), or its look's base colour where a point has none (a part made here, not painted: the attribute's alpha
    0, or no attribute)."""
    m = materials.principled(f'{name}.paint', look=materials.LOOKS[name])
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    at = nt.nodes.new('ShaderNodeAttribute')
    at.attribute_name = 'paint'
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    nt.links.new(at.outputs['Alpha'], mix.inputs['Factor'])
    materials._socket(mix, 'A', 'RGBA').default_value = b.inputs['Base Color'].default_value
    gain = _gain(*name.split('_', 1))
    shown = at.outputs['Color'] if gain is None else materials._multiply(nt, at.outputs['Color'], (*gain, 1.0))
    nt.links.new(shown, materials._socket(mix, 'B', 'RGBA'))
    nt.links.new(next(s for s in mix.outputs if s.type == 'RGBA'), b.inputs['Base Color'])
    return m
