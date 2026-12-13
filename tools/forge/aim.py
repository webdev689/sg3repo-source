"""Aiming down the sights in first person: the rifle raised to the eye and seen along its top through the fitted
sight, the sight's aim point exactly at the screen's middle, so the page's aim and the picture agree to the pixel.
For each sight `<s>` (sights.py): `rifle_aim_in_<s>` (4 frames up from the ready), `rifle_aim_<s>` (1 at the sights)
and `rifle_aim_shot_<s>` (3: at the sights, the shot with its flash, settled).

The eye stands on the sight line, the sight's own distance behind it (sights.py `aimed`); a pose is solved from that
(`pose_of`), and the index's marks (`marks`) are read back off the same pose, in design-screen pixels."""
import math

import numpy as np

import fpheld
import fpstage
import photon_rifle
import sights

FRAMES = {'aim_in': 4, 'aim': 1, 'aim_shot': 3}
AIM_IN = tuple(round(t * t * (3 - 2 * t), 3) for t in (0.2, 0.4, 0.6, 0.8))   # each frame's share of the way up
# the shot: how far the rifle is thrust back toward the eye (metres) and its muzzle turned up (degrees) in each frame,
# and its flash
KICK = ((0.0, 0.0, 0.0), (0.02, 2.0, 1.0), (0.006, 0.6, 0.0))
# the part's ways onto the eye's when aimed: its +X (the belly) down, its +Y (the rifle's left) to the left, its +Z
# (the muzzle) straight ahead
TO_EYE = np.array([[0.0, -1.0, 0.0], [0.0, 0.0, 1.0], [-1.0, 0.0, 0.0]])


def names(sight):
    """The aim moves of `sight`, by kind."""
    return {kind: f'rifle_{kind}_{sight}' for kind in FRAMES}


def sight_of(move):
    """The sight an aim move aims with, or None for any other move."""
    for s in sights.NAMES:
        if move in names(s).values():
            return s
    return None


def grip():
    """The rifle's grip in the hold's part space: its own frame moved there."""
    return np.asarray(fpheld.holds()['rifle']['points']['grip'], dtype=np.float64)


def muzzle():
    return np.asarray(fpheld.holds()['rifle']['points']['muzzle'], dtype=np.float64)


def part_of(p):
    """A point of the rifle's working space in the hold's part space."""
    return np.asarray(sights.in_frame(p), dtype=np.float64) + grip()


def blend(a, b, k):
    """Pose `a` `k` of the way to pose `b`, key by key."""
    return {key: (a[key] + (b[key] - a[key]) * k if not isinstance(a[key], list)
                  else [x + (y - x) * k for x, y in zip(a[key], b[key])]) for key in a}


def _screen(P, S):
    return [float(fpstage.CX + S['focal'] * P[0] / P[1]), float(fpstage.CY - S['focal'] * P[2] / P[1])]


def pose_of(B, d, x, S, length):
    """The pose (fpstage.pose_matrix) laying the part's root at camera point `B`, its +Z along `d` and its +X along
    `x` (square to `d`)."""
    view = B + d * length * 0.5
    w = np.cross(d, view / np.linalg.norm(view))
    w /= np.linalg.norm(w)
    roll = math.degrees(math.atan2(float(x @ np.cross(d, w)), float(x @ w)))
    return {'base': _screen(B, S), 'depth': float(B[1]), 'tip': _screen(B + d * length, S), 'roll': roll,
            'flash': 0.0}


def aimed(sight, hold, back=0.0, rise=0.0):
    """The rifle aimed with `sight`, thrust `back` metres toward the eye and turned `rise` degrees up about it."""
    a = math.radians(rise)
    Q = np.array([[1.0, 0.0, 0.0], [0.0, math.cos(a), -math.sin(a)], [0.0, math.sin(a), math.cos(a)]]) @ TO_EYE
    B = Q @ -part_of(sights.aimed(sight)) - np.array([0.0, back, 0.0])
    return pose_of(B, Q[:, 2], Q[:, 0], hold['shape'], hold['length'])


def moves(hold):
    """Every aim move ({move: [pose]}) of the rifle's hold `hold`."""
    ready = hold['moves']['rifle_ready'][0]
    out = {}
    for s in sights.NAMES:
        at = aimed(s, hold)
        n = names(s)
        out[n['aim_in']] = [blend(ready, at, k) for k in AIM_IN]
        out[n['aim']] = [at]
        out[n['aim_shot']] = [{**aimed(s, hold, back, rise), 'flash': flash} for back, rise, flash in KICK]
    return out


def on_screen(pose, hold, points):
    """Part-space `points` at `pose`, in design-screen pixels: [(x, y)]."""
    S = hold['shape']
    M, _ = fpstage.pose_matrix(pose, S, hold['length'])
    u, v, _ = fpstage.project(np.asarray(points) @ M[:3, :3].T + M[:3, 3], S)
    return [(float(a) - fpstage.OX, float(b) - fpstage.OY) for a, b in zip(u, v)]


def _r(v):
    return round(v, 2)


def sight_marks(sight, pose, hold):
    """Where `sight` looks at `pose`: {'aim': [x, y]}, with the red dot's window or the optic's lens."""
    _, y, z = sights.aim_point(sight)
    s = sights.SIGHTS[sight]
    if 'window' in s:
        rx, rz = s['window']
        rim = [(sx * rx, y, z + sz * rz) for sx in (-1, 1) for sz in (-1, 1)]
    else:
        r = s.get('lens', 0.0)
        rim = [(r * math.cos(t), y, z + r * math.sin(t)) for t in np.linspace(0.0, 2 * math.pi, 24, endpoint=False)]
    (cx, cy), *ring = on_screen(pose, hold, [part_of(p) for p in [sights.aim_point(sight)] + rim])
    out = {'aim': [_r(cx), _r(cy)]}
    if 'window' in s:
        us, vs = [u for u, _ in ring], [v for _, v in ring]
        out['window'] = [_r(cx), _r(cy), _r((max(us) - min(us)) / 2), _r((max(vs) - min(vs)) / 2)]
    if 'lens' in s:
        out['lens'] = [_r(cx), _r(cy), _r(float(np.mean([math.hypot(u - cx, v - cy) for u, v in ring])))]
    return out


def _crosses(a, b, solid):
    """Whether the segment from `a` to `b` passes through the convex `solid` (half-spaces (n, d), n . p <= d)."""
    t0, t1 = 0.0, 1.0
    for n, d in solid:
        num, den = d - np.dot(n, a), np.dot(n, b - a)
        if abs(den) < 1e-12:
            if num < 0:
                return False
        elif den > 0:
            t1 = min(t1, num / den)
        else:
            t0 = max(t0, num / den)
    return t0 < t1 - 1e-9


def counter_marks(pose, hold):
    """The rifle's counter at `pose`: its glass's corners in design-screen pixels, [x0, y0, ..., x3, y3] (top left,
    top right, bottom right, bottom left), or None where the glass is behind the eye, turned from it, a corner hidden
    by the receiver's sides, or the glass off the screen."""
    corners, normal = photon_rifle.counter_glass()
    M, _ = fpstage.pose_matrix(pose, hold['shape'], hold['length'])
    P = np.array([part_of(c) for c in corners]) @ M[:3, :3].T + M[:3, 3]
    if P[:, 1].min() <= fpstage.CLIP or (M[:3, :3] @ np.asarray(sights.in_frame(normal))) @ P.mean(axis=0) >= 0:
        return None
    a, b, c = -M[:3, :3].T @ M[:3, 3] - grip()   # the eye in the frame, then back in the working space
    eye = np.array([-b, c, -a])
    if any(_crosses(np.asarray(p), eye, side) for p in corners for side in photon_rifle.counter_sides()):
        return None
    xy = on_screen(pose, hold, [part_of(c) for c in corners])
    (W, H), xs, ys = fpstage.SCREEN, [x for x, _ in xy], [y for _, y in xy]
    if max(xs) < 0 or min(xs) > W or max(ys) < 0 or min(ys) > H:
        return None
    return [_r(c) for p in xy for c in p]


def marks(move):
    """The index's marks of rifle move `move`, a list a frame each: `muzzle`, `counter`, and an aim move's sight
    marks."""
    hold = fpheld.holds()[fpheld.hold_of(move)]
    poses = hold['moves'][move]
    out = {'muzzle': [[_r(x), _r(y)] for x, y in (on_screen(p, hold, [muzzle()])[0] for p in poses)],
           'counter': [counter_marks(p, hold) for p in poses]}
    sight = sight_of(move)
    if sight:
        got = [sight_marks(sight, p, hold) for p in poses]
        for key in got[0]:
            out[key] = [g[key] for g in got]
    return out
