"""The first-person hand: a left hand that opens and closes, one surface from distance fields.

The palm, the thumb and each finger are a distance field; their smooth union is meshed once by marching cubes, each
vertex the piece whose own field it lies nearest (`fused`). A pose bends the mesh by turning its vertices about their
joints, each by its share of the joint's angle where the bend blends, so a knuckle bends as skin does (`pose`).

The arm's space: the elbow at the origin, the forearm up +Z to the wrist at WRIST, the back of the hand +Y, the thumb
toward -X. Distances are metres at hand size 1; the arm grows the hand about the wrist (fparm.py)."""
import math

import numpy as np

WRIST = 0.27   # elbow to wrist
KNUCKLES = 0.088   # wrist to the middle finger's knuckle

# the fingers, index to little: across the knuckles, how far back each knuckle sits, each bone's length, each's girth
# and its fan from the middle (degrees about Y)
FINGERS = ('index', 'middle', 'ring', 'little')
FINGER_X = (-0.03, -0.0105, 0.0095, 0.028)
FINGER_BACK = (0.004, 0.0, 0.004, 0.014)
FINGER_LEN = ((0.042, 0.025, 0.021), (0.046, 0.029, 0.023), (0.043, 0.027, 0.022), (0.034, 0.02, 0.019))
FINGER_R = (0.0119, 0.0123, 0.0118, 0.0105)
FINGER_FAN = (-3.0, -1.0, 1.0, 4.0)
SPREAD_SHARE = (-1.5, -0.5, 0.5, 1.5)   # each finger's share of the pose's `spread`
DIP_SHARE = 0.75                        # the last joint bends this share of the middle one's angle
# the thumb: its root in the palm by the wrist, its way at rest (out, forward, a little under the palm), its bones
THUMB_ROOT = (-0.022, -0.01, 0.012)
THUMB_WAY = (-0.62, -0.25, 0.75)
THUMB_LEN = (0.04, 0.031, 0.027)
THUMB_R = (0.019, 0.0162, 0.0145)
THUMB_TOWARD = (0.5, -0.8, 0.2)         # the way its bend curls it: across the palm and under it
BLEND = (0.008, 0.006, 0.005)           # how far each side of a knuckle, middle joint and last joint a bend blends
KNUCKLE_SKIN = 2.0                      # a knuckle bends across this many times as wide a band
WRIST_BLEND = 0.014
WEB = 0.008    # how wide the thumb's root blends into the palm
JOIN = 0.005   # how wide each finger's root blends into the hand
ARM_BLEND = 0.01   # and the hand into the forearm
CURL_KNUCKLE = 0.35   # the share of a finger's own curl its knuckle takes
PIECES = ('palm', 'f0', 'f1', 'f2', 'f3')   # a vertex's piece; -1 is the forearm's
# a pose's joints, degrees: the knuckles and middle joints bent toward the palm, the fingers fanned apart, the thumb
# turned under the palm and bent, the wrist bent toward the palm and toward the little finger; a finger may add its
# own `<finger>_curl`, `<finger>_knuckle` and `<finger>_spread` (toward the little finger)
JOINTS = ('knuckle', 'fold', 'spread', 'thumb_in', 'thumb_bend', 'wrist', 'tilt')


def _unit(v):
    v = np.asarray(v, dtype=np.float64)
    return v / np.linalg.norm(v)


def _fan(deg):
    a = math.radians(deg)
    return np.array([math.sin(a), 0.0, math.cos(a)])


def _knuckle(i):
    return np.array([FINGER_X[i], -0.002, WRIST + KNUCKLES - FINGER_BACK[i]])


def _gauss(s, at, width):
    return np.exp(-0.5 * ((s - at) / width) ** 2)


def _rounded(s, end, r):
    """How much of a tube's girth is left toward its rounded end at `end`, over its last `r`: a quarter circle."""
    t = np.clip((s - (end - r)) / r, 0.0, 1.0)
    return np.sqrt(np.maximum(1.0 - t * t, 0.0)) * 0.97 + 0.03


def _finger_profile(i, long=1.0, slim=1.0):
    """A finger by numbers: its rings' places along it, their half widths, half heights and the lift of their backs
    (each joint a rounded bump with a slight waist past it), and how far its middle drops below its line."""
    r, (L1, L2, L3) = FINGER_R[i] * slim, (x * long for x in FINGER_LEN[i])
    end = L1 + L2 + L3
    s = np.concatenate([np.linspace(-0.02, end - 0.9 * r, 44),
                        end - 0.9 * r + 0.9 * r * np.sin(np.linspace(0.08, 1.0, 10) * np.pi / 2)])
    g = (np.interp(s, [-0.02, -0.008, 0.0, L1, L1 + L2, end], [0.9, 1.04, 1.04, 0.95, 0.89, 0.84])
         + 0.07 * _gauss(s, 0.0, 0.004) + 0.045 * _gauss(s, L1, 0.0035) + 0.035 * _gauss(s, L1 + L2, 0.003)
         - 0.035 * _gauss(s, L1 + 0.008, 0.003) - 0.03 * _gauss(s, L1 + L2 + 0.006, 0.0025))
    w = r * g * _rounded(s, end, 0.9 * r)
    lift = r * (0.3 * _gauss(s, 0.0, 0.005) + 0.14 * _gauss(s, L1, 0.004) + 0.1 * _gauss(s, L1 + L2, 0.0035))
    return s, w, 0.82 * w, lift, 0.05 * r


def _superellipse(x, y, w, wl, h, hb, power):
    """How far outside a superellipse section a point (x, y) lies, about in metres."""
    W = np.where(x > 0, w, wl)
    H = np.where(y > 0, h, hb)
    rho = (np.abs(x / W) ** power + np.abs(y / H) ** power) ** (1.0 / power)
    return (rho - 1.0) * np.minimum(W, H)


def _finger_field(P, i, long=1.0, slim=1.0):
    """A finger's distance field: its rings swept along its line."""
    s, w, h, lift, drop = _finger_profile(i, long, slim)
    a, way = _knuckle(i), _fan(FINGER_FAN[i])
    up = _unit(np.array([0.0, 1.0, 0.0]) - way * way[1])
    side = np.cross(up, way)
    q = P - a
    t = q @ way
    W, H, Hb = np.interp(t, s, w), np.interp(t, s, h + lift), np.interp(t, s, h)
    d = _superellipse(q @ side, q @ up + drop, W, W, H, Hb, 2.6)
    return np.maximum(d, np.maximum(s[0] - t, t - s[-1]))


def _palm_field(P):
    """The palm's: a broad flat slab, squarer than round, widening from the wrist to the knuckles and thinning, its
    back gently domed, the thumb's pad full on its side, rounded off where the fingers leave it."""
    z = P[:, 2] - WRIST
    u = z / KNUCKLES
    roll = _rounded(u, 1.0 - 0.01 / KNUCKLES, 0.3)
    w = np.interp(u, [-0.3, 0.0, 0.35, 0.7, 1.0], [0.029, 0.031, 0.04, 0.044, 0.045]) * (0.72 + 0.28 * roll)
    wl = w + 0.007 * _gauss(u, 0.35, 0.2)
    h = np.interp(u, [-0.3, 0.0, 0.6, 1.0], [0.021, 0.021, 0.017, 0.016]) * (0.3 + 0.7 * roll)
    h = h + 0.004 * _gauss(u, 0.55, 0.3) * np.clip(1.0 - (P[:, 0] / w) ** 2, 0.0, 1.0)
    hb = h + 0.004 * _gauss(u, 0.45, 0.25)
    d = _superellipse(P[:, 0], P[:, 1], w, wl, h, hb, 3.2)
    return np.maximum(d, np.maximum(-0.024 - z, z - (KNUCKLES - 0.01)))


def _thumb_field(P):
    """The thumb's: a tapered tube from a broad root in the heel of the hand to a rounded tip."""
    a = np.array([THUMB_ROOT[0], THUMB_ROOT[1], WRIST + THUMB_ROOT[2]])
    d = _unit(THUMB_WAY)
    up = np.array([-0.55, 0.8, 0.0])
    up = _unit(up - d * (up @ d))
    side = np.cross(up, d)
    Lm, Lp, Ld = THUMB_LEN
    end = Lm + Lp + Ld
    q = P - a
    s = q @ d
    sc = np.clip(s, -0.014, end)
    g = np.interp(sc, [-0.014, 0.012, Lm, Lm + Lp, end], [1.25, 1.18, 0.9, 0.82, 0.76]) + 0.05 * _gauss(sc, Lm, 0.004)
    w = THUMB_R[0] * g * np.maximum(_rounded(sc, end, 0.012), 0.08)
    h = 0.85 * w + THUMB_R[0] * (0.12 * _gauss(sc, Lm, 0.005) + 0.1 * _gauss(sc, Lm + Lp, 0.004)) * (q @ up > 0)
    dd = _superellipse(q @ side, q @ up, w, w, h, 0.85 * w, 2.2)
    return np.maximum(dd, np.maximum(-0.014 - s, s - end))


def smin(a, b, k):
    """A smooth union of two distance fields, blended within `k`: no seam where one grows from the other."""
    h = np.clip(k - np.abs(a - b), 0.0, None) / k
    return np.minimum(a, b) - h * h * k / 4.0


def _smooth(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3.0 - 2.0 * x)


_FUSED = {}


def fused(grow=0.0, arm=None, key=None, res=0.002):
    """The hand as one surface, `grow` metres proud of the skin (a glove's), the fingers apart so a groove stays
    between them: (vertices, triangles, each vertex's piece). `arm`, (a field the hand grows from, the lowest height
    it reaches), is the forearm, its vertices piece -1, cached under `key`. Meshed once a process."""
    cache = (grow, key, res)
    if cache not in _FUSED:
        from skimage.measure import marching_cubes
        reach = max(sum(FINGER_LEN[i]) for i in range(4))
        top = WRIST - 0.03
        low = top - res * math.ceil((top - arm[1]) / res) if arm else top   # on the hand's own grid
        lo = np.array([-0.1, -0.07, low])
        hi = np.array([0.075, 0.045, WRIST + KNUCKLES + reach + 0.012])

        def fields(P):
            hand = smin(_palm_field(P), _thumb_field(P), WEB)
            each = [hand] + [_finger_field(P, i) for i in range(4)]
            f = smin(hand, np.min(each[1:], axis=0), JOIN)
            if arm:
                each.append(arm[0](P))
                f = smin(f, each[-1], ARM_BLEND)
            return f - grow, np.stack(each)
        n = np.ceil((hi - lo) / res).astype(int) + 1
        X, Y, Z = np.meshgrid(*[lo[i] + np.arange(n[i]) * res for i in range(3)], indexing='ij')
        f = fields(np.stack([X.ravel(), Y.ravel(), Z.ravel()], axis=1))[0].reshape(n)
        v, t, _, _ = marching_cubes(f, 0.0, spacing=(res, res, res))
        v = v + lo
        c = v[t].mean(axis=1)   # its faces turned to face out: the field rises outward
        nrm = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
        if np.mean(fields(c + nrm * 1e-3)[0] > fields(c)[0]) < 0.5:
            t = t[:, ::-1]
        piece = np.argmin(fields(v)[1], axis=0)
        _FUSED[cache] = (v.astype(np.float64), t.astype(np.int64), np.where(piece == 5, -1, piece).astype(np.int64))
    return _FUSED[cache]


def rig(v, piece, hand_k):
    """Each vertex's place on its piece's bones, from the rest mesh `v` (the arm's space, the hand grown `hand_k`
    about the wrist) and each vertex's piece: what `pose` turns. Each knuckle bends across a wide band, and the palm's
    end over it follows it as skin does. The thumb is the palm piece's, as far as a vertex lies past its root and near
    its line, so the web stretches as it turns."""
    wrist = np.array([0.0, 0.0, WRIST])
    grow = lambda p: wrist + (np.asarray(p) - wrist) * hand_k   # noqa: E731
    out = {'piece': piece, 'k': hand_k, 'wrist': wrist,
           'w_wrist': _smooth((v[:, 2] - (WRIST - WRIST_BLEND * hand_k)) / (2 * WRIST_BLEND * hand_k))}
    k0 = KNUCKLE_SKIN * BLEND[0] * hand_k
    for i in range(4):
        d = _fan(FINGER_FAN[i])
        a = grow(_knuckle(i))
        s = (v - a) @ d
        L1, L2, _ = (x * hand_k for x in FINGER_LEN[i])
        b1, b2 = BLEND[1] * hand_k, BLEND[2] * hand_k
        out[f'f{i}'] = {'on': piece == i + 1, 'way': d, 'mcp': a, 'pip': a + d * L1, 'dip': a + d * (L1 + L2),
                        'w': [_smooth((s + k0) / (2 * k0)), _smooth((s - L1 + b1) / (2 * b1)),
                              _smooth((s - L1 - L2 + b2) / (2 * b2))]}
    d = _unit(THUMB_WAY)
    a = grow([THUMB_ROOT[0], THUMB_ROOT[1], WRIST + THUMB_ROOT[2]])
    s = (v - a) @ d
    across = np.linalg.norm((v - a) - np.outer(s, d), axis=1)
    thumb = (piece == 0) * _smooth((s + 0.004 * hand_k) / (0.02 * hand_k)) \
        * _smooth((0.03 * hand_k - across) / (0.012 * hand_k))
    palm = (piece == 0) * (1.0 - thumb)
    near = np.array([np.exp(-0.5 * ((v[:, 0] - out[f'f{i}']['mcp'][0]) / (0.0095 * hand_k)) ** 2) for i in range(4)])
    share = near / np.maximum(near.sum(axis=0), 1e-9)
    for i in range(4):
        F = out[f'f{i}']
        F['palm'] = palm * share[i] * _smooth(((v - F['mcp']) @ F['way'] + k0) / (2 * k0))
    Lm, Lp, _ = (x * hand_k for x in THUMB_LEN)
    b = BLEND[1] * hand_k
    out['thumb'] = {'on': thumb > 0, 'way': d, 'cmc': a, 'mcp': a + d * Lm, 'ip': a + d * (Lm + Lp),
                    'w': [thumb, thumb * _smooth((s - Lm + b) / (2 * b)), thumb * _smooth((s - Lm - Lp + b) / (2 * b))]}
    return out


def turn(v, pivot, axis, deg, w):
    """`v` turned about `axis` through `pivot`, each vertex by its weight `w` of `deg` degrees (Rodrigues')."""
    if not deg:
        return v
    a = np.radians(deg) * w
    k = _unit(axis)
    p = v - pivot
    c, s = np.cos(a)[:, None], np.sin(a)[:, None]
    return pivot + p * c + np.cross(k, p) * s + k * (p @ k)[:, None] * (1.0 - c)


def pose(v, R, P):
    """The rest mesh `v` bent to pose `P` (degrees by joint) by rig `R`: each finger's last, middle and first
    knuckles, the thumb's joints and its turn under the palm, then the wrist, each about its pivot at rest."""
    out = v.copy()
    get = lambda n: float(P.get(n, 0.0))   # noqa: E731
    knuckle, fold, spread = get('knuckle'), get('fold'), get('spread')
    for i, name in enumerate(FINGERS):
        F = R[f'f{i}']
        on = F['on']
        own, own_k = get(f'{name}_curl'), get(f'{name}_knuckle')
        flex = np.cross([0.0, 1.0, 0.0], F['way'])   # a finger's bend takes it toward the palm (-Y)
        bend = knuckle + CURL_KNUCKLE * own + own_k
        if on.any():
            x = out[on]
            x = turn(x, F['dip'], flex, (fold + own) * DIP_SHARE, F['w'][2][on])
            x = turn(x, F['pip'], flex, fold + own, F['w'][1][on])
            x = turn(x, F['mcp'], flex, bend, F['w'][0][on])
            out[on] = turn(x, F['mcp'], [0.0, 1.0, 0.0], spread * SPREAD_SHARE[i] + get(f'{name}_spread'),
                           F['w'][0][on])
        skin = F['palm'] > 0
        out[skin] = turn(out[skin], F['mcp'], flex, bend, F['palm'][skin])
    T = R['thumb']
    on = T['on']
    if on.any():
        x = out[on]
        bend = np.cross(T['way'], _unit(THUMB_TOWARD))
        x = turn(x, T['ip'], bend, get('thumb_bend') * 0.9, T['w'][2][on])
        x = turn(x, T['mcp'], bend, get('thumb_bend'), T['w'][1][on])
        out[on] = turn(x, T['cmc'], [0.0, 0.0, 1.0], get('thumb_in'), T['w'][0][on])
    out = turn(out, R['wrist'], [1.0, 0.0, 0.0], get('wrist'), R['w_wrist'])
    return turn(out, R['wrist'], [0.0, 1.0, 0.0], get('tilt'), R['w_wrist'])
