"""The depth and part pass: what a layer shows, laid on the work frame as the stage's camera sees it, each pixel the
nearest surface over its centre. It gives each pixel's depth along the camera's forward, the material it shows (which
the palette grades by) and the part of the body it lies on (which the page's clipping and recolouring read).

A mesh's triangles are split until no edge is longer than about two pixels, so three centres an axis test each."""
import math

import numpy as np

MAX_EDGE = 0.03   # metres
# the body's pieces (anatomy.py), each pixel's part the piece's place here counted from 1 (0 none): the names an index
# gives a part by (a worn layer's `hides`)
PIECES = ['torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R', 'skull', 'barefoot_L', 'barefoot_R']
# each joint's part of the body, for a rigid part hung on it
_SIDE = {'L': 0, 'R': 1}
PIECE_OF = {**{j: 1 for j in ('pelvis', 'spine', 'chest')}, 'neck': 6, 'head': 6,
            **{f'{j}_{s}': 2 + _SIDE[s] for s in 'LR' for j in ('clav', 'uarm', 'farm', 'hand')},
            **{f'{j}_{s}': 4 + _SIDE[s] for s in 'LR' for j in ('thigh', 'shin')},
            **{f'foot_{s}': 7 + _SIDE[s] for s in 'LR'}}
HELD_PART = 9    # what a hand holds
FREE_PART = 10   # what hangs free of the body, made apart from it
HAIR_PART = 12   # hair: not the head's, so against the head and what lies on it depth alone decides


def triangles(co, tris, cls, extra=None, splits=None):
    """A mesh's triangles split small: (vertices, triangles, each triangle's class, per-vertex `extra` carried along).
    `splits`, a list, is given each round's new vertices as the pairs they lie midway between (`replay`)."""
    ex = extra
    for _ in range(8):
        a, b, c = co[tris[:, 0]], co[tris[:, 1]], co[tris[:, 2]]
        long_ = np.maximum.reduce([np.linalg.norm(b - a, axis=1), np.linalg.norm(c - b, axis=1),
                                   np.linalg.norm(a - c, axis=1)]) > MAX_EDGE
        if not long_.any():
            break
        big, keep = tris[long_], tris[~long_]
        n0, k = len(co), len(big)
        mids = [(big[:, 0], big[:, 1]), (big[:, 1], big[:, 2]), (big[:, 2], big[:, 0])]
        co = np.concatenate([co] + [(co[i] + co[j]) / 2 for i, j in mids])
        if splits is not None:
            splits.append((np.concatenate([i for i, _ in mids]), np.concatenate([j for _, j in mids])))
        if ex is not None:
            ex = np.concatenate([ex] + [(ex[i] + ex[j]) / 2 for i, j in mids])
        m01, m12, m20 = n0 + np.arange(k), n0 + k + np.arange(k), n0 + 2 * k + np.arange(k)
        new = np.concatenate([np.stack([big[:, 0], m01, m20], 1), np.stack([m01, big[:, 1], m12], 1),
                              np.stack([m20, m12, big[:, 2]], 1), np.stack([m01, m12, m20], 1)])
        tris = np.concatenate([keep, new])
        cls = np.concatenate([cls[~long_], np.tile(cls[long_], 4)])
    return co, tris, cls, ex


def replay(co, splits):
    """A mesh's vertices as they stand, with the vertices `triangles` split it into laid midway again."""
    for i, j in splits:
        co = np.concatenate([co, (co[i] + co[j]) / 2])
    return co


def project(pts, scale=1.0):
    """World points onto the work frame: (x, y, depth), depth along the camera's forward, nearer smaller."""
    import stage
    return lay_out(pts, stage.ROOT_PX, stage.PX_PER_M * scale, stage.ELEVATION)


def lay_out(pts, root, k, elevation):
    """World points onto a frame where the ground under the body lies at `root`, `k` pixels a metre, seen from
    `elevation` degrees above: (x, y, depth)."""
    e = math.radians(elevation)
    up = np.array([0, math.sin(e), math.cos(e)])
    fwd = np.array([0, math.cos(e), -math.sin(e)])
    return root[0] + pts[:, 0] * k, root[1] - (pts @ up) * k, pts @ fwd


def rasterize(px, py, depth, tris, cls, w, h, with_depth=False):
    """Each pixel's class, the nearest surface over its centre's; with `with_depth`, that surface's depth too (inf
    where nothing is), as (classes, depths)."""
    x0, x1, x2 = px[tris[:, 0]], px[tris[:, 1]], px[tris[:, 2]]
    y0, y1, y2 = py[tris[:, 0]], py[tris[:, 1]], py[tris[:, 2]]
    lox, hix = np.minimum(np.minimum(x0, x1), x2), np.maximum(np.maximum(x0, x1), x2)
    loy, hiy = np.minimum(np.minimum(y0, y1), y2), np.maximum(np.maximum(y0, y1), y2)
    # the first pixel centre at or past each triangle's low corner, and how many it spans an axis: most span three at
    # most, and the few that span more (a stretched band, a blade) are walked on alone past them
    gx, gy = np.maximum(np.ceil(lox - 0.5), 0.0) + 0.5, np.maximum(np.ceil(loy - 0.5), 0.0) + 0.5
    sx = np.floor(np.minimum(hix, w - 0.5) - gx) + 1
    sy = np.floor(np.minimum(hiy, h - 0.5) - gy) + 1
    every, big = np.arange(len(tris)), np.flatnonzero((sx > 3) | (sy > 3))
    hits_i, hits_z, hits_c = [], [], []
    for dx in range(int(sx.max(initial=0))):
        for dy in range(int(sy.max(initial=0))):
            cx, cy = gx + dx, gy + dy
            pool = every if dx < 3 and dy < 3 else big
            k = pool[(sx[pool] > dx) & (sy[pool] > dy)]
            if not len(k):
                continue
            ax, ay, bx, by, qx, qy = x0[k], y0[k], x1[k], y1[k], x2[k], y2[k]
            px_, py_ = cx[k], cy[k]
            area = (bx - ax) * (qy - ay) - (qx - ax) * (by - ay)
            w0 = (bx - px_) * (qy - py_) - (qx - px_) * (by - py_)
            w1 = (qx - px_) * (ay - py_) - (ax - px_) * (qy - py_)
            w2 = (ax - px_) * (by - py_) - (bx - px_) * (ay - py_)
            s = np.sign(area)
            ix, iy = (px_ - 0.5).astype(int), (py_ - 0.5).astype(int)
            inside = ((area != 0) & (w0 * s >= 0) & (w1 * s >= 0) & (w2 * s >= 0)
                      & (ix >= 0) & (ix < w) & (iy >= 0) & (iy < h))
            if not inside.any():
                continue
            t = tris[k[inside]]
            z = (w0[inside] * depth[t[:, 0]] + w1[inside] * depth[t[:, 1]] + w2[inside] * depth[t[:, 2]]) / area[inside]
            hits_i.append((iy * w + ix)[inside])
            hits_z.append(z)
            hits_c.append(cls[k[inside]])
    img = np.zeros(w * h, dtype=np.int16)
    zs = np.full(w * h, np.inf)
    if hits_i:
        i, z, c = np.concatenate(hits_i), np.concatenate(hits_z), np.concatenate(hits_c)
        order = np.argsort(-z, kind='stable')
        img[i[order]] = c[order]
        zs[i[order]] = z[order]
    return (img.reshape(h, w), zs.reshape(h, w)) if with_depth else img.reshape(h, w)


def lay(work_shape, meshes, scale):
    """The work frame's material ids, depths and parts from `meshes`, each (world vertices, triangles, material id a
    triangle, part a triangle)."""
    h, w = work_shape
    if not meshes:
        return np.zeros((h, w), np.int16), np.full((h, w), np.inf), np.zeros((h, w), np.int16)
    base, vs, ts, cs, ps = 0, [], [], [], []
    for v, t, c, p in meshes:
        vs.append(v)
        ts.append(t + base)
        cs.append(c)
        ps.append(p)
        base += len(v)
    v, t, c, p = np.concatenate(vs), np.concatenate(ts), np.concatenate(cs), np.concatenate(ps)
    px, py, depth = project(v, scale)
    ids, zs = rasterize(px, py, depth, t, c, w, h, with_depth=True)
    part = rasterize(px, py, depth, t, p, w, h)
    return ids, zs, part
