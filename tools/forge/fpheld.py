"""The first-person holds: the arms that hold a part, in the part's own space, at each frame of a move.

A part's space: its root at the origin, its axis up +Z to the far end its poses aim (fpstage.pose_matrix), its belly
+X. The blade is held in the right fist, the root the fist's middle on the grip; the rifle in both hands, the right fist
on its grip and the left hand round its forestock, or round its cell in a reload. The holds' poses, lights and the
rifle's points and cell are specs/fp-holds.json's: a model held so lays its grip, forestock and cell on those. A fist is
closed on what it holds by a search (`grip`, `_close`); every mesh of an arm then bends by that one hand's joints.
The empty hands (`FISTS`): the part is the right arm, elbow to middle knuckle, its fist closed so round a hilt not
drawn (`_empty`), swung through a stride by `STROKE` (`stride`)."""
import json
import math
import os

import numpy as np

import fparm
import fphand

SPEC = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'specs', 'fp-holds.json')
RIGHT, LEFT = 'R', 'L'
FISTS = 'fists'   # the empty hands' hold: the right arm alone is drawn, and the page mirrors it for the left
# the fist's search: the grip's places tried, in hand lengths up the hand from the wrist and out before the knuckles;
# its slant (the index's end higher); how much faster each middle joint closes than its knuckle, so the fingers wrap
# the grip; the thumb's bend as it closes over it; and the knuckles' and middle joints' furthest
GRIP_ATS, GRIP_OUTS = (0.9, 0.95, 1.0, 1.05), tuple(np.arange(0.3, 0.76, 0.05).round(2))
GRIP_SLANT, GRIP_CURL, GRIP_THUMB = 20.0, 1.3, 30.0
KMAX, FMAX = 100.0, 115.0
THUMB_OPEN, THUMB_SHUT = -45.0, 95.0   # the thumb at its most open and most closed
THUMB_BENDS = (-50.0, 60.0)   # the thumb's bends a search for its place tries, most straight to most bent
KNUCKLE_LEAST, TOUCH = -15.0, 0.0005   # a knuckle bent back its furthest; a bone this near touches
# the left hand round the rifle's forestock: its fingers a little spread, its wrist bent so the forearm drops away
FORESTOCK_HAND = {'spread': 4.0, 'wrist': -50.0}
FORESTOCK_PRESS = 0.0004   # how far the gloved fingers press into the forestock's solids, which its vents cut into
# the left hand round the cell in a reload: its fingers pitched up from ahead (degrees), and its wrist bent so the
# forearm leaves down and out, clear of the rifle's grip
CELL_PITCH, CELL_WRIST = 20.0, {'wrist': -30.0, 'tilt': 30.0}
# the palm as the rest arm holds it: its thumb's side, the way it faces, the fingers' way (columns)
PALM_REST = np.array([[-1.0, 0.0, 0.0], [0.0, -1.0, 0.0], [0.0, 0.0, 1.0]]).T
# the right hand on the rifle's pistol grip, found by a search of the hand on the grip for no part of it in the
# rifle and each contact touching: the back of the hand turned from the grip's right toward its back, the fingers
# pitched up the grip from square to it (degrees); how far ahead the index's knuckle is (metres in the rifle's
# working space); the index and the other fingers spread toward the little finger (degrees)
PISTOL = {'turn': 22.0, 'pitch': 30.0, 'knuckle': -0.017, 'index': 4.0, 'fingers': 42.0}
PAD = 0.55   # how far along the index's last bone its pad is, which presses the trigger
# how far toward the fingers the fist lies from where the round grip's fist holds its grip: low enough in the palm
# for the fingers to wrap the hilt and the thumb to meet them (found by measuring every contact)
HILT_SLIDE = 0.011
# the hilt the empty fist closes round, not drawn: the thinnest the search closes the fingers round with none of them,
# bare or gloved, in the palm, and the thumb on them as the hand check asks
EMPTY_R = 0.003
# the running arm's stroke on the design screen, set by hand: the knuckles at its top and their travel down and out to
# its bottom; the elbow out from them and below the screen, further out and lower as the arm falls; its depth, nearer
# at the top; the turn and the tilt held, the wrist leading the fist up and trailing it down
STROKE = {'tip': (214.0, 118.0), 'travel': (42.0, 100.0), 'elbow': (45.0, 262.0), 'elbow_travel': (20.0, 20.0),
          'depth': (0.5, 0.15), 'roll': 100.0, 'tilt': 10.0, 'wrist': 12.0}
RUN_FRAMES = 8   # a stride's frames, as many as the page's run reads
_HOLDS = {}


def stride(k):
    """Frame `k` of the run, k eighths of a stride: the stroke at sin(2 pi k / 8) from its top (0, the fist forward, the
    left foot down, frame 2) to its bottom (1, the fist passing the hip below the screen, frame 6), the wrist
    leading while it rises. The page draws the left arm as the right mirrored, half a stride behind."""
    S, phi = STROKE, 2.0 * math.pi * k / RUN_FRAMES
    t, rising = (1.0 - math.sin(phi)) / 2.0, math.cos(phi)
    tip = [S['tip'][0] + S['travel'][0] * t, S['tip'][1] + S['travel'][1] * t]
    base = [tip[0] + S['elbow'][0] + S['elbow_travel'][0] * t, S['elbow'][1] + S['elbow_travel'][1] * t]
    return {'base': base, 'depth': S['depth'][0] + S['depth'][1] * t, 'tip': tip, 'roll': S['roll'],
            'wrist': S['wrist'] * rising, 'tilt': S['tilt']}


def holds():
    """Every hold by name: its shape (sizes, focal), length, light, moves' poses and points. The empty hands' hold
    (`FISTS`) wears the blade's arm, eye and light, so the arm looks the same with nothing in it; it holds nothing, and
    its thumb closes on its fingers as the blade's does."""
    if not _HOLDS:
        with open(SPEC) as f:
            _HOLDS.update(json.load(f)['holds'])
        blade = _HOLDS['blade']
        _HOLDS[FISTS] = {**{k: blade[k] for k in ('shape', 'light', 'figure')},
                         'length': fphand.WRIST + fphand.KNUCKLES * blade['shape']['hand'],
                         'contacts': {'held': {RIGHT: {'thumb': 'fingers'}}},
                         'moves': {'run': [stride(k) for k in range(RUN_FRAMES)]}}
    return _HOLDS


def lit_at(name):
    """How far before the eye hold `name`'s light is measured (fprender.py `Eye.use`): its poses' median depth; the
    empty hands' at the blade's, whose light they wear, so the arm is lit as it is round the blade."""
    h = holds()['blade' if name == FISTS else name]
    return float(np.median([p['depth'] for frames in h['moves'].values() for p in frames]))


def hold_of(move):
    """The hold whose moves `move` is one of."""
    return next(name for name, h in holds().items() if move in h['moves'])


def _unit(v):
    v = np.asarray(v, dtype=np.float64)
    return v / max(np.linalg.norm(v), 1e-12)


def _grip_pose(K, F, thumb_in, bend=GRIP_THUMB):
    p = {'thumb_in': thumb_in, 'thumb_bend': bend}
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


def _close(H, gap, wrist=None, scan=False, bend=GRIP_THUMB):
    """Hand `H` closed on what `gap` measures (points -> how far outside it, the open hand clear of it), its wrist
    held at `wrist`'s joints (and any other joints held so): each finger closed until it touches (its first bone
    first, then the rest), then the thumb, bent `bend`, from its most open. With `scan`, for a hold whose corners a
    finger can catch on: each finger's knuckle tried from shut to bent back, its fold closed as far as clears there,
    the first that leaves its far bone touching kept (else the nearest); and the thumb closed from the most closed step
    it is clear at. Gives the joints and the posed hand."""
    v, R = H.v, H.rig
    pose = lambda K, F, ti=0.0: fphand.pose(v, R, {**(wrist or {}), **_grip_pose(K, F, ti, bend)})   # noqa: E731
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
    joints = {**(wrist or {}), **_grip_pose(K, F, ti, bend)}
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
        H = fparm.hand(k, fparm.GLOVE)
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
            short = -cell_gap(cell, (hand - pivot) @ to.T + at).min()
            if short <= 0.0:
                break
            at = at + np.array([0.0, short + 1e-5, 0.0])
        gap = lambda P: cell_gap(cell, (P - pivot) @ to.T + at)   # noqa: E731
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


def _normals(v, t):
    """Each vertex's outward normal, from the faces round it."""
    n = np.zeros_like(v)
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for k in range(3):
        np.add.at(n, t[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def over(P, Q, n):
    """How far each point of `P` lies outside the surface of points `Q` (normals `n`) nearest it, less than 0 in."""
    from scipy.spatial import cKDTree
    _, i = cKDTree(Q).query(P)
    return np.einsum('ij,ij->i', P - Q[i], n[i])


def _thumb_over(H, joints, under, gap):
    """Hand `H`'s thumb, its other joints `joints`, over the fingers' bones `under` (a mask): from shut, the most closed
    step it lies clear of them and of what `gap` measures at, then on until it touches. Gives the joints."""
    v, R = H.v, H.rig
    tip = links(R)[1]
    thumb = tip[1] | tip[2]

    def off(x):
        vp = fphand.pose(v, R, {**joints, 'thumb_in': x})
        return min(over(vp[thumb], vp[under], _normals(vp, H.t)[under]).min(), gap(vp[thumb]).min())
    x = next((x for x in np.arange(THUMB_SHUT, THUMB_OPEN - 1.0, -5.0) if off(x) >= 0.0), THUMB_OPEN)
    x = _bisect(lambda y: np.array([off(y[0]) >= 0.0]), x, min(x + 5.0, THUMB_SHUT), 1)[0]
    return {**joints, 'thumb_in': x}


def _hilt(S):
    """The right fist on the blade's hilt, in the blade's frame: laid as the round grip's fist lies (`grip`), the
    grip's way up the blade, slid down until it clears the ferrule under the guard, its palm pushed onto the grip, its
    fingers closed round the grip (`_close`) and the thumb over the index's and middle finger's bones until it touches
    them (`_thumb_over`). Gives the joints and the hand's place (points -> the blade's frame, the hand mirrored to the
    right)."""
    if 'hilt' not in _GRIPS:
        from scipy.spatial import ConvexHull
        import folding_blade
        E = {k: ConvexHull(np.asarray(c, dtype=np.float64)).equations for k, c in folding_blade.hilt_solids().items()}
        every = list(E.values())
        fist, a, d, mid = grip(S['hand'], S['grip_r'])   # the round grip's fist, and where its grip lies
        H = fparm.hand(S['hand'], fparm.GLOVE)
        v, R = H.v, H.rig
        z = -d
        y = _unit(np.array([0.0, -1.0, 0.0]) - z * -z[1])
        F = np.stack([np.cross(y, z), y, z]) * fparm.MIRROR[:, None]   # the hand's space into the blade's, mirrored
        rest = fphand.pose(v, R, fist) @ F.T
        fingers, _ = links(R)
        palm = (R['piece'] == 0) & (R['thumb']['w'][0] <= 0.5)
        face = F @ np.array([0.0, -1.0, 0.0])   # the way the palm faces
        at = -mid @ F.T + F @ np.array([0.0, 0.0, HILT_SLIDE])
        above = [E[k] for k in ('blade.ferrule', 'blade.guard')]
        held = [e for k, e in E.items() if k.startswith(folding_blade.SOLIDS['hilt'])]
        for _ in range(6):   # the open hand down the grip until it meets the ferrule, its palm onto the grip
            at = _push(rest[R['piece'] >= 0], at, above, np.array([0.0, 0.0, 1.0]))
            at = _push(rest[palm], at, held, face)
        gap = lambda P: solid_gap(every, P @ F.T + at)   # noqa: E731
        joints, _ = _close(H, gap, scan=True)
        under = np.any([fingers[i][b] for i in (0, 1) for b in (1, 2)], axis=0)
        _GRIPS['hilt'] = (_thumb_over(H, joints, under, gap), F, at)
    return _GRIPS['hilt']


def _empty(S):
    """The empty fist's joints, in the hand's own space: the fingers closed round a hilt `EMPTY_R` round that is not
    drawn (`grip`), the thumb over the index's and middle finger's bones until it touches them, clear of that hilt
    (`_thumb_over`), as the blade's fist is closed."""
    if 'empty' not in _GRIPS:
        joints, a, d, _ = grip(S['hand'], EMPTY_R)
        H = fparm.hand(S['hand'], fparm.GLOVE)
        fingers, _ = links(H.rig)
        under = np.any([fingers[i][b] for i in (0, 1) for b in (1, 2)], axis=0)
        _GRIPS['empty'] = _thumb_over(H, joints, under, lambda P: _off(P, a, d) - EMPTY_R)
    return _GRIPS['empty']


def _blade(S, pieces, pose):
    """The right arm on the blade's hilt (`_hilt`): the fist still, the forearm turned at the wrist by `lean` (toward
    the palm) and `swing` (toward the little finger)."""
    joints, F, at = _hilt(S)
    out = []
    for p in pieces:
        arm = 1.0 - p.rig['w_wrist']
        vp = fphand.pose(p.v, p.rig, joints)
        vp = fphand.turn(vp, p.rig['wrist'], [1.0, 0.0, 0.0], pose.get('lean', 0.0), arm)
        vp = fphand.turn(vp, p.rig['wrist'], [0.0, 1.0, 0.0], pose.get('swing', 0.0), arm)
        out.append((RIGHT, vp @ F.T + at, p.t, p.mat))
    return out


def _rifle_solids():
    """The rifle's solids the hands close on (photon_rifle.hold_solids) as half-spaces: each solid's rows (n, c),
    n . p + c <= 0 inside, in the rifle's working space."""
    if 'rifle' not in _GRIPS:
        from scipy.spatial import ConvexHull
        import photon_rifle
        _GRIPS['rifle'] = {k: [ConvexHull(np.asarray(c, dtype=np.float64)).equations for c in v]
                           for k, v in photon_rifle.hold_solids().items()}
    return _GRIPS['rifle']


def solid_gap(E, P):
    """How far each point lies outside the nearest of solids `E` (half-spaces), less than 0 inside: the furthest out
    of each solid's faces, never further than the point truly is."""
    return np.min([np.max(P @ e[:, :3].T + e[:, 3], axis=1) for e in E], axis=0)


def _push(P, t, E, way):
    """`t` moved along `way` until points `P` + `t` touch solids `E`."""
    for _ in range(40):
        off = solid_gap(E, P + t).min()
        if abs(off) < 1e-6:
            break
        t = t + off * way
    return t


def _thumb(H, gap, on, joints):
    """Hand `H`'s thumb, its other joints `joints`, closed on what `on` measures, clear of what `gap` measures: at each
    of its bends, closed from shut to the most closed step it is clear at, then on until it touches; the bend whose
    thumb then lies nearest kept. Gives the joints."""
    v, R = H.v, H.rig
    tip = links(R)[1]
    pose = lambda b, x: fphand.pose(v, R, {**joints, 'thumb_bend': b, 'thumb_in': x})   # noqa: E731
    clear = lambda b, x: all(gap(pose(b, x)[m]).min() >= 0.0 for m in tip)   # noqa: E731
    best = None
    for b in np.arange(THUMB_BENDS[0], THUMB_BENDS[1] + 1.0, 5.0):
        steps = [x for x in np.arange(THUMB_SHUT, THUMB_OPEN - 1.0, -5.0) if clear(b, x)]
        if not steps:
            continue
        x = _bisect(lambda x: np.array([clear(b, x[0])]), steps[0], min(steps[0] + 5.0, THUMB_SHUT), 1)[0]
        off = on(pose(b, x)[tip[2]]).min()
        if best is None or off < best[0]:
            best = (off, b, x)
    assert best, 'the thumb has no place clear of what the hand holds'
    return {**joints, 'thumb_bend': best[1], 'thumb_in': best[2]}


def _pad(H, i=0):
    """The vertex of hand `H` on finger `i`'s pad: on its last bone `PAD` along it, the furthest toward the palm."""
    F, k = H.rig[f'f{i}'], H.rig['k']
    L = [x * k for x in fphand.FINGER_LEN[i]]
    on = np.flatnonzero(F['on'])
    near = on[np.abs((H.v[on] - F['mcp']) @ F['way'] - (L[0] + L[1] + PAD * L[2])) < 0.003]
    return near[np.argmin(H.v[near, 1])]


def _pistol(S):
    """The right hand on the rifle's grip (`PISTOL`), in the rifle's working space: the web high on the grip's back
    under the receiver, the palm on its back, the middle, ring and little fingers round its front below the trigger's
    guard, the thumb round its far side, the index's pad on the trigger. The hand is turned and placed (its palm pushed
    onto the grip and up to the receiver, its index's knuckle as far ahead as its place), its fingers and thumb closed
    on the grip (`_close`), then its index closed from each knuckle until it touches, kept where its pad is nearest
    the trigger. Gives the joints and the hand's rotation and offset, the hand mirrored to the right first."""
    if 'pistol' in _GRIPS:
        return _GRIPS['pistol']
    import photon_rifle
    E = _rifle_solids()
    every = [e for k in ('grip', 'trigger', 'guard', 'receiver') for e in E[k]]
    H = fparm.hand(S['hand'], fparm.GLOVE)
    v, R = H.v, H.rig
    rake = math.radians(photon_rifle.RAKE)
    up = np.array([0.0, math.sin(rake), math.cos(rake)])
    t = math.radians(PISTOL['turn'])
    back = np.array([math.cos(t), -math.sin(t) * up[2], math.sin(t) * up[1]])   # the grip's right turned to its back
    across = np.cross(up, back)
    p = math.radians(PISTOL['pitch'])
    z = math.sin(p) * up + math.cos(p) * across
    Rot = np.stack([np.cross(back, z), back, z], axis=1)
    rest = (v * fparm.MIRROR) @ Rot.T
    palm = (R['piece'] == 0) & (R['thumb']['w'][0] <= 0.5)
    knuckle = (R['f0']['mcp'] * fparm.MIRROR) @ Rot.T
    at = -rest[palm].mean(axis=0) + 0.1 * back
    for _ in range(8):   # the palm on the grip and up to the receiver, the index's knuckle as far ahead as its place
        at = _push(rest[palm], at, E['grip'], -back)
        at = _push(rest[palm], at, E['receiver'], up)
        at = at + across * (PISTOL['knuckle'] - (knuckle + at)[1]) / across[1]
    at = _push(rest[palm], at, E['grip'], -back)
    at = _push(rest[palm], at, E['receiver'], up)
    place = lambda P: (P * fparm.MIRROR) @ Rot.T + at   # noqa: E731
    gap = lambda P: solid_gap(every, place(P))   # noqa: E731
    spread = {'index_spread': PISTOL['index'], **{f'{n}_spread': PISTOL['fingers'] for n in fphand.FINGERS[1:]}}
    joints = _thumb(H, gap, lambda P: solid_gap(E['grip'], place(P)), _close(H, gap, spread, scan=True)[0])
    on, pad = R['f0']['on'], _pad(H)
    best = None
    for K in np.arange(KNUCKLE_LEAST, KMAX + 1.0, 2.5):
        index = lambda F: {**joints, 'index_knuckle': K - fphand.CURL_KNUCKLE * F, 'index_curl': F}   # noqa: E731
        clear = lambda F: np.array([gap(fphand.pose(v, R, index(F[0]))[on]).min() >= 0.0])   # noqa: E731
        if not clear([0.0])[0]:
            continue
        F = _bisect(clear, 0.0, FMAX, 1)[0]
        off = solid_gap(E['trigger'], place(fphand.pose(v, R, index(F))[pad][None]))[0]
        if best is None or off < best[0]:
            best = (off, index(F))
    _GRIPS['pistol'] = (best[1], Rot, at)
    return _GRIPS['pistol']


def _rifle_right(S, h, pieces, upper):
    """The right hand on the rifle's grip (`_pistol`), the forearm turned at the wrist to leave the grip's back
    `arm_drop` degrees down from square to the grip, turned `grip_turn` about it; the upper arm on to the shoulder."""
    import photon_rifle
    joints, Rot, at = _pistol(S)
    rake = math.radians(photon_rifle.RAKE)
    up, front = np.array([0.0, math.sin(rake), math.cos(rake)]), np.array([0.0, math.cos(rake), -math.sin(rake)])
    side = fphand.turn(-front[None], np.zeros(3), up, S['grip_turn'], np.ones(1))[0]
    drop = math.radians(S['arm_drop'])
    arm = Rot.T @ (math.cos(drop) * side - math.sin(drop) * up)   # in the right hand's own space
    axis = np.cross([0.0, 0.0, -1.0], arm)
    deg = math.degrees(math.atan2(np.linalg.norm(axis), -arm[2]))
    wrist, k = np.array([0.0, 0.0, fphand.WRIST]), S['hand']
    # the turn done before the hand is mirrored to the right: about the mirrored axis, the other way
    lay = lambda v, w: fphand.turn(v, wrist, axis * fparm.MIRROR, -deg, w)   # noqa: E731
    bend = lambda v: 1.0 - fphand._smooth((v[:, 2] - (fphand.WRIST - fphand.WRIST_BLEND * k))   # noqa: E731
                                          / (2 * fphand.WRIST_BLEND * k))
    F3 = np.asarray(photon_rifle.FRAME)[:3, :3]
    M, to = F3 @ Rot, F3 @ at + np.asarray(h['points']['grip'], dtype=np.float64)
    put = lambda v: (v * fparm.MIRROR) @ M.T + to   # noqa: E731
    out = [(RIGHT, put(lay(fphand.pose(p.v, p.rig, joints), 1.0 - p.rig['w_wrist'])), p.t, p.mat) for p in pieces]
    if upper:
        elbow, near = _marks(lambda v: lay(v, bend(v)))
        back = lay(np.array([[0.0, 1.0, 0.0]]) + wrist, np.ones(1))[0] - wrist
        v, t = fparm.upper_arm(S, elbow, near, back, upper[0])
        out.append((RIGHT, put(v), t, upper[1]))
    return out


def _forestock(S, h):
    """The left hand round the rifle's forestock, its palm up the part's -X, its fingers turned `fore_turn` degrees
    from ahead toward the part's right, its wrist bent as `FORESTOCK_HAND` bends it: its palm's middle under the
    forestock's point, pushed up onto the guard under the shroud, then its fingers and thumb closed round the shroud
    (`_close`). Gives the joints, the hand's place (points -> points in the part's space) and the way the back of the
    hand faces there."""
    key = ('forestock', S['hand'], S['fore_turn'], tuple(h['points']['forestock']))
    if key not in _GRIPS:
        import photon_rifle
        held = FORESTOCK_HAND
        H = fparm.hand(S['hand'], fparm.GLOVE)
        posed = fphand.pose(H.v, H.rig, held)
        palm = H.rig['piece'] == 0
        turned = _kabsch(H.v[palm], posed[palm]) @ PALM_REST
        up = np.array([-1.0, 0.0, 0.0])
        t = math.radians(S['fore_turn'])
        f = _unit(np.array([0.0, -math.cos(t), math.sin(t)]) - up * (up @ np.array([0.0, -math.cos(t), math.sin(t)])))
        Q = np.stack([np.cross(up, f), up, f], axis=1) @ turned.T
        F3, grip = np.asarray(photon_rifle.FRAME)[:3, :3], np.asarray(h['points']['grip'], dtype=np.float64)
        E = _rifle_solids()
        E = E['shroud'] + E['receiver']
        centre = posed[palm].mean(axis=0)
        QW = F3.T @ Q   # the hand into the rifle's working space, where its solids are
        at = (np.asarray(h['points']['forestock'], dtype=np.float64) - grip) @ F3 - np.array([0.0, 0.0, 0.05])
        at = _push((posed[palm & (H.rig['thumb']['w'][0] <= 0.5)] - centre) @ QW.T, at, E, np.array([0.0, 0.0, 1.0]))
        gap = lambda P: solid_gap(E, (P - centre) @ QW.T + at) + FORESTOCK_PRESS   # noqa: E731
        _GRIPS[key] = (_close(H, gap, held, scan=True)[0], (centre, Q, at @ F3.T + grip), -(Q @ turned[:, 1]))
    joints, (centre, Q, at), back = _GRIPS[key]
    return joints, lambda v: (v - centre) @ Q.T + at, back


def _rifle_left(S, h, pieces, upper, under_load):
    """The left hand round the forestock (`_forestock`), or round the cell in a reload (`_cell_grip`), the upper arm
    on to the shoulder."""
    joints, put, back = (_cell_grip if under_load else _forestock)(S, h)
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
    elif name == FISTS:   # the arm is the part: the empty fist bent at the wrist as the stroke turns it, mirrored
        joints = {**_empty(S), 'wrist': pose['wrist'], 'tilt': pose['tilt']}
        out = [(RIGHT, fphand.pose(p.v, p.rig, joints) * fparm.MIRROR, p.t, p.mat) for p in pieces]
    else:
        sleeve = [(g, m) for g, m in garments if fparm.GARMENTS[g].cover == 'arm']
        upper = (fparm.upper_girth(S, sleeve), sleeve[0][1] if sleeve else 'skin') if sleeve or not garments else None
        load = np.asarray(pose.get('load', (0.0, 0.0, 0.0)), dtype=np.float64)
        out = _rifle_right(S, h, pieces, upper) + [(side, v + load, t, m) for side, v, t, m in _rifle_left(
            S, h, pieces, upper, move in h.get('load_moves', ()))]
    return [(side, v, t[:, ::-1] if side == RIGHT else t, m) for side, v, t, m in out]
