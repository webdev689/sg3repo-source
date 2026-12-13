"""The USC semi-automatic photon rifle, of its own design and drawn in code: a deep receiver with a stepped stock,
a squared, vented barrel shroud, a raked grip, an integrated toothed top rail the sights fit (sights.py), a screen over
the grip showing the shots left, a photon emitter at the muzzle and a charge cell under the receiver.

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
TOP = 0.108       # its flat top, butt to shroud: the rail and the screen stand on it
UNDER = 0.044     # its underside ahead of the grip, over the fist
HALF = 0.028      # half its width
FRONT_Y = 0.36    # its front, where the shroud starts
TRIGGER_FRONT = 0.088   # the trigger guard's front, where the cell's well starts
GRIP_ENDS = (0.046, -0.074)   # the grip's top (in the receiver) and its foot

# the parts the owner asked for, metres in the working space
SHROUD = (FRONT_Y, 0.54)   # the barrel's shroud, from the receiver's front to the heat sink
EMITTER_RINGS = (0.585, 0.62, 0.655)
SCREEN_Y = (-0.065, -0.02)   # over the grip: further back, first person's frame cuts the number off at its right
RAIL = (-0.012, FRONT_Y - 0.01)   # where the sights fit: from the screen's front to the shroud
RAIL_END = SHROUD[1] - 0.014   # the rail runs on over the shroud to here
RAIL_TOP = TOP + 0.011   # the rail's teeth's tops: a sight's foot stands on them
CELL_SIZE = (0.040, 0.058)   # across, along
PLACEHOLDER_SHOTS = 30   # the shots a full cell holds: not the owner's number, shown on the screen until they set it

FRAME = ((0.0, 0.0, -1.0, 0.0), (-1.0, 0.0, 0.0, 0.0), (0.0, 1.0, 0.0, 0.0), (0.0, 0.0, 0.0, 1.0))

# the receiver's side (ahead, up): a deep stock behind the grip, its belly angled up to the grip, flat over the cell;
# its top runs back over the screen, then steps down to the stock, where the cheek pad lies
STEP = (-0.075, -0.092, 0.016)   # the step's top and foot along the receiver, and how far down it steps
BODY = [(BUTT_Y + 0.018, -0.046), (-0.19, -0.036), (-0.115, -0.006), (-0.07, 0.030), (-0.035, UNDER),
        (FRONT_Y, UNDER), (FRONT_Y, 0.098), (FRONT_Y - 0.026, TOP), (STEP[0], TOP), (STEP[1], TOP - STEP[2]),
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
SHROUD_HAZARD = [(FRONT_Y - 0.008, UNDER + 0.003), (0.518, UNDER + 0.003), (0.536, UNDER + 0.018),
                 (FRONT_Y - 0.008, UNDER + 0.018)]


# the rifle's looks: receiver gunmetal, panels ceramic, grip and stock slate, its light photon
M = {'receiver': 'rifle_receiver', 'fitting': 'rifle_fitting', 'rail': 'rifle_rail', 'panel': 'rifle_panel',
     'stock': 'rifle_stock', 'grip': 'rifle_grip', 'accent': 'rifle_accent', 'cell': 'rifle_cell',
     'glow': 'rifle_glow', 'lit': 'rifle_lit', 'screen': 'rifle_screen', 'digit': 'rifle_digit',
     'seam': 'rifle_seam', 'vent': 'rifle_vent', 'band': 'rifle_grip_band'}
for _name, (_ramp, _step, _rough, _metal, _glow) in {
        'rifle_receiver': ('gunmetal', 6, 0.45, 0.6, False), 'rifle_fitting': ('gunmetal', 4, 0.5, 0.6, False),
        'rifle_rail': ('gunmetal', 8, 0.4, 0.7, False), 'rifle_panel': ('ceramic', 10, 0.5, 0.0, False),
        'rifle_stock': ('slate', 7, 0.7, 0.0, False), 'rifle_grip': ('slate', 5, 0.8, 0.0, False),
        'rifle_accent': ('hazard', 6, 0.6, 0.0, False), 'rifle_cell': ('gunmetal', 8, 0.5, 0.5, False),
        'rifle_glow': ('photon', 10, 0.5, 0.0, True), 'rifle_lit': ('photon', 13, 0.5, 0.0, True),
        'rifle_screen': ('void', 2, 0.3, 0.0, False), 'rifle_digit': ('photon', 11, 0.5, 0.0, True),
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


def _receiver():
    """The receiver: its body and stock, ceramic and slate panels, the ceramic's seams, the hazard band down each side
    and its mark at the butt, the raked grip with its finger bands, the trigger and its guard."""
    obs = [wk.prism('rifle.body', BODY, -HALF, HALF, M['receiver'], axis=0)] + _stock()
    obs += _sides('rifle.stock_panel', STOCK_PANEL, M['panel']) + _sides('rifle.stock_lower', STOCK_LOWER, M['stock'])
    obs += _sides('rifle.front_panel', FRONT_PANEL, M['panel'])
    obs += _seams(STOCK_PANEL, SEAMS[:2]) + _seams(FRONT_PANEL, SEAMS[2:])
    obs += _sides('rifle.hazard', HAZARD, M['accent'], 0.0015)
    obs += _sides('rifle.hazard_mark', HAZARD_MARK, M['accent'], 0.003)   # over the stock's panel
    lean = math.tan(math.radians(RAKE))   # the grip's middle line: its foot back, its top ahead

    def section(z, k):
        return [(x, z * lean + v, z) for x, v in wk.chamfered(0.028 * k, 0.034 * k, 0.008)]
    top, foot = GRIP_ENDS
    obs.append(wk.loft('rifle.grip', [section(top, 0.94), section(0.015, 1.0), section(-0.03, 1.0),
                                        section(foot, 0.94)], M['grip']))
    for k, z in enumerate((0.002, -0.022, -0.046)):   # the finger bands round it
        obs.append(wk.loft(f'rifle.grip_band{k}', [section(z, 1.07), section(z + 0.005, 1.07)], M['band']))
    obs.append(wk.prism('rifle.grip_foot', [(x, foot * lean + v) for x, v in wk.chamfered(0.032, 0.040, 0.009)],
                          foot - 0.007, foot + 0.002, M['fitting'], axis=2))
    obs.append(wk.box('rifle.guard', (-0.005, 0.012, -0.007), (0.005, TRIGGER_FRONT, 0.001), M['fitting']))
    obs.append(wk.box('rifle.guard_post', (-0.005, TRIGGER_FRONT - 0.009, -0.007), (0.005, TRIGGER_FRONT, UNDER),
                        M['fitting']))
    obs.append(wk.box('rifle.trigger', (-0.0035, 0.036, 0.012), (0.0035, 0.044, UNDER), M['fitting']))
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
    bot = BORE - FORE_BOTTOM   # the guard's foot, where the left fist's fingers close
    obs.append(wk.prism('rifle.shroud_guard', [(y0 + 0.012, UNDER + 0.002), (y0 + 0.018, bot), (y1 - 0.034, bot),
                                               (y1 - 0.028, UNDER + 0.002)], -HALF + 0.006, HALF - 0.006,
                        M['grip'], axis=0))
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


# each digit's lit bars on a seven-bar face: top, top left, top right, middle, bottom left, bottom right, bottom
SEVEN = {'0': 'abcefg', '1': 'cf', '2': 'acdeg', '3': 'acdfg', '4': 'bcdf', '5': 'abdfg', '6': 'abdefg', '7': 'acf',
         '8': 'abcdefg', '9': 'abcdfg'}
BARS = {'a': (0, 1, 1, 1), 'b': (0, 0.5, 0, 1), 'c': (1, 0.5, 1, 1), 'd': (0, 0.5, 1, 0.5), 'e': (0, 0, 0, 0.5),
        'f': (1, 0, 1, 0.5), 'g': (0, 0, 1, 0)}


def screen(shots=PLACEHOLDER_SHOTS):
    """The small screen at the back of the receiver, tilted up toward the eye: dark glass in a fitting, the shots
    left in lit bars. At game size it reads as a lit spot; in first person, as the number."""
    top = TOP
    y0, y1 = SCREEN_Y
    tilt = math.radians(35.0)   # its face turned up and back toward the eye along the sights
    h = (y1 - y0) / math.cos(tilt)
    hood = 0.034   # the box's height at its front: its slope stays above the receiver's top all the way back
    obs = [wk.prism('rifle.screen_box', [(y0, top), (y1, top), (y1, top + hood), (y0, top + hood - (y1 - y0) *
                                           math.tan(tilt))], -0.02, 0.02, M['fitting'], axis=0)]
    # the face: a plane on the box's slope, the glass and its digits just proud of it
    base = np.array([0.0, y0, top + hood - (y1 - y0) * math.tan(tilt)])
    up = np.array([0.0, math.cos(tilt), math.sin(tilt)])
    out = np.array([0.0, -math.sin(tilt), math.cos(tilt)])

    def quad(name, x0, x1, v0, v1, lift, mat):
        pts = [base + np.array([x, 0, 0]) + up * v + out * lift for x, v in ((x0, v0), (x1, v0), (x1, v1), (x0, v1))]
        pts += [p - out * 0.001 for p in pts]
        return wk.mesh(name, pts, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3),
                                     (3, 7, 4, 0)], mat)
    obs.append(quad('rifle.glass', -0.016, 0.016, 0.004, h - 0.004, 0.0012, M['screen']))
    text = f'{shots:02d}'[-2:]
    dw, dh, t = 0.009, 0.016, 0.0018
    for k, ch in enumerate(text):
        x0 = -0.011 + k * 0.013
        for bar in SEVEN[ch]:
            u0, v0, u1, v1 = BARS[bar]
            xa, xb = x0 + min(u0, u1) * dw - t / 2, x0 + max(u0, u1) * dw + t / 2
            va, vb = 0.007 + min(v0, v1) * dh - t / 2, 0.007 + max(v0, v1) * dh + t / 2
            obs.append(quad(f'rifle.digit{k}{bar}', xa, xb, va, vb, 0.0022, M['digit']))
    # the glass wraps round the box's sides under its slope, lit, so seen from the side (the figure's side views,
    # the inventory's picture) the screen still reads as a lit spot
    ya, yb = y0 + 0.008, y1 - 0.003
    slope = [top + hood - (y1 - y) * math.tan(tilt) - 0.003 for y in (ya, yb)]
    side = [(ya, top + 0.003), (yb, top + 0.003), (yb, slope[1]), (ya, slope[0])]
    for x0, x1 in ((-0.0212, -0.0199), (0.0199, 0.0212)):
        obs.append(wk.prism('rifle.screen_side', side, x0, x1, M['glow'], axis=0))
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


def build(shots=PLACEHOLDER_SHOTS):
    """The photon rifle in its frame: {'body': [objects], 'cell': [objects]}, the cell apart so a reload carries it."""
    body = _receiver() + _shroud() + _emitter() + _rail() + screen(shots) + _well()
    seated = cell()
    wk.transform(body + seated, FRAME)
    return {'body': body, 'cell': seated}


def muzzle():
    """The muzzle's middle in the rifle's frame."""
    return (-BORE, 0.0, MUZZLE_Y)
