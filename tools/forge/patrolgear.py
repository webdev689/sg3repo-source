"""The patrol attire's belt, gloves and boots: a dark webbing belt with a buckle, three pouches and, on the left hip, a
small clamp the folding blade's hilt hangs in; dark gloves with an off-white plate over the knuckles and a cuff that
closes on the sleeve; heavy dark boots with off-white toe caps on thick soles, a strap and buckle round the ankle.

The belt bends with the skin of the hips under it, the boots' shafts with the shins and their feet with the feet; the
clamp is rigid on the pelvis, as the hilt it holds is hung. A glove is each hand's own mesh, open and closed, a little
out from it in the glove's leather, shown and moved with that hand (mannequin.py `cover`), with its knuckle plate
laid on the hand's own frame."""
import math

import numpy as np

from outfitkit import Mesh, box, dome, out_of, sleeve, solid, tube
from patrol import slot
from patrolsuit import FRONT
from rig import arm_z, rest

BELT = (1.045, 0.995)   # the belt's top and foot at rest
BELT_GAP = 0.013        # its face off the skin: over the under-suit and the plates' foot
POUCHES = (FRONT - 0.75, FRONT - 1.85, math.pi / 2 - 0.5)   # front right, back right, back left of the spine
CLAMP_AT = -0.3         # the clamp's direction round the hips: the left side, a little forward of it
CLAMP_OUT = 0.026       # the hilt's axis this far out from the belt's face
# a clip of the jaw round the hilt's grip (31 by 25 mm, its edge to the front): half its width across the grip, its
# back and its open front from the axis (each at the clip's rod's middle), and the two clips' heights over the middle
CLIP = (0.0175, -0.020, 0.010, (-0.012, 0.012))
CLIP_ROD = 0.003
CLAMP_LEAN = (16.0, 10.0)   # the jaw's foot out from the hip and back, degrees: as the hilt hangs, clear of the hip
GLOVE = 0.003   # a glove's leather over the hand


def _belt_point(fit, z, th, by=0.0):
    p = fit.O.rings(['torso'], [z], BELT_GAP + by, [th])[0, 0]
    return p, np.array([math.cos(th), math.sin(th), 0.0])


def belt(fit):
    """The belt, its buckle and its pouches, and the clamp on the left hip. Gives their objects."""
    m = Mesh()
    ring = np.linspace(0.0, 2 * math.pi, 56, endpoint=False)
    g = solid(m, fit.O.rings(['torso'], np.linspace(*BELT, 4), BELT_GAP, ring), 0.006, slot('usc_web'), closed=True)
    for row in (0, len(g) - 1):   # its stitched edges, a line of darker webbing
        tube(m, out_of(g, row, 0.001)[0], 0.0022, slot('usc_web'), closed=True)
    mid = sum(BELT) / 2
    p, o = _belt_point(fit, mid, FRONT)
    box(m, p, (0.056, 0.04, 0.008), o, (0, 0, 1), slot('usc_metal'), bevel=0.004)
    box(m, p + o * 0.008, (0.028, 0.018, 0.003), o, (0, 0, 1), slot('usc_badge'))
    for th in POUCHES:
        p, o = _belt_point(fit, mid - 0.025, th, 0.004)
        box(m, p, (0.072, 0.085, 0.034), o, (0, 0, 1), slot('usc_web'), bevel=0.006)
        flap = p + np.array([0.0, 0.0, 0.026])
        box(m, flap, (0.076, 0.036, 0.038), o, (0, 0, 1), slot('usc_web'), bevel=0.005)
        dome(m, flap + o * 0.038 - np.array([0.0, 0.0, 0.008]), 0.006, o, slot('usc_metal'), height=0.003)
    c = Mesh()
    clamp(fit, c)
    # the clamp rigid on the pelvis, as the hilt it holds is hung: the belt bends with the skin, the jaw stays true
    return fit.follow([('usc_belt', m, ['torso'])]) + fit.hang([('usc_clamp', c, 'pelvis')])


def clamp(fit, m):
    """The blade's clamp on the left hip: a plate on the belt's face and a jaw of two clips standing off it, each a U
    round the hilt's grip, open to the front where the hilt is pushed in, its ends turned in to hold it. Gives the
    jaw's middle, its way up and the way it opens, at rest."""
    p, o = _belt_point(fit, sum(BELT) / 2, CLAMP_AT)
    box(m, p, (0.038, 0.05, 0.007), o, (0, 0, 1), slot('usc_metal'), bevel=0.003)
    at = p + o * (0.007 + CLAMP_OUT)
    way, opens = _lean(*CLAMP_LEAN)
    across = np.cross(way, opens)   # out from the hip
    half, back, front, heights = CLIP
    c = 0.006   # a clip's corners rounded
    t = np.linspace(0.0, math.pi / 2, 5)
    path = [(front + 0.003, half - 0.002), (front, half)]
    path += [(back + c - c * math.sin(a), half - c + c * math.cos(a)) for a in t]
    path += [(back + c - c * math.cos(a), -half + c - c * math.sin(a)) for a in t]
    path += [(front, -half), (front + 0.003, -half + 0.002)]
    for h in heights:
        mid = at + way * h
        tube(m, [mid + a * opens + b * across for a, b in path], CLIP_ROD, slot('usc_metal'), n=6)
        bar = mid + (back + front) / 2 * opens - half * across   # the clip's side toward the hip, on a strut
        foot = bar - ((bar - p) @ o - 0.007) * o
        reach = bar - foot
        box(m, foot, (0.012, 0.01, np.linalg.norm(reach) + CLIP_ROD), reach, way, slot('usc_metal'))
    return at, way, opens


def _lean(out, back):
    """The way up and the way to the front of a thing hung on the left hip, its foot turned `out` from the hip and
    `back`, degrees, about its middle."""
    a, b = math.radians(out), math.radians(back)
    turn = np.array([[1.0, 0.0, 0.0], [0.0, math.cos(b), -math.sin(b)], [0.0, math.sin(b), math.cos(b)]]) @ \
        np.array([[math.cos(a), 0.0, -math.sin(a)], [0.0, 1.0, 0.0], [math.sin(a), 0.0, math.cos(a)]])
    return turn @ np.array([0.0, 0.0, 1.0]), turn @ np.array([0.0, -1.0, 0.0])


def cuffs(fit):
    """Each glove's cuff: a short band round the wrist on the forearm, closing on the sleeve under the bracer's foot.
    Gives their objects."""
    obs = []
    for side in 'LR':
        m = Mesh()
        g = solid(m, fit.O.rings([f'arm_{side}'], np.linspace(arm_z(1.0), arm_z(0.962), 4), 0.0065,
                                 np.linspace(0.0, 2 * math.pi, 32, endpoint=False)), 0.004, slot('usc_glove'),
                  closed=True)
        tube(m, out_of(g, len(g) - 1, 0.001)[0], 0.0025, slot('usc_glove'), closed=True)
        obs += fit.follow([(f'usc_cuff_{side}', m, [f'arm_{side}'])])
    return obs


def gloves(fit):
    """The gloves over the hands: each hand's open and closed mesh as it is drawn, a little out in the glove's
    leather, and on it the knuckle plate, shaped as the hand is; each worn over its hand (mannequin.py `cover`), so
    the raster takes it for the hand it covers. Gives their objects."""
    import shape
    from body import coords, normals
    out = []
    for side, kinds in fit.figure.hands.items():
        x = 1.0 if side == 'L' else -1.0
        J = np.array(rest(f'hand_{side}'))
        for kind, hand in kinds.items():
            me = hand.data
            m = Mesh().add(coords(me) + normals(me) * GLOVE, [tuple(p.vertices) for p in me.polygons],
                           slot('usc_glove'))
            k = Mesh()
            _knuckles(k, x, kind == 'fist')
            m.add(shape.transform(hand.name, k.verts() - J), k.f, k.m)
            ob = m.object(f'usc_glove_{side}_{kind}', fit.mats, split=1.0)
            fit.figure.cover(hand, ob)
            out.append(ob)
    return out


def _knuckles(m, x, closed):
    """The knuckle plate across the back of the hand's knuckles, open or closed, and a padded strip behind it, in the
    hand's rest frame (mannequin.py `hand_frame`)."""
    import mannequin
    P0 = mannequin.hand_frame(x)
    P = lambda o, f, d: np.array(P0(o, f, d))   # noqa: E731
    back, down = P(1, 0, 0) - P(0, 0, 0), P(0, 0, 1) - P(0, 0, 0)
    if closed:
        kc = lambda f: P(0.021, f, mannequin.knuckle_at(0.093) - 0.003)   # noqa: E731
        dorsal = back * 0.6 + down * 0.8
    else:
        kc = lambda f: P(0.003, f, 0.082)   # noqa: E731
        dorsal = back
    sleeve(m, kc(-0.036), kc(0.04), 0.022, dorsal, 1.05, 0.004, slot('usc_plate'), rows=3, cols=9)
    pad = lambda f: P(0.002, f, 0.045) if not closed else P(0.012, f, 0.05)   # noqa: E731
    sleeve(m, pad(-0.03), pad(0.034), 0.024, back, 0.9, 0.004, slot('usc_pad'), rows=2, cols=7)


# -- the boots

def boots(fit):
    """The boots: a shaft from the shin's foot to over the instep, its top rolled, a strap and buckle round the ankle;
    and over the foot one shell, its lower part a thick sole and its toe an off-white cap. Gives their objects."""
    obs = []
    for side in 'LR':
        x = 1.0 if side == 'L' else -1.0
        sh, ft = Mesh(), Mesh()
        ring = np.linspace(0.0, 2 * math.pi, 36, endpoint=False)
        g = solid(sh, fit.O.rings([f'leg_{side}'], np.linspace(0.31, 0.035, 10), 0.009, ring), 0.006,
                  slot('usc_boot'), closed=True)
        tube(sh, out_of(g, 0, 0.003)[0], 0.0065, slot('usc_pad'), closed=True)
        sg = solid(sh, fit.O.rings([f'leg_{side}'], [0.165, 0.145], 0.0125, ring), 0.004, slot('usc_sole'), closed=True)
        p, o = out_of(sg, 0)
        k = int(np.argmax(p[:, 0] * x))
        box(sh, (sg[0, k] + sg[1, k]) / 2 + o[k] * 0.002, (0.024, 0.022, 0.006), o[k], (0, 0, 1), slot('usc_metal'))
        _foot(fit, ft, side)
        obs += fit.follow([(f'usc_boot_{side}', sh, [f'leg_{side}', f'barefoot_{side}']),
                           (f'usc_foot_{side}', ft, [f'barefoot_{side}'])])
    return obs


def _foot(fit, m, side):
    """One shell round the foot from behind the heel to past the toe, each ring about the foot's own axis: its lower
    faces the sole, its last rows' upper faces the toe cap, the rest the boot's leather; shut at both ends."""
    pts = fit.body.rest[fit.piece == f'barefoot_{side}']
    heel, toe = float(pts[:, 1].max()), float(pts[:, 1].min())
    ys = np.linspace(heel - 0.004, toe + 0.006, 14)
    th = np.linspace(0.0, 2 * math.pi, 28, endpoint=False)
    sole = lambda i, t: 0.006 * (np.sin(t) < -0.35)   # noqa: E731
    g = fit.O.rings([f'barefoot_{side}'], ys, 0.008, th, sole, axis=1, dz=0.008)
    g[..., 2] = np.maximum(g[..., 2], -0.004)   # its sole flat on the ground, a few millimetres down
    g = _shut(g, heel + np.array([0.008, 0.014]), toe - np.array([0.007, 0.012]), [0.65, 0.08])
    rows, cols = g.shape[:2]
    face = np.full((rows - 1, cols), slot('usc_boot'))
    low = np.sin(th + math.pi / len(th)) < -0.25   # each face's middle direction, below the foot's axis
    face[:, low] = slot('usc_sole')
    face[rows - 6:, ~low] = slot('usc_plate')   # the toe cap over its last rows
    solid(m, g, 0.006, slot('usc_boot'), closed=True, inward=_toward_axis, outer=face)


def _shut(grid, behind, ahead, scales):
    """A foot's rings closed at both ends: rows past its heel and past its toe, each its end row drawn in about its
    middle by `scales`."""
    def rows(end, ys):
        c = end.mean(axis=0)
        out = []
        for y, s in zip(ys, scales):
            r = c + (end - c) * s
            r[:, 1] = y
            out.append(r)
        return np.array(out)
    return np.concatenate([rows(grid[0], behind)[::-1], grid, rows(grid[-1], ahead)])


def _toward_axis(g):
    c = g.mean(axis=1, keepdims=True)
    d = c - g
    d[..., 1] = 0
    return d
