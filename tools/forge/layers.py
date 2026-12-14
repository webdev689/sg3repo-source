"""Every layer the forge draws, by name, and the figures they are built on.

A layer is what one strip shows: Blender objects on a figure (mannequin.py), drawn alone in each frame of each move it
is drawn in (`moves`, every move by default). `make(figure)` adds the layer's meshes to the figure and gives them: a
worn shell with `figure.wear` (before the proportions are laid on, unless `shaped`), a held thing with `figure.hold`, a
hung one with `figure.hang`. A garment that cuts the skin away under it is built on a figure of its own (`add_figure`),
so the bare body keeps its whole skin. `part` sets every pixel's part where the layer's is not the body's (hair's own);
`order`, `cover`, `under` and `hides` (the parts whose skin the page leaves out under the layer) go to the index. A held
weapon registered with `item` is also drawn as an item (items.py); its `contacts` are its hands' (handaudit.py)."""
from collections import namedtuple

import meridian
import patrol
import raster

Layer = namedtuple('Layer', 'name make figure shaped part order cover under moves item hides contacts',
                   defaults=('bare', False, None, 0.0, 0.0, 0.0, None, False, (), None))
LAYERS = {}
FIGURES = {}


def add(name, make, **kw):
    """Register layer `name` (see `Layer` for the keywords); a name taken twice is a mistake."""
    assert name not in LAYERS, f'layer {name} is already registered'
    assert set(kw.get('hides', ())) <= set(raster.PIECES), f'layer {name} hides a part the body has not'
    LAYERS[name] = Layer(name, make, **kw)


def add_figure(name, make):
    """Register a figure layers are built on: `make(body)` gives a mannequin.Figure, built bare and cut as its layers
    need, not yet shaped."""
    assert name not in FIGURES, f'figure {name} is already registered'
    FIGURES[name] = make


def draws(layer, move):
    """Whether layer `layer` (a name) is drawn in move `move`."""
    moves = LAYERS[layer].moves
    return moves is None or move in moves


def build(body, names):
    """Build the layers `names` of body `body`: ({layer: (figure, its objects)}), each figure built once, its worn
    layers cut before its proportions are laid on and its shaped ones after."""
    figures, out = {}, {}
    wanted = [LAYERS[n] for n in names]
    for ly in wanted:
        if ly.figure not in figures:
            figures[ly.figure] = FIGURES[ly.figure](body)
    for ly in wanted:
        if not ly.shaped:
            out[ly.name] = (figures[ly.figure], list(ly.make(figures[ly.figure])))
    for f in figures.values():
        f.shaped()
    for ly in wanted:
        if ly.shaped:
            out[ly.name] = (figures[ly.figure], list(ly.make(figures[ly.figure])))
    return out


def _bare(body):
    import mannequin
    return mannequin.Figure(body)


def _body(figure):
    return [figure.skin.ob] + [ob for kinds in figure.hands.values() for ob in kinds.values()]


def _hair_short(figure):
    import hair
    return [hair.cap(figure).ob]


def _brows(figure):
    import hair
    return [hair.brows(figure).ob]


HAIR_ORDER, HAIR_UNDER = 0.07, 0.03   # hair drawn this much nearer than it lies on the head; a drape this far behind
add_figure('bare', _bare)
add('body', _body)
add('hair_short', _hair_short, part=raster.HAIR_PART, order=HAIR_ORDER, under=HAIR_UNDER)
add('brows', _brows, shaped=True, part=raster.HAIR_PART, order=HAIR_ORDER, under=HAIR_UNDER)
add(patrol.ATTIRE, patrol.attire, shaped=True, order=patrol.ORDER, hides=patrol.HIDES[patrol.ATTIRE])
add(patrol.HELMET, patrol.helmet, shaped=True, order=patrol.ORDER, hides=patrol.HIDES[patrol.HELMET])
add(meridian.ATTIRE, meridian.attire, shaped=True, order=patrol.ORDER, hides=meridian.HIDES[meridian.ATTIRE])
add(meridian.HELMET, meridian.helmet, shaped=True, order=patrol.ORDER, hides=meridian.HIDES[meridian.HELMET])
import weapons  # noqa: E402,F401  the weapons' layers register themselves, once the figure's are
