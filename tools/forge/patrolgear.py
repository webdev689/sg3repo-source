"""A suit's own gear beside the owner's model (suitmodel.py): on the belt's left hip a small clamp the
folding blade's hilt hangs in, rigid on the pelvis as the hilt it holds is hung; and the gloves, dark with an
off-white plate over the knuckles and a cuff that closes on the sleeve. A glove is each hand's own mesh, open and
closed, a little out from it in the glove's leather, shown and moved with that hand (mannequin.py `cover`), with its
knuckle plate laid on the hand's own frame. Each suit names the looks its gear wears and how far its belt stands off
the skin (`KIT`: the watch suit's)."""
import math

import numpy as np

from outfitkit import Mesh, box, out_of, sleeve, solid, tube
from patrol import slot
from rig import arm_z, rest

BELT = (1.045, 0.995)   # the belt's top and foot at rest, where the clamp sits between
BELT_GAP = 0.034        # the watch suit's belt's face off the skin over the clamp's footprint, slimmed (suitmodel)
CLAMP_AT = -0.3         # the clamp's direction round the hips: the left side, a little forward of it
CLAMP_OUT = 0.026       # the hilt's axis this far out from the belt's face
# a clip of the jaw round the hilt's grip (31 by 25 mm, its edge to the front): half its width across the grip, its
# back and its open front from the axis (each at the clip's rod's middle), and the two clips' heights over the middle
CLIP = (0.0175, -0.020, 0.010, (-0.012, 0.012))
CLIP_ROD = 0.003
CLAMP_LEAN = (16.0, 10.0)   # the jaw's foot out from the hip and back, degrees: as the hilt hangs, clear of the hip
GLOVE = 0.003   # a glove's leather over the hand
# a suit's gear: its objects' prefix, the looks of its gloves' leather, their knuckle plate and its pad, and of the
# clamp, and its belt's face off the skin over the clamp
KIT = {'prefix': 'usc', 'leather': 'usc_glove', 'plate': 'usc_plate', 'pad': 'usc_pad', 'metal': 'usc_metal',
       'belt': BELT_GAP}


def _belt_point(fit, z, th, kit):
    p = fit.O.rings(['torso'], [z], kit['belt'], [th])[0, 0]
    return p, np.array([math.cos(th), math.sin(th), 0.0])


def belt_clamp(fit, kit=KIT):
    """The blade's clamp on the belt's left hip, rigid on the pelvis as the hilt it holds is hung, so the jaw stays
    true as the belt bends with the hips. Gives its object."""
    m = Mesh()
    clamp(fit, m, kit)
    return fit.hang([(f"{kit['prefix']}_clamp", m, 'pelvis')])


def clamp(fit, m, kit=KIT):
    """The blade's clamp on the left hip: a plate on the belt's face and a jaw of two clips standing off it, each a U
    round the hilt's grip, open to the front where the hilt is pushed in, its ends turned in to hold it. Gives the
    jaw's middle, its way up and the way it opens, at rest."""
    p, o = _belt_point(fit, sum(BELT) / 2, CLAMP_AT, kit)
    box(m, p, (0.038, 0.05, 0.007), o, (0, 0, 1), slot(kit['metal']), bevel=0.003)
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
        tube(m, [mid + a * opens + b * across for a, b in path], CLIP_ROD, slot(kit['metal']), n=6)
        bar = mid + (back + front) / 2 * opens - half * across   # the clip's side toward the hip, on a strut
        foot = bar - ((bar - p) @ o - 0.007) * o
        reach = bar - foot
        box(m, foot, (0.012, 0.01, np.linalg.norm(reach) + CLIP_ROD), reach, way, slot(kit['metal']))
    return at, way, opens


def _lean(out, back):
    """The way up and the way to the front of a thing hung on the left hip, its foot turned `out` from the hip and
    `back`, degrees, about its middle."""
    a, b = math.radians(out), math.radians(back)
    turn = np.array([[1.0, 0.0, 0.0], [0.0, math.cos(b), -math.sin(b)], [0.0, math.sin(b), math.cos(b)]]) @ \
        np.array([[math.cos(a), 0.0, -math.sin(a)], [0.0, 1.0, 0.0], [math.sin(a), 0.0, math.cos(a)]])
    return turn @ np.array([0.0, 0.0, 1.0]), turn @ np.array([0.0, -1.0, 0.0])


def cuffs(fit, kit=KIT):
    """Each glove's cuff: a short band round the wrist on the forearm, closing on the sleeve under the bracer's foot.
    Gives their objects."""
    obs = []
    for side in 'LR':
        m = Mesh()
        g = solid(m, fit.O.rings([f'arm_{side}'], np.linspace(arm_z(1.0), arm_z(0.962), 4), 0.0065,
                                 np.linspace(0.0, 2 * math.pi, 32, endpoint=False)), 0.004, slot(kit['leather']),
                  closed=True)
        tube(m, out_of(g, len(g) - 1, 0.001)[0], 0.0025, slot(kit['leather']), closed=True)
        obs += fit.follow([(f"{kit['prefix']}_cuff_{side}", m, [f'arm_{side}'])])
    return obs


def gloves(fit, kit=KIT):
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
                           slot(kit['leather']))
            k = Mesh()
            _knuckles(k, x, kind == 'fist', kit)
            m.add(shape.transform(hand.name, k.verts() - J), k.f, k.m)
            ob = m.object(f"{kit['prefix']}_glove_{side}_{kind}", fit.mats, split=1.0)
            fit.figure.cover(hand, ob)
            out.append(ob)
    return out


def _knuckles(m, x, closed, kit):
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
    sleeve(m, kc(-0.036), kc(0.04), 0.022, dorsal, 1.05, 0.004, slot(kit['plate']), rows=3, cols=9)
    pad = lambda f: P(0.002, f, 0.045) if not closed else P(0.012, f, 0.05)   # noqa: E731
    sleeve(m, pad(-0.03), pad(0.034), 0.024, back, 0.9, 0.004, slot(kit['pad']), rows=2, cols=7)
