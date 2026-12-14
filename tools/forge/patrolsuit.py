"""The USC patrol attire's under-suit and what its pieces are fitted by (`Fit`): a charcoal shell of the shaped skin a
few millimetres out from the jaw to the wrists and over the feet, under the owner's model (suitmodel.py), so the
body is never seen between its pieces."""
import numpy as np

from outfitkit import Outline, sharp
from patrol import made, slot

UNDER_PUSH = 0.003   # the under-suit off the skin


class Fit:
    """What the attire is fitted to: the shaped figure's skin, its pieces and their outline, the nose's tip the
    under-suit's neck is set by, and the attire's materials, in slot order."""

    def __init__(self, figure):
        self.figure, self.body = figure, figure.skin
        self.piece = figure.piece()
        self.O = Outline(self.body.rest, self.piece)
        mid = self.body.rest[(self.piece == 'skull') & (np.abs(self.body.rest[:, 0]) < 0.012)]
        self.tip = mid[np.argmin(mid[:, 1])]
        self.mats = made()

    def follow(self, items):
        """Each (name, Mesh, the body's pieces it lies on) one object bent as the skin of those pieces under it is.
        Gives the objects."""
        out = []
        for name, mesh, pieces in items:
            if mesh:
                sk = self.figure.follow(name, mesh.mesh(name), self.mats, pieces)
                sharp(sk.ob)
                out.append(sk.ob)
        return out

    def hang(self, items):
        """Each (name, Mesh, joint) one rigid object hung on its joint. Gives the objects."""
        out = []
        for name, mesh, joint in items:
            ob = mesh.object(name, self.mats)
            self.figure.hang(ob, joint)
            out.append(ob)
        return out


# -- the under-suit

def undersuit(fit, name='usc_suit', look='usc_suit'):
    """The under-suit, object `name` in `look`: the body's own surface a few millimetres out from the jaw to the
    wrists, its feet in it under the boots, so a boot's shaft and its foot opening at a bent ankle show the suit. Round
    the neck it rises under the jaw, behind the chin, to the jaw's line: the helmet's foot or the bare face meets it
    there. Gives its object."""
    body = fit.body
    p = body.rest
    under_jaw = (fit.piece == 'skull') & (p[:, 2] < fit.tip[2] - 0.045) & (p[:, 1] > fit.tip[1] + 0.05)
    mask = _grow(body.me, (fit.piece != 'skull') | under_jaw)
    out = body.shell(name, fit.mats, mask, UNDER_PUSH)
    out.me.polygons.foreach_set('material_index', [slot(look)] * len(out.me.polygons))
    fit.figure.skins.append(out)
    return [out.ob]


def _grow(me, mask):
    """`mask` a vertex further along every edge: the skin's faces at its edge, half in it, are covered too."""
    e = np.zeros(len(me.edges) * 2, np.int64)
    me.edges.foreach_get('vertices', e)
    e = e.reshape(-1, 2)
    out = mask.copy()
    out[e[mask[e[:, 0]], 1]] = True
    out[e[mask[e[:, 1]], 0]] = True
    return out
