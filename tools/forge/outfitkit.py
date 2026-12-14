"""The outfit's geometry kit: plates fitted to the body's own outline, and the small parts that dress them.

Every function here is numpy, gathered into a `Mesh` made one Blender mesh at the end, in rest space; the outfit's
modules hang it on its joint or bend it with the skin under it (mannequin.py `hang`, `follow`). A plate is a solid: an
outer face, an inner one a thickness in, its rims closed, split sharp where it turns so the light breaks on its edges.
A plate's outline at a height is the body's own there (`Outline`), pushed out by a gap, so one maker fits whatever
the body's shape."""
import math

import numpy as np

TAU = 2 * math.pi


def angles(n):
    return np.arange(n) * TAU / n


class Outline:
    """The shaped body's outline round any height: the farthest of its vertices of the pieces named in each of `n`
    directions about the slice's middle, gaps filled and smoothed a little."""

    def __init__(self, rest, piece, n=72):
        self.p, self.piece, self.n = rest, piece, n
        self._seen = {}

    def at(self, region, z, dz=0.012, axis=2):
        """The outline of `region` across `axis` at `z` along it: (its centre across, its radius each direction)."""
        key = (tuple(region), round(float(z), 3), axis, dz)
        if key not in self._seen:
            self._seen[key] = self._at(region, z, dz, axis)
        return self._seen[key]

    def _at(self, region, z, dz, axis):
        u, v = (0, 1) if axis == 2 else (0, 2)
        inside = self.p[np.isin(self.piece, region)]
        z = float(np.clip(z, inside[:, axis].min() + dz, inside[:, axis].max() - dz))
        pts = inside[np.abs(inside[:, axis] - z) < dz]
        if len(pts) < 8:
            pts = inside[np.abs(inside[:, axis] - z) < dz * 3]
        centre = ((pts[:, u].min() + pts[:, u].max()) / 2, (pts[:, v].min() + pts[:, v].max()) / 2)
        dx, dy = pts[:, u] - centre[0], pts[:, v] - centre[1]
        bins = (np.mod(np.arctan2(dy, dx), TAU) / TAU * self.n).astype(int) % self.n
        r = np.hypot(dx, dy)
        out = np.full(self.n, np.nan)
        for b in range(self.n):
            hit = r[bins == b]
            if len(hit):
                out[b] = hit.max()
        ok = ~np.isnan(out)
        idx = np.arange(self.n)
        out = np.interp(idx, np.concatenate([idx[ok] - self.n, idx[ok], idx[ok] + self.n]), np.tile(out[ok], 3))
        return np.array(centre, float), (np.roll(out, 1) + 2 * out + np.roll(out, -1)) / 4

    def rings(self, region, zs, gap, th, bulge=None, axis=2, dz=0.012):
        """A plate's outer surface over `region`: a row each station of `zs` (each a number, or one a column) along
        `axis`, a column each direction of `th`, the outline pushed out `gap` (a number, or one a station) and by
        `bulge(row, th)` metres. Rows (stations, directions, 3)."""
        th = np.asarray(th, float)
        full = angles(self.n)
        rows = []
        for i, z in enumerate(zs):
            w = np.broadcast_to(np.asarray(z, float), th.shape)
            g = gap[i] if np.ndim(gap) else gap
            cu, cv, rr = np.zeros(len(th)), np.zeros(len(th)), np.zeros(len(th))
            for level in np.unique(np.round(w, 3)):
                at = np.round(w, 3) == level
                c, r = self.at(region, level, dz, axis)
                cu[at], cv[at] = c[0], c[1]
                rr[at] = np.interp(np.mod(th[at], TAU), full, r, period=TAU)
            rr = rr + g + (bulge(i, th) if bulge is not None else 0.0)
            a, b = cu + rr * np.cos(th), cv + rr * np.sin(th)
            rows.append(np.stack([a, b, w], axis=1) if axis == 2 else np.stack([a, w, b], axis=1))
        return np.array(rows)


def ridge(th, height, width, at):
    """A ridge along a plate: `height` at direction `at`, gone `width` radians off it, rounded over its top."""
    d = np.abs((np.asarray(th, float) - at + math.pi) % TAU - math.pi)
    return height * np.cos(np.clip(d / width, 0.0, 1.0) * math.pi / 2) ** 2


def arc(mid, half, n):
    """`n` directions spanning `half` radians either side of `mid`."""
    return np.linspace(mid - half, mid + half, n)


class Mesh:
    """Vertices, faces and each face's material slot, and each vertex's paint where a painted model gives it (linear;
    none elsewhere: alpha 0), gathered before they are made one Blender object."""

    def __init__(self):
        self.v, self.f, self.m, self.paint = [], [], [], []

    def add(self, verts, faces, slot=0, paint=None):
        base = sum(len(v) for v in self.v)
        self.v.append(np.asarray(verts, float))
        self.paint.append(None if paint is None else np.asarray(paint, float))
        self.f += [tuple(i + base for i in face) for face in faces]
        self.m += [int(k) for k in slot] if np.ndim(slot) else [slot] * len(faces)
        return self

    def __bool__(self):
        return bool(self.f)

    def verts(self):
        return np.concatenate(self.v) if self.v else np.zeros((0, 3))

    def triangles(self):
        """Its faces as triangles, fanned: (triangles (n, 3), each one's slot)."""
        t, s = [], []
        for face, slot in zip(self.f, self.m):
            for j in range(1, len(face) - 1):
                t.append((face[0], face[j], face[j + 1]))
                s.append(slot)
        return np.array(t, dtype=np.int64).reshape(-1, 3), np.array(s, dtype=np.int64)

    def mesh(self, name):
        """All of it one Blender mesh, its faces smooth and in their slots (the object it goes on gives the
        materials, in slot order)."""
        import bpy
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.verts().tolist(), [], self.f)
        me.polygons.foreach_set('material_index', self.m)
        me.polygons.foreach_set('use_smooth', [True] * len(self.f))
        if any(c is not None for c in self.paint):
            c = np.concatenate([np.zeros((len(v), 4)) if c is None else np.hstack([c, np.ones((len(c), 1))])
                                for v, c in zip(self.v, self.paint)])
            layer = me.color_attributes.new('paint', 'FLOAT_COLOR', 'POINT')
            layer.data.foreach_set('color', c.astype(np.float32).ravel())
        me.validate()
        me.update()
        return me

    def object(self, name, mats, split=0.6):
        """One object of all of it, in materials `mats` by slot: smooth faces, split where they turn more than
        `split` radians."""
        import bpy
        me = self.mesh(name)
        for mat in mats:
            me.materials.append(mat)
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        sharp(ob, split)
        return ob


def sharp(ob, split=0.6):
    """`ob`'s faces split where they turn more than `split` radians, so the light breaks on a plate's edge."""
    ob.modifiers.new('edges', 'EDGE_SPLIT').split_angle = split


def _inward(g, inward):
    if inward is None:
        d = g.mean(axis=1, keepdims=True) - g
        d[..., 2] = 0
    elif callable(inward):
        d = np.array(np.broadcast_to(inward(g), g.shape), float)
    else:
        d = np.asarray(inward, float) - g
    return d / np.maximum(np.linalg.norm(d, axis=-1, keepdims=True), 1e-9)


def solid(mesh, grid, thickness, slot=0, closed=False, inward=None, outer=None):
    """A plate of outer surface `grid` (rows, columns, 3) and an inner face `thickness` in (toward `inward`: a point, a
    function of the grid, or each row's middle), rims closed. `closed`: its columns wrap round. `outer`: a slot for
    each outer face (rows - 1, faces across), where they differ from `slot`. Gives the grid."""
    g = np.asarray(grid, float)
    rows, cols = g.shape[:2]
    inner = g + _inward(g, inward) * thickness
    v = np.concatenate([g.reshape(-1, 3), inner.reshape(-1, 3)])
    n = rows * cols
    cw = cols if closed else cols - 1
    faces, slots = [], []
    at = lambda r, k: r * cols + (k % cols)   # noqa: E731
    for r in range(rows - 1):
        for k in range(cw):
            a, b, c, d = at(r, k), at(r, k + 1), at(r + 1, k + 1), at(r + 1, k)
            faces += [(a, d, c, b), (a + n, b + n, c + n, d + n)]
            slots += [slot if outer is None else outer[r][k], slot]
    for r in (0, rows - 1):
        for k in range(cw):
            a, b = at(r, k), at(r, k + 1)
            faces.append((a, b, b + n, a + n) if r == 0 else (a, a + n, b + n, b))
    if not closed:
        for k in (0, cols - 1):
            for r in range(rows - 1):
                a, b = at(r, k), at(r + 1, k)
                faces.append((a, a + n, b + n, b) if k == 0 else (a, b, b + n, a + n))
    mesh.add(v, faces, slots + [slot] * (len(faces) - len(slots)))
    return g


def tube(mesh, pts, radius, slot=0, n=8, closed=False):
    """A tube along `pts` (`radius` one, or one a point): a rolled rim, a strap's piping, an antenna."""
    pts = np.asarray(pts, float)
    rad = np.broadcast_to(np.asarray(radius, float), (len(pts),))
    rings = []
    for i, p in enumerate(pts):
        a, b = (pts[i - 1], pts[(i + 1) % len(pts)]) if closed else (pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)])
        t = (b - a) / max(np.linalg.norm(b - a), 1e-9)
        u = np.cross(t, [0.0, 0.0, 1.0]) if abs(t[2]) < 0.9 else np.cross(t, [1.0, 0.0, 0.0])
        u /= np.linalg.norm(u)
        w = np.cross(t, u)
        rings.append([p + rad[i] * (math.cos(a2) * u + math.sin(a2) * w) for a2 in angles(n)])
    v = np.array(rings).reshape(-1, 3)
    m = len(pts) if closed else len(pts) - 1
    faces = [(i * n + k, i * n + (k + 1) % n, ((i + 1) % len(pts)) * n + (k + 1) % n, ((i + 1) % len(pts)) * n + k)
             for i in range(m) for k in range(n)]
    if not closed:
        faces += [tuple(range(n - 1, -1, -1)), tuple((len(pts) - 1) * n + k for k in range(n))]
    mesh.add(v, faces, slot)


def frame(normal, up):
    """An orthonormal (side, up, normal) on a surface facing `normal`, `up` as near as it can lie."""
    nrm = np.asarray(normal, float) / max(np.linalg.norm(normal), 1e-9)
    upv = np.asarray(up, float) - nrm * (np.asarray(up, float) @ nrm)
    upv /= max(np.linalg.norm(upv), 1e-9)
    return np.cross(upv, nrm), upv, nrm


def box(mesh, centre, size, normal, up, slot=0, bevel=0.0):
    """A small block standing on a surface facing `normal`: a buckle, a badge, a pouch. `bevel` draws its outer face
    in by that much, so its rim catches the light as a pouch's rounded edge does."""
    side, upv, nrm = frame(normal, up)
    c = np.asarray(centre, float)
    sx, sy, sz = size
    v = []
    for z in (0.0, 1.0):
        inset = bevel if z else 0.0
        for y in (-1, 1):
            for x in (-1, 1):
                v.append(c + side * x * (sx / 2 - inset) + upv * y * (sy / 2 - inset) + nrm * z * sz)
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    mesh.add(v, faces, slot)


def dome(mesh, centre, radius, normal, slot=0, height=None, n=10):
    """A low dome `radius` across on a surface facing `normal`: a rivet, a lamp, a knee's cap."""
    side, upv, nrm = frame(normal, [0.0, 0.0, 1.0] if abs(normal[2]) < 0.9 else [0.0, 1.0, 0.0])
    c = np.asarray(centre, float)
    h = radius * 0.7 if height is None else height
    rings = []
    for lat in (0.0, 0.45, 0.8):
        rr, hh = radius * math.cos(lat * math.pi / 2), h * math.sin(lat * math.pi / 2)
        rings.append([c + nrm * hh + rr * (math.cos(a) * side + math.sin(a) * upv) for a in angles(n)])
    v = np.concatenate([np.array(rings).reshape(-1, 3), [c + nrm * h]])
    faces = [(r * n + k, r * n + (k + 1) % n, (r + 1) * n + (k + 1) % n, (r + 1) * n + k)
             for r in range(2) for k in range(n)]
    faces += [(2 * n + k, 2 * n + (k + 1) % n, 3 * n) for k in range(n)]
    mesh.add(v, faces, slot)


def shell_band(mesh, centre, radii, lat, lon, thickness, slot=0, turn=None, rows=6, cols=24, drop=None):
    """A band of an ellipsoid's shell between latitudes `lat` and longitudes `lon` (radians): a shoulder's cap, a
    helmet's skull. `turn` a 3x3 turn about the centre; `drop(lon)` lowers its foot row there. Gives its grid."""
    c, rd = np.asarray(centre, float), np.asarray(radii, float)
    R = np.eye(3) if turn is None else np.asarray(turn, float)
    grid = []
    for i in range(rows + 1):
        a = lat[0] + (lat[1] - lat[0]) * i / rows
        row = []
        for k in range(cols + 1):
            b = lon[0] + (lon[1] - lon[0]) * k / cols
            a2 = a - (drop(b) if drop is not None and i == 0 else 0.0)
            row.append(c + R @ (np.array([math.cos(a2) * math.cos(b), math.cos(a2) * math.sin(b), math.sin(a2)]) * rd))
        grid.append(row)
    closed = abs((lon[1] - lon[0]) - TAU) < 1e-6
    if closed:
        grid = [row[:-1] for row in grid]
    return solid(mesh, grid, thickness, slot, closed=closed, inward=c)


def rot(axis, deg):
    """A turn of `deg` degrees about unit `axis`, as a 3x3."""
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    x, y, z = axis
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s],
                     [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s],
                     [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


def out_of(grid, row, by=0.0):
    """Row `row` of a ring-made plate pushed `by` metres out across Z from its own middle, and each point's way out."""
    pts = np.asarray(grid[row], float)
    o = pts - pts.mean(axis=0)
    o[:, 2] = 0
    o /= np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-9)
    return pts + o * by, o


def rim(mesh, grid, radius, slot=0):
    """A rolled edge all round an open plate: its top row, its far side, its foot, its near side."""
    g = np.asarray(grid, float)
    loop = np.concatenate([g[0], g[1:, -1], g[-1, -2::-1], g[-2:0:-1, 0]])
    tube(mesh, loop, radius, slot, n=5, closed=True)


def sleeve(mesh, a, b, radius, dorsal, span, thickness, slot=0, rows=3, cols=9):
    """A curved plate over a bone from `a` to `b`: an arc of a tube `radius` round it, `span` radians either side of
    `dorsal` (the way its back faces). A glove's knuckle plate, laid across the hand. Gives its rows."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = b - a
    length = max(np.linalg.norm(t), 1e-9)
    t /= length
    up = np.asarray(dorsal, float) - t * (np.asarray(dorsal, float) @ t)
    up /= max(np.linalg.norm(up), 1e-9)
    side = np.cross(t, up)
    grid = [[a + t * length * i / rows + radius * (math.cos(w) * up + math.sin(w) * side)
             for w in np.linspace(-span, span, cols)] for i in range(rows + 1)]
    axis = lambda g: (a + t * np.clip((g - a) @ t, 0, length)[..., None]) - g   # noqa: E731
    solid(mesh, grid, thickness, slot, closed=False, inward=axis)
    return np.array(grid)
