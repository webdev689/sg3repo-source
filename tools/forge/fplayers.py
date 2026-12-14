"""The first-person layers: what each draws of the arms and of what they hold, named as the figure's layers are.

`body` draws the bare arms. A worn layer dresses the arms in garments (fparm.py `GARMENTS`, each in a material of the
layer's) and draws those alone; a held layer draws a part's own meshes, made in the part's space for each frame (a
weapon, its moving pieces moved). A layer draws in the moves of the holds it names (fpheld.py). Layers are drawn
apart, each with its depth, so the page lays them together by depth as it does the figure's, and leaves out the bare
arm's skin where a worn layer `hides` its part, as it does the figure's (layers.py)."""
from collections import namedtuple

import fpheld
import meridian
import patrol
import patrolfp
import patrolgear
import raster
import suitfp

ARM_PART = {fpheld.RIGHT: raster.PIECE_OF['farm_R'], fpheld.LEFT: raster.PIECE_OF['farm_L']}
# `garments`: (garment, material) pairs for a worn layer; `make(hold, move, frame, pose)`: a held layer's meshes,
# [(vertices, triangles, material)] in the part's space; `moves`: the only moves of its holds it draws in, if not
# all; `hides`: the body's parts a worn layer hides (raster.PIECES)
Layer = namedtuple('Layer', 'name holds garments make moves hides', defaults=(None, ()))
LAYERS = {}
MARKS = []   # each `mark(move)`: what a move's index entry carries beside its frames (a muzzle, a sight's aim)


def wear(name, garments, holds=None, hides=()):
    """A worn layer: the arms in `garments`, in every move of `holds`, or of every hold, the bare arm's skin
    left out under `hides`."""
    assert set(hides) <= set(raster.PIECES), f'layer {name} hides a part the body has not'
    LAYERS[name] = Layer(name, holds and tuple(holds), tuple(garments), None, None, tuple(hides))


def hold(name, holds, make, moves=None):
    """A held layer: `make`'s meshes in every move of `holds`, or in `moves` alone."""
    LAYERS[name] = Layer(name, tuple(holds), (), make, moves and tuple(moves))


def marks(move):
    """Everything the registered marks (`MARKS`) give move `move`'s index entry."""
    out = {}
    for mark in MARKS:
        out.update(mark(move))
    return out


def moves():
    """Every first-person move, hold by hold, in the spec's order."""
    return [m for h in fpheld.holds().values() for m in h['moves']]


def draws(layer, move):
    L = LAYERS[layer]
    return (L.holds is None or fpheld.hold_of(move) in L.holds) and (L.moves is None or move in L.moves)


def meshes(layer, move, frame):
    """Layer `layer`'s meshes at frame `frame` of `move`, in the part's space: [(part, vertices, triangles,
    material)], the part as the figure's raster numbers it (an arm's, or what the hand holds)."""
    L = LAYERS[layer]
    name = fpheld.hold_of(move)
    pose = fpheld.holds()[name]['moves'][move][frame]
    if L.make:
        return [(raster.HELD_PART, v, t, m) for v, t, m in L.make(name, move, frame, pose)]
    return [(ARM_PART[side], v, t, m) for side, v, t, m in fpheld.arms(name, move, pose, L.garments)]


wear('body', ())
# a painted suit's arm: its own sleeve and what it wears over it (suitfp.py), then its gloves (patrolfp.py)
wear(patrol.ATTIRE, suitfp.garments(patrol.SUIT, 'sleeve-l', ('bracers-l',)) + patrolfp.hands(patrolgear.KIT),
     LAYERS['body'].holds, patrol.HIDES[patrol.ATTIRE])
wear(meridian.ATTIRE, suitfp.garments(meridian.SUIT, 'sleeve-l', ('vambrace-l',)) + patrolfp.hands(meridian.KIT),
     LAYERS['body'].holds, meridian.HIDES[meridian.ATTIRE])
import fp_weapons  # noqa: E402,F401  the weapons' first-person layers and moves register themselves
