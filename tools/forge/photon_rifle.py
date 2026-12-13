"""The USC semi-automatic photon rifle, of its own design and drawn in code: a deep receiver with a stepped stock,
a squared, vented barrel shroud, a raked grip, an integrated toothed top rail the sights fit (sights.py), a counter
set into its top over the grip (the page draws the count), a photon emitter at the muzzle and a charge cell under it.

It is fitted to the rifle's moves (rifle.py) by construction: the grip at the origin, the bore `BORE` over it, the
shroud the left fist holds at `FORESTOCK_Y`, the butt at `BUTT_Y`, the cell at `CELL_AT`, the muzzle at `MUZZLE_Y`.
Built in its working space (x its right, y ahead, z up), then laid in its frame (`FRAME`): the muzzle along +Z, the
belly along +X, as the moves hold it."""
import math

import numpy as np

from rifle import BORE, BUTT, CELL_AT, CELL_R, FORESTOCK, MUZZLE, RAKE
import weaponkit as wk

# the hold (the forge's rifle.py), metres in the rifle's working space: the muzzle, the forestock and the butt plate
# ahead of the grip (the cell's middle is `CELL_AT`, ahead and up, `CELL_R` half its height)
MUZZLE_Y, FORESTOCK_Y, BUTT_Y = MUZZLE[2], FORESTOCK[2], BUTT[2]
FORE_BOTTOM = 0.052   # the shroud's underside below the bore, where the left fist closes round it

# the receiver
TOP = 0.108       # its flat top, the counter to the shroud: the rail stands on it
UNDER = 0.044     # its underside ahead of the grip, over the fist
HALF = 0.028      # half its width
FRONT_Y = 0.36    # its front, where the shroud starts
TRIGGER_FRONT = 0.088   # the trigger guard's front, where the cell's well starts
GRIP_ENDS = (0.046, -0.074)   # the grip's top (in the receiver) and its foot
LEAN = math.tan(math.radians(RAKE))   # the grip's middle line: its foot back, its top ahead
# the grip's sections (height, size) from its top to its foot; the finger bands' feet and their height and size; the
# foot's section and how far it runs below and above the grip's foot
GRIP = ((GRIP_ENDS[0], 0.94), (0.015, 1.0), (-0.03, 1.0), (GRIP_ENDS[1], 0.94))
BANDS, BAND = (0.002, -0.022, -0.046), (0.005, 1.07)
FOOT = ((0.032, 0.040, 0.009), (-0.007, 0.002))
# the trigger, its guard and the guard's post up to the receiver, boxes (corner, corner)
TRIGGER = ((-0.0035, 0.036, 0.012), (0.0035, 0.044, UNDER))
GUARD = ((-0.005, 0.012, -0.007), (0.005, TRIGGER_FRONT, 0.001))
GUARD_POST = ((-0.005, TRIGGER_FRONT - 0.009, -0.007), (0.005, TRIGGER_FRONT, UNDER))

# the parts the owner asked for, metres in the working space
SHROUD = (FRONT_Y, 0.54)   # the barrel's shroud, from the receiver's front to the heat sink
EMITTER_RINGS = (0.585, 0.62, 0.655)
RAIL = (-0.012, FRONT_Y - 0.01)   # where the sights fit: from the counter's front to the shroud
RAIL_END = SHROUD[1] - 0.014   # the rail runs on over the shroud to here
RAIL_TOP = TOP + 0.011   # the rail's teeth's tops: a sight's foot stands on them
CELL_SIZE = (0.040, 0.058)   # across, along

# the solids a hand holds by name (what a hold's contacts name): the objects whose names begin so
SOLIDS = {'grip': ('rifle.grip',), 'trigger': ('rifle.trigger',), 'guard': ('rifle.guard',),
          'forestock': ('rifle.shroud', 'rifle.vent'), 'cell': ('rifle.cell',)}
FRAME = ((0.0, 0.0, -1.0, 0.0), (-1.0, 0.0, 0.0, 0.0), (0.0, 1.0, 0.0, 0.0), (0.0, 0.0, 0.0, 1.0))

# the receiver's side (ahead, up): a deep stock behind the grip, its belly angled up to the grip, flat over the cell;
# its top runs back to the rail's back, where the counter's face is cut down into it, tilted back toward the eye to
# the step down to the stock, where the cheek pad lies
STEP = (-0.075, -0.092, 0.016)   # the step's top and foot along the receiver, and how far down it steps
COUNTER_Y, COUNTER_Z = (STEP[0], RAIL[0]), (-0.014, 0.007)   # its face's back and front, their heights over the top
CHANNEL = 0.021   # half the width between the receiver's sides where they stand proud of the counter's face
COUNTER_GLASS = (0.0165, 0.0065, 0.0055, 0.0012)   # the glass's half-width, its margins at back and front, its lift
COUNTER_WALL = 0.003   # how far the receiver's sides stand proud of the counter's face
BODY = [(BUTT_Y + 0.018, -0.046), (-0.19, -0.036), (-0.115, -0.006), (-0.07, 0.030), (-0.035, UNDER),
        (FRONT_Y, UNDER), (FRONT_Y, 0.098), (FRONT_Y - 0.026, TOP), (RAIL[0], TOP), (RAIL[0], TOP + COUNTER_Z[1]),
        (STEP[0], TOP + COUNTER_Z[0]), (STEP[1], TOP - STEP[2]),
        (BUTT_Y + 0.030, TOP - STEP[2]), (BUTT_Y + 0.018, TOP - STEP[2] - 0.012)]
CHEEK = [(-0.285, TOP - STEP[2]), (STEP[1] - 0.012, TOP - STEP[2]), (STEP[1] - 0.020, TOP - STEP[2] + 0.011),
         (-0.276, TOP - STEP[2] + 0.011)]
# the stock's sides: a ceramic panel over a slate one, the receiver showing between them as a seam
STOCK_PANEL = [(-0.294, 0.035), (-0.104, 0.035), (-0.104, 0.080), (-0.286, 0.080), (-0.294, 0.072)]
STOCK_LOWER = [(-0.294, -0.020), (-0.19, -0.020), (-0.13, 0.012), (-0.112, 0.029), (-0.294, 0.029)]
FRONT_PANEL = [(0.104, 0.065), (0.33, 0.065), (0.346, 0.077), (0.346, 0.092), (0.104, 0.092)]
SEAMS = (-0.238, -0.168, 0.18, 0.262)   # the seams cut across the ceramic panels, along the receiver
# the hazard band low on each side, ahead of the trigger guard (wide enough to read in the smallest slot), and its
# mark at the butt
HAZARD = [(TRIGGER_FRONT + 0.010, UNDER + 0.003), (FRONT_Y - 0.008, UNDER + 0.003), (FRONT_Y - 0.008, UNDER + 0.018),
          (TRIGGER_FRONT + 0.026, UNDER + 0.018)]
HAZARD_MARK = [(BUTT_Y + 0.026, 0.036), (BUTT_Y + 0.046, 0.036), (BUTT_Y + 0.046, 0.076), (BUTT_Y + 0.026, 0.068)]
SLING = (-0.292, -0.262, -0.058)   # the sling loop under the stock: its ends along it and its foot
# the shroud's side (ahead, up): the receiver's top and bottom lines carried on, its front corners cut; its ceramic
# panel level with the receiver's front panel, cut by a seam; the hazard band carried on to its front
SHROUD_SIDE = [(FRONT_Y, UNDER), (SHROUD[1] - 0.024, UNDER), (SHROUD[1], UNDER + 0.016), (SHROUD[1], TOP - 0.008),
               (SHROUD[1] - 0.008, TOP), (FRONT_Y, TOP)]
SHROUD_PANEL = [(0.368, 0.065), (0.456, 0.065), (0.47, 0.077), (0.47, 0.092), (0.368, 0.092)]
SHROUD_SEAM = 0.419
# the slate guard under the shroud (ahead, up) where the left fist holds, down to its foot
_SHROUD_GUARD = [(SHROUD[0] + 0.012, UNDER + 0.002), (SHROUD[0] + 0.018, BORE - FORE_BOTTOM),
                 (SHROUD[1] - 0.034, BORE - FORE_BOTTOM), (SHROUD[1] - 0.028, UNDER + 0.002)]
SHROUD_HAZARD = [(FRONT_Y - 0.008, UNDER + 0.003), (0.518, UNDER + 0.003), (0.536, UNDER + 0.018),
                 (FRONT_Y - 0.008, UNDER + 0.018)]


# the rifle's looks: receiver gunmetal, panels ceramic, grip and stock slate, its light photon
M = {'receiver': 'rifle_receiver', 'fitting': 'rifle_fitting', 'rail': 'rifle_rail', 'panel': 'rifle_panel',
     'stock': 'rifle_stock', 'grip': 'rifle_grip', 'accent': 'rifle_accent', 'cell': 'rifle_cell',
     'glow': 'rifle_glow', 'lit': 'rifle_lit', 'screen': 'rifle_screen',
     'seam': 'rifle_seam', 'vent': 'rifle_vent', 'band': 'rifle_grip_band'}
for _name, (_ramp, _step, _rough, _metal, _glow) in {
        'rifle_receiver': ('gunmetal', 6, 0.45, 0.6, False), 'rifle_fitting': ('gunmetal', 4, 0.5, 0.6, False),
        'rifle_rail': ('gunmetal', 8, 0.4, 0.7, False), 'rifle_panel': ('ceramic', 10, 0.5, 0.0, False),
        'rifle_stock': ('slate', 7, 0.7, 0.0, False), 'rifle_grip': ('slate', 5, 0.8, 0.0, False),
        'rifle_accent': ('hazard', 6, 0.6, 0.0, False), 'rifle_cell': ('gunmetal', 8, 0.5, 0.5, False),
        'rifle_glow': ('photon', 10, 0.5, 0.0, True), 'rifle_lit': ('photon', 13, 0.5, 0.0, True),
        'rifle_screen': ('void', 2, 0.3, 0.0, False),
        'rifle_seam': ('ceramic', 6, 0.6, 0.0, False), 'rifle_vent': ('void', 3, 0.6, 0.3, False),
        'rifle_grip_band': ('slate', 3, 0.85, 0.0, False),
        'rifle_flash_core': ('photon', 14, 0.5, 0.0, True), 'rifle_flash_ray': ('photon', 11, 0.5, 0.0, True)}.items():
    wk.look(_name, _ramp, _step, _rough, _metal, glow=_glow)


def _sides(name, outline, mat, out=0.002):
    """`outline` (ahead, up) laid proud of the receiver's two sides by `out`."""
    return [wk.prism(f'{name}_{"lr"[s > 0]}', outline, min(s * HALF, s * (HALF + out)),
                       max(s * HALF, s * (HALF + out)), mat, axis=0) for s in (-1, 1)]


def _seams(outline, ys):
    """Dark seams cut across a panel's `outline` at each of `ys` along the receiver."""
    lo, hi = min(v for _, v in outline), max(v for _, v in outline)
    obs = []
    for k, y in enumerate(ys):
        obs += _sides(f'rifle.seam{k}', [(y - 0.002, lo + 0.002), (y + 0.002, lo + 0.002), (y + 0.002, hi - 0.002),
                                         (y - 0.002, hi - 0.002)], M['seam'], 0.0025)
    return obs


def _stock():
    """The stock behind the grip: the slate cheek pad on its stepped top, the butt plate (a slate pad on a gunmetal
    plate), the sling loop under it."""
    obs = [wk.prism('rifle.cheek', CHEEK, -HALF + 0.004, HALF - 0.004, M['stock'], axis=0)]
    pad = [(BUTT_Y, -0.042), (BUTT_Y + 0.014, -0.047), (BUTT_Y + 0.014, TOP - STEP[2] - 0.012),
           (BUTT_Y, TOP - STEP[2] - 0.018)]
    obs.append(wk.prism('rifle.butt', pad, -HALF + 0.002, HALF - 0.002, M['grip'], axis=0))
    plate = [(BUTT_Y + 0.014, -0.047), (BUTT_Y + 0.021, -0.047), (BUTT_Y + 0.021, TOP - STEP[2] - 0.006),
             (BUTT_Y + 0.014, TOP - STEP[2] - 0.010)]
    obs.append(wk.prism('rifle.butt_plate', plate, -HALF - 0.001, HALF + 0.001, M['fitting'], axis=0))
    y0, y1, foot = SLING
    obs += [wk.box(f'rifle.sling_post{k}', (-0.003, y - 0.004, foot), (0.003, y, -0.040), M['fitting'])
            for k, y in enumerate((y0 + 0.004, y1))]
    obs.append(wk.box('rifle.sling_bar', (-0.003, y0, foot), (0.003, y1, foot + 0.004), M['fitting']))
    return obs


def _section(z, k):
    """The grip's section at height `z`, `k` its size: its corners cut, its middle on the raked line."""
    return [(x, z * LEAN + v, z) for x, v in wk.chamfered(0.028 * k, 0.034 * k, 0.008)]


def _foot():
    """The grip's foot: its outline (across, ahead) and its bottom and top."""
    (w, h, c), (lo, hi) = FOOT
    foot = GRIP_ENDS[1]
    return [(x, foot * LEAN + v) for x, v in wk.chamfered(w, h, c)], foot + lo, foot + hi


def hold_solids():
    """What the hands close on, by name: the grip with its bands and foot, the trigger, its guard, the receiver over
    and behind them (as thick as its side panels), and the shroud with the guard under it and the heat sink ahead (as
    thick as its panels); each a list of convex solids given by their corners, in the working space."""
    box = lambda lo, hi: [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]  # noqa
    side = lambda outline, w: [(x, y, z) for x in (-w, w) for y, z in outline]  # noqa: E731
    above = lambda line: side(line + [(line[-1][0], TOP), (line[0][0], TOP)], HALF + 0.0025)  # noqa: E731
    outline, lo, hi = _foot()
    y1 = SHROUD[1]
    sink = y1 + 0.003 + 0.0075 * 3 + 0.004   # the heat sink's last fin's front
    return {'grip': [_section(z0, k0) + _section(z1, k1) for (z0, k0), (z1, k1) in zip(GRIP, GRIP[1:])]
            + [_section(z, BAND[1]) + _section(z + BAND[0], BAND[1]) for z in BANDS]
            + [[(x, y, z) for x, y in outline for z in (lo, hi)]],
            'trigger': [box(*TRIGGER)], 'guard': [box(*GUARD), box(*GUARD_POST)],
            # its belly in pieces each convex, from the butt to under the receiver's front
            'receiver': [above(BODY[0:4]), above(BODY[3:5]), above([BODY[4], (FRONT_Y, UNDER)])],
            'shroud': [side(SHROUD_SIDE, HALF + 0.002), side(_SHROUD_GUARD, HALF - 0.006),
                       box((-0.02, y1, BORE - 0.02), (0.02, sink, BORE + 0.02))]}


def _receiver():
    """The receiver: its body and stock, ceramic and slate panels, the ceramic's seams, the hazard band down each side
    and its mark at the butt, the raked grip with its finger bands, the trigger and its guard."""
    obs = [wk.prism('rifle.body', BODY, -HALF, HALF, M['receiver'], axis=0)] + _stock()
    obs += _sides('rifle.stock_panel', STOCK_PANEL, M['panel']) + _sides('rifle.stock_lower', STOCK_LOWER, M['stock'])
    obs += _sides('rifle.front_panel', FRONT_PANEL, M['panel'])
    obs += _seams(STOCK_PANEL, SEAMS[:2]) + _seams(FRONT_PANEL, SEAMS[2:])
    obs += _sides('rifle.hazard', HAZARD, M['accent'], 0.0015)
    obs += _sides('rifle.hazard_mark', HAZARD_MARK, M['accent'], 0.003)   # over the stock's panel
    obs.append(wk.loft('rifle.grip', [_section(z, k) for z, k in GRIP], M['grip']))
    for k, z in enumerate(BANDS):   # the finger bands round it
        obs.append(wk.loft(f'rifle.grip_band{k}', [_section(z, BAND[1]), _section(z + BAND[0], BAND[1])], M['band']))
    obs.append(wk.prism('rifle.grip_foot', *_foot(), M['fitting'], axis=2))
    obs.append(wk.box('rifle.guard', *GUARD, M['fitting']))
    obs.append(wk.box('rifle.guard_post', *GUARD_POST, M['fitting']))
    obs.append(wk.box('rifle.trigger', *TRIGGER, M['fitting']))
    return obs


def _shroud():
    """The barrel's shroud, squared gunmetal on the receiver's lines, which the left fist closes round: a ceramic
    panel and its seam, short horizontal vents, the hazard band, a slate guard under it where the fist holds, and a
    slate heat sink of fins between it and the emitter."""
    y0, y1 = SHROUD
    obs = [wk.prism('rifle.shroud', SHROUD_SIDE, -HALF, HALF, M['receiver'], axis=0)]
    # the joint: a dark seat set in where the receiver's front corner is cut, so the cut reads as a seam
    obs.append(wk.prism('rifle.shroud_seat', [(FRONT_Y - 0.026, TOP), (FRONT_Y, 0.098), (FRONT_Y, TOP)],
                        -HALF + 0.003, HALF - 0.003, M['fitting'], axis=0))
    obs += _sides('rifle.shroud_panel', SHROUD_PANEL, M['panel']) + _seams(SHROUD_PANEL, (SHROUD_SEAM,))
    obs += _sides('rifle.shroud_hazard', SHROUD_HAZARD, M['accent'], 0.0015)
    for k, (ya, yb) in enumerate(((0.478, 0.498), (0.505, 0.525))):   # two columns of three slots down each side
        for j, z in enumerate((0.072, 0.081, 0.090)):
            obs += _sides(f'rifle.vent{k}{j}', [(ya, z - 0.0018), (yb, z - 0.0018), (yb, z + 0.0018),
                                                (ya, z + 0.0018)], M['vent'], 0.0015)
    obs.append(wk.prism('rifle.shroud_guard', _SHROUD_GUARD, -HALF + 0.006, HALF - 0.006, M['grip'], axis=0))
    at = lambda w, c: [(x, z + BORE) for x, z in wk.chamfered(w, w, c)]   # noqa: E731
    obs.append(wk.prism('rifle.sink_core', at(0.026, 0.005), y1, EMITTER_RINGS[0] - 0.011, M['fitting']))
    for k in range(4):
        y = y1 + 0.003 + 0.0075 * k
        obs.append(wk.prism(f'rifle.sink_fin{k}', at(0.040, 0.009), y, y + 0.004, M['stock']))
    return obs


def _emitter():
    """The photon emitter: a slim barrel out of the shroud, three lit rings on it between dark collars, a crown at
    the muzzle and its lens lit within."""
    at = (0.0, BORE)
    y0 = EMITTER_RINGS[0] - 0.008
    obs = [wk.ring('rifle.barrel', y0, MUZZLE_Y - 0.012, 0.011, 0.0, M['receiver'], at, 16)]
    for k, y in enumerate(EMITTER_RINGS):
        obs.append(wk.ring(f'rifle.emitter{k}', y - 0.009, y + 0.009, 0.021, 0.010, M['glow'], at, 20))
        obs.append(wk.ring(f'rifle.emitcap{k}a', y - 0.013, y - 0.009, 0.019, 0.010, M['fitting'], at, 20))
        obs.append(wk.ring(f'rifle.emitcap{k}b', y + 0.009, y + 0.013, 0.019, 0.010, M['fitting'], at, 20))
    obs.append(wk.ring('rifle.crown', MUZZLE_Y - 0.016, MUZZLE_Y, 0.017, 0.007, M['rail'], at, 16))
    obs.append(wk.ring('rifle.lens', MUZZLE_Y - 0.014, MUZZLE_Y - 0.002, 0.0072, 0.0, M['lit'], at, 12))
    return obs


def _rail():
    """The integrated rail: a toothed rail along the receiver's top, part of its body, run on over the shroud; the
    sights fit its back (`RAIL`)."""
    top = TOP
    y0, y1 = RAIL[0], RAIL_END
    obs = [wk.box('rifle.rail', (-0.011, y0, top), (0.011, y1, top + 0.006), M['fitting'])]
    for k, y in enumerate(np.arange(y0 + 0.006, y1 - 0.006, 0.016)):
        obs.append(wk.box(f'rifle.tooth{k}', (-0.013, y, top + 0.006), (0.013, y + 0.008, RAIL_TOP), M['rail']))
    return obs


def _face(y):
    """The counter's face's height at `y` along the receiver: up from the stock's step to the rail's back."""
    (y0, y1), (z0, z1) = COUNTER_Y, COUNTER_Z
    return TOP + z0 + (y - y0) * (z1 - z0) / (y1 - y0)


def _on_face(x, v, lift):
    """The point `x` across the counter's face, `v` up it from its back edge, `lift` off it."""
    (y0, y1), (z0, z1) = COUNTER_Y, COUNTER_Z
    t = math.atan2(z1 - z0, y1 - y0)
    return np.array([x, y0, _face(y0)]) + v * np.array([0.0, math.cos(t), math.sin(t)]) + \
        lift * np.array([0.0, -math.sin(t), math.cos(t)])


def _length():
    """The counter's face's length up its slope."""
    return math.hypot(COUNTER_Y[1] - COUNTER_Y[0], COUNTER_Z[1] - COUNTER_Z[0])


def counter_glass():
    """The counter's glass in the working space: its face's corners as the eye sees it (top left, top right, bottom
    right, bottom left; its top the edge away from the stock) and the face's outward normal."""
    w, back, front, lift = COUNTER_GLASS
    h = _length()
    corners = [_on_face(x, v, lift) for x, v in ((-w, h - front), (w, h - front), (w, back), (-w, back))]
    return corners, _on_face(0.0, 0.0, 1.0) - _on_face(0.0, 0.0, 0.0)


def counter_sides():
    """The receiver's sides standing proud of the counter's face, each a solid of half-spaces (n, d), n . p <= d, in
    the working space: what hides the glass from an eye looking across the face."""
    (y0, y1), (z0, z1) = COUNTER_Y, COUNTER_Z
    s = (z1 - z0) / (y1 - y0)
    base = TOP + z0 - s * y0   # the face's height where y is 0
    return [[((-k, 0, 0), -CHANNEL), ((k, 0, 0), HALF), ((0, -1, 0), -y0), ((0, 1, 0), y1), ((0, s, -1), -base),
             ((0, -s, 1), base + COUNTER_WALL)] for k in (-1, 1)]


def counter():
    """The counter, built in: its face is the receiver's top cut down and tilted back toward the eye, between the
    receiver's sides standing just proud of it; dark glass in a thin bezel, the page drawing the count on it. Its
    sides carry a lit strip under their top edge, so seen from the side (the figure's side views, the item) the
    counter reads as a lit spot."""
    (y0, y1), wall = COUNTER_Y, COUNTER_WALL
    w, back, front, lift = COUNTER_GLASS
    h = _length()
    obs = []
    for s in (-1, 1):
        k = 'lr'[s > 0]
        cheek = [(y0, _face(y0)), (y1, _face(y1)), (y1, _face(y1) + wall), (y0, _face(y0) + wall)]
        obs.append(wk.prism(f'rifle.counter_side_{k}', cheek, min(s * CHANNEL, s * HALF), max(s * CHANNEL, s * HALF),
                            M['receiver'], axis=0))
        ya, yb = y0 + 0.010, y1 - 0.008
        lit = [(ya, _face(ya) - 0.003), (yb, _face(yb) - 0.003), (yb, _face(yb) + 0.0015), (ya, _face(ya) + 0.0015)]
        obs.append(wk.prism(f'rifle.counter_lit_{k}', lit, min(s * HALF, s * (HALF + 0.0008)),
                            max(s * HALF, s * (HALF + 0.0008)), M['glow'], axis=0))

    def plate(name, x, v0, v1, up, mat):   # a plate on the face, `up` its top off it, a millimetre deep
        pts = [_on_face(a, v, up) for a, v in ((-x, v0), (x, v0), (x, v1), (-x, v1))]
        pts += [p - (_on_face(0.0, 0.0, 0.001) - _on_face(0.0, 0.0, 0.0)) for p in pts]
        return wk.mesh(name, pts, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3),
                                   (3, 7, 4, 0)], mat)
    obs.append(plate('rifle.counter_bezel', w + 0.0025, back - 0.0025, h - front + 0.0025, lift - 0.0006,
                     M['fitting']))
    obs.append(plate('rifle.counter_glass', w, back, h - front, lift, M['screen']))
    return obs


def _well():
    """The cell's well under the receiver, ahead of the trigger guard: slate round the cell's top."""
    cy, cz = CELL_AT
    y0, y1 = TRIGGER_FRONT - 0.002, cy + CELL_SIZE[1] / 2 + 0.012
    obs = [wk.box('rifle.well', (-0.026, y0, cz + CELL_R - 0.03), (0.026, y1, UNDER + 0.004), M['grip'])]
    obs.append(wk.box('rifle.underside', (-0.026, y1 - 0.002, UNDER - 0.006), (0.026, FRONT_Y + 0.002, UNDER + 0.004),
                        M['fitting']))
    obs.append(wk.box('rifle.wellband', (-0.0275, y0 + 0.01, cz + CELL_R - 0.024), (0.0275, y1 - 0.01,
                                                                                    cz + CELL_R - 0.018), M['accent']))
    return obs


def cell():
    """The charge cell, seated: a gunmetal case with lit windows down its sides and a lit band, a pull at its foot the
    reload's left hand takes. Its own objects, so the reload can carry it off (`rifle.cell` in their names)."""
    cy, cz = CELL_AT
    w, d = CELL_SIZE
    lo, hi = cz - CELL_R, cz + CELL_R
    obs = [wk.prism('rifle.cell', [(x, z + cy) for x, z in wk.chamfered(w, d, 0.008)], lo, hi - 0.01,
                      M['cell'], axis=2)]
    for s in (-1, 1):
        x = s * (w / 2 + 0.0008)
        for k, yy in enumerate((-0.012, 0.012)):
            obs.append(wk.box(f'rifle.cell_window{k}{"lr"[s > 0]}', (min(x, x - s * 0.003), cy + yy - 0.005,
                                                                         lo + 0.016), (max(x, x - s * 0.003),
                                                                                       cy + yy + 0.005, hi - 0.03),
                                M['glow']))
    obs.append(wk.prism('rifle.cell_band', [(x, z + cy) for x, z in wk.chamfered(w + 0.003, d + 0.003, 0.008)],
                          lo + 0.004, lo + 0.010, M['lit'], axis=2))
    obs.append(wk.prism('rifle.cell_foot', [(x, z + cy) for x, z in wk.chamfered(w + 0.004, d + 0.004, 0.009)],
                          lo - 0.004, lo + 0.004, M['fitting'], axis=2))
    obs.append(wk.prism('rifle.cell_pull', [(x, z + cy) for x, z in wk.chamfered(0.026, 0.02, 0.006)],
                          lo - 0.018, lo - 0.004, M['fitting'], axis=2))
    return obs


def flash(name='rifle.flash'):
    """The shot's flash at the emitter: a short cyan burst, a bright core and four rays, ahead of the muzzle's middle
    (its own frame: the burst's middle at the origin, its way out along +Z). Shown only in a frame a shot leaves on."""
    core, ray = 'rifle_flash_core', 'rifle_flash_ray'
    obs = [wk.loft(f'{name}_core', [[(x, y, z) for x, y in wk.circle(r, 10)] for r, z in
                                       ((0.006, -0.05), (0.03, -0.02), (0.036, 0.0), (0.024, 0.03), (0.004, 0.07))],
                     core)]
    for k in range(4):
        a = math.radians(45 + 90 * k)
        d = np.array([math.cos(a), math.sin(a), 0.35])
        d /= np.linalg.norm(d)
        side = np.cross(d, (0, 0, 1))
        side = side / np.linalg.norm(side) * 0.008
        tip = d * 0.085
        pts = [(0, 0, 0), side, tip, -side, (0, 0, 0.006), tip * 0.9]
        obs.append(wk.mesh(f'{name}_ray{k}', pts, [(0, 1, 2), (0, 2, 3), (4, 2, 1), (4, 3, 2), (0, 1, 4),
                                                      (0, 4, 3)], ray))
    return obs


def build():
    """The photon rifle in its frame: {'body': [objects], 'cell': [objects]}, the cell apart so a reload carries it."""
    body = _receiver() + _shroud() + _emitter() + _rail() + counter() + _well()
    seated = cell()
    wk.transform(body + seated, FRAME)
    return {'body': body, 'cell': seated}


def muzzle():
    """The muzzle's middle in the rifle's frame."""
    return (-BORE, 0.0, MUZZLE_Y)
