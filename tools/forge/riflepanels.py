"""The photon rifle's side panels (photon_rifle.py), drawn here in the paint's own looks rather than cut from it: on
each side of the stock, the receiver's front and the shroud, a run of off-white armour plates parted by seams raked
forward as the receiver's front corners are, each plate stepped, a raised field inset in its rim so its edge catches
a line of light, and bolted at two of its field's cut corners. The receiver's middle plate carries a dark label field
with a charge gauge of three lit bars, the shroud's front plate two orange hazard stripes, the stock's rear plate a
dark label field with an orange slash, each on its plate's field."""
import numpy as np

import weaponkit as wk

PREFIX = 'rifle.panel'   # every object made here: the paint leaves them in the looks they are made in
# where each run lies on the side (ahead, up), a convex outline, and where its seams part it along the receiver
STOCK = [(-0.294, 0.035), (-0.104, 0.035), (-0.104, 0.080), (-0.286, 0.080), (-0.294, 0.072)]
FRONT = [(0.104, 0.065), (0.33, 0.065), (0.346, 0.077), (0.346, 0.092), (0.104, 0.092)]
SHROUD = [(0.368, 0.065), (0.456, 0.065), (0.47, 0.077), (0.47, 0.092), (0.368, 0.092)]
SEAMS = {'stock': (-0.196,), 'front': (0.18, 0.262), 'shroud': (0.419,)}
RAKE = 0.6   # how far ahead a seam's top runs of its foot, a share of its height
GAP = 0.0016   # a seam's width, where the receiver shows between plates
# a plate's stand off the side and its field's over it (its face where the hand rests, 2 mm off), the rim round it
OUT, FIELD, RIM = 0.0014, 0.0006, 0.0025
CORNER = 0.006   # how far a field's corners are cut back where the bolts sit
BEVEL = 0.0007
# what each run's plates carry, rear to front: None, 'label' (a dark field and a charge gauge), 'hazard' (two
# stripes), 'slash' (a dark field and one stripe)
MARKS = {'stock': ('slash', None), 'front': (None, 'label', None), 'shroud': (None, 'hazard')}
LOOKS = {'painted': {'plate': 'photon_white', 'label': 'photon_navy', 'light': 'photon_light',
                     'stripe': 'photon_orange', 'bolt': 'photon_steel'},
         'made': {'plate': 'rifle_panel', 'label': 'rifle_screen', 'light': 'rifle_lit', 'stripe': 'rifle_accent',
                  'bolt': 'rifle_rail'}}


def _shear(poly, k):
    """Points (ahead, up) moved ahead by `k` times their height: a rake, or its undoing with -k."""
    return [(y + k * z, z) for y, z in poly]


def _clip(poly, lo, hi):
    """The part of convex `poly` between `lo` and `hi` ahead."""
    pts = list(poly)
    for keep, edge in ((lambda p: p[0] >= lo, lo), (lambda p: p[0] <= hi, hi)):
        out = []
        for i, p in enumerate(pts):
            q = pts[i - 1]
            if keep(p) != keep(q):
                t = (edge - q[0]) / (p[0] - q[0])
                out.append((edge, q[1] + t * (p[1] - q[1])))
            if keep(p):
                out.append(p)
        pts = out
    return pts


def plates(outline, seams):
    """`outline` parted at `seams` (where each crosses the outline's middle height) by seams raked forward."""
    mid = (min(z for _, z in outline) + max(z for _, z in outline)) / 2
    sheared = _shear(outline, -RAKE)
    ends = [-np.inf] + [s - RAKE * mid + d for s in seams for d in (-GAP / 2, GAP / 2)] + [np.inf]
    return [_shear(_clip(sheared, a, b), RAKE) for a, b in zip(ends[::2], ends[1::2])]


def inset(poly, d):
    """Convex `poly` shrunk by `d` on every side: each side moved in, each corner where its two sides meet."""
    p = np.asarray(poly, float)
    turn = np.sign(np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]))
    e = np.roll(p, -1, axis=0) - p
    e /= np.linalg.norm(e, axis=1, keepdims=True)
    a = p + np.stack([-e[:, 1], e[:, 0]], axis=1) * turn * d   # each side's start, moved in
    out = []
    for i in range(len(p)):   # side i-1 meets side i
        m = np.array([e[i - 1], -e[i]]).T
        t = np.linalg.solve(m, a[i] - a[i - 1])[0]
        out.append(tuple(a[i - 1] + e[i - 1] * t))
    return out


def cut_corners(poly, near, c):
    """`poly` with the corner nearest each point of `near` cut back `c` along both its edges."""
    pts = [np.asarray(p, float) for p in poly]
    for q in near:
        i = int(np.argmin([np.linalg.norm(p - q) for p in pts]))
        a, p, b = pts[i - 1], pts[i], pts[(i + 1) % len(pts)]
        pts[i:i + 1] = [p + (a - p) / np.linalg.norm(a - p) * c, p + (b - p) / np.linalg.norm(b - p) * c]
    return [tuple(p) for p in pts]


def _sides(name, outline, mat, under, out):
    """`outline` (ahead, up) laid from `under` to `out` off the middle on both sides."""
    return [wk.prism(f'{name}_{"lr"[s > 0]}', outline, min(s * under, s * out), max(s * under, s * out), mat, axis=0,
                     bevel=min(BEVEL, (out - under) / 3)) for s in (-1, 1)]


def _stripe(field, at, width, slant=RAKE * 1.6):
    """A stripe `width` wide across `field`, slanted forward `slant` of its height, `at` ahead of the field's back."""
    sheared = _shear(field, -slant)
    lo = min(y for y, _ in sheared) + at
    return _shear(_clip(sheared, lo, lo + width), slant)


def _marks(name, field, mark, looks, face):
    """What plate field `field` carries (MARKS), laid on it at `face` off the middle."""
    obs = []
    if mark in ('label', 'slash'):
        label = inset(field, 0.003)
        obs += _sides(f'{name}_label', label, looks['label'], face, face + 0.0004)
        if mark == 'label':
            (y0, z0), (y1, z1) = np.min(label, axis=0), np.max(label, axis=0)
            zm, h = (z0 + z1) / 2, (z1 - z0) * 0.32
            for k in range(3):   # the charge gauge: three bars, raked
                yc = y0 + (y1 - y0) * (0.3 + 0.2 * k)
                lean = RAKE * h
                bar = [(yc - 0.003 - lean, zm - h), (yc + 0.003 - lean, zm - h), (yc + 0.003 + lean, zm + h),
                       (yc - 0.003 + lean, zm + h)]
                obs += _sides(f'{name}_bar{k}', bar, looks['light'], face + 0.0004, face + 0.0007)
        else:
            obs += _sides(f'{name}_slash', _stripe(label, 0.03, 0.006), looks['stripe'], face + 0.0004,
                          face + 0.0007)
    elif mark == 'hazard':
        for k, at in enumerate((0.012, 0.024)):
            obs += _sides(f'{name}_stripe{k}', _stripe(field, at, 0.0055), looks['stripe'], face, face + 0.0004)
    return obs


def run(kind, outline, half, looks):
    """A run of plates of `kind` (SEAMS, MARKS) over `outline` on the sides `half` off the middle."""
    obs = []
    for k, (plate, mark) in enumerate(zip(plates(outline, SEAMS[kind]), MARKS[kind])):
        name = f'{PREFIX}_{kind}{k}'
        obs += _sides(name, plate, looks['plate'], half, half + OUT)
        (y0, z0), (y1, z1) = np.min(plate, axis=0), np.max(plate, axis=0)
        corners = [np.array((y0, z0)), np.array((y1, z1))]   # its foot's back and its top's front
        field = cut_corners(inset(plate, RIM), corners, CORNER)
        top = half + OUT + FIELD
        obs += _sides(f'{name}_field', field, looks['plate'], half + OUT, top)
        middle = np.mean(plate, axis=0)
        for j, c in enumerate(corners):   # a bolt in each cut corner
            at = c + (middle - c) / np.linalg.norm(middle - c) * 0.0058
            obs += _sides(f'{name}_bolt{j}', wk.circle(0.0016, 6, tuple(at)), looks['bolt'], half + OUT,
                          half + OUT + 0.0007)
        obs += _marks(name, field, mark, looks, top)
    return obs


def build(half, painted):
    """Every side panel, on sides `half` off the middle, in the paint's looks if `painted` (else the rifle's own)."""
    looks = LOOKS['painted' if painted else 'made']
    return run('stock', STOCK, half, looks) + run('front', FRONT, half, looks) + run('shroud', SHROUD, half, looks)
