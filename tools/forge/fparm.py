"""The first-person arm: the hand (fphand.py) on its forearm, bare or dressed.

The bare arm is one skin surface from the elbow to the fingertips (`bare`). An outfit dresses it in garments
(`GARMENTS`): a sleeve over the forearm, a glove over the hand, each a mesh in the outfit's own material, made a little
proud of what it covers. Each mesh carries its own rig, and every mesh of an arm bends by the same hand's joints, so a
glove closes as the hand inside it does. A forearm's garment also gives the upper arm's girth, for a hold whose upper
arm is in sight (`upper_arm`). Meshes are made in the left arm's space (fphand.py); a right arm is the left mirrored."""
import math
from collections import namedtuple

import numpy as np

import fphand

WRIST = fphand.WRIST
GLOVE = 0.0015   # a glove's leather over the skin
MIRROR = np.array([-1.0, 1.0, 1.0])
# the bare forearm at hand size 1, by its share of the way from the elbow to the wrist: its half width and half height,
# from the elbow's round to the muscle's swell, flattening to meet the heel of the hand as wide as it is
FOREARM = ((0.0, 0.035, 0.032), (0.3, 0.036, 0.031), (0.7, 0.031, 0.024), (0.86, 0.0292, 0.021), (1.0, 0.0292, 0.021))
FOREARM_SQUARE = 2.8   # its section's superellipse power: rounder than the palm's slab
ELBOW_END = -0.02   # how far past the elbow the forearm runs before it ends
MARKS = (0.0137, 0.244)   # heights on the forearm's line where the upper arm leaves it: by the elbow, by the wrist
UPPER, UPPER_RINGS = 0.32, 22   # the upper arm's length, elbow to shoulder, which leads off the screen

Piece = namedtuple('Piece', 'v t mat rig')
# a garment: what it covers ('arm' or 'hand'), its mesh (hand size, sleeve girth, cuff height) -> (vertices,
# triangles, each vertex's piece), and for the forearm's the upper arm's radius (share along it, girth)
Garment = namedtuple('Garment', 'cover make upper')


def loft(centres, u, w, a, b, n=28, caps=(False, False), swell=None):
    """A tube of rings: ring i about `centres[i]`, its radius `a[i]` along `u[i]` and `b[i]` along `w[i]`; `swell(i,
    theta)` adds a share to the radii (a fold, a wrinkle). Gives (vertices, triangles)."""
    th = np.linspace(0, 2 * np.pi, n, endpoint=False)
    rows = []
    for i, c in enumerate(centres):
        k = 1.0 + (swell(i, th) if swell else 0.0)
        rows.append(c + np.outer(a[i] * k * np.cos(th), u[i]) + np.outer(b[i] * k * np.sin(th), w[i]))
    v = np.concatenate(rows)
    tris = []
    for i in range(len(rows) - 1):
        for j in range(n):
            p, q = i * n + j, i * n + (j + 1) % n
            tris += [(p, q, q + n), (p, q + n, p + n)]
    for end, (on, i) in enumerate(zip(caps, (0, len(rows) - 1))):
        if on:
            mid = len(v)
            v = np.vstack([v, centres[i]])
            for j in range(n):
                p, q = i * n + j, i * n + (j + 1) % n
                tris.append((mid, q, p) if end == 0 else (mid, p, q))
    return v, np.array(tris, dtype=np.int64)


def axis_loft(z, a, b, n=28, caps=(False, False), swell=None):
    """A tube up +Z: rings at heights `z`, radius `a` across X and `b` across Y."""
    c = np.stack([np.zeros(len(z)), np.zeros(len(z)), z], axis=1)
    return loft(c, np.tile([1.0, 0.0, 0.0], (len(z), 1)), np.tile([0.0, 1.0, 0.0], (len(z), 1)),
                np.asarray(a, float), np.asarray(b, float), n, caps, swell)


def _grown(v, k):
    wrist = np.array([0.0, 0.0, WRIST])
    return wrist + (v - wrist) * k


def _forearm(k):
    """The bare forearm's distance field in the hand's own space (the hand grows `k` about the wrist), and the lowest
    height it reaches there. Its girth follows the hand's size."""
    t, w, h = (np.array(c) for c in zip(*FOREARM))

    def field(P):
        Q = _grown(P, k)
        s = Q[:, 2] / WRIST
        W, H = np.interp(s, t, w) * k, np.interp(s, t, h) * k
        d = fphand._superellipse(Q[:, 0], Q[:, 1], W, W, H, H, FOREARM_SQUARE)
        return np.maximum(d, np.maximum(ELBOW_END - Q[:, 2], Q[:, 2] - WRIST)) / k
    return field, WRIST + (ELBOW_END - 0.004 - WRIST) / k


_ARMS = {}


def hand(k, grow=0.0):
    """The hand alone at size `k`, `grow` proud of the skin: the mesh a hold closes on what it holds."""
    if ('hand', k, grow) not in _ARMS:
        v, t, piece = fphand.fused(grow=grow)
        v = _grown(v, k)
        _ARMS[('hand', k, grow)] = Piece(v, t, None, fphand.rig(v, piece, k))
    return _ARMS[('hand', k, grow)]


def bare(k):
    """The bare arm at hand size `k`: one skin surface from the elbow to the fingertips."""
    if ('bare', k) not in _ARMS:
        v, t, piece = fphand.fused(arm=_forearm(k), key=('bare', k))
        v = _grown(v, k)
        _ARMS[('bare', k)] = Piece(v, t, 'skin', fphand.rig(v, piece, k))
    return _ARMS[('bare', k)]


def sleeve_r(t, r):
    """A sleeve's girth a share `t` of the way from the elbow to the wrist: loose toward the elbow."""
    return (0.05 - 0.016 * t) * r


def sleeve(k, r, cuff_z):
    """A cloth sleeve from the elbow to inside the glove's cuff, creased as cloth creases, the creases deeper and
    closer where it bunches toward the wrist, drawn smooth where the cuff closes on it."""
    z = np.linspace(0.0, cuff_z + 0.012 * k, 64)
    rad = sleeve_r(z / WRIST, r)
    bunch = np.clip((z - (cuff_z - 0.09)) / 0.09, 0.0, 1.0)
    gather = np.clip((cuff_z - 0.004 - z) / 0.016, 0.0, 1.0)
    v, t = axis_loft(z, rad, rad * 0.88, caps=(True, False), n=48,
                     swell=lambda i, th: gather[i] * _creases(z[i], th, bunch[i]))
    return v, t, np.full(len(v), -1)


# a sleeve's creases: (along, phase, weight, fade) - along in radians a metre; fade how far a set dies out on one side
_CREASES = ((150.0, 0.3, 1.0, 0.2), (118.0, 2.1, 0.55, 0.7), (205.0, 4.0, 0.3, 0.9), (88.0, 5.2, 0.35, -0.6))


def _creases(z, th, bunch):
    """Chevrons whose points wander round the arm near its back, climbing steeper on one side, each set at its own
    wavering spacing and dying out on one side; sharp valleys, broad ridges; the sleeve fuller on one side."""
    point = np.pi / 2 + 0.55 * np.sin(z * 23.0 + 0.7) + 0.3 * np.sin(z * 61.0 + 2.0)
    rel = (th - point + np.pi) % (2 * np.pi) - np.pi
    climb = np.abs(rel) * np.where(rel > 0, 2.9, 1.6)
    wave, total = 0.0, 0.0
    for a, p, w, fade in _CREASES:
        side = 1.0 - abs(fade) * (0.5 + 0.5 * np.tanh(3.0 * rel * np.sign(fade)))
        wave = wave + w * side * (2.0 * np.abs(np.sin(a * z + climb + p + 0.7 * np.sin(z * 37.0 + p))) ** 0.6 - 1.0)
        total += w
    lopsided = 0.05 * np.cos(th - 0.9) + 0.03 * np.sin(z * 14.0 + 0.9 * np.cos(th))
    return (0.15 + 0.1 * bunch) * wave / total + lopsided


TUCK = 0.004   # how far past the wrist a glove's cuff runs, turned in under the hand, a unit of hand size


def glove(k, r, cuff_z):
    """A glove: the hand GLOVE proud of the skin, and its cuff, a short band hugging the sleeve's end at the wrist,
    its edge a small roll, its creases ringing it as leather bunches at a bent wrist, its top turned in under the
    hand so no gap shows into it."""
    lip = sleeve_r(cuff_z / WRIST, r)
    top = WRIST - 0.002 * k
    gz = np.linspace(-0.002, top - cuff_z + TUCK * k, 120)
    rise = np.clip(gz / max(top - cuff_z, 1e-6), 0.0, 1.0)
    tuck = np.clip((gz - (top - cuff_z)) / (TUCK * k), 0.0, 1.0)
    z = cuff_z + gz
    hug = 1.06 * lip
    across = np.where(gz > 0.003, hug, np.interp(gz, [-0.002, 0.0, 0.003], [lip * 0.96, lip * 1.07, lip * 1.06]))
    across = np.maximum(across, (hug + (0.03 * k - hug) * rise ** 2) * (gz >= 0.0))
    deep = across * np.interp(rise, [0.0, 1.0], [0.88, 0.72]) * (1.0 - 0.2 * tuck)
    across = across * (1.0 - 0.16 * tuck)
    ring = lambda z, th: 2.0 * np.abs(np.sin(z * 200.0 + 0.6 * np.cos(th) + 0.4 * np.sin(2 * th))) ** 0.6 - 1.0  # noqa
    cv, ct = axis_loft(z, across, deep, n=40, swell=lambda i, th: (1.0 - tuck[i]) * 0.25 * rise[i] * (
        0.035 * ring(z[i], th) + 0.012 * np.sin(z[i] * 520.0 + th)))
    hv, ht, hp = fphand.fused(grow=GLOVE)
    return np.concatenate([cv, _grown(hv, k)]), np.concatenate([ct, ht + len(cv)]), np.concatenate(
        [np.full(len(cv), -1), hp])


GARMENTS = {
    'sleeve': Garment('arm', sleeve, lambda t, r: sleeve_r(0.0, r) * (1.02 + 0.18 * t)),
    'glove': Garment('hand', glove, None),
}


def add(name, cover, make, upper=None):
    """A garment more, for an outfit to wear (`dressed`)."""
    assert cover in ('arm', 'hand') and (upper is None or cover == 'arm'), f'{name}: a sleeve gives the upper arm'
    GARMENTS[name] = Garment(cover, make, upper)


def cuff_height(S):
    """Where a glove's cuff opens over the sleeve: the shape's `cuff` hand-widths below the wrist."""
    return WRIST - 0.022 * S['cuff']


def dressed(S, garments):
    """The arm's meshes in `garments` ((garment, material) pairs), or bare with none, at the shape's sizes."""
    if not garments:
        return [bare(S['hand'])]
    out = []
    for name, mat in garments:
        key = ('garment', name, S['hand'], S['arm_r'], S['cuff'])
        if key not in _ARMS:
            v, t, piece = GARMENTS[name].make(S['hand'], S['arm_r'], cuff_height(S))
            _ARMS[key] = Piece(v, t, None, fphand.rig(v, piece, S['hand']))
        out.append(_ARMS[key]._replace(mat=mat))
    return out


def upper_girth(S, garments):
    """The upper arm's radius along it: the forearm garment's, or the bare arm's."""
    for name, _ in garments:
        if GARMENTS[name].upper:
            return lambda t: GARMENTS[name].upper(t, S['arm_r'])
    elbow = (FOREARM[0][1] + FOREARM[0][2]) / 2 * S['hand']
    return lambda t: elbow * (1.0 + 0.2 * t)


def upper_arm(S, elbow, wrist, back, girth):
    """The upper arm: from inside the forearm's end at the elbow, bent there `e_bend` degrees, the bend's way turned
    `e_swing` degrees about the forearm from the back of the hand's side, then on past the screen; `girth(t)` its
    radius a share `t` along. Gives (vertices, triangles)."""
    f = (elbow - wrist) / np.linalg.norm(elbow - wrist)
    b = back - f * (back @ f)
    b /= np.linalg.norm(b)
    c = np.cross(f, b)
    sw = math.radians(S.get('e_swing', 0.0))
    up = fphand.turn(f[None], np.zeros(3), b * math.cos(sw) + c * math.sin(sw), S.get('e_bend', 0.0), np.ones(1))[0]
    t = np.linspace(0.0, 1.0, UPPER_RINGS)
    p0, p1, p2, p3 = elbow - f * 0.02, elbow + f * 0.04, elbow + up * 0.05, elbow + up * UPPER
    pts = ((1 - t) ** 3)[:, None] * p0 + (3 * (1 - t) ** 2 * t)[:, None] * p1 + (3 * (1 - t) * t ** 2)[:, None] * p2 \
        + (t ** 3)[:, None] * p3
    d = np.gradient(pts, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    u = [np.cross(d[0], b if abs(d[0] @ b) < 0.9 else c)]
    for i in range(1, len(pts)):   # carried along the curve, so the tube never twists
        x = u[-1] - d[i] * (u[-1] @ d[i])
        u.append(x / np.linalg.norm(x))
    u = np.array([x / np.linalg.norm(x) for x in u])
    r = girth(t)
    return loft(pts, u, np.cross(d, u), r, r * 0.92, n=24, caps=(False, True))
