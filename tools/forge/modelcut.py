"""Cut a model the owner had painted (one glb painted on one texture: a suit's pieces on one rig, or the rifle's rigid
pieces) into the forge's pieces, kept as text since git holds no model file: models/<suit>/<piece>.points.json and
<piece>.faces.json for each piece, and a rigid model's pieces the paint leaves in one class in its whole.json. A face
is cut where its paint changes class, then given the class nearest its colour; what the glow map lights is its light.
Run under Blender's Python when the owner sends the model again, then format the files:

    python -I tools/forge/modelcut.py <the model's module> <the owner's glb>
    npx prettier --write tools/forge/models"""
import importlib
import json
import os
import re
import struct
import sys
import tempfile

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import palette  # noqa: E402
import paint  # noqa: E402
from suitmodel import DIR, TENTH_MM  # noqa: E402

PULL = 0.2   # how far a corner is read in toward its face's middle
LIGHTNESS = 0.5   # lightness's weight against hue in a face's nearest class
# a mark shows at the sprites' size (about 1.6 cm a pixel) if it covers this much (m^2) and is this wide (metres: twice
# its area over its edge's length)
MARK = (3e-4, 0.0045)
LIT = 0.25   # the glow map's brightest channel over which a texel is the model's light
MINOR = 0.1   # a rigid piece's class under this share of its area, its light's aside, is taken into its main class
# a face longer than SPLIT (m) is cut when MIXED of it is in a class further than APART (L*a*b*, lightness weighted)
# from the class most of it is in: a stripe, not a fold's shade or a scuff
SPLIT, MIXED, APART = 0.016, 0.2, 15.0
WEIGHT = np.array([LIGHTNESS, 1.0, 1.0])
# a suit's cut, for the sprites' size; a model seen nearer (the rifle in first person) names its own (`CUT`), with
# `speck` the area (m^2) under which a rigid piece's minor classes are taken into its main one, and `scale` its points'
# units a metre
FINE = {'split': SPLIT, 'mixed': MIXED, 'mark': MARK, 'grid': 6, 'speck': float('inf'), 'scale': TENTH_MM}


def bary(grid):
    """Where a face's paint is read: `grid` steps along each side."""
    g = np.linspace(0.05, 0.95, grid)
    return np.array([(a, b, 1 - a - b) for a in g for b in g if a + b <= 0.95])


Y_UP = np.array([[1.0, 0.0, 0.0], [0.0, 0.0, -1.0], [0.0, 1.0, 0.0]])   # glTF's +Y up to the forge's +Z
_TYPES = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
_WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def _read(gl, data, k):
    """Accessor `k` of a glb as an array (count, width)."""
    a = gl['accessors'][k]
    v = gl['bufferViews'][a['bufferView']]
    t, w = np.dtype(_TYPES[a['componentType']]), _WIDTH[a['type']]
    assert v.get('byteStride', t.itemsize * w) == t.itemsize * w, 'an interleaved buffer'
    out = np.frombuffer(data, t, a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0))
    out = out.reshape(a['count'], w)
    return out / np.iinfo(t).max if a.get('normalized') else out


def glb(path):
    """A glb's JSON and its binary chunk."""
    with open(path, 'rb') as f:
        raw = f.read()
    n = struct.unpack_from('<I', raw, 12)[0]
    return json.loads(raw[20:20 + n]), raw[28 + n:]


def bones_of(gl, data):
    """The model's rig: its bones in the skin's order, parents first, each (name, its parent's index or -1, its head
    in the forge's frame); a rigid model's one root."""
    if not gl.get('skins'):
        return [('root', -1, np.zeros(3))]
    skin, nodes = gl['skins'][0], gl['nodes']
    joints = skin['joints']
    bind = _read(gl, data, skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    heads = np.linalg.inv(bind)[:, :3, 3] @ Y_UP.T
    up = {c: i for i, node in enumerate(nodes) for c in node.get('children', ())}
    bones = [(nodes[j]['name'], joints.index(up[j]) if up.get(j) in joints else -1, h) for j, h in zip(joints, heads)]
    assert all(p < i for i, (_, p, _) in enumerate(bones)), 'a bone before its parent'
    return bones


def file_of(mesh):
    """The forge's file name of model mesh `mesh`."""
    return re.sub(r'[\s.•]+', '-', re.sub(r'\.\d{3}$', '', mesh).lower()).strip('-')


def lab(rgb):
    """sRGB 0-255 to CIE L*a*b*."""
    lin = palette.to_linear(rgb)
    xyz = lin @ np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]]).T
    xyz = xyz / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 216 / 24389, np.cbrt(xyz), (24389 / 27 * xyz + 16) / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def refs_of(classes):
    """Each paint class's colour in L*a*b*."""
    return lab(np.array([paint.colour(h) for h, _, _ in classes.values()]))


def nearest(rgb, refs):
    """The class whose colour lies nearest each sRGB colour in `rgb`, its lightness counted at `LIGHTNESS`."""
    return (((lab(rgb)[..., None, :] - refs) * WEIGHT) ** 2).sum(-1).argmin(-1)


def texture(gl, data, key='baseColorTexture'):
    """The model's texture `key` (its base colour, or its glow map), (h, w, 3) sRGB 0-255, its first row the image's
    top (glTF's v = 0)."""
    import bpy
    m = gl['materials'][0]
    ref = m['pbrMetallicRoughness'].get(key) or m[key]
    v = gl['bufferViews'][gl['images'][gl['textures'][ref['index']]['source']]['bufferView']]
    with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as f:
        f.write(data[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])
    img = bpy.data.images.load(f.name)
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    os.unlink(f.name)
    return px.reshape(h, w, 4)[::-1, :, :3] * 255.0   # Blender's rows run from the bottom


def classify(rgb, p, tris, classes, mark=MARK):
    """Each face's class (an index into `classes`) by its colour `rgb`, a face whose neighbours all agree on another
    class taking theirs, and a mark under `MARK` the class most of its edge meets (faces meet where their points do,
    `p`, whatever their texture's seams)."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    k = nearest(rgb, refs_of(classes))
    weld = np.unique(np.round(p, 5), axis=0, return_inverse=True)[1].ravel()[tris]
    pairs = {}
    for f, (a, b, c) in enumerate(weld.tolist()):
        for e in ((a, b), (b, c), (a, c)):
            pairs.setdefault((min(e), max(e)), []).append(f)
    P = np.unique(np.round(p, 5), axis=0)
    edges = [(fs, float(np.linalg.norm(P[e[0]] - P[e[1]]))) for e, fs in pairs.items()]
    near = [[] for _ in tris]
    for fs, _ in edges:
        for f in fs:
            near[f] += [g for g in fs if g != f]
    for _ in range(2):
        out = k.copy()
        for f, ns in enumerate(near):
            if len(ns) >= 2 and len(set(k[ns])) == 1 and k[ns[0]] != k[f]:
                out[f] = k[ns[0]]
        k = out
    area = 0.5 * np.linalg.norm(np.cross(p[tris[:, 1]] - p[tris[:, 0]], p[tris[:, 2]] - p[tris[:, 0]]), axis=1)
    for _ in range(6):
        a = np.array([f for fs, _ in edges for f in fs[:1] for g in fs[1:] if k[f] == k[g]] or [0])
        b = np.array([g for fs, _ in edges for f in fs[:1] for g in fs[1:] if k[f] == k[g]] or [0])
        n, region = connected_components(coo_matrix((np.ones(len(a)), (a, b)), (len(tris), len(tris))), False)
        size = np.bincount(region, area, n)
        rim, meets = np.zeros(n), [{} for _ in range(n)]
        for fs, length in edges:
            for f in fs:
                others = [g for g in fs if region[g] != region[f]]
                if others or len(fs) == 1:
                    rim[region[f]] += length
                for g in others:
                    meets[region[f]][k[g]] = meets[region[f]].get(k[g], 0.0) + length
        small = [r for r in range(n) if meets[r] and (size[r] < mark[0] or 2 * size[r] / max(rim[r], 1e-9) < mark[1])]
        if not small:
            break
        for r in sorted(small, key=lambda r: size[r]):
            k[region == r] = max(meets[r], key=meets[r].get)
    return k


def refine(p, uv, wts, tris, tex, refs, fine=FINE):
    """The mesh (points, texture points, each point's weight on each bone, faces) with each face longer than `fine`'s
    split whose paint changes class across it cut along its edges longer than that, and each neighbour sharing a cut
    edge in two or three so no edge is left half cut, until none is; an edge is cut on both sides of a texture seam."""
    h, w = tex.shape[:2]
    apart = np.linalg.norm((refs[:, None] - refs[None]) * WEIGHT, axis=-1) > APART
    read = bary(fine['grid'])
    for _ in range(8):
        s = np.einsum('sj,fjk->fsk', read, uv[tris])
        y, x = np.clip((s[..., 1] * h).astype(int), 0, h - 1), np.clip((s[..., 0] * w).astype(int), 0, w - 1)
        ks = nearest(tex[y, x], refs)
        most = np.stack([(ks == c).sum(1) for c in range(len(refs))]).argmax(0)
        far = apart[ks, most[:, None]].mean(1) >= fine['mixed']
        long = np.linalg.norm(p[tris] - p[np.roll(tris, 1, 1)], axis=2).max(1) > fine['split']
        marked = np.flatnonzero(far & long)
        if not len(marked):
            break
        weld = np.unique(np.round(p, 5), axis=0, return_inverse=True)[1].ravel()
        key = lambda a, b: (min(weld[a], weld[b]), max(weld[a], weld[b]))   # noqa: E731
        # only its long edges, so no cut lands nearer a point than the files' tenth of a millimetre
        cuts = {key(t[i], t[i - 2]) for t in tris[marked].tolist() for i in range(3)
                if np.linalg.norm(p[t[i]] - p[t[i - 2]]) > fine['split']}
        mids = {}
        mid = lambda a, b: mids.setdefault((min(a, b), max(a, b)), len(p) + len(mids))   # noqa: E731
        made = []
        for t in tris.tolist():
            cut_at = [key(t[i], t[(i + 1) % 3]) in cuts for i in range(3)]
            n = sum(cut_at)
            if n == 0:
                made.append(t)
                continue
            r = cut_at.index(True) if n == 1 else (cut_at.index(False) + 1) % 3 if n == 2 else 0
            a, b, c = t[r:] + t[:r]
            if n == 1:
                made += [(a, mid(a, b), c), (mid(a, b), b, c)]
            elif n == 2:
                made += [(mid(a, b), b, mid(b, c)), (a, mid(a, b), mid(b, c)), (a, mid(b, c), c)]
            else:
                ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
                made += [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)]
        ends = np.array(list(mids), np.int64).reshape(-1, 2)
        p, uv, wts = (np.concatenate([x, x[ends].mean(1)]) for x in (p, uv, wts))
        tris = np.array(made, np.int64)
    return p, uv, wts, tris


def cut(gl, data, tex, mesh, classes, fine=FINE):
    """Mesh `mesh` as a piece: its points, weights and faces by class, and each point's paint."""
    prim = gl['meshes'][mesh]['primitives'][0]
    at = prim['attributes']
    p, uv = _read(gl, data, at['POSITION']), _read(gl, data, at['TEXCOORD_0'])
    if 'JOINTS_0' in at:
        joints, weights = _read(gl, data, at['JOINTS_0']).astype(np.uint16), _read(gl, data, at['WEIGHTS_0'])
    else:   # a rigid piece (a helmet): on the rig's first bone, which nothing reads
        joints, weights = np.zeros((len(p), 4), np.uint16), np.tile([1.0, 0.0, 0.0, 0.0], (len(p), 1))
    tris = _read(gl, data, prim['indices']).reshape(-1, 3).astype(np.int64)
    wts = np.zeros((len(p), max(int(joints.max()) + 1, 4)), np.float32)   # four a point, used or not
    np.add.at(wts, (np.arange(len(p))[:, None], joints), weights)
    p, uv, wts, tris = refine(p, uv, wts, tris, tex, refs_of(classes), fine)
    joints = np.argsort(-wts, 1, kind='stable')[:, :4].astype(np.uint16)
    weights = np.take_along_axis(wts, joints.astype(np.int64), 1)
    weights /= np.maximum(weights.sum(1, keepdims=True), 1e-9)
    h, w = tex.shape[:2]
    corner = uv[tris] * (1 - PULL) + uv[tris].mean(axis=1, keepdims=True) * PULL
    x, y = (np.clip(corner[..., 0] * w, 0, w - 1).astype(int), np.clip(corner[..., 1] * h, 0, h - 1).astype(int))
    lin = palette.to_linear(tex[y, x])   # (faces, 3 corners, rgb)
    face = lin.mean(axis=1)
    srgb = np.where(face <= 0.0031308, face * 12.92, 1.055 * face ** (1 / 2.4) - 0.055) * 255   # back to sRGB
    k = classify(srgb, p, tris, classes, fine['mark'])
    total, count = np.zeros((len(p), 3)), np.zeros(len(p))
    np.add.at(total, tris.ravel(), lin.reshape(-1, 3))
    np.add.at(count, tris.ravel(), 1)
    return p, joints, weights, tris, k, total / np.maximum(count, 1)[:, None]


def write(base, bones, piece, classes, scale=TENTH_MM):
    """Piece `piece` (cut's) written as its two files, `base`.points.json and `base`.faces.json, its points `scale`
    a metre."""
    p, joints, weights, tris, k, colour = piece
    q = np.round(p @ Y_UP.T * scale).astype(np.int64)
    q, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)   # welded where they meet
    inv = inv.ravel()
    lin = np.zeros((len(q), 3))
    np.add.at(lin, inv, colour)
    lin /= np.bincount(inv, minlength=len(q))[:, None]
    srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.clip(lin, 0, 1) ** (1 / 2.4) - 0.055) * 255
    t = inv[tris]
    whole = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    rigid = bool((joints[:, 0] == 0).all() and (weights[:, 0] > 0.999).all())
    points = {'bones': [[n, parent, np.round(h * scale).astype(int).tolist()] for n, parent, h in bones],
              'points': q.ravel().tolist(), 'paint': np.clip(np.round(srgb), 0, 255).astype(int).ravel().tolist(),
              'joints': [] if rigid else joints[first].astype(int).ravel().tolist(),
              'weights': [] if rigid else np.round(weights[first] * 255).astype(int).ravel().tolist()}
    faces = {'classes': list(classes), 'triangles': t[whole].ravel().tolist(), 'class': k[whole].tolist()}
    for kind, spec in (('points', points), ('faces', faces)):
        with open(f'{base}.{kind}.json', 'w') as f:
            json.dump(spec, f)


def lit(gl, data, tex, colour):
    """Texture `tex` with what the glow map lights painted `colour`, the light's class's."""
    glow = texture(gl, data, 'emissiveTexture')
    h, w = tex.shape[:2]
    on = glow[(np.arange(h) * glow.shape[0] // h)[:, None], np.arange(w) * glow.shape[1] // w].max(-1) > LIT * 255
    out = tex.copy()
    out[on] = colour
    return out


def main(module, path):
    owner = importlib.import_module(module)
    classes = getattr(owner, 'PAINT', None) or paint.PAINT[owner.SUIT]
    rigid = hasattr(owner, 'KEPT')   # a rigid model: every mesh but those kept as the forge makes them
    fine = {**FINE, **getattr(owner, 'CUT', {})}
    gl, data = glb(path)
    tex = texture(gl, data)
    if 'light' in classes:
        tex = lit(gl, data, tex, paint.colour(classes['light'][0]))
    bones = bones_of(gl, data)
    want = ({file_of(m['name']) for m in gl['meshes']} - {file_of(n) for n in owner.KEPT} if rigid else
            {file for _, file, _, _ in owner.PIECES} | {owner.HELMET_FILE})
    redrawn = tuple(file_of(n) for n in getattr(owner, 'REDRAWN', ()))   # pieces the forge now draws in their stead
    want = {f for f in want if not f.startswith(redrawn)}
    os.makedirs(os.path.join(DIR, owner.SUIT), exist_ok=True)
    made, whole = set(), {}
    for m, mesh in enumerate(gl['meshes']):
        file = file_of(mesh['name'])
        if file not in want:
            continue
        piece = cut(gl, data, tex, m, classes, fine)
        pts, tris, k = piece[0], piece[3], piece[4]
        area = np.linalg.norm(np.cross(pts[tris[:, 1]] - pts[tris[:, 0]], pts[tris[:, 2]] - pts[tris[:, 0]]), axis=1)
        share = np.bincount(k, area, len(classes)) / area.sum()   # each class's share of the piece's area
        if rigid and area.sum() / 2 < fine['speck']:   # a speck of shade or shine on a small part is not its paint
            minor = [c for c, n in enumerate(classes) if 0 < share[c] < MINOR and n != 'light']
            k = np.where(np.isin(k, minor), int(share.argmax()), k)
            piece = (*piece[:4], k, piece[5])
            share = np.bincount(k, area, len(classes)) / area.sum()
        made.add(file)
        if rigid and len(set(k.tolist())) == 1:
            whole[file] = list(classes)[int(k[0])]
            continue
        write(os.path.join(DIR, owner.SUIT, file), bones, piece, classes, fine['scale'])
        print(file, ' '.join(f'{c} {s:.2f}' for c, s in zip(classes, share) if s))
    if rigid:
        with open(os.path.join(DIR, owner.SUIT, 'whole.json'), 'w') as f:
            json.dump(dict(sorted(whole.items())), f)
        print(len(whole), 'pieces in one class,', len(made) - len(whole), 'cut')
    assert made == want, f'the model has no mesh for {sorted(want - made)}'
    print('then: npx prettier --write tools/forge/models')


if __name__ == '__main__':
    main(*sys.argv[1:3])
