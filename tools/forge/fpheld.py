"""The first-person holds: the arms that hold a part, in the part's own space, at each frame of a move.

A part's space: its root at the origin, its axis up +Z to the far end its poses aim (fpstage.pose_matrix), its belly
+X. The blade is held in the right fist, the root the fist's middle on the grip; the rifle in both hands, the right fist
on its grip and the left hand round its forestock, or under its load in a reload. The holds' poses, lights and the
rifle's points are specs/fp-holds.json's: a model held so lays its grip, forestock and load on those points. A fist is
closed on its grip by a search (`grip`); every mesh of an arm then bends by that one hand's joints."""
import json
import math
import os

import numpy as np

import fparm
import fphand

SPEC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'specs', 'fp-holds.json')
RIGHT, LEFT = 'R', 'L'
# the fist's search: the grip's places tried, in hand lengths up the hand from the wrist and out before the knuckles;
# its slant (the index's end higher); how much faster each middle joint closes than its knuckle, so the fingers wrap
# the grip; the thumb's bend as it closes over it; and the knuckles' and middle joints' furthest
GRIP_ATS, GRIP_OUTS = (0.9, 0.95, 1.0, 1.05), tuple(np.arange(0.3, 0.76, 0.05).round(2))
GRIP_SLANT, GRIP_CURL, GRIP_THUMB = 20.0, 1.3, 30.0
KMAX, FMAX = 100.0, 115.0
# the left hand open round the rifle's forestock, its fingers closed over it, the wrist bent so the forearm drops
# away; and under the load in a reload, opener
FORESTOCK_HAND = {'knuckle': 70.0, 'fold': 80.0, 'spread': 4.0, 'thumb_in': 20.0, 'thumb_bend': 15.0, 'wrist': -50.0}
LOAD_HAND = {**FORESTOCK_HAND, 'knuckle': 38.0, 'fold': 42.0, 'spread': 9.0, 'thumb_in': 8.0}
# the palm as the rest arm holds it: its thumb's side, the way it faces, the fingers' way (columns)
PALM_REST = np.array([[-1.0, 0.0, 0.0], [0.0, -1.0, 0.0], [0.0, 0.0, 1.0]]).T
_HOLDS = {}


def holds():
    """Every hold by name: its shape (sizes, focal), length, light, moves' poses and points."""
    if not _HOLDS:
        with open(SPEC) as f:
            _HOLDS.update(json.load(f)['holds'])
    return _HOLDS


def hold_of(move):
    """The hold whose moves `move` is one of."""
    return next(name for name, h in holds().items() if move in h['moves'])


def _unit(v):
    v = np.asarray(v, dtype=np.float64)
    return v / max(np.linalg.norm(v), 1e-12)


def _grip_pose(K, F, thumb_in):
    p = {'thumb_in': thumb_in, 'thumb_bend': GRIP_THUMB}
    for i, n in enumerate(fphand.FINGERS):
        p[f'{n}_curl'] = F[i]
        p[f'{n}_knuckle'] = K[i] - fphand.CURL_KNUCKLE * F[i]
    return p


def _off(P, a, d):
    """Each point's distance from the line through `a` along `d`."""
    rel = P - a
    return np.linalg.norm(rel - np.outer(rel @ d, d), axis=1)


def _bisect(fits, lo, hi, n, steps=12):
    """For `n` values at once, the largest between `lo` and `hi` each that `fits` (given them all) still allows."""
    lo, hi = np.broadcast_to(lo, n).astype(float).copy(), np.broadcast_to(hi, n).astype(float).copy()
    for _ in range(steps):
        mid = (lo + hi) / 2
        ok = fits(mid)
        lo, hi = np.where(ok, mid, lo), np.where(ok, hi, mid)
    return lo


_GRIPS = {}


def grip(k, radius):
    """The left fist of hand size `k` closed on a round grip of `radius` (a glove's thickness more): the grip laid
    before the knuckles where the closed hand wraps most of its round with nothing of the hand in it, each finger
    closed until it touches it (its first bone first, then the rest), then the thumb. Gives the hand's joints, a point
    on the grip's line, its way from the index's end to the little finger's, and the fist's middle along it."""
    if (k, radius) in _GRIPS:
        return _GRIPS[(k, radius)]
    H = fparm.hand(k)
    v, R = H.v, H.rig
    hand, thumb = R['piece'] >= 0, R['thumb']['w']
    pose = lambda K, F, ti=0.0: fphand.pose(v, R, _grip_pose(K, F, ti))   # noqa: E731
    t = math.radians(GRIP_SLANT)
    d = np.array([math.cos(t), 0.0, -math.sin(t)])
    links = [[F['on'] & (F['w'][1] < 0.5), F['on'] & (F['w'][1] >= 0.5) & (F['w'][2] < 0.5),
              F['on'] & (F['w'][2] >= 0.5)]
             for F in (R[f'f{i}'] for i in range(4))]
    tip = [(thumb[0] > 0.5) & (thumb[1] < 0.5), (thumb[1] >= 0.5) & (thumb[2] < 0.5), thumb[2] >= 0.5]
    open_hand = pose(np.zeros(4), np.zeros(4))
    fold = lambda s: np.minimum(KMAX * s * GRIP_CURL, FMAX)   # noqa: E731
    girth = radius + fparm.GLOVE

    def close(a):
        """The hand closed on the grip through `a`: its joints, the posed hand, how much of the grip's round it covers
        (degrees), and whether nothing of it lies in the grip."""
        gap = lambda P: _off(P, a, d) - girth   # noqa: E731
        if gap(open_hand[hand]).min() < 0.0:
            return None
        clear = lambda vp, on: gap(vp[on]).min() >= 0.0 if on.any() else True   # noqa: E731
        every = lambda vp, ls: np.array([all(clear(vp, L) for L in ls[i]) for i in range(4)])   # noqa: E731
        s = _bisect(lambda s: every(pose(KMAX * s, fold(s)), links), 0.0, 1.0, 4)
        K, F = KMAX * s, fold(s)
        past = pose(KMAX * np.minimum(s + 1 / 4096, 1.0), fold(np.minimum(s + 1 / 4096, 1.0)))
        first = np.array([not clear(past, links[i][0]) for i in range(4)])   # its first bone touched first
        rest = [L[1:] for L in links]
        F = np.where(first, _bisect(lambda f: every(pose(K, np.where(first, f, F)), rest), F, FMAX, 4), F)
        held = lambda vp: all(clear(vp, L) for L in tip)   # noqa: E731
        ti = _bisect(lambda x: np.array([held(pose(K, F, x[0]))]), -45.0, 95.0, 1)[0]
        joints = _grip_pose(K, F, ti)
        vp = fphand.pose(v, R, joints)
        rel = vp[hand] - a
        radial = rel - np.outer(rel @ d, d)
        e1 = _unit(np.array([0.0, 1.0, 0.0]) - d * d[1])
        ang = np.degrees(np.arctan2(radial @ np.cross(d, e1), radial @ e1)) % 360.0
        off = gap(vp[hand])
        cover = len(np.unique((ang[off < 0.008] // 10).astype(int))) * 10
        return joints, vp, cover, off.min() >= -0.0005

    best = None
    for at in GRIP_ATS:
        for out in GRIP_OUTS:
            a = np.array([0.0, -out * fphand.KNUCKLES * k, fphand.WRIST + at * fphand.KNUCKLES * k])
            got = close(a)
            if got and got[3] and (best is None or got[2] > best[0]):
                best = (got[2], got[0], got[1], a)
    _, joints, vp, a = best
    fingers = (R['piece'] >= 1) & (_off(vp, a, d) < girth + 0.03)   # its middle: the index's side to the little's
    along = (vp[fingers] - a) @ d
    _GRIPS[(k, radius)] = (joints, a, d, a + d * (along.min() + along.max()) / 2)
    return _GRIPS[(k, radius)]


def _frame(z, x):
    """An orthonormal frame (columns x, y, z), its z along `z` and its x as near `x` as square to it allows."""
    z = _unit(z)
    x = _unit(np.asarray(x, dtype=np.float64) - z * (np.asarray(x) @ z))
    return np.stack([x, np.cross(z, x), z], axis=1)


def _turn(a, r):
    """The rotation by `r` radians about unit axis `a`."""
    k = np.array([[0.0, -a[2], a[1]], [a[2], 0.0, -a[0]], [-a[1], a[0], 0.0]])
    return np.eye(3) + math.sin(r) * k + (1.0 - math.cos(r)) * k @ k


def _kabsch(a, b):
    """The rotation that best turns points `a` onto `b`, both about their middles."""
    H = (a - a.mean(axis=0)).T @ (b - b.mean(axis=0))
    U, _, Vt = np.linalg.svd(H)
    return Vt.T @ np.diag([1.0, 1.0, np.sign(np.linalg.det(Vt.T @ U.T))]) @ U.T


def _marks(at):
    """The forearm's line's marks (fparm.MARKS), placed by `at` (points -> points)."""
    return [at(np.array([[0.0, 0.0, z]]))[0] for z in fparm.MARKS]


def _blade(S, pieces, pose):
    """The right arm on the blade's grip: the fist still, the forearm turned at the wrist by `lean` (toward the palm)
    and `swing` (toward the little finger); the grip's way up the part's +Z, the palm toward -Y."""
    joints, _, d, mid = grip(S['hand'], S['grip_r'])
    z = -d
    y = _unit(np.array([0.0, -1.0, 0.0]) - z * -z[1])
    F = np.stack([np.cross(y, z), y, z])
    out = []
    for p in pieces:
        arm = 1.0 - p.rig['w_wrist']
        vp = fphand.pose(p.v, p.rig, joints)
        vp = fphand.turn(vp, p.rig['wrist'], [1.0, 0.0, 0.0], pose.get('lean', 0.0), arm)
        vp = fphand.turn(vp, p.rig['wrist'], [0.0, 1.0, 0.0], pose.get('swing', 0.0), arm)
        out.append((RIGHT, ((vp - mid) @ F.T) * fparm.MIRROR, p.t, p.mat))
    return out


def _rifle_right(S, h, pieces, upper):
    """The right fist on the rifle's grip, the wrist bent `grip_tilt` toward the thumb, the forearm leaving behind the
    grip turned `grip_turn` about it, the upper arm on to the shoulder."""
    joints, a, d, _ = grip(S['hand'], S['grip_r'])
    z = -d
    x = _unit(np.array([0.0, -1.0, 0.0]) - z * -z[1])
    to = np.stack([x, np.cross(z, x), z])
    wrist, back = to @ (np.array([0.0, 0.0, fphand.WRIST]) - a), to @ np.array([0.0, 1.0, 0.0])
    k = S['hand']
    bend = lambda v: 1.0 - fphand._smooth((v[:, 2] - (fphand.WRIST - fphand.WRIST_BLEND * k))   # noqa: E731
                                           / (2 * fphand.WRIST_BLEND * k))
    laid = lambda v, w: fphand.turn((v - a) @ to.T, wrist, back, S['grip_tilt'], w)   # noqa: E731
    elbow, near = _marks(lambda v: laid(v, bend(v)))
    g = _unit(h['points']['grip_axis'])
    front = np.array([g[2], 0.0, -g[0]])   # the grip's front, toward the muzzle
    side = fphand.turn(-front[None], np.zeros(3), g, S['grip_turn'], np.ones(1))[0]
    A = _frame([0.0, 0.0, 1.0], _unit(elbow - near) * fparm.MIRROR)
    M = _frame(g, side) @ A.T
    at = np.asarray(h['points']['grip'], dtype=np.float64)
    put = lambda v: (v * fparm.MIRROR) @ M.T + at   # noqa: E731
    out = [(RIGHT, put(laid(fphand.pose(p.v, p.rig, joints), 1.0 - p.rig['w_wrist'])), p.t, p.mat) for p in pieces]
    if upper:
        v, t = fparm.upper_arm(S, elbow, near, back, upper[0])
        out.append((RIGHT, put(v), t, upper[1]))
    return out


def _rifle_left(S, h, pieces, upper, under_load):
    """The left hand round the forestock (or under the load), its palm up the part's -X, its fingers turned
    `fore_turn` degrees from ahead toward the part's right, then turned `fore_roll` degrees about the forearm's line
    (the forearm kept where it is), so the palm comes round the forestock's side; the upper arm on to the shoulder."""
    joints = LOAD_HAND if under_load else FORESTOCK_HAND
    H = fparm.hand(S['hand'])
    posed = fphand.pose(H.v, H.rig, joints)
    palm = H.rig['piece'] == 0
    turned = _kabsch(H.v[palm], posed[palm]) @ PALM_REST
    up = np.array([-1.0, 0.0, 0.0])
    t = math.radians(S['fore_turn'])
    f = _unit(np.array([0.0, -math.cos(t), math.sin(t)]) - up * (up @ np.array([0.0, -math.cos(t), math.sin(t)])))
    Q = np.stack([np.cross(up, f), up, f], axis=1) @ turned.T
    at = np.asarray(h['points']['load' if under_load else 'forestock'], dtype=np.float64)
    centre = posed[palm].mean(axis=0)
    put = lambda v: (v - centre) @ Q.T + at   # noqa: E731
    if S.get('fore_roll'):
        elbow, near = _marks(put)
        Q = _turn(_unit(elbow - near), math.radians(S['fore_roll'])) @ Q
    out = [(LEFT, put(fphand.pose(p.v, p.rig, joints)), p.t, p.mat) for p in pieces]
    if upper:
        elbow, near = _marks(put)
        out.append((LEFT, *fparm.upper_arm(S, elbow, near, -(Q @ turned[:, 1]), upper[0]), upper[1]))
    return out


def arms(name, move, pose, garments=()):
    """The arms of hold `name` at a frame's `pose` of `move`, in the part's space, as dressed in `garments` ((garment,
    material) pairs; bare with none): [(side, vertices, triangles, material)], a right arm's triangles wound the other
    way, as its mirror needs. The upper arm, where it is in sight, is drawn by what covers the forearm."""
    h = holds()[name]
    S = h['shape']
    pieces = fparm.dressed(S, garments)
    if name == 'blade':
        out = _blade(S, pieces, pose)
    else:
        sleeve = [(g, m) for g, m in garments if fparm.GARMENTS[g].cover == 'arm']
        upper = (fparm.upper_girth(S, sleeve), sleeve[0][1] if sleeve else 'skin') if sleeve or not garments else None
        load = np.asarray(pose.get('load', (0.0, 0.0, 0.0)), dtype=np.float64)
        out = _rifle_right(S, h, pieces, upper) + [(side, v + load, t, m) for side, v, t, m in _rifle_left(
            S, h, pieces, upper, move in h.get('load_moves', ()))]
    return [(side, v, t[:, ::-1] if side == RIGHT else t, m) for side, v, t, m in out]
