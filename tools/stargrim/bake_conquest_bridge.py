"""Build the walkable Conquest bridge in metres, facing -Z, deck at y=0.

python3 bake_conquest_bridge.py /path/to/unpacked-keel-yard-parent output-directory
Conquest WebGPU 2.1, with the aft seal opened onto the Iron Vow passage.
Use the original sealed fit to verify that the source geometry still matches.
The open canopy gets its view from the space pass. Only the live glass chart
uses non-atlas UVs. The other materials come from the supplied Keel Yard.
"""
import json
from math import cos, sin, pi, sqrt, radians, dist, hypot, ceil
from pathlib import Path
from struct import Struct
import sys

SIZE = 1024
PACK = Struct('<12f')
DEFAULT_UV = ((0, 1), (0, 0), (1, 0), (1, 1))
SIDES = (-1, 1)
# Pad numbers run port to starboard facing the bow. Bearings are window bay centres.
WINDOW_PADS = (-72, -36, 36, 72)
PAD_RADIUS = 4.75


def materials(root, path):
    from PIL import Image

    directory = root / 'Stargrim-Keel-Yard-v1'
    decks = directory / 'Decks/crimson'
    tiles = json.loads((decks / 'atlas.json').read_text())['tiles']
    with Image.open(decks / 'atlas.png') as source:
        originals = source.copy()
    textures = {}
    names = ('ceiling hull hullA paint paintDark plate black brushed copper '
             'darkGlass edge mark rib rubber seam service tread trim caution '
             'litAmber litBlue litDim litWhite litRed label_01_ivory label_02_ivory '
             'label_03_ivory label_04_ivory label_AIRLOCK_rubber')
    for name in names.split():
        obj = tiles[name]
        x, y = obj['x'], obj['y']
        tile = originals.crop((x, y, x + obj['w'], y + obj['h']))
        if name.startswith('label'):
            plate = Image.new('RGB', tile.size, (51, 60, 64) if name.endswith('ivory') else (194, 199, 185))
            plate.paste(tile, (0, 0), tile)
            tile = plate
        textures[name] = tile.convert('RGB')
    for name in ('deck', 'wall', 'grate', 'rail'):
        textures[name] = Image.open(directory / 'Materials' / (name + '-base.png')).convert('RGB')
    # Cold white high-output strip, retaining the kit's amber, blue and red indicators.
    textures['litWhite'] = Image.new('RGB', (8, 8), (218, 241, 255))
    textures['litBlue'] = Image.new('RGB', (8, 8), (108, 225, 255))
    atlas = Image.new('RGB', (SIZE, SIZE))
    rects = layout({name: tile.size for name, tile in textures.items()})
    for name, (u, v, w, h) in rects.items():
        tile = textures[name]
        x, y = u-4, v-4
        # Four duplicated boundary pixels prevent bleed under bilinear sampling.
        for dx, sx, tw in [(0, 0, 4), (4, 0, w), (4+w, w-1, 4)]:
            for dy, sy, th in [(0, 0, 4), (4, 0, h), (4+h, h-1, 4)]:
                clip = tile.crop((sx, sy, sx + (w if dx == 4 else 1), sy + (h if dy == 4 else 1)))
                atlas.paste(clip.resize((tw, th), Image.Resampling.NEAREST), (x+dx, y+dy))
    atlas.save(path)
    return rects


def layout(sizes):
    """The original material rectangles, also used for offline geometry checks."""
    rects = {}
    x = y = height = 0
    for name, (w, h) in sorted(sizes.items(), key=lambda pair: -pair[1][1]):
        if x + w + 8 > SIZE:
            x, y, height = 0, y + height, 0
        if y + h + 8 > SIZE:
            raise ValueError('Bridge atlas overflow')
        rects[name] = (x+4, y+4, w, h)
        height = max(height, h+8)
        x += w+8
    return rects


def normal(a, b, c):
    x, y, z = (v-u for u, v in zip(a, b))
    i, j, k = (v-u for u, v in zip(a, c))
    nx, ny, nz = y*k-z*j, z*i-x*k, x*j-y*i
    length = sqrt(nx*nx + ny*ny + nz*nz)
    return nx/length, ny/length, nz/length


def outline(w, d, cut=0):
    x, z = w/2, d/2
    if not cut:
        return [(-x, -z), (x, -z), (x, z), (-x, z)]
    return [(-x+cut, -z), (x-cut, -z), (x, -z+cut), (x, z-cut),
            (x-cut, z), (-x+cut, z), (-x, z-cut), (-x, -z+cut)]


def circle(n):
    return [(sin(2*pi*i/n), -cos(2*pi*i/n)) for i in range(n)]


class Geometry:
    def __init__(self, atlas):
        self.atlas = atlas
        self.data = bytearray()
        self.yaw(0)

    def yaw(self, angle):
        self.c, self.s = cos(radians(angle)), sin(radians(angle))

    def face(self, mat, points, uv=None, ao=1):
        corners = [(x*self.c-z*self.s, y, z*self.c+x*self.s) for x, y, z in points]
        n = normal(*corners[:3])
        if mat == 'chart':
            u, v, w, h, light = 0, 0, SIZE, SIZE, 10.
        else:
            u, v, w, h = self.atlas[mat]
            light = .34 if mat.startswith('label_') else float(mat.startswith('lit'))
        if uv is None:
            a, b = dist(points[0], points[-1]), dist(points[0], points[1])
            uv = [(s*min(1., 64*a/w), t*min(1., 64*b/h)) for s, t in DEFAULT_UV]
        rows = []
        for (x, y, z), (s, t) in zip(corners, uv, strict=True):
            shade = ao(x, y, z) if callable(ao) else ao
            rows.append(PACK.pack(x, y, z, *n, (u+s*w)/SIZE, (v+t*h)/SIZE, light, shade,
                                  float(mat.startswith('paint')), 0))
        for i in range(2, len(rows)):
            self.data.extend(rows[0]+rows[i-1]+rows[i])

    def cap(self, mat, points, reverse=False, ao=1):
        if reverse:
            points = list(reversed(points))
        # Horizontal pipes end in YZ faces. Keep the kit's texel size on small fittings.
        axis = 1 if points[0][0] == points[1][0] == points[2][0] else 0
        u0, v0 = min(p[axis] for p in points), min(p[2] for p in points)
        _, _, w, h = self.atlas[mat]
        dx = max(w/64, max(p[axis] for p in points)-u0)
        dz = max(h/64, max(p[2] for p in points)-v0)
        uv = [((p[axis]-u0)/dx, (p[2]-v0)/dz) for p in points]
        self.face(mat, points, uv, ao)

    def bands(self, mat, lower, upper, ao=1):
        _, _, w, h = self.atlas[mat]
        for i in range(len(lower)):
            a, b, c, d = lower[i-1], upper[i-1], upper[i], lower[i]
            # Split long runs of conduit or steel to avoid stretching one metre
            # of small-scale detail across a four-metre frame.
            count = max(1, ceil(dist(a, b)*64/h-.05)) if not mat.startswith('lit') else 1
            if count == 1:
                self.face(mat, (a, b, c, d), ao=ao)
                continue
            left, right = a, d
            for j in range(1, count+1):
                p = tuple(x+(y-x)*j/count for x, y in zip(a, b))
                q = tuple(x+(y-x)*j/count for x, y in zip(d, c))
                sx = min(1., 64*dist(a, d)/w)
                self.face(mat, (left, p, q, right), [(0, 1), (0, 0), (sx, 0), (sx, 1)], ao)
                left, right = p, q

    def box(self, mat, x, y, z, w, h, d, cut=0, slope=0, ao=1, skew=0):
        # Sloped columns follow the canopy pitch. Chamfers follow the column.
        loop = outline(w, d, cut)
        def ring(t):
            return [(x+i+skew*t, y+t, z+k+slope*t) for i, k in loop]
        low, high = ring(-h/2), ring(h/2)
        self.bands(mat, low, high, ao)
        self.cap(mat, low, ao=ao)
        self.cap(mat, high, True, ao)

    def panel(self, mat, x, y, z, w, h, ao=1):
        self.face(mat, [(x+w/2, y-h/2, z), (x+w/2, y+h/2, z),
                        (x-w/2, y+h/2, z), (x-w/2, y-h/2, z)],
                  [(1, 1), (1, 0), (0, 0), (0, 1)], ao)

    def tube(self, mat, x, y, z, r, length, axis='y', n=8, caps=False):
        def ring(t):
            if axis == 'x':
                return [(x+t, y-i*r, z+k*r) for i, k in circle(n)]
            return [(x+i*r, y+t, z+k*r) for i, k in circle(n)]
        low, high = ring(-length/2), ring(length/2)
        self.bands(mat, low, high)
        if caps:
            self.cap(mat, low)
            self.cap(mat, high, True)

    def ring(self, mat, y, inside, outside, n=48, gap=0, z=0, ao=1):
        for i in range(n):
            a, b = 2*pi*(i+gap/2)/n, 2*pi*(i+1-gap/2)/n
            pts = [(sin(t)*r, y, z-cos(t)*r) for t, r in
                   [(a, inside), (b, inside), (b, outside), (a, outside)]]
            self.face(mat, pts if y < 2 else pts[::-1], ao=ao)


def plate_grid(g, y, material, connected):
    """Clip the square 64 ppm material to the faceted pressure shell."""
    def shade(x, _, z):
        r = hypot(x, z)
        edge = min(1., max(.45, (7.23-r)*.78))
        # The table, outer coaming and transfer cradles shadow the adjoining plates.
        if y > 1:
            return edge*.8
        rear = min(1., max(.59, 4.6-z))
        return .77*edge*rear*min(1., max(.33, r-1.36))

    for u in range(-8, 8):
        for v in range(-8, 8):
            pts = [(u, v), (u+1, v), (u+1, v+1), (u, v+1)]
            # The original passage floor begins at world z = -5. Make the
            # last four plates meet it edge to edge, avoiding a coplanar lip.
            if connected and y == 0 and v == 6 and -2 <= u < 2:
                pts = [(u, v), (u+1, v), (u+1, 6.8), (u, 6.8)]
            else:
                pts = clip_to_shell(pts)
            if len(pts) > 2:
                if y == 0:
                    pts.reverse()
                uv = [((x-u+u%4)/4, (z-v+v%4)/4) for x, z in pts]
                g.face(material, [(x, y, z) for x, z in pts], uv, shade)


def clip_to_shell(pts):
    for step in range(24):
        angle = pi*step/12
        cut = []
        for j, (x, z) in enumerate(pts):
            px, pz = pts[j-1]
            k = x*sin(angle) - z*cos(angle) - 6.82
            prev = px*sin(angle) - pz*cos(angle) - 6.82
            if (prev < 0) != (k < 0):
                t = prev/(prev-k)
                cut.append((px+t*(x-px), pz+t*(z-pz)))
            if k < 0:
                cut.append((x, z))
        pts = cut
    return pts


def structure(g, connected):
    b = g.box
    for angle in range(-144, 181, 36):
        g.yaw(angle)
        if angle != 180:
            # Deep coaming and low steel lipped sill, with air return slots.
            b('plate', 0, .135, -6.43, 4.22, .29, .57, ao=.68)
            b('hullA', 0, .278, -6.34, 4.15, .135, .71)
            b('brushed', 0, .354, -6.32, 4.19, .028, .77)
            b('rubber', 0, .392, -6.54, 4.25, .05, .21)
            b('paintDark', 0, .259, -5.97, 3.78, .058, .05)
            for x in (-1.25, 0, 1.25):
                g.panel('grate', x, .12, -6.135, .94, .135)
                b('litAmber', x, .042, -6.124, .30, .018, .02)
            for side in SIDES:
                x = side*1.32
                b('rail', x, .367, -6.24, .83, .036, .29, .046)
                b('grate', x, .385, -6.24, .729, .012, .193)
                b('edge', x, .267, -5.929, .161, .091, .066, .012)
                b('litAmber', x, .252, -5.889, .093, .021, .014)
                # Service joints and recessed fasteners in the close-up bow sill.
                b('plate', .73*side, .369, -6.186, .012, .003, .485)
                for offset in (.668, .789):
                    g.tube('plate', offset*side, .37, -6.03, .028, .005, n=8, caps=True)
                    g.tube('seam', offset*side, .373, -6.03, .015, .003, n=6, caps=True)
        # Continuous header and cable chase above the sweep of the windows.
        b('plate', 0, 4.78, -6.18, 4.26, .87, 1.02, ao=.72)
        b('hull', 0, 4.35, -6.08, 4.03, .14, .94)
        b('rubber', 0, 4.255, -6.01, 4.03, .076, .43)
        b('paint', 0, 4.43, -5.685, 3.81, .117, .28)
        b('black', 0, 4.72, -5.646, 3.63, .38, .16)
        for height, pipe in [(4.63, 'copper'), (4.79, 'rail')]:
            g.tube(pipe, 0, height, -5.525, .068, 3.69, 'x')
        for x in (-1.34, 0, 1.34):
            b('hull', x, 4.73, -5.51, .12, .45, .26, .04)
        for side in SIDES:
            x = side*.86
            b('rail', x, 4.277, -5.78, 1.56, .111, .31, .055)
            b('litWhite', x, 4.219, -5.756, 1.40, .027, .118)
            b('litBlue', x, 4.28, -5.617, 1.39, .017, .014)
            # Short angular corbels meet the header. No struts cross the horizon.
            if abs(angle) < 144:
                b('plate', side*1.734, 3.994, -6.028, .211, .555, .314,
                  .036, .14, skew=-side*.792)
                b('brushed', side*1.734, 3.994, -5.849, .109, .555, .061,
                  .019, .14, skew=-side*.792)
                b('paint', side*1.734, 3.994, -5.809, .073, .381, .029,
                  .008, .14, skew=-side*.792)
        # The two aft service walls and the access bulkhead replace three glazed spans.
        if angle == 180 and connected:
            portal(g)
        elif abs(angle) >= 144:
            b('wall', 0, 2.48, -6.65, 4.34, 4.71, .18, ao=.76)
            for side in SIDES:
                b('hullA', side*1.63, 2.25, -6.36, .69, 3.96, .41)
                b('paintDark', side*1.63, 2.25, -6.14, .17, 3.92, .06)
        # Handrail follows the side galleries. Leave an uninterrupted forward view.
        if 72 <= abs(angle) <= 108:
            for height, radius, mat in [(.61, .024, 'copper'), (.94, .046, 'brushed')]:
                g.tube(mat, 0, height, -5.99, radius, 3.91, 'x', 10, True)
            for x in (-1.84, -.65, .65, 1.84):
                b('plate', x, .58, -6.015, .095, .72, .142, .024)
                b('paint', x, .409, -6.015, .142, .135, .22, .03)
                b('edge', x, .855, -5.945, .10, .046, .059)
        # Radial rafters and overhead maintenance panels.
        b('plate', 0, 4.998, -3.57, .69, .26, 4.2, ao=.8)
        for side in SIDES:
            b('edge', side*.297, 4.845, -3.61, .066, .097, 4.15)
            b('rubber', side*.54, 5.04, -4.15, .26, .15, 2.24)
            b('litWhite', side*.54, 4.961, -4.15, .117, .024, 2.04)
        for offset in (-4.66, -3.46, -2.26):
            b('hullA', 0, 4.866, offset, .68, .075, .15)
            b('litBlue', 0, 4.821, offset, .16, .02, .057)
        # Bevels, exterior flange, inboard cap and copper conduit on inclined posts.
        g.yaw(angle+18)
        b('rubber', 0, 2.39, -6.705, .32, 4.66, .47, .058, .14)
        b('hull', 0, 2.39, -6.536, .26, 4.62, .42, .076, .14)
        b('plate', 0, 2.39, -6.321, .151, 4.51, .04, .01, .14)
        b('trim', 0, 2.39, -6.294, .043, 4.46, .03, 0, .14)
        for y in (.49, 4.08):
            z = -6.54 + (y-2.39)*.14
            b('hullA', 0, y, z, .52, .59, .72, .10, .14)
            b('edge', 0, y, z+.355, .34, .445, .078, .03, .14)
            b('plate', 0, y, z+.405, .215, .31, .046, .015, .14)
            b('litAmber', 0, y, z+.438, .092, .027, .029)
        b('rail', 0, 4.44, -5.983, .54, 1.08, .88, .082, .78)
        b('paint', 0, 4.493, -5.554, .32, .98, .13, .035, .78)
        b('rubber', 0, .276, -6.449, .63, .58, .925, .072)
        b('hull', 0, .49, -6.405, .559, .247, .906, .081)
        b('plate', 0, .416, -5.949, .356, .232, .082, .023)
        b('paint', 0, .418, -5.902, .228, .127, .019)
        for side in SIDES:
            b('hullA', side*.166, .423, -5.904, .064, .214, .075, .018)
            b('litWhite', side*.166, .437, -5.861, .023, .117, .011)


def portal(g):
    """Link the existing double-sided Command threshold to the bridge.

    Viewed from the table, the jambs run between local Z 5.2 and 6.7. Their
    inner faces leave the same three-metre opening as the passage. The
    passage supplies its own airlock, trim, lighting and grate at the seam.
    """
    b = g.box
    b('wall', 0, 4.01, -6.662, 3.1, 1.672, .18, ao=.76)
    b('hullA', 0, 3.333, -5.96, 3.62, .36, 1.55, .076, ao=.84)
    b('plate', 0, 3.80, -6.31, 3.30, .61, .60, .069)
    b('rib', 0, 3.78, -5.992, 2.83, .278, .066, .032)
    b('paintDark', 0, 3.515, -5.67, 3.34, .083, .994, .039)
    b('rubber', 0, 3.26, -5.186, 2.59, .122, .074, .029)
    b('litWhite', 0, 3.248, -5.141, 2.33, .048, .024)
    for s in SIDES:
        b('wall', s*1.845, 2.421, -6.65, .65, 4.858, .18, ao=.76)
        b('hullA', s*1.78, 2.10, -5.954, .56, 4.23, 1.508, ao=.87)
        b('plate', s*1.65, 1.565, -5.205, .241, 3.159, .126, .036)
        b('rail', s*1.65, 1.55, -5.141, .102, 2.861, .043, .018)
        for y in (.39, 2.61):
            b('paint', s*1.65, y, -5.158, .22, .29, .15, .028)
            b('litAmber', s*1.65, y, -5.072, .052, .173, .032)
        # Directional markers continue the original deck's two guide strips.
        b('brushed', s*1.338, .015, -6.08, .09, .023, 1.386)
        b('litAmber', s*1.338, .028, -6.08, .025, .007, .98)
    b('rubber', 0, .005, -6.073, 2.51, .024, 1.446, .082)
    b('tread', 0, .019, -6.073, 2.38, .013, 1.31, .052)


def deck(g, connected):
    g.yaw(0)
    plate_grid(g, 0, 'deck', connected)
    plate_grid(g, 5.14, 'ceiling', connected)
    g.ring('black', .003, .81, 2.26, ao=.46)
    g.ring('grate', .006, 1.36, 2.21, gap=.025, ao=lambda x, _, z: .36+.41*(hypot(x,z)-1.36)/.85)
    g.ring('brushed', .009, 2.23, 2.273, ao=.78)
    g.ring('rail', .004, 2.277, 2.39)
    g.ring('litAmber', .008, 2.31, 2.338, 24, .20)
    g.ring('plate', .003, 5.34, 5.83, 64, .015)
    g.ring('grate', .006, 5.43, 5.73, 64, .027)
    g.ring('edge', .007, 5.39, 5.415, 64)
    g.ring('litAmber', .008, 5.785, 5.811, 32, .47)
    for angle in range(0, 360, 36):
        g.yaw(angle)
        for s in SIDES:
            g.box('mark', .42*s, .003, -2.93, .033, .005, .76)
            g.box('mark', .36*s, .003, -2.56, .15, .005, .027)
            g.box('rail', .421*s, .004, -4.34, .11, .009, 1.59)
            g.box('litAmber', .421*s, .01, -4.35, .03, .008, 1.32)
            for z in (-5.17, -3.49):
                g.box('brushed', .421*s, .008, z, .13, .015, .085)
    # Suspended drum and central scanner.
    g.yaw(0)
    for mat, y, r, h in [('rail', 4.945, 1.915, .32), ('paintDark', 4.74, 1.75, .11),
                         ('hull', 4.59, 1.62, .20), ('black', 4.402, 1.24, .20),
                         ('brushed', 4.23, .65, .19), ('litBlue', 4.10, .435, .08)]:
        g.tube(mat, 0, y, 0, r, h, n=32, caps=True)
    g.ring('litWhite', 4.484, 1.32, 1.51, 20, .13)
    g.ring('litBlue', 4.291, .86, .90, 32, .035)


def chart(g):
    """The glass itself is exactly 2.6 x 1.625 m. No projected cards or keyboards."""
    g.yaw(0)
    # Vented heavy pedestal. Vary cross section at each joint rather than
    # interpenetrating boxes, so the bezel and bottom lip read from low angles.
    def profile(y, w, d, corner):
        return [(x, y, z) for x, z in outline(w, d, corner)]

    stem = profile(.001, 2.66, 1.81, .325)
    for mat, y, w, d, cut, ao in (
        ('rubber', .072, 2.66, 1.81, .325, .55),
        ('rail', .141, 2.58, 1.73, .312, .74),
        ('brushed', .167, 2.50, 1.65, .298, .82),
        ('black', .201, 2.42, 1.57, .287, .83),
        ('litBlue', .218, 2.42, 1.57, .287, 1),
        ('hullA', .276, 2.26, 1.41, .236, .86),
        ('plate', .647, 2.26, 1.41, .236, .80),
        ('paint', .716, 2.39, 1.54, .241, .88),
        ('rail', .751, 2.39, 1.54, .241, .88),
        ('rubber', .819, 2.70, 1.78, .202, .73),
        ('edge', .862, 2.79, 1.87, .192, .91),
        ('paintDark', .905, 2.79, 1.87, .192, .98),
        ('litBlue', .925, 2.81, 1.89, .191, 1),
        ('rail', .965, 2.94, 1.99, .162, 1),
        ('hull', .999, 2.94, 1.99, .162, 1),
        ('edge', 1.019, 2.894, 1.944, .150, 1),
        ('rail', 1.019, 2.805, 1.855, .106, 1),
        ('darkGlass', 1.033, 2.744, 1.780, .073, 1),
        ('litDim', 1.033, 2.726, 1.762, .064, 1),
        ('darkGlass', 1.031, 2.602, 1.627, .0006, 1),
        ('black', 1.025, 2.595, 1.620, .0005, 1),
    ):
        ring = profile(y, w, d, cut)
        g.bands(mat, stem, ring, ao)
        stem = ring
    g.face('chart', [(-1.30, 1.03, -.8125), (-1.30, 1.03, .8125),
                     (1.30, 1.03, .8125), (1.30, 1.03, -.8125)],
           [(0, 0), (0, 1), (1, 1), (1, 0)])
    for angle in range(0, 360, 90):
        g.yaw(angle)
        face = .705 if angle%180 == 0 else 1.13
        width = 1.37 if angle%180 == 0 else .58
        g.box('rail', 0, .45, face, width, .338, .068, .024)
        g.box('black', 0, .45, face+.038, width-.074, .254, .027)
        for j in range(6):
            g.box('seam', 0, .342+j*.04, face+.062, width-.112, .016, .04, ao=.76)
        for side in SIDES:
            x = side*(width/2+.076)
            g.box('hull', x, .476, face+.021, .116, .553, .131, .02)
            g.box('paint', x, .552, face+.080, .122, .128, .049, .014)
            g.box('litAmber', x, .672, face+.091, .05, .016, .022)
            g.box('brushed', x, .321, face+.081, .024, .144, .039)


def transmat(g, angle, index, window):
    g.yaw(angle)
    b = g.box
    # Preserve the original walkable tread, concentric coils and indexed canopy.
    z = -PAD_RADIUS
    g.tube('rubber', 0, .019, z, .70, .04, n=20, caps=True)
    g.tube('tread', 0, .039, z, .51, .034, n=20, caps=True)
    g.ring('brushed', .041, .653, .686, 20, z=z)
    g.ring('rail', .042, .481, .642, 20, z=z)
    g.ring('litBlue', .046, .56, .618, 20, .13, z)
    g.ring('litDim', .057, .431, .449, 20, .04, z)
    g.ring('edge', .059, .214, .232, 20, z=z)
    if window:
        window_mount(g, z, index)
        return
    # The sealed Conquest reference used a full-height backplate on the aft wall.
    b('plate', 0, 1.596, -6.10, 1.55, 3.18, .455, .073, ao=.65)
    b('rib', 0, 1.541, -5.884, 1.116, 2.447, .128, .055)
    b('grate', 0, .408, -5.778, .737, .186, .12, .042)
    b('hullA', 0, 1.590, -5.783, .462, 2.021, .161, .071)
    b('rubber', 0, 1.590, -5.689, .38, 1.924, .042)
    b('rail', 0, 1.590, -5.642, .084, 1.924, .086, .018)
    for side in SIDES:
        b('hull', side*.578, 1.623, -5.822, .134, 2.582, .32, .05)
        b('litDim', side*.578, 1.798, -5.654, .021, 1.99, .017)
        guard = side*.623
        b('plate', guard, .38, -5.741, .249, .663, .432, .064)
        b('paint', guard, .731, -5.741, .239, .088, .414, .059)
        g.tube('brushed', side*.381, 1.5, -5.735, .037, 2.335)
        g.tube('copper', side*.331, 3.93, -5.854, .085, 2.13)
        for y in (.974, 2.32, 3.59, 4.127):
            b('service', side*.374, y, -5.772, .246, .096, .251, .033)
        b('rail', side*.621, 3.838, -5.902, .193, 2.20, .269, .043)
    canopy(g, index)


def window_mount(g, z, index):
    """Mount the emitter to its radial rafter and leave the full window height open."""
    b = g.box
    # The numbered plate faces someone approaching along the spoke.
    tag = z + .943
    b('rubber', 0, .018, tag, .79, .032, .443, .072)
    b('brushed', 0, .036, tag, .727, .014, .389, .052)
    b('black', 0, .046, tag, .67, .009, .349, .035)
    g.face('label_%02d_ivory' % index,
           [(-.231, .052, tag+.147), (-.231, .052, tag-.147),
            (.231, .052, tag-.147), (.231, .052, tag+.147)], DEFAULT_UV)
    for side in SIDES:
        b('litAmber', side*.278, .053, tag, .028, .009, .19)
        # Bolt the inboard edge of the canopy to the existing header and rafter.
        b('hullA', side*.228, 4.621, z-.20, .189, .45, 1.002, .038)
        b('brushed', side*.233, 4.627, z+.305, .13, .284, .021)
        g.tube('copper', side*.378, 4.581, z-.486, .056, .319)
    # Raise the original underside from 2.721 to 4.071 m, above the scanner clearance.
    canopy(g, index, 1.35, 5.038 + z)


def canopy(g, index, lift=0, shift=0):
    def b(mat, x, y, z, *args):
        g.box(mat, x, y+lift, z+shift, *args)
    b('rail', 0, 2.949, -5.29, 1.48, .26, 1.554, .15)
    b('hull', 0, 3.113, -4.614, 1.448, .299, .296, .049)
    b('paint', .61, 3.113, -4.453, .08, .264, .032)
    g.panel('label_%02d_ivory' % index, .36, 3.113+lift, -4.463+shift, .306, .195)
    for j in range(7):
        b('rubber', -.462+j*.051, 3.113, -4.46, .019, .112, .014)
    b('litAmber', -.57, 3.113, -4.458, .034, .118, .031)
    b('litWhite', 0, 2.81, -4.592, 1.017, .024, .072)
    g.tube('rubber', 0, 2.793+lift, -5.038+shift, .282, .123, n=12, caps=True)
    g.tube('litBlue', 0, 2.728+lift, -5.038+shift, .178, .014, n=12, caps=True)


def airlock(g):
    g.yaw(180)
    b = g.box
    b('black', 0, 1.466, -6.389, 2.57, 3.026, .298)
    for direction in SIDES:
        def panel(mat, x, y, z, w, h, d, cut=0):
            b(mat, x*direction, y, z, w, h, d, cut)
        panel('rail', .535, 1.387, -6.198, 1.055, 2.689, .144)
        panel('hullA', .545, 1.387, -6.074, .987, 2.636, .108)
        panel('paintDark', .545, 1.387, -6.016, .99, .48, .029)
        panel('brushed', .074, 1.402, -5.981, .063, 2.69, .052)
        panel('black', .549, 1.852, -5.988, .62, .307, .070)
        panel('darkGlass', .549, 1.852, -5.949, .519, .208, .025)
        panel('hull', 1.118, 1.38, -5.985, .215, 2.771, .565, .062)
        panel('rail', 1.118, 1.420, -5.685, .153, 2.131, .067)
        panel('litAmber', 1.118, 1.420, -5.648, .032, 1.67, .016)
        for h in (.34, 1.18, 2.41):
            panel('service', .92, h, -5.92, .217, .186, .29, .018)
        g.panel('grate', .55*direction, .55, -6.012, .725, .38)
    b('hullA', 0, 2.93, -5.918, 2.58, .521, .629, .107)
    b('paint', 0, 3.21, -5.865, 2.56, .095, .64, .11)
    b('litWhite', 0, 2.651, -5.831, 1.871, .041, .146)
    b('litRed', 0, 1.386, -5.954, .019, .144, .041)
    g.panel('label_AIRLOCK_rubber', 0, 2.931, -5.601, 1.286, .22)
    for j in range(6):
        g.panel('caution', -.82+.328*j, .375, -5.912, .328, .068)
    b('tread', 0, .018, -5.76, 2.14, .041, .86, .142)


def mesh(atlas, *, connected):
    """Reuse the original mesh for both the sealed source check and the connected ship."""
    g = Geometry(atlas)
    deck(g, connected)
    structure(g, connected)
    chart(g)
    bearings = WINDOW_PADS if connected else (138, 158, -158, -138)
    for index, angle in enumerate(bearings, start=1):
        transmat(g, angle, index, connected)
    if not connected:
        airlock(g)
    count = len(g.data)//(PACK.size*3)
    if count >= 40000:
        raise ValueError(f'Bridge geometry budget exceeded: {count}')
    return bytes(g.data)


def bake(root, output):
    output.mkdir(parents=True, exist_ok=True)
    data = mesh(materials(root, output / 'bridge.png'), connected=True)
    (output / 'bridge.bin').write_bytes(data)


if __name__ == '__main__':
    bake(*map(Path, sys.argv[1:3]))
