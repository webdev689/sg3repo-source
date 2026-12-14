"""The Meridian set (`outfit_meridian`), the owner's second suit, and its helmet (`helmet_meridian`), closed over the
face: their pieces as the owner's painted model makes them (suitmodel.py, models/meridian/, its paint paint.py), over
the under-suit in the set's black, with the blade's clamp on the girdle and the gloves made as the watch suit's are
(patrolsuit.py, patrolgear.py) in the set's darkest leather with a gilt plate over the knuckles, and on the
first-person arm as the watch suit's (`GARMENTS`); and the body's parts each hides: every part but the head, and the
head under the helmet."""
import raster

ATTIRE, HELMET = 'outfit_meridian', 'helmet_meridian'
HIDES = {ATTIRE: tuple(p for p in raster.PIECES if p != 'skull'), HELMET: ('skull',)}
SUIT = 'meridian'   # its paint (paint.py) and its model's folder (models/meridian/)
ARMS, LEGS = ['arm_L', 'arm_R'], ['leg_L', 'leg_R']
# the model's pieces: (object, file, the body's pieces it lies on, whether it keeps its height: a boot's sole)
PIECES = [('meridian_trousers', 'trousers-fitted', ['torso'] + LEGS, False),
          ('meridian_tunic', 'crossed-tunic', ['torso'] + ARMS, False),
          ('meridian_cuirass', 'layered-cuirass', ['torso'], False),
          ('meridian_neck', 'neck-ring', ['torso'], False), ('meridian_girdle', 'girdle', ['torso'], False)]
for _s in 'LR':
    _f = _s.lower()
    PIECES += [(f'meridian_tails_{_s}', f'tunic-tails-{_f}', ['torso', f'leg_{_s}'], False),
               (f'meridian_sleeve_{_s}', f'sleeve-{_f}', [f'arm_{_s}'], False),
               (f'meridian_mantle_{_s}', f'mantle-{_f}', [f'arm_{_s}', 'torso'], False),
               (f'meridian_vambrace_{_s}', f'vambrace-{_f}', [f'arm_{_s}'], False),
               (f'meridian_knee_{_s}', f'knee-{_f}', [f'leg_{_s}'], False),
               (f'meridian_greave_{_s}', f'greave-{_f}', [f'leg_{_s}'], False),
               (f'meridian_boot_{_s}', f'boots-{_f}', [f'leg_{_s}', f'barefoot_{_s}'], True)]
HELMET_FILE = 'meridian-helmet'
GIRDLE = 0.033   # metres: the girdle's face off the skin over the clamp's footprint, slimmed
# its first-person arm: the watch suit's garments (patrolfp.py) in the set's own looks
GARMENTS = (('usc_sleeve', 'meridian_black'), ('glove', 'meridian_plum'), ('usc_ribs', 'meridian_plum'),
            ('usc_bracer', 'meridian_white'), ('usc_bracer_line', 'meridian_gold'), ('usc_knuckles', 'meridian_gold'),
            ('usc_knuckle_pad', 'meridian_plum'))
KIT = {'prefix': 'meridian', 'leather': 'meridian_plum', 'plate': 'meridian_gold', 'pad': 'meridian_plum',
       'metal': 'meridian_gold', 'belt': GIRDLE}


def attire(figure):
    """The set on shaped `figure`: the under-suit, the owner's model over it, the blade's clamp on its girdle, the
    gloves and their cuffs. Gives its objects."""
    import patrolgear
    import patrolsuit
    import suitmodel
    fit = patrolsuit.Fit(figure)
    return (patrolsuit.undersuit(fit, 'meridian_suit', 'meridian_black') + suitmodel.attire(fit, SUIT, PIECES)
            + patrolgear.belt_clamp(fit, KIT) + patrolgear.cuffs(fit, KIT) + patrolgear.gloves(fit, KIT))


def helmet(figure):
    """The helmet on shaped `figure`, hung on its head. Gives its objects."""
    import patrolsuit
    import suitmodel
    return suitmodel.helmet(patrolsuit.Fit(figure), SUIT, 'meridian_helmet', HELMET_FILE)
