"""The first-person holds: the arms that hold a part, in the part's own space, at each frame of a move.

A part's space: its root at the origin, its axis up +Z to the far end its poses aim (fpstage.pose_matrix), its belly
+X. The blade is held in the right fist, the root the fist's middle on the grip; the rifle in both hands, the right fist
on its grip and the left hand round its forestock, or round its cell in a reload. The holds' poses, lights and the
rifle's points and cell are specs/fp-holds.json's: a model held so lays its grip, forestock and cell on those. A fist is
closed on what it holds by a search (`grip`, `_close`); every mesh of an arm then bends by that one hand's joints."""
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
THUMB_OPEN, THUMB_SHUT = -45.0, 95.0   # the thumb at its most open and most closed
KNUCKLE_LEAST, TOUCH = -15.0, 0.0005   # a knuckle bent back its furthest; a bone this near touches
# the left hand open round the rifle's forestock, its fingers closed over it, the wrist bent so the forearm drops
# away
FORESTOCK_HAND = {'knuckle': 70.0, 'fold': 80.0, 'spread': 4.0, 'thumb_in': 20.0, 'thumb_bend': 15.0, 'wrist': -50.0}
# the left hand round the cell in a reload: its fingers pitched up from ahead (degrees), and its wrist bent so the
# forearm leaves down and out, clear of the rifle's grip
CELL_PITCH, CELL_WRIST = 20.0, {'wrist': -30.0, 'tilt': 30.0}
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


def links(R):
    """Each finger's bones' vertices, first to far (masks), and the thumb's."""
    thumb = R['thumb']['w']
    return ([[F['on'] & (F['w'][1] < 0.5), F['on'] & (F['w'][1] >= 0.5) & (F['w'][2] < 0.5),
              F['on'] & (F['w'][2] >= 0.5)] for F in (R[f'f{i}'] for i in range(4))],
            [(thumb[0] > 0.5) & (thumb[1] < 0.5), (thumb[1] >= 0.5) & (thumb[2] < 0.5), thumb[2] >= 0.5])


def _close(H, gap, wrist=None, scan=False):
    """Hand `H` closed on what `gap` measures (points -> how far outside it, the open hand clear of it), its wrist
    held at `wrist`'s joints: each finger closed until it touches (its first bone first, then the rest), then the
    thumb from its most open. With `scan`, for a hold whose corners a finger can catch on: each finger's knuckle
    tried from shut to bent back, its fold closed as far as clears there, the first that leaves its far bone touching
    kept (else the nearest); and the thumb closed from the most closed step it is clear at. Gives the joints and the
    posed hand."""
    v, R = H.v, H.rig
    pose = lambda K, F, ti=0.0: fphand.pose(v, R, {**(wrist or {}), **_grip_pose(K, F, ti)})   # noqa: E731
    fingers, tip = links(R)
    clear = lambda vp, on: gap(vp[on]).min() >= 0.0 if on.any() else True   # noqa: E731
    every = lambda vp, ls: np.array([all(clear(vp, L) for L in ls[i]) for i in range(4)])   # noqa: E731
    if scan:
        K, F, best = np.zeros(4), np.zeros(4), np.full(4, np.inf)
        for k in np.arange(KMAX, KNUCKLE_LEAST - 1.0, -5.0):
            at = np.full(4, k)
            f = _bisect(lambda f: every(pose(at, f), fingers), 0.0, FMAX, 4)
            vp, start = pose(at, f), every(pose(at, np.zeros(4)), fingers)
            for i in range(4):
                far = gap(vp[fingers[i][2]]).min() if start[i] else np.inf
                if best[i] > TOUCH and far < best[i]:
                    best[i], K[i], F[i] = far, k, f[i]
    else:
        fold = lambda s: np.minimum(KMAX * s * GRIP_CURL, FMAX)   # noqa: E731
        s = _bisect(lambda s: every(pose(KMAX * s, fold(s)), fingers), 0.0, 1.0, 4)
        K, F = KMAX * s, fold(s)
        past = pose(KMAX * np.minimum(s + 1 / 4096, 1.0), fold(np.minimum(s + 1 / 4096, 1.0)))
        first = np.array([not clear(past, fingers[i][0]) for i in range(4)])   # its first bone touched first
        rest = [L[1:] for L in fingers]
        F = np.where(first, _bisect(lambda f: every(pose(K, np.where(first, f, F)), rest), F, FMAX, 4), F)
    held = lambda vp: all(clear(vp, L) for L in tip)   # noqa: E731
    lo, hi = THUMB_OPEN, THUMB_SHUT
    if scan:
        steps = [x for x in np.arange(THUMB_SHUT, THUMB_OPEN - 1.0, -5.0) if held(pose(K, F, x))] or [THUMB_OPEN]
        lo, hi = steps[0], min(steps[0] + 5.0, THUMB_SHUT)
    ti = _bisect(lambda x: np.array([held(pose(K, F, x[0]))]), lo, hi, 1)[0]
    joints = {**(wrist or {}), **_grip_pose(K, F, ti)}
    return joints, fphand.pose(v, R, joints)


_GRIPS = {}


def grip(k, radius):
    """The left fist of hand size `k` closed on a round grip of `radius` (a glove's thickness more): the grip laid
    before the knuckles where the closed hand wraps most of its round with nothing of the hand in it, then closed on
    it (`_close`). Gives the hand's joints, a point on the grip's line, its way from the index's end to the little
    finger's, and the fist's middle along it."""
    if (k, radius) in _GRIPS:
        return _GRIPS[(k, radius)]
    H = fparm.hand(k)
    v, R = H.v, H.rig
    hand = R['piece'] >= 0
    t = math.radians(GRIP_SLANT)
    d = np.array([math.cos(t), 0.0, -math.sin(t)])
    open_hand = fphand.pose(v, R, _grip_pose(np.zeros(4), np.zeros(4), 0.0))
    girth = radius + fparm.GLOVE

    def close(a):
        """The hand closed on the grip through `a`: its joints, the posed hand, how much of the grip's round it covers
        (degrees), and whether nothing of it lies in the grip."""
        gap = lambda P: _off(P, a, d) - girth   # noqa: E731
        if gap(open_hand[hand]).min() < 0.0:
            return None
        joints, vp = _close(H, gap)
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


def cell_gap(cell, P):
    """How far each point lies outside the cell, `cell` its pieces as prisms down the part's +X (x0, x1, their
    section's middle y, z, half sizes and corner cut): the furthest out of a piece's faces, the nearest piece."""
    out = []
    for x0, x1, y, z, hy, hz, c in cell:
        dy, dz = np.abs(P[:, 1] - y), np.abs(P[:, 2] - z)
        out.append(np.max([x0 - P[:, 0], P[:, 0] - x1, dy - hy, dz - hz, (dy + dz - hy - hz + c) / math.sqrt(2)],
                          axis=0))
    return np.min(out, axis=0)


def _cell_grip(S, h):
    """The left hand round the rifle's seated cell from its left: the back of the hand out along the part's +Y, the
    index toward the well, the fingers ahead pitched `CELL_PITCH` up, the wrist at `CELL_WRIST`; its knuckles' middle
    at the `load` point, moved out along +Y until the open hand clears the cell (its palm on the cell's side), then
    closed on it (`_close`). Gives the joints, the hand's place (points -> points in the part's space) and the way
    the back of the hand faces there, +Y."""
    key = ('cell', S['hand'], tuple(h['points']['load']))
    if key not in _GRIPS:
        k, cell = S['hand'], h['cell']
        H = fparm.hand(k)
        open_hand = fphand.pose(H.v, H.rig, {**CELL_WRIST, **_grip_pose(np.zeros(4), np.zeros(4), 0.0)})
        palm = H.rig['piece'] == 0
        t = math.radians(CELL_PITCH)
        pitch = np.array([[math.cos(t), 0.0, -math.sin(t)], [0.0, 1.0, 0.0], [math.sin(t), 0.0, math.cos(t)]])
        to = pitch @ _kabsch(open_hand[palm], H.v[palm])   # the bent hand back as it rests, then pitched
        pivot = H.rig['wrist']
        knuckles = pitch @ (np.array([0.0, 0.0, fphand.WRIST + fphand.KNUCKLES * k]) - pivot)
        at = np.asarray(h['points']['load'], dtype=np.float64) - knuckles
        hand = open_hand[(H.rig['piece'] >= 0) & (H.rig['thumb']['w'][0] == 0.0)]   # the thumb closes after
        for _ in range(8):
            short = fparm.GLOVE - cell_gap(cell, (hand - pivot) @ to.T + at).min()
            if short <= 0.0:
                break
            at = at + np.array([0.0, short + 1e-5, 0.0])
        gap = lambda P: cell_gap(cell, (P - pivot) @ to.T + at) - fparm.GLOVE   # noqa: E731
        _GRIPS[key] = (_close(H, gap, CELL_WRIST, scan=True)[0], (pivot, to, at))
    joints, (pivot, to, at) = _GRIPS[key]
    return joints, lambda v: (v - pivot) @ to.T + at, np.array([0.0, 1.0, 0.0])


def _frame(z, x):
    """An orthonormal frame (columns x, y, z), its z along `z` and its x as near `x` as square to it allows."""
    z = _unit(z)
    x = _unit(np.asarray(x, dtype=np.float64) - z * (np.asarray(x) @ z))
    return np.stack([x, np.cross(z, x), z], axis=1)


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
    """The left hand round the forestock, its palm up the part's -X, its fingers turned `fore_turn` degrees from ahead
    toward the part's right (or round the cell in a reload, `_cell_grip`), the upper arm on to the shoulder."""
    if under_load:
        joints, put, back = _cell_grip(S, h)
    else:
        joints = FORESTOCK_HAND
        H = fparm.hand(S['hand'])
        posed = fphand.pose(H.v, H.rig, joints)
        palm = H.rig['piece'] == 0
        turned = _kabsch(H.v[palm], posed[palm]) @ PALM_REST
        up = np.array([-1.0, 0.0, 0.0])
        t = math.radians(S['fore_turn'])
        f = _unit(np.array([0.0, -math.cos(t), math.sin(t)]) - up * (up @ np.array([0.0, -math.cos(t), math.sin(t)])))
        Q = np.stack([np.cross(up, f), up, f], axis=1) @ turned.T
        at = np.asarray(h['points']['forestock'], dtype=np.float64)
        centre = posed[palm].mean(axis=0)
        put = lambda v: (v - centre) @ Q.T + at   # noqa: E731
        back = -(Q @ turned[:, 1])
    out = [(LEFT, put(fphand.pose(p.v, p.rig, joints)), p.t, p.mat) for p in pieces]
    if upper:
        elbow, near = _marks(put)
        out.append((LEFT, *fparm.upper_arm(S, elbow, near, back, upper[0]), upper[1]))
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
