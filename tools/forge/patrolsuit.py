"""The USC patrol attire's body: a charcoal under-suit from the jaw to the wrists and ankles, and the off-white panels
over it (bible: Outfits), the under-suit showing at the torso's sides, the inner arms, the elbows, the hips and
behind the knees.

The under-suit is a shell of the shaped skin, each panel a solid fitted to the body's outline and bent as the skin
under it bends (mannequin.py `follow`). Heights are metres at rest, the arm's after the rig's stretch (`arm_z`); a
direction is radians round from +X, the front -pi/2."""
import math

import numpy as np

from outfitkit import Mesh, Outline, arc, box, dome, out_of, ridge, rim, rot, sharp, shell_band, solid, tube
from patrol import made, slot
from rig import arm_z

FRONT, BACK = -math.pi / 2, math.pi / 2
UNDER_PUSH = 0.003   # the under-suit off the skin
PANEL_GAP = 0.012    # a torso panel's face off the skin: the under-suit and a padding's depth under it
THICK = 0.008        # a panel's thickness: two pixels seen edge on, never a sheet
TORSO = ['torso']   # the body's piece a torso panel bends with


class Fit:
    """What the attire is fitted to: the shaped figure's skin, its pieces and their outline, the face's marks the
    helmet and the suit's neck are set by (the nose's tip, the face's foremost point, and the chin's foot), and the
    attire's materials, in slot order."""

    def __init__(self, figure):
        self.figure, self.body = figure, figure.skin
        self.woman = figure.body == 'woman'
        self.piece = figure.piece()
        self.O = Outline(self.body.rest, self.piece)
        mid = self.body.rest[(self.piece == 'skull') & (np.abs(self.body.rest[:, 0]) < 0.012)]
        self.tip = mid[np.argmin(mid[:, 1])]
        self.chin = float(mid[mid[:, 1] < self.tip[1] + 0.06][:, 2].min())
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

def undersuit(fit):
    """The under-suit: the body's own surface a few millimetres out from the jaw to the wrists, its feet in it under
    the boots, so a boot's shaft and its foot opening at a bent ankle show the suit. Round the neck it rises under the
    jaw, behind the chin, to the jaw's line: the helmet's foot or the bare face meets it there. Gives its object."""
    body = fit.body
    p = body.rest
    under_jaw = (fit.piece == 'skull') & (p[:, 2] < fit.tip[2] - 0.045) & (p[:, 1] > fit.tip[1] + 0.05)
    mask = _grow(body.me, (fit.piece != 'skull') | under_jaw)
    out = body.shell('usc_suit', fit.mats, mask, UNDER_PUSH)
    out.me.polygons.foreach_set('material_index', [slot('usc_suit')] * len(out.me.polygons))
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


# -- the torso

def _neckline(th, mid, top, dip, half=0.55):
    """A panel's top row: `top`, drawn down by `dip` round `mid`, where the collar ring sits."""
    d = np.abs((th - mid + math.pi) % (2 * math.pi) - math.pi)
    return top - dip * np.cos(np.clip(d / half, 0.0, 1.0) * math.pi / 2) ** 2


def _rows(top, foot, n):
    """`n` rows from `top` to `foot`, each a height a column (either may be one height for all)."""
    top, foot = np.asarray(top, float), np.asarray(foot, float)
    return [top + (foot - top) * i / (n - 1) for i in range(n)]


def _on(fit, region, z, th, gap):
    """A point on a panel's face at height `z` and direction `th`, and its way out."""
    p = fit.O.rings(region, [z], gap, [th])[0, 0]
    o = np.array([math.cos(th), math.sin(th), 0.0])
    return p, o


def chest(fit):
    """The chest plate, its badge and its light, the belly's two lames, the back plate, and the padded collar ring
    round the neck's foot. Gives their objects."""
    w = fit.woman
    m = Mesh()
    th = arc(FRONT, 1.0, 29)
    top = _neckline(th, FRONT, 1.47, 0.035)
    foot = 1.185 - 0.03 * np.cos(np.clip((th - FRONT) / 1.0, -1, 1) * math.pi / 2)   # a shallow point at the middle
    sternum = lambda i, t: ridge(t, 0.006, 0.16, FRONT) * (0.4 if w else 1.0)   # noqa: E731
    g = solid(m, fit.O.rings(['torso'], _rows(top, foot, 9), PANEL_GAP, th, sternum), THICK, slot('usc_plate'))
    tube(m, out_of(g, len(g) - 1, 0.002)[0], 0.0035, slot('usc_plate'))
    tube(m, out_of(g, 0, 0.002)[0], 0.0035, slot('usc_plate'))
    # the badge on the left breast and the status light on the right, standing on the plate's face
    z_badge = 1.385 if not w else 1.405
    p, o = _on(fit, ['torso'], z_badge, FRONT + 0.5, PANEL_GAP)
    box(m, p - o * 0.002, (0.052, 0.032, 0.006), o, (0, 0, 1), slot('usc_badge'), bevel=0.003)
    p, o = _on(fit, ['torso'], 1.425, FRONT - 0.52, PANEL_GAP)
    dome(m, p, 0.015, o, slot('usc_metal'), height=0.004)
    dome(m, p + o * 0.003, 0.01, o, slot('usc_lamp'), height=0.005)
    belly = Mesh()
    for k, (a, b) in enumerate(((1.19, 1.135), (1.14, 1.08))):   # each lame over the top of the one below
        lame = solid(belly, fit.O.rings(['torso'], np.linspace(a, b, 3), PANEL_GAP - 0.002 * k, arc(FRONT, 0.85, 21)),
                     THICK * 0.8, slot('usc_plate'))
        tube(belly, out_of(lame, len(lame) - 1, 0.002)[0], 0.003, slot('usc_plate'))
    back = Mesh()
    bt = arc(BACK, 1.05, 29)
    spine = lambda i, t: ridge(t, 0.004, 0.12, BACK)   # noqa: E731
    gb = solid(back, fit.O.rings(['torso'], _rows(_neckline(bt, BACK, 1.47, 0.025), 1.17, 9), PANEL_GAP + 0.003, bt,
                                 spine),
               THICK, slot('usc_plate'))
    tube(back, out_of(gb, len(gb) - 1, 0.002)[0], 0.0035, slot('usc_plate'))
    tube(back, out_of(gb, 0, 0.002)[0], 0.0035, slot('usc_plate'))
    collar = Mesh()
    ring = np.linspace(0.0, 2 * math.pi, 48, endpoint=False)
    cg = solid(collar, fit.O.rings(['torso'], [1.5, 1.515, 1.535, 1.555], [0.014, 0.017, 0.017, 0.015], ring), 0.012,
               slot('usc_pad'), closed=True)
    tube(collar, out_of(cg, len(cg) - 1, -0.002)[0], 0.009, slot('usc_pad'), closed=True)
    return fit.follow([('usc_chest', m, TORSO), ('usc_belly', belly, TORSO), ('usc_back', back, TORSO),
                       ('usc_collar', collar, TORSO)])


# -- the arms

def shoulder(fit, side):
    """The shoulder's bounds at rest across, the torso's flank out to the arm's top; front to back, the arm's own."""
    x = 1.0 if side == 'L' else -1.0
    p = fit.body.rest
    arm = (fit.piece == f'arm_{side}') & (p[:, 2] > 1.30)
    sel = arm | ((fit.piece == 'torso') & (p[:, 0] * x > 0.15) & (p[:, 2] > 1.34))
    lo, hi = p[sel].min(axis=0), p[sel].max(axis=0)
    lo[1], hi[1] = p[arm][:, 1].min() - 0.015, p[arm][:, 1].max() + 0.015
    return lo, hi


def arms(fit):
    """Each arm: a rounded cap over the shoulder on its collarbone, a plate down the outside of the upper arm, and a
    bracer round the forearm, open on its inner side, a raised band by the wrist; the under-suit shows at the elbow
    and the inner arm. The glove's cuff closes on the sleeve under the bracer's foot (patrolgear.py). Gives their
    objects."""
    obs = []
    for side in 'LR':
        x = 1.0 if side == 'L' else -1.0
        out = 0.0 if side == 'L' else math.pi
        region = [f'arm_{side}']
        cap = Mesh()
        lo, hi = shoulder(fit, side)
        body_r = np.array([(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, 0.1])
        c = np.array([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2] - body_r[2]])
        radii = (body_r + 0.018) * np.array([0.98, 1.08, 0.9])
        R = rot((0, 1, 0), -26 * x)
        g = shell_band(cap, c, radii, (-0.2, math.pi / 2), (out - 2.0, out + 2.0), THICK, slot('usc_plate'), turn=R,
                       rows=7, cols=26)
        tube(cap, g[0], 0.004, slot('usc_plate'))
        upper = Mesh()
        zs = np.linspace(arm_z(1.345), arm_z(1.235), 5)
        ug = solid(upper, fit.O.rings(region, zs, 0.009, arc(out, 1.25, 17)), 0.006, slot('usc_plate'))
        rim(upper, ug, 0.0025, slot('usc_plate'))
        bracer = Mesh()
        bt = arc(out + 0.25 * x, 1.95, 31)   # wrapped from its outer side over its back, its inner side left open
        band = lambda i, t: 0.004 * (i >= 7)   # noqa: E731
        bg = solid(bracer, fit.O.rings(region, np.linspace(arm_z(1.135), arm_z(0.995), 9), 0.009, bt, band), 0.006,
                   slot('usc_plate'))
        tube(bracer, out_of(bg, 0, 0.002)[0], 0.003, slot('usc_plate'))
        tube(bracer, out_of(bg, 6, 0.001)[0], 0.0018, slot('usc_seam'))   # the line above the wrist's band
        obs += fit.follow([(f'usc_cap_{side}', cap, region + TORSO), (f'usc_upper_{side}', upper, region),
                           (f'usc_bracer_{side}', bracer, region)])
    return obs


# -- the legs

def legs(fit):
    """Each leg: a plate over the front of the thigh, a dark padded knee under an off-white cap, and a plate down the
    front of the shin standing over the boot's top. The under-suit shows at the hip and behind the knee. Gives their
    objects."""
    obs = []
    for side in 'LR':
        x = 1.0 if side == 'L' else -1.0
        region = [f'leg_{side}']
        thigh = Mesh()
        tt = arc(FRONT + 0.12 * x, 1.05, 23)   # turned a little to the leg's outer side, where it is broadest
        crest = lambda i, t: ridge(t, 0.004, 0.2, FRONT + 0.12 * x)   # noqa: E731
        top = 0.865 + 0.03 * np.clip(np.cos(tt) * x, 0, 1)   # higher at its outer edge, clear of the groin
        tg = solid(thigh, fit.O.rings(region, _rows(top, 0.625, 8), 0.011, tt, crest), 0.007, slot('usc_plate'))
        rim(thigh, tg, 0.003, slot('usc_plate'))
        knee = Mesh()
        kt = arc(FRONT, 1.25, 21)
        cushion = lambda i, t: 0.01 * math.sin(math.pi * i / 5)   # noqa: E731
        kg = solid(knee, fit.O.rings(region, np.linspace(0.605, 0.485, 6), 0.012, kt, cushion), 0.012, slot('usc_pad'))
        p = kg[3, len(kt) // 2]
        o = np.array([0.0, -1.0, 0.0])
        dome(knee, p - o * 0.004, 0.034, o, slot('usc_plate'), height=0.017, n=12)
        shin = Mesh()
        st = arc(FRONT, 1.15, 23)
        keel = lambda i, t: ridge(t, 0.005, 0.18, FRONT)   # noqa: E731
        sg = solid(shin, fit.O.rings(region, np.linspace(0.478, 0.215, 9), 0.024, st, keel), 0.007, slot('usc_plate'))
        rim(shin, sg, 0.003, slot('usc_plate'))
        obs += fit.follow([(f'usc_thigh_{side}', thigh, region), (f'usc_knee_{side}', knee, region),
                           (f'usc_shin_{side}', shin, region)])
    return obs
