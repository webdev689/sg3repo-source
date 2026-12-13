"""The rifle's sights, one fitted at a time on its integrated rail (photon_rifle.py `RAIL`): iron sights, a red dot
(the page draws the dot) and a short optic of about three times (the page draws the reticle).

Each looks along its own sight line (`SIGHTS` `line`), square over the rail's middle, and names the point on it the
page aims by (`aim`); `aimed` is where the eye stands, the sight's own distance (`relief`) behind its rear. A sight
is built in the rifle's working space and laid in its frame, so it is held and slung as the rifle is. Its glass is a
look the caller names: tinted on the figure and the items, a hole in first person, so the page shows its own drawing
through it."""
import weaponkit as wk
from photon_rifle import FRAME, RAIL, RAIL_TOP

NAMES = ('iron', 'reddot', 'optic')
# the sight lines' heights: the optic's and the red dot's clear of the rifle's screen behind the rail; the iron
# sights' higher, so aimed the eye looks over the screen at the post
LOW, HIGH = RAIL_TOP + 0.034, RAIL_TOP + 0.046
# the iron sights along the rail: the rear sight's base and the aperture's ring on it; the front sight's base and
# its post; the aperture's hole and the post's width, wide enough to read on the screen when aimed
REAR, APERTURE, HOLE = (RAIL[0] + 0.016, RAIL[0] + 0.040), 0.009, 0.004
FRONT, POST = (RAIL[1] - 0.030, RAIL[1] - 0.004), 0.005
# the red dot's housing along the rail, its window's width and height and its walls; the optic's tube, bells and
# lenses (its eyepiece's back and its objective's front along the rail), and its rings along the rail
HOUSING, WINDOW, WALL = (0.112, 0.152), (0.026, 0.020), 0.004
TUBE_R, EYEPIECE, OBJECTIVE, RINGS = 0.0165, (0.058, 0.0195), (0.272, 0.0205), (0.110, 0.200)
LENS_R = 0.016
# where each aims (the aim point's place along the rail) and how far behind its rear glass or aperture the eye stands
# when aimed: near enough that the window and the lens read large, as a sight does held to the eye
SIGHTS = {'iron': {'line': HIGH, 'aim': (FRONT[0] + FRONT[1]) / 2, 'rear': REAR[0] + 0.010, 'relief': 0.16},
          'reddot': {'line': LOW, 'aim': HOUSING[1] - 0.012, 'rear': HOUSING[1] - 0.012, 'relief': 0.13,
                     'window': (WINDOW[0] / 2, WINDOW[1] / 2)},
          'optic': {'line': LOW, 'aim': EYEPIECE[0] - 0.001, 'rear': EYEPIECE[0] - 0.001, 'relief': 0.075,
                    'lens': LENS_R}}

M = {'body': 'sight_body', 'fitting': 'sight_fitting', 'lit': 'sight_lit'}
GLASS = {'window': 'sight_glass', 'lens': 'sight_lens'}   # the figure's and the item's glass
HOLE_LOOK = 'sight_hole'   # first person's: see-through
for _name, (_ramp, _step, _rough, _metal, _glow) in {
        'sight_body': ('gunmetal', 5, 0.5, 0.6, False), 'sight_fitting': ('gunmetal', 7, 0.45, 0.6, False),
        'sight_lit': ('photon', 12, 0.5, 0.0, True), 'sight_glass': ('indigo', 4, 0.15, 0.3, False),
        'sight_lens': ('indigo', 6, 0.15, 0.3, False)}.items():
    wk.look(_name, _ramp, _step, _rough, _metal, glow=_glow)
wk.look(HOLE_LOOK, 'void', 0, hole=True)


def aim_point(sight):
    """The point the page aims by, in the rifle's working space (x, y, z)."""
    return (0.0, SIGHTS[sight]['aim'], SIGHTS[sight]['line'])


def aimed(sight):
    """Where the eye stands aimed with `sight`, in the rifle's working space: on the sight line, its relief behind the
    sight's rear glass or aperture."""
    s = SIGHTS[sight]
    return (0.0, s['rear'] - s['relief'], s['line'])


def _pair(name, x0, x1, y0, y1, z0, z1, mat):
    """Two boxes, mirrored across the sight line: `x0` to `x1` out on each side."""
    return [wk.box(f'{name}_{"lr"[s > 0]}', (min(s * x0, s * x1), y0, z0), (max(s * x0, s * x1), y1, z1), mat)
            for s in (-1, 1)]


def iron(glass=None):
    """The iron sights: the rear aperture and the front post, each on its base on the rail."""
    LINE = SIGHTS['iron']['line']
    base = RAIL_TOP + 0.008
    y0, y1 = REAR
    ring = SIGHTS['iron']['rear']
    obs = [wk.box('sight.rear_base', (-0.013, y0, RAIL_TOP), (0.013, y1, base), M['body'])]
    obs += _pair('sight.rear_ear', 0.0095, 0.0135, y0 + 0.004, y1 - 0.006, base, LINE + 0.010, M['body'])
    obs.append(wk.box('sight.rear_stem', (-0.004, ring - 0.002, base), (0.004, ring + 0.002, LINE - APERTURE + 0.002),
                      M['fitting']))
    obs.append(wk.ring('sight.aperture', ring - 0.002, ring + 0.002, APERTURE, HOLE, M['fitting'], (0.0, LINE), 20))
    y0, y1 = FRONT
    post = SIGHTS['iron']['aim']
    obs.append(wk.box('sight.front_base', (-0.012, y0, RAIL_TOP), (0.012, y1, base), M['body']))
    obs += _pair('sight.front_ear', 0.008, 0.012, y0 + 0.003, y1 - 0.003, base, LINE + 0.004, M['body'])
    obs.append(wk.box('sight.post', (-POST / 2, post - 0.003, base), (POST / 2, post + 0.003, LINE), M['fitting']))
    obs.append(wk.box('sight.post_lit', (-POST / 2 + 0.001, post - 0.0036, LINE - 0.005),
                      (POST / 2 - 0.001, post - 0.003, LINE - 0.0015), M['lit']))
    return obs


def reddot(glass=GLASS['window']):
    """The red dot: a squared housing on a low mount, its window's glass across it."""
    LINE = SIGHTS['reddot']['line']
    y0, y1 = HOUSING
    w, h = WINDOW
    floor, roof, side = LINE - h / 2, LINE + h / 2, w / 2 + WALL
    obs = [wk.box('sight.dot_mount', (-0.014, y0 - 0.004, RAIL_TOP), (0.014, y1 + 0.004, RAIL_TOP + 0.006),
                  M['fitting'])]
    obs.append(wk.box('sight.dot_floor', (-side, y0, RAIL_TOP + 0.006), (side, y1, floor), M['body']))
    obs += _pair('sight.dot_wall', w / 2, side, y0, y1, floor, roof, M['body'])
    top = [(-side, roof), (side, roof), (side, roof + WALL - 0.002), (side - 0.003, roof + WALL),
           (-side + 0.003, roof + WALL), (-side, roof + WALL - 0.002)]
    obs.append(wk.prism('sight.dot_roof', top, y0, y1, M['body']))
    obs.append(wk.box('sight.dot_knob', (side, y0 + 0.012, LINE - 0.006), (side + 0.005, y0 + 0.024, LINE + 0.004),
                      M['fitting']))
    at = SIGHTS['reddot']['aim']
    obs.append(wk.box('sight.window', (-w / 2, at - 0.00075, floor), (w / 2, at + 0.00075, roof), glass))
    return obs


def optic(glass=GLASS['lens']):
    """The optic: its tube, flared bells and lenses, its two turrets, on two ring mounts."""
    LINE = SIGHTS['optic']['line']
    (back, r_eye), (front, r_obj) = EYEPIECE, OBJECTIVE
    profile = [(back, r_eye), (back + 0.026, r_eye), (back + 0.032, TUBE_R), (front - 0.044, TUBE_R),
               (front - 0.032, r_obj), (front, r_obj)]
    rings = [[(x, y, z) for x, z in wk.circle(r, 24, (0.0, LINE))] for y, r in profile]
    obs = [wk.loft('sight.tube', rings, M['body'])]
    for k, y in enumerate(RINGS):
        obs.append(wk.ring(f'sight.ring{k}', y - 0.006, y + 0.006, TUBE_R + 0.003, TUBE_R - 0.002, M['fitting'],
                           (0.0, LINE), 24))
        obs.append(wk.box(f'sight.ring_base{k}', (-0.009, y - 0.006, RAIL_TOP),
                          (0.009, y + 0.006, LINE - TUBE_R + 0.002), M['fitting']))
    mid = (RINGS[0] + RINGS[1]) / 2
    obs.append(wk.prism('sight.turret_top', wk.circle(0.008, 16, (0.0, mid)), LINE + TUBE_R - 0.002,
                        LINE + TUBE_R + 0.009, M['fitting'], axis=2))
    obs.append(wk.prism('sight.turret_side', wk.circle(0.008, 16, (mid, LINE)), TUBE_R - 0.002, TUBE_R + 0.009,
                        M['fitting'], axis=0))
    obs.append(wk.ring('sight.eyepiece', back - 0.0012, back, LENS_R, 0.0, glass, (0.0, LINE), 24))
    obs.append(wk.ring('sight.objective', front, front + 0.0012, r_obj - 0.0025, 0.0, glass, (0.0, LINE), 24))
    return obs


BUILD = {'iron': iron, 'reddot': reddot, 'optic': optic}


def build(sight, hole=False):
    """Sight `sight` in the rifle's frame: its objects, its glass a hole if `hole` (first person's)."""
    glass = {'iron': None, 'reddot': GLASS['window'], 'optic': GLASS['lens']}[sight]
    return wk.transform(BUILD[sight](HOLE_LOOK if hole and glass else glass), FRAME)


def in_frame(p):
    """A point of the rifle's working space in its frame (the grip's middle at the origin, the muzzle along +Z)."""
    x, y, z = p
    return (-z, -x, y)
