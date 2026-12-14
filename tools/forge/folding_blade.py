"""The folding blade: a long two-hand hilt, a squared guard and an emitter collar, and a slightly curved single-edged
blade of five segments that telescope into the hilt; drawn, an element of crimson light round the whole blade.
Each part is made at the size a maker would make it: its edges rounded so they catch the light, a finned pommel over the
cell and a hex bolt closing it, the guard's bolts and vents, heat-sink fins round the emitter, a fuller down each flat.

The blade's frame is the held blade's (the forge's): the right fist's middle at the origin, the blade along +Z, its
edge along +X. The blade runs on one arc (`ARC`), so a fold is each segment slid along it into the one behind.
Its state is two shares: `t` how far it is unfolded (0 in the hilt, 1 out, the root segment first) and `u` how far
the element is lit from the guard (0 dark, 1 to the tip). The draw runs t to 1 then u to 1; the holster the reverse."""
import math

import numpy as np

from mathx import Matrix
import weaponkit as wk

# the hilt, metres along the blade's line from the fist's middle
POMMEL = (-0.245, -0.226)
GRIP = (-0.226, 0.018)
GUARD = (0.030, 0.040)
COLLAR = (0.040, 0.070)
MOUTH = 0.070
LEFT_FIST = -0.10   # the left fist below the right on a two-hand hold
# the blade: its point as far from the fist as the forge's blade reach, so every blow lands where the blade's keys
# were laid out for
REACH = 1.045
SEGMENTS = 5
OVERLAP = 0.03       # each segment runs this far back into the one behind, fully out
ARC = 15.0           # the blade's bend: the radius of its arc, metres (about 2 cm of curve over its length)
WIDTH = (0.034, 0.027)   # edge to spine at the guard and before the point
THICK = (0.0076, 0.0052)
NEST = 0.045         # each segment this share narrower than the one behind, so it slides inside it
FULLER = (0.14, 0.40, 0.16)   # the groove down each flat: from and to this share of the width from the spine, and
# its depth as a share of the thickness
B_HILT = 0.0012      # the hilt's edges rounded this much (the thin pieces less): under a fist, within its hold's fit
POINT = 0.075        # the point's run, where the edge rises to meet the spine
# the element: how far its sheath reaches past the blade on the edge's side, the spine's, over each flat, and past the
# point; wide enough to read as a glowing blade at game size and in the inventory's smallest slot
SHEATH = {'edge': 0.016, 'spine': 0.010, 'flat': 0.016, 'point': 0.035}
BAND = 0.2   # the brighter band runs this share of the blade's width in from its edge, on to the sheath's edge
RIM = 0.45   # the brightest rim: the sheath's outer edge from this share of its reach past the edge
PIECE = 0.06         # the element is lit piece by piece along the blade, each this long


# the solid a hand holds by name (what a hold's contacts name): the objects whose names begin so
SOLIDS = {'hilt': ('blade.grip', 'blade.wrap', 'blade.ferrule')}
# the blade's looks: a slate grip, gunmetal fittings, a void blade, its element ember light
M = {'fitting': 'blade_fitting', 'guard': 'blade_guard', 'grip': 'blade_grip', 'wrap': 'blade_wrap',
     'mouth': 'blade_mouth', 'blade': 'blade_steel', 'emitter': 'blade_emitter', 'sheath': 'element',
     'band': 'element_band', 'rim': 'element_rim', 'tip': 'element_tip'}
# each takes the light as a gun's metal or its stock does (wk.finish_of), but the mouth, a dark bore
FINISH = {'blade_mouth': 'bore'}
# the element's light, which the page may colour as it likes (strips.py `TONES`): its emitter, sheath, band, rim, tip
ELEMENT = tuple(M[k] for k in ('emitter', 'sheath', 'band', 'rim', 'tip'))
for _name, (_ramp, _step, _rough, _metal, _glow) in {
        'blade_fitting': ('gunmetal', 7, 0.4, 0.7, False), 'blade_guard': ('gunmetal', 5, 0.4, 0.7, False),
        'blade_grip': ('slate', 3, 0.85, 0.0, False), 'blade_wrap': ('slate', 6, 0.8, 0.0, False),
        'blade_mouth': ('void', 2, 0.5, 0.0, False), 'blade_steel': ('void', 4, 0.35, 0.6, False),
        'blade_emitter': ('ember', 9, 0.5, 0.0, True), 'element': ('ember', 9, 0.5, 0.0, True),
        'element_band': ('ember', 11, 0.5, 0.0, True), 'element_rim': ('ember', 13, 0.5, 0.0, True),
        'element_tip': ('ember', 13, 0.5, 0.0, True)}.items():
    wk.look(_name, _ramp, _step, _rough, _metal, glow=_glow, tone='element' if _name in ELEMENT else None,
            finish=FINISH.get(_name, wk.finish_of(_metal, _glow)))


def length():
    return REACH - MOUTH


def seg_len():
    """Each segment's length: the five, overlapping, reach from the mouth to the point."""
    return (length() + (SEGMENTS - 1) * OVERLAP) / SEGMENTS


def centre():
    """The arc's middle in the frame: the blade leaves the mouth along +Z and bends toward -X."""
    return np.array([-ARC, 0.0, MOUTH])


def on_arc(s):
    """The point `s` metres along the arc from the mouth, the way along it, and the way to the edge."""
    a = s / ARC
    p = np.array([-ARC * (1.0 - math.cos(a)), 0.0, MOUTH + ARC * math.sin(a)])
    return p, np.array([-math.sin(a), 0.0, math.cos(a)]), np.array([math.cos(a), 0.0, math.sin(a)])


def _width(s):
    k = min(max(s / (length() - POINT), 0.0), 1.0)
    w = WIDTH[0] + (WIDTH[1] - WIDTH[0]) * k
    tip = length() - s
    if tip < POINT:   # the edge sweeps up to the spine at the point
        w *= math.sqrt(max(tip, 0.0) / POINT) * 0.97 + 0.03
    return w


def _thick(s):
    k = min(max(s / length(), 0.0), 1.0)
    return THICK[0] + (THICK[1] - THICK[0]) * k


def _section(s, scale):
    """The blade's cross-section at `s`: its spine flat, a fuller down each flat, a ridge a little toward the edge,
    the edge keen; (across to the edge, through the flat) about the arc, the spine kept on its line so the edge alone
    sweeps up at the point, where the fuller runs out."""
    w, t = _width(s) * scale, _thick(s) * scale
    spine = -WIDTH[0] / 2 * scale
    a, b, d = FULLER
    d *= min(max((length() - POINT - s) / POINT, 0.0), 1.0)
    side = [(spine + a * w, 1.0), (spine + (a + 0.06) * w, 1.0 - 2 * d), (spine + (b - 0.06) * w, 1.0 - 2 * d),
            (spine + b * w, 1.0), (spine + 0.6 * w, 1.0)]
    return ([(spine, -t / 2)] + [(x, -k * t / 2) for x, k in side] + [(spine + w, 0.0)] +
            [(x, k * t / 2) for x, k in side[::-1]] + [(spine, t / 2)])


def _ring(s, outline):
    p, _, n = on_arc(s)
    return [tuple(p + n * x + np.array([0.0, y, 0.0])) for x, y in outline]


def _segment(k):
    """Segment `k` (0 at the hilt) laid fully out."""
    L, P = seg_len(), seg_len() - OVERLAP
    a, b = k * P, k * P + L
    if k == SEGMENTS - 1:
        b = length()
    scale = 1.0 - NEST * k
    ss = list(np.linspace(a, b, max(3, int((b - a) / 0.02) + 1)))
    rings = [_ring(s, _section(s, scale)) for s in ss]
    return wk.loft(f'blade.seg{k}', rings, M['blade'])


def _scale_at(s):
    """The scale of the segment whose outside shows at `s` with the blade out: where two overlap, the one behind."""
    P = seg_len() - OVERLAP
    k = min(int(s // P), SEGMENTS - 1)
    if k > 0 and s - k * P < OVERLAP:
        k -= 1
    return 1.0 - NEST * k


def _hexagon(x0, x1, h, b0, b1):
    """A cross-section `x0` to `x1` across and `h` either side of the flat, its ends bevelled `b0` and `b1`."""
    return [(x0, 0.0), (x0 + b0, h), (x1 - b1, h), (x1, 0.0), (x1 - b1, -h), (x0 + b0, -h)]


def _sheath_section(s, part):
    """The element's cross-section at `s`: the sheath round the blade, the band along its edge, or the rim on its edge;
    each a hair prouder than the one under it, so from the flat the brighter shows over the darker."""
    sc = _scale_at(s)
    w, t = _width(s) * sc, _thick(s) * sc
    spine = -WIDTH[0] / 2 * sc
    edge = spine + w
    h, e = t / 2 + SHEATH['flat'], SHEATH['edge']
    if part == 'sheath':
        return _hexagon(spine - SHEATH['spine'], edge + e, h, 0.6 * h, 0.6 * h)
    if part == 'band':
        return _hexagon(edge - BAND * w, edge + e + 0.0005, h + 0.0005, 0.0005, 0.6 * h)
    return _hexagon(edge + RIM * e, edge + e + 0.001, h + 0.001, 0.0005, 0.6 * h)


def _element():
    """The element in pieces along the blade, each its sheath, band and rim, lit one after another from the guard; and
    its tip, a point of light closing the sheath past the blade's point."""
    obs = []
    n = int(math.ceil(length() / PIECE))
    for i in range(n):
        a, b = i * length() / n, (i + 1) * length() / n
        ss = list(np.linspace(a, b, 4))
        for part in ('sheath', 'band', 'rim'):
            rings = [_ring(s, _sheath_section(s, part)) for s in ss]
            ob = wk.loft(f'blade.element{i:02d}_{part}', rings, M[part])
            ob['arc'] = (a + b) / 2
            obs.append(ob)
    end = _sheath_section(length(), 'sheath')
    p, way, n_ = on_arc(length())
    mid = (min(x for x, _ in end) + max(x for x, _ in end)) / 2
    base = _ring(length(), end)
    pts = base + [tuple(p + n_ * mid + way * SHEATH['point'])]
    k = len(base)
    ob = wk.mesh('blade.element_tip', pts, [tuple(range(k))[::-1]] + [(i, (i + 1) % k, k) for i in range(k)],
                   M['tip'])
    ob['arc'] = length()
    obs.append(ob)
    return obs


def _hilt_pieces():
    """The hilt's pieces, each a prism along the blade's line: (name, its section, its bottom and top, its look)."""
    grip = wk.chamfered(0.031, 0.025, 0.007)
    out = [('blade.pommel', wk.chamfered(0.032, 0.026, 0.008), *POMMEL, M['fitting']),
           ('blade.pommel_cap', wk.chamfered(0.026, 0.020, 0.006), POMMEL[0] - 0.006, POMMEL[0], M['fitting']),
           ('blade.grip', grip, *GRIP, M['grip'])]
    wrap = wk.chamfered(0.0335, 0.0275, 0.008)
    for k, z in enumerate(np.arange(GRIP[0] + 0.02, GRIP[1] - 0.012, 0.024)):
        if abs(z - LEFT_FIST - 0.05) < 0.012:   # the band between the hands is a fitting
            continue
        out.append((f'blade.wrap{k}', wrap, z, z + 0.009, M['wrap']))
    band = wk.chamfered(0.035, 0.029, 0.008)
    collar = wk.chamfered(0.044, 0.030, 0.009)
    z0, z1 = COLLAR
    return out + [('blade.band', band, LEFT_FIST + 0.04, LEFT_FIST + 0.055, M['fitting']),
                  ('blade.ferrule', band, GRIP[1] - 0.004, GUARD[0], M['fitting']),
                  ('blade.guard', wk.chamfered(0.074, 0.046, 0.012), *GUARD, M['guard']),
                  ('blade.collar', collar, z0, z0 + 0.010, M['fitting']),
                  ('blade.emitter', wk.chamfered(0.042, 0.028, 0.009), z0 + 0.010, z0 + 0.018, M['emitter']),
                  ('blade.collar_top', collar, z0 + 0.018, z1 - 0.004, M['fitting']),
                  ('blade.mouth', wk.chamfered(0.038, 0.016, 0.005), z1 - 0.004, z1, M['mouth'])]


def _details():
    """What the hilt carries beyond its pieces, clear of the fists: fins round the pommel over the cell and a hex bolt
    closing its cap, bolts through the guard and a vent in each of its ends, heat-sink fins round the emitter's
    collar; each (name, section, bottom, top, look, axis, its edges' rounding)."""
    fin = wk.chamfered(0.038, 0.032, 0.010)
    out = [(f'blade.pommel_fin{k}', fin, z, z + 0.0016, M['fitting'], 2, 0.0005)
           for k, z in enumerate(np.arange(POMMEL[0] + 0.0025, POMMEL[1] - 0.002, 0.004))]
    cap = POMMEL[0] - 0.006
    out.append(('blade.pommel_bolt', wk.circle(0.0042, 6), cap - 0.0016, cap, M['guard'], 2, 0.0004))
    for s in (-1, 1):
        y = s * 0.023
        for x in (-0.026, 0.026):
            out.append((f'blade.guard_bolt{"lr"[x > 0]}{"ab"[s > 0]}', wk.circle(0.0021, 8, (x, sum(GUARD) / 2)),
                        min(y, y + s * 0.0007), max(y, y + s * 0.0007), M['fitting'], 1, 0.0003))
        out.append((f'blade.guard_vent{"lr"[s > 0]}', [(-0.010, GUARD[0] + 0.0025), (0.010, GUARD[0] + 0.0025),
                                                     (0.010, GUARD[1] - 0.0025), (-0.010, GUARD[1] - 0.0025)],
                    min(s * 0.0365, s * 0.0375), max(s * 0.0365, s * 0.0375), M['mouth'], 0, 0.0))
    sink = wk.chamfered(0.050, 0.036, 0.011)
    out += [(f'blade.collar_fin{k}', sink, z, z + 0.0014, M['fitting'], 2, 0.0004)
            for k, z in enumerate((COLLAR[0] + 0.0015, COLLAR[0] + 0.0045, COLLAR[0] + 0.0075))]
    return out


def hilt():
    """The hilt alone, as it is worn: a finned pommel and its bolted cap, the grip wrapped (raised bands for its wrap),
    gunmetal ferrules, a squared guard, bolted and vented, and the emitter collar, finned, with its lit ring, the
    blade's mouth at its top; every edge rounded, so it catches the light."""
    pieces = [wk.prism(name, outline, z0, z1, mat, axis=2, bevel=min(B_HILT, (z1 - z0) / 5))
              for name, outline, z0, z1, mat in _hilt_pieces()]
    return pieces + [wk.prism(name, outline, a, b, mat, axis=axis, bevel=bevel)
                     for name, outline, a, b, mat, axis, bevel in _details()]


def hilt_solids():
    """The hilt's pieces as convex solids by name, each its corners in the blade's frame: what the right fist closes
    on."""
    return {name: [(x, y, z) for x, y in outline for z in (z0, z1)] for name, outline, z0, z1, _ in _hilt_pieces()}


def build():
    """The blade at rest, fully out and lit: {'hilt', 'segments', 'element', 'all'}, each a list of objects, every
    one in the blade's frame."""
    held = hilt()
    segments = [_segment(k) for k in range(SEGMENTS)]
    element = _element()
    return {'hilt': held, 'segments': segments, 'element': element, 'all': held + segments + element}


def extension(t):
    """Each segment's share out of the one behind it (the root's out of the hilt) at unfold `t`, one after another."""
    return [min(max(t * SEGMENTS - k, 0.0), 1.0) for k in range(SEGMENTS)]


def slide(t):
    """How far each segment lies back along the arc from where it lies fully out, at unfold `t` (metres, <= 0)."""
    L, P = seg_len(), seg_len() - OVERLAP
    e = extension(t)
    base = -L + e[0] * L
    out = [base]
    for k in range(1, SEGMENTS):
        base = base + e[k] * P
        out.append(base - k * P)
    return out


def along(ds):
    """The turn that slides a point `ds` metres along the blade's arc (toward the point if positive)."""
    c = centre()
    return Matrix.Translation(c) @ Matrix.Rotation(-ds / ARC, 4, 'Y') @ Matrix.Translation(-c)


def pose(made, t, u):
    """Each piece's place in the blade's frame and whether it shows, at unfold `t` and light `u`:
    {object: (4x4, shown)}. A segment wholly in the hilt is hidden; the element shows only once the blade is out."""
    out = {ob: (Matrix.Identity(4), True) for ob in made['hilt']}
    L = seg_len()
    for k, (ob, ds) in enumerate(zip(made['segments'], slide(t))):
        a = k * (L - OVERLAP) + ds   # its base along the arc: below the mouth, it is in the hilt
        out[ob] = (along(ds), a + L > 0.002)
    lit = u * length() if t >= 1.0 else -1.0
    for ob in made['element']:
        out[ob] = (Matrix.Identity(4), ob['arc'] <= lit + 1e-6 and u > 0.0)
    return out


def set_state(made, t, u, frame=None):
    """Lay every piece as `pose` gives it, under `frame` (a 4x4, the blade's frame in the world) if given."""
    F = Matrix(frame) if frame is not None else Matrix.Identity(4)
    for ob, (m, shown) in pose(made, t, u).items():
        ob.matrix_world = F @ m
        ob.hide_render = not shown
