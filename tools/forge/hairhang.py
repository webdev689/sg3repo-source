"""Hair that hangs (hair.py's styles that fall loose or are gathered in tails): made again each frame from the head as
it stands, falling down the world and laid clear at each height of what it hangs over, the bare body or the outfits.

- what it clears: at each height, the hull of the posed body without its arms, pushed out by EASE; over the outfits,
  what they wear within NAPE of the neck as well, so hair lies over the collar, never out over the whole shoulder
- how it moves: carried through a move's keys before any frame is drawn, its tip trailing the head's way (LAG) and
  blown back on a walk (WIND)
- its mesh (`Grid`): a sheet (`Fall`) or tubes (`Tail`), two-faced, its streaks laid along its length"""
import math

import numpy as np

from rig import rest

EASE = 0.014   # what hangs lies this far clear of what it hangs over
NAPE = 0.13   # how far either side of the neck the attire lies under the hair
ARMOURED = ('pelvis', 'spine', 'chest', 'neck', 'clav_L', 'clav_R')   # the joints carrying what the hair lies over
ARM, LEG = (1, 2), (3, 4)   # anatomy.PIECES' arms and legs
FALL = 0.97   # the most a hang draws in under the row above it, a share of that row's reach
# how far a hang's tip trails the head's way between keys, the most it trails, and how far it blows back by move
LAG, LAG_MAX = 0.45, 0.05
WIND = {'walk': 0.03, 'blade_walk': 0.03, 'rifle_walk': 0.03}
LOOPED = ('walk', 'run', 'crouch_walk', 'blade_walk', 'blade_run', 'rifle_walk', 'rifle_run')   # moves that loop


def _unit(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-12)


def shift(a, s, axis):
    """`a` moved `s` along `axis`, its ends repeated."""
    return np.take(a, np.clip(np.arange(a.shape[axis]) - s, 0, a.shape[axis] - 1), axis=axis)


def blur(a, passes, axis=0):
    """`a` smoothed along `axis`, a quarter of each neighbour a pass, its ends against themselves."""
    a = np.array(a, float)
    for _ in range(passes):
        a = 0.25 * shift(a, 1, axis) + 0.5 * a + 0.25 * shift(a, -1, axis)
    return a


def hull_reach(pts2, centre, th):
    """How far from `centre` along each direction `th` a point must lie to be outside the convex hull of 2D points
    `pts2`: where the ray leaves the hull, or 0 where it never meets it (a centre may lie outside the hull)."""
    from scipy.spatial import ConvexHull
    try:
        poly = pts2[ConvexHull(pts2).vertices]
    except Exception:   # a slice too thin to span an area
        return np.zeros(len(th))
    a, e = poly, np.roll(poly, -1, axis=0) - poly
    d = np.stack([np.cos(th), np.sin(th)], axis=1)
    rel = a - centre
    den = d[:, None, 0] * (-e[None, :, 1]) - d[:, None, 1] * (-e[None, :, 0])
    with np.errstate(divide='ignore', invalid='ignore'):
        t = (rel[None, :, 0] * (-e[None, :, 1]) - rel[None, :, 1] * (-e[None, :, 0])) / den
        s = (d[:, None, 0] * rel[None, :, 1] - d[:, None, 1] * rel[None, :, 0]) / den
    t = np.where((s >= -1e-6) & (s <= 1 + 1e-6) & np.isfinite(t), t, -np.inf)
    return np.maximum(t.max(axis=1), 0.0)


class Frame:
    """The way hair hangs this frame: `up` against the way it falls, and two axes across it (`x` the body's right to
    left, `y` its front to back), from the joints' world matrices `W`."""

    def __init__(self, W):
        pelvis, chest = np.array(W['pelvis']), np.array(W['chest'])
        body_up = _unit(chest[:3, 3] - pelvis[:3, 3])
        world_up = np.array([0.0, 0.0, 1.0])
        stand = np.clip((body_up @ world_up - 0.35) / 0.4, 0.0, 1.0)   # upright: hair falls down the world
        self.up = _unit(stand * world_up + (1 - stand) * body_up)
        back = chest[:3, :3] @ np.array([0.0, 1.0, 0.0])   # the chest's back, its rest +Y
        self.y = _unit(back - self.up * (back @ self.up))
        self.x = np.cross(self.y, self.up)

    def to2(self, p, origin):
        q = p - origin
        return np.stack([q @ self.x, q @ self.y], axis=1), q @ self.up


def head_reach(points, c, z, way, band=0.014, cone=0.3):
    """How far from `c` along each of `way` (radians round from the back, toward the body's left) the head reaches at
    height `z`: the farthest of `points` within `band` of that height and `cone` of that way."""
    q = points[np.abs(points[:, 2] - z) < band] - c
    ang = np.arctan2(q[:, 0], q[:, 1])
    out = []
    for a in np.atleast_1d(way):
        u = np.array([math.sin(a), math.cos(a), 0.0])
        d = np.abs((ang - a + math.pi) % (2 * math.pi) - math.pi)
        near = q[d < cone]
        out.append(float((near @ u).max()) if len(near) else 0.08)
    return np.array(out)


def clear_of(over, suited):
    """The posed points a hang clears on figure `over`: its body without its arms, and over the attire (`suited`:
    `over` is hair.py's envelope) what it wears on the trunk and the shoulders within NAPE of the neck either side, up
    to the jaw: hair falls behind the shoulders and lies on a pauldron's inner edge, never out over the whole of every
    outfit's at once. Thinned to one point in each 6 mm cell."""
    from body import coords
    pts = [coords(over.skin.me)[~(over.skin.alpha[:, list(ARM)].sum(axis=1) > 0.5)]]
    if suited:
        C = np.array(over.W['chest'])[:3, :3]
        neck, side, up = np.array(over.W['neck'])[:3, 3], C @ np.array([1.0, 0, 0]), C @ np.array([0, 0, 1.0])
        skins, joints = {sk.ob for sk in over.skins}, dict(over.parts)
        for ob in over.worn:
            if ob in skins:
                q = coords(ob.data)
            elif joints.get(ob) in ARMOURED:
                M = np.array(ob.matrix_world)
                q = coords(ob.data) @ M[:3, :3].T + M[:3, 3]
            else:
                continue
            pts.append(q[((q - neck) @ up < 0.06) & (np.abs((q - neck) @ side) < NAPE)])
    pts = np.concatenate(pts)
    _, keep = np.unique(np.floor(pts / 0.006).astype(np.int64), axis=0, return_index=True)
    return pts[keep]


class Grid:
    """A hang's mesh: `rows` stations from its root to its tip and `cols` round it (all the way round, `closed`),
    two-faced, its outer face and a lining `thick` inside it, its ends and open edges closed; in material `mat`, its
    pattern's place (the `rest` the material reads) laid along it (`strands`). Shown only while its layer is drawn."""

    def __init__(self, name, mat, rows, cols, closed, thick):
        import bpy
        self.rows, self.cols, self.thick = rows, cols, thick
        n = rows * cols
        at = lambda r, k: r * cols + (k % cols)   # noqa: E731
        cw = range(cols if closed else cols - 1)
        faces = []
        for r in range(rows - 1):
            for k in cw:
                a, b, c, d = at(r, k), at(r, k + 1), at(r + 1, k + 1), at(r + 1, k)
                faces += [(a, d, c, b), (a + n, b + n, c + n, d + n)]   # its outer face and its lining
        for r in (0, rows - 1):
            for k in cw:
                a, b = at(r, k), at(r, k + 1)
                faces.append((a, b, b + n, a + n) if r == 0 else (a, a + n, b + n, b))
        if not closed:
            for k, left in ((0, True), (cols - 1, False)):
                for r in range(rows - 1):
                    a, b = at(r, k), at(r + 1, k)
                    faces.append((a, a + n, b + n, b) if left else (a, b, b + n, a + n))
        me = bpy.data.meshes.new(name)
        me.from_pydata(np.zeros((2 * n, 3)).tolist(), [], faces)
        me.materials.append(mat)
        me.polygons.foreach_set('use_smooth', [True] * len(faces))
        me.update()
        me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT')
        self.me = me
        self.ob = bpy.data.objects.new(name, me)
        self.ob.hide_render = True
        bpy.context.scene.collection.objects.link(self.ob)

    def strands(self, across, down):
        """Its pattern's place: `across` metres round it, `down` along it, so its streaks run its length at their own
        width."""
        n = self.rows * self.cols
        rr, kk = np.divmod(np.arange(n), self.cols)
        uv = np.zeros((2 * n, 3), np.float32)
        uv[:n, 0], uv[:n, 2] = kk / self.cols * across, -rr / self.rows * down
        uv[n:] = uv[:n]
        self.me.attributes['rest'].data.foreach_set('vector', uv.ravel())

    def set(self, outer, out):
        """Lay its outer face `outer` (rows, cols, 3) and its lining `thick` in along `out`."""
        o = outer.reshape(-1, 3)
        self.me.vertices.foreach_set('co', np.concatenate([o, o - out.reshape(-1, 3) * self.thick]).ravel())
        self.me.update()


class Hang(Grid):
    """What a hang shares: its root's place on the head, carried through the move's keys (`carry`), the reach at each
    height of what it hangs over (`reach`), and the head it is laid off once the body is shaped (`ready`)."""
    suited = False

    def ready(self, c, skull):
        """Laid off the shaped head: `c` its middle at rest, `skull` its points at rest."""
        self.c, self.head, self.lags, self.frame = np.asarray(c, float), np.array(rest('head')), None, 0

    def world(self, H, p):
        return (np.asarray(p) - self.head) @ H[:3, :3].T + H[:3, 3]

    def carry(self, Ws, move):
        """Each key's trail (`Ws`: each key's joints): against the head's way from the key before to the key after
        (round, where the move loops), at most LAG_MAX, and blown back on a walk."""
        P = np.array([self.world(np.array(W['head']), self.c[None])[0] for W in Ws])
        n, loop = len(P), move in LOOPED
        self.lags = []
        for k in range(n):
            if n < 2:
                v = np.zeros(3)
            elif loop:
                v = (P[(k + 1) % n] - P[(k - 1) % n]) / 2
            else:
                v = (P[min(k + 1, n - 1)] - P[max(k - 1, 0)]) / max(1, min(k + 1, n - 1) - max(k - 1, 0))
            trail = -v * LAG
            size = np.linalg.norm(trail)
            if size > LAG_MAX:
                trail *= LAG_MAX / size
            self.lags.append(trail + Frame(Ws[k]).y * WIND.get(move, 0.0))

    def trail(self):
        return self.lags[self.frame] if self.lags and self.frame < len(self.lags) else np.zeros(3)

    def reach(self, over, F, mid, heights, ways):
        """How far what it hangs over (figure `over`) reaches from `mid` along each way (radians round in F's frame)
        at each height (along F.up), `heights` and `ways` alike in shape: read off its slices a cm apart, each the
        widest of it and its neighbours, so a hang never tucks in between two."""
        q2, qh = F.to2(clear_of(over, self.suited), mid)
        lo, hi = float(heights.min()) - 0.02, float(heights.max()) + 0.02
        levels = np.arange(hi, lo - 0.01, -0.01)
        flat = ways.ravel()
        table = np.zeros((len(levels), len(flat)))
        for k, z in enumerate(levels):
            sl = q2[np.abs(qh - z) < 0.012]
            if len(sl) >= 3:
                table[k] = hull_reach(sl, np.zeros(2), flat)
        table = np.maximum.reduce([shift(table, 1, 0), table, shift(table, -1, 0)])
        h = heights.ravel()
        out = np.array([np.interp(h[j], levels[::-1], table[::-1, j]) for j in range(len(flat))])
        return out.reshape(ways.shape)


class Fall(Hang):
    """Hair hanging loose from round the head, from one temple round the back to the other: a sheet from the head's
    widest girth, falling down the world to its length (`back` behind, `side` beside the face), flared a little, and
    at each height laid clear of what it hangs over. It never draws in faster than hair falls."""

    def __init__(self, name, mat, fall, crown, rows=16, cols=29, thick=0.008):
        super().__init__(name, mat, rows, cols, False, thick)
        self.back, self.side, self.span, self.flare = fall['back'], fall['side'], fall['span'], fall['flare']
        self.crown = crown

    def ready(self, c, skull):
        super().ready(c, skull)
        self.phi = np.linspace(-self.span, self.span, self.cols)
        reach = head_reach(skull, self.c, self.c[2], self.phi)
        u = np.stack([np.sin(self.phi), np.cos(self.phi), np.zeros(self.cols)], axis=1)
        self.ring = self.c + u * (reach + self.crown + 0.002)[:, None]   # just outside the cap at the head's widest
        w = 0.5 + 0.5 * np.cos(math.pi * self.phi / self.span)   # 1 behind, 0 at its ends
        self.length = self.side + (self.back - self.side) * np.minimum(1.0, 1.6 * w)   # its hem even across the back
        self.spread = self.flare * (0.25 + 0.75 * w)   # it flares behind, and beside the face hangs straight
        self.strands(2 * self.span * float(reach.mean()), self.back)

    def update(self, W, over):
        F = Frame(W)
        H = np.array(W['head'])
        mid = self.world(H, self.c[None])[0]
        roots = self.world(H, self.ring)
        rows, cols = self.rows, self.cols
        T = np.linspace(0.0, 1.0, rows)
        free = (roots[None] - F.up * (T[:, None, None] * self.length[None, :, None])
                + self.trail() * T[:, None, None] ** 1.5)
        q2, qh = F.to2(free.reshape(-1, 3), mid)
        q2, qh = q2.reshape(rows, cols, 2), qh.reshape(rows, cols)
        way = np.arctan2(q2[..., 1], q2[..., 0])
        rad = np.linalg.norm(q2, axis=2) + self.spread[None, :] * T[:, None] ** 1.3
        need = self.reach(over, F, mid, qh, way) + EASE
        R = np.maximum(rad, need)
        for i in range(1, rows):   # it hangs: never drawn in under the row above faster than hair falls
            R[i] = np.maximum(R[i], R[i - 1] * FALL)
        R = np.maximum(blur(R, 2, 1), need)
        out = np.cos(way)[..., None] * F.x + np.sin(way)[..., None] * F.y
        grid = mid + out * R[..., None] + F.up * qh[..., None]
        grid[..., 2] = np.maximum(grid[..., 2], 0.004)   # lying, it lies on the ground, never through it
        self.set(grid, out)


class Tail(Hang):
    """Hair gathered into tails (a ponytail, a braid, two tails beside the face): each a tube from its root on the
    head, tied there, falling down the world to its length, its girth tapering, a braid's swelling and narrowing along
    it; at each height laid clear of what it hangs over."""

    def __init__(self, name, mat, tails, rows=18, cols=10, thick=0.002):
        n = len(tails)
        super().__init__(name, mat, rows * n + 2 * (n - 1), cols, True, thick)
        self.given, self.rows1 = tails, rows

    def ready(self, c, skull):
        super().ready(c, skull)
        self.tails = []
        for t in self.given:
            at = t['at']
            u = np.array([math.sin(at), math.cos(at), 0.0])
            root = self.c + u * (head_reach(skull, self.c, t['z'], [at])[0] + 0.004)
            root[2] = t['z']
            self.tails.append({**t, 'root': root, 'u': u})
        self.strands(2 * math.pi * self.given[0]['girth'][0], self.given[0]['length'] * len(self.given))

    def update(self, W, over):
        F = Frame(W)
        H = np.array(W['head'])
        mid = self.world(H, self.c[None])[0]
        trail = self.trail()
        th = np.linspace(0, 2 * math.pi, self.cols, endpoint=False)
        per = []
        for t in self.tails:
            rows = self.rows1
            T = np.linspace(0.0, 1.0, rows)
            root = self.world(H, t['root'][None])[0]
            out0 = H[:3, :3] @ t['u']
            # out from the head where it is tied, then down the world
            kick = t['kick'] * np.sin(np.clip(T * 4.0, 0.0, 1.0) * math.pi / 2)
            line = root[None] + out0 * kick[:, None] - F.up * (T * t['length'])[:, None] + trail * T[:, None] ** 1.5
            girth = t['girth'][0] + (t['girth'][1] - t['girth'][0]) * T
            girth = girth * (1 + 0.22 * t['braid'] * np.cos(T * t['length'] / 0.022 * math.pi) ** 2)
            girth[1] *= 1.25   # the tie
            q2, qh = F.to2(line, mid)
            way = np.arctan2(q2[:, 1], q2[:, 0])
            need = self.reach(over, F, mid, qh, way) + EASE + girth
            free = np.linalg.norm(q2, axis=1)
            # its tie lies on the head where it is tied: it clears the body fully only from `lie` down
            need = free + (need - free) * np.clip(T * t['length'] / t['lie'], 0.0, 1.0) ** 2
            R = np.maximum(free, need)
            for i in range(1, rows):
                R[i] = max(R[i], R[i - 1] * FALL)
            centre = mid + (np.cos(way)[:, None] * F.x + np.sin(way)[:, None] * F.y) * R[:, None] + F.up * qh[:, None]
            centre[:, 2] = np.maximum(centre[:, 2], 0.004 + girth)
            along = np.gradient(centre, axis=0)
            along /= np.maximum(np.linalg.norm(along, axis=1, keepdims=True), 1e-9)
            rings = []
            for i in range(rows):
                a = np.cross(along[i], F.x)
                if np.linalg.norm(a) < 0.2:   # running across the body: round it the other way
                    a = np.cross(along[i], F.y)
                a = a / np.linalg.norm(a)
                b = np.cross(along[i], a)
                rings.append(centre[i] + girth[i] * (np.outer(np.cos(th), a) + np.outer(np.sin(th), b)))
            per.append((rings, centre))
        grid = list(per[0][0])
        for (_, before), (rings, after) in zip(per, per[1:]):   # two tails' seam: collapsed onto each one's end
            grid += [np.repeat(before[-1][None], self.cols, axis=0), np.repeat(after[0][None], self.cols, axis=0)]
            grid += rings
        grid = np.array(grid)
        outv = grid - grid.mean(axis=1, keepdims=True)
        outv /= np.maximum(np.linalg.norm(outv, axis=2, keepdims=True), 1e-9)
        self.set(grid, outv)
