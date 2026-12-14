"""The rifle's sights, one fitted at a time on its integrated rail (photon_rifle.py `RAIL`): iron sights, a red dot
(the page draws the dot) and a short optic of about three times (the page draws the reticle).

Each looks along its own sight line (`SIGHTS` `line`), square over the rail's middle, and names the point on it the
page aims by (`aim`); `aimed` is where the eye stands, the sight's own distance (`relief`) behind its rear. A sight
is built in the rifle's working space and laid in its frame, so it is held and slung as the rifle is. The red
dot's window is open; the optic's glass is tinted, but a hole in first person at the sights, where the page draws
its own view through it. Each part is made as the rifle's are: its hard edges rounded a little, so they
catch the light, its turned parts smooth, and its knobs and the optic's bells knurled or ribbed."""
import math

import weaponkit as wk
from photon_rifle import FRAME, RAIL, RAIL_TOP, TOP

NAMES = ('iron', 'reddot', 'optic')
# the sight lines' heights: the optic's and the red dot's over the rail; the iron sights' lower, low over the teeth
LOW, IRON = RAIL_TOP + 0.034, RAIL_TOP + 0.026
# the iron sights along the rail: the rear sight's block, its diamond's outer and inner half-diagonals; the front
# sight's block, its post's width and its lit dot's, wide enough to read aimed
REAR, DIAMOND = (RAIL[0] + 0.016, RAIL[0] + 0.034), (0.009, 0.0072)
FRONT, POST, DOT = (RAIL[1] - 0.022, RAIL[1] - 0.006), 0.0032, 0.005
# the red dot: its mount along the rail, its frame's place on it, and the open window the frame's two uprights
# stand round: its inside half-width at the foot and at the top, and its half-height about the sight line, wide
# and tall enough that aimed the window reads large
MOUNT, FRAME_AT, WINDOW = (0.114, 0.150), 0.140, (0.0145, 0.0105, 0.0195)
# the optic's tube, bells and lenses (its eyepiece's back and its objective's front along the rail), its rings
TUBE_R, EYEPIECE, OBJECTIVE, RINGS = 0.0165, (0.058, 0.0195), (0.272, 0.0205), (0.110, 0.200)
LENS_R = 0.016
CLAMP_FOOT = TOP + 0.006   # the teeth's foot: the optic's mount clamps down their sides to it
# where each aims (the aim point's place along the rail) and how far behind its rear glass or aperture the eye stands
# when aimed: near enough that the window and the lens read large, as a sight does held to the eye; the red dot's
# window marks the frame's inside, as wide as its top so the page's drawing stays within the uprights
SIGHTS = {'iron': {'line': IRON, 'aim': (FRONT[0] + FRONT[1]) / 2, 'rear': REAR[0] + 0.009, 'relief': 0.09},
          'reddot': {'line': LOW, 'aim': FRAME_AT, 'rear': FRAME_AT, 'relief': 0.13,
                     'window': (WINDOW[1], WINDOW[2])},
          'optic': {'line': LOW, 'aim': EYEPIECE[0] - 0.001, 'rear': EYEPIECE[0] - 0.001, 'relief': 0.075,
                    'lens': LENS_R}}

EDGE = 0.0003   # how far the sights' hard edges are rounded: their plates are slim, so a little goes far
M = {'body': 'sight_body', 'fitting': 'sight_fitting', 'block': 'sight_block', 'lit': 'sight_lit',
     'accent': 'sight_accent'}
LENS = 'sight_lens'   # the optic's glass: its coated edge, its deep middle and the glint across it
GLASS = (LENS, 'sight_deep', 'sight_glint')
HOLE_LOOK = 'sight_hole'   # first person's at the sights: see-through
DYES = {'sight_body': 'main', 'sight_accent': 'accent', 'sight_lit': 'light'}   # its colour channels (strips.py)
for _name, (_ramp, _step, _rough, _metal, _glow) in {
        'sight_body': ('gunmetal', 5, 0.5, 0.6, False), 'sight_fitting': ('gunmetal', 7, 0.45, 0.6, False),
        'sight_block': ('slate', 6, 0.75, 0.0, False), 'sight_lit': ('photon', 12, 0.5, 0.0, True),
        'sight_accent': ('hazard', 6, 0.6, 0.0, False), 'sight_lens': ('indigo', 6, 0.15, 0.3, False),
        'sight_deep': ('indigo', 3, 0.1, 0.3, False), 'sight_glint': ('indigo', 14, 0.1, 0.0, False)}.items():
    wk.look(_name, _ramp, _step, _rough, _metal, glow=_glow, tone=DYES.get(_name),
            finish=None if _name in GLASS else wk.finish_of(_metal, _glow))   # the optic's glass kept as it is
wk.look(HOLE_LOOK, 'void', 0, hole=True)


def aim_point(sight):
    """The point the page aims by, in the rifle's working space (x, y, z)."""
    return (0.0, SIGHTS[sight]['aim'], SIGHTS[sight]['line'])


def aimed(sight):
    """Where the eye stands aimed with `sight`, in the rifle's working space: on the sight line, its relief behind the
    sight's rear glass or aperture."""
    s = SIGHTS[sight]
    return (0.0, s['rear'] - s['relief'], s['line'])


def _strut(name, a, b, width, y0, y1, mat):
    """A flat bar across the rail from point `a` to `b` (x, z), `width` thick, from `y0` to `y1` along it."""
    (ax, az), (bx, bz) = a, b
    d = math.hypot(bx - ax, bz - az)
    nx, nz = (az - bz) / d * width / 2, (bx - ax) / d * width / 2
    return wk.prism(name, [(ax - nx, az - nz), (bx - nx, bz - nz), (bx + nx, bz + nz), (ax + nx, az + nz)], y0, y1,
                    mat, bevel=EDGE)


def _block(name, half, y0, y1, top, mat):
    """A squared block on the rail's teeth, `half` wide each side, to `top`, its top edges cut."""
    c = 0.0015
    return wk.prism(name, [(-half, RAIL_TOP), (half, RAIL_TOP), (half, top - c), (half - c, top), (-half + c, top),
                           (-half, top - c)], y0, y1, mat, bevel=0.0004)


def _knurl(name, x0, x1, at, r, n=16):
    """A knurled wheel across the rail from `x0` to `x1` about `at` (y, z), with a hazard cap on its outer face."""
    teeth = [(at[0] + q * math.cos(math.pi * i / n), at[1] + q * math.sin(math.pi * i / n))
             for i, q in enumerate([r, r - 0.0007] * n)]
    out = x1 + math.copysign(0.0005, x1)
    cap = wk.prism(f'{name}_cap', wk.circle(r * 0.45, 12, at), min(x1, out), max(x1, out), M['accent'], axis=0)
    return [wk.prism(name, teeth, min(x0, x1), max(x0, x1), M['fitting'], axis=0, bevel=0.0002), cap]


def iron(glass=None):
    """The iron sights. The rear: a slim post on a squared block holding a diamond aperture, a pronged insert
    pointing up inside it, two thin guard wings flaring out at their tops, a knurled knob on the right. The front:
    a slim post on its block, its lit dot on the tip; aimed, the dot stands between the insert's prongs."""
    LINE = SIGHTS['iron']['line']
    out, inner = DIAMOND
    y0, y1 = REAR
    at = SIGHTS['iron']['rear']
    base = RAIL_TOP + 0.008
    obs = [_block('sight.rear_block', 0.011, y0, y1, base, M['block'])]
    t = 0.0025   # half the depth along the rail of the post, the diamond and the insert: plates, slim seen aimed
    obs.append(wk.box('sight.rear_post', (-0.0016, at - t, base), (0.0016, at + t, LINE - out + 0.0005), M['fitting'],
                      bevel=EDGE))
    obs.append(wk.ring('sight.diamond', at - t, at + t, out, inner, M['fitting'], (0.0, LINE), 4, bevel=EDGE))
    obs.append(_strut('sight.insert', (0.0, LINE - inner - 0.0003), (0.0, LINE - 0.0058), 0.0012, at - t, at + t,
                      M['fitting']))
    for s in (-1, 1):
        k = 'lr'[s > 0]
        obs.append(_strut(f'sight.prong_{k}', (0.0, LINE - 0.0062), (s * 0.0038, LINE - 0.001), 0.0011, at - t, at + t,
                          M['fitting']))
        obs.append(wk.box(f'sight.wing_{k}', (min(s * 0.0087, s * 0.0103), y0 + 0.002, base),
                          (max(s * 0.0087, s * 0.0103), y1 - 0.002, LINE - 0.004), M['body'], bevel=EDGE))
        obs.append(_strut(f'sight.wing_tip_{k}', (s * 0.0095, LINE - 0.005), (s * 0.0135, LINE + 0.011), 0.0016,
                          y0 + 0.002, y1 - 0.002, M['body']))
    obs += _knurl('sight.knob', 0.011, 0.0145, ((y0 + y1) / 2, RAIL_TOP + 0.0065), 0.0045)
    y0, y1 = FRONT
    post = SIGHTS['iron']['aim']
    obs.append(_block('sight.front_block', 0.0065, y0, y1, RAIL_TOP + 0.007, M['block']))
    obs.append(wk.box('sight.post', (-POST / 2, post - 0.003, RAIL_TOP + 0.007), (POST / 2, post + 0.003,
                                                                                 LINE - DOT / 2), M['fitting'],
                      bevel=EDGE))
    obs.append(wk.box('sight.post_dot', (-DOT / 2, post - 0.003, LINE - DOT / 2), (DOT / 2, post + 0.003,
                                                                                LINE + DOT / 2), M['lit']))
    return obs


def reddot(glass=None):
    """The red dot, open: no box and no glass round its window (the page draws the dot). Two slim uprights rise from
    a sill, leaning in toward their open tops, on a V of arms from a low slate mount with knurled wheels on both
    sides; the dot's lit emitter sits on the sill."""
    LINE = SIGHTS['reddot']['line']
    foot, top, half = WINDOW
    y0, y1 = MOUNT
    at, t = FRAME_AT, 0.004   # the frame's place and half its depth along the rail: plates, slim seen aimed
    rise = RAIL_TOP + 0.007
    floor, tip = LINE - half, LINE + half
    obs = [_block('sight.dot_mount', 0.009, y0, y1, rise, M['block'])]
    obs.append(wk.box('sight.dot_sill', (-foot - 0.0016, at - t, floor - 0.0016), (foot + 0.0016, at + t, floor),
                      M['body'], bevel=EDGE))
    obs.append(wk.box('sight.dot_emitter', (-0.0015, at - t, floor), (0.0015, at, floor + 0.0012),
                      M['lit']))
    for s in (-1, 1):
        k = 'lr'[s > 0]
        # each upright a fin, deep along the rail at its foot and narrowing to its tip, so it reads side on too
        ends = ((foot, 2 * t, floor - 0.0016), (top, t / 2, tip))
        obs.append(wk.loft(f'sight.dot_upright_{k}', [[(s * x, y, z) for x, y in ((u, at - d), (u + 0.0016, at - d),
                                                                               (u + 0.0016, at + d), (u, at + d))]
                                                       for u, d, z in ends], M['body'], bevel=EDGE))
        obs.append(_strut(f'sight.dot_arm_{k}', (s * 0.004, rise - 0.001), (s * (foot + 0.0006), floor - 0.0012),
                          0.0018, at - t, at + t, M['body']))
        obs += _knurl(f'sight.dot_wheel_{k}', s * 0.009, s * 0.0125, (0.126, RAIL_TOP + 0.0055), 0.0048)
    return obs


def optic(glass=LENS):
    """The optic: its tube, flared bells ribbed for the grip and lenses, its two knurled turrets, on two ring
    mounts."""
    LINE = SIGHTS['optic']['line']
    (back, r_eye), (front, r_obj) = EYEPIECE, OBJECTIVE
    profile = [(back, r_eye), (back + 0.026, r_eye), (back + 0.032, TUBE_R), (front - 0.044, TUBE_R),
               (front - 0.032, r_obj), (front, r_obj)]
    rings = [[(x, y, z) for x, z in wk.circle(r, 24, (0.0, LINE))] for y, r in profile]
    obs = [wk.loft('sight.tube', rings, M['body'], bevel=0.0006, smooth=True)]
    for k, (y, r) in enumerate([(back + 0.004 + 0.006 * i, r_eye) for i in range(3)]
                               + [(front - 0.025 + 0.006 * i, r_obj) for i in range(3)]):
        obs.append(wk.ring(f'sight.rib{k}', y, y + 0.0028, r + 0.0007, r - 0.001, M['fitting'], (0.0, LINE), 24,
                           bevel=EDGE, smooth=True))
    # one mount under it all from the rail's back, clamped down the teeth's sides, so aimed the eye reads a mount
    # below the scope, not the teeth
    y0, y1, w = RAIL[0], RINGS[1] + 0.014, 0.0145
    obs.append(wk.prism('sight.mount', [(-w, RAIL_TOP), (w, RAIL_TOP), (w, RAIL_TOP + 0.005),
                                        (w - 0.003, RAIL_TOP + 0.008), (-w + 0.003, RAIL_TOP + 0.008),
                                        (-w, RAIL_TOP + 0.005)], y0, y1, M['body'], bevel=0.0006))
    obs += [wk.box(f'sight.clamp_{"lr"[s > 0]}', (min(s * 0.013, s * w), y0, CLAMP_FOOT),
                   (max(s * 0.013, s * w), y1, RAIL_TOP), M['body'], bevel=EDGE) for s in (-1, 1)]
    for k, y in enumerate(RINGS):
        obs.append(wk.ring(f'sight.ring{k}', y - 0.006, y + 0.006, TUBE_R + 0.003, TUBE_R - 0.002, M['fitting'],
                           (0.0, LINE), 24, bevel=0.0004, smooth=True))
        obs.append(wk.box(f'sight.ring_base{k}', (-0.009, y - 0.006, RAIL_TOP),
                          (0.009, y + 0.006, LINE - TUBE_R + 0.002), M['fitting'], bevel=0.0004))
    mid = (RINGS[0] + RINGS[1]) / 2

    def knurled(at):   # a turret's outline, its edge knurled
        return [(at[0] + q * math.cos(math.pi * i / 16), at[1] + q * math.sin(math.pi * i / 16))
                for i, q in enumerate([0.008, 0.0074] * 16)]
    obs.append(wk.prism('sight.turret_top', knurled((0.0, mid)), LINE + TUBE_R - 0.002, LINE + TUBE_R + 0.009,
                        M['fitting'], axis=2, bevel=EDGE))
    obs.append(wk.prism('sight.turret_side', knurled((mid, LINE)), TUBE_R - 0.002, TUBE_R + 0.009, M['fitting'],
                        axis=0, bevel=EDGE))
    return obs + _glass('sight.eyepiece', back - 0.0012, back, LENS_R, glass, -1) + _glass(
        'sight.objective', front, front + 0.0012, r_obj - 0.0025, glass, 1)


def _glass(name, y0, y1, r, glass, out):
    """A lens from `y0` to `y1` along the rail, `r` round, facing `out` (-1 the eye, 1 the muzzle): a coated edge
    round a deep middle, a bright glint crescent and fleck across them, and a lit metal rim proud of it; all glass a
    hole if `glass` is one, but for the rim."""
    LINE, face = SIGHTS['optic']['line'], y0 if out < 0 else y1
    edge, deep = (glass, glass) if glass == HOLE_LOOK else (LENS, 'sight_deep')
    obs = [wk.ring(name, y0, y1, r, 0.6 * r, edge, (0.0, LINE), 24), wk.ring(f'{name}_deep', y0, y1, 0.6 * r, 0.0,
                                                                            deep, (0.0, LINE), 24)]
    rim = (y0 - 0.0008, y1) if out < 0 else (y0, y1 + 0.0008)
    obs.append(wk.ring(f'{name}_rim', *rim, r + 0.0022, r, M['fitting'], (0.0, LINE), 24, bevel=0.0002))
    if glass == HOLE_LOOK:
        return obs
    arc = [math.radians(a) for a in range(105, 171, 11)]   # the upper left, where the light falls
    crescent = [(0.82 * r * math.cos(a), LINE + 0.82 * r * math.sin(a)) for a in arc] + [
        (0.58 * r * math.cos(a), LINE + 0.58 * r * math.sin(a)) for a in reversed(arc)]
    near = (face + out * 0.0001, face + out * 0.0003)
    obs.append(wk.prism(f'{name}_glint', crescent, min(near), max(near), 'sight_glint'))
    obs.append(wk.prism(f'{name}_fleck', wk.circle(0.12 * r, 8, (0.4 * r, LINE - 0.38 * r)), min(near), max(near),
                        'sight_glint'))
    return obs


BUILD = {'iron': iron, 'reddot': reddot, 'optic': optic}


def build(sight, hole=False):
    """Sight `sight` in the rifle's frame: its objects, the optic's glass a hole if `hole` (first person's at the
    sights, where the page draws its view through it)."""
    return wk.transform(BUILD[sight](HOLE_LOOK if hole else LENS), FRAME)


def in_frame(p):
    """A point of the rifle's working space in its frame (the grip's middle at the origin, the muzzle along +Z)."""
    x, y, z = p
    return (-z, -x, y)
