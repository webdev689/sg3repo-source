"""The suits the owner modelled and painted, as models/<suit>/ holds them (two text files a piece, cut by modelcut.py:
made over the mannequin at rest with its arms held out, each with the model's rig, the weights it bends by, each
point's paint and each face's paint class), laid on the figure: the arms turned down onto the rig's rest by the
model's own bones (`arms_down`), each point's distance off the skin cut to SLIM of itself, never nearer than FLOOR,
so the under-suit stays under it (`slim`), each face in its paint class's look (paint.py) and each piece bent as the
skin under it bends; a helmet hung on the head. Read without Blender (`load`)."""
import json
import os

import numpy as np

import paint
import palette
from patrol import slot
from rig import rest

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'models')
SLIM = 0.6      # the share of a point's distance off the skin it keeps
FLOOR = 0.007   # metres: no point nearer the skin, clear of the under-suit (patrolsuit UNDER_PUSH)
EASE = 0.003    # metres: how softly a point near the skin comes to FLOOR
SMALL = 0.05    # metres: a part this small (a buckle, a snap) moves whole, as its point nearest the skin does
LEGS, ARMS = ['leg_L', 'leg_R'], ['arm_L', 'arm_R']
LEAN = 0.9   # the share of a point's weights on one limb that ties it to that limb's skin
LIMBS = {'upper_arm': ('arm_{}',), 'thigh': ('leg_{}', 'barefoot_{}'), 'head': ('skull',)}   # by a bone's stem
TENTH_MM = 1e4   # the pieces' points and the bones' heads are kept in tenths of a millimetre


def load(suit, file):
    """Piece `file` of suit `suit` as the model makes it: its points at rest; its triangles and each one's paint class
    (as paint.py `SPLIT` splits it); each point's weights on the rig's bones; the bones, parents first, each (name, its
    parent's index or -1, its head); and each point's paint (linear)."""
    base = os.path.join(DIR, suit, file)
    with open(base + '.points.json') as f:
        pts = json.load(f)
    with open(base + '.faces.json') as f:
        faces = json.load(f)
    p = np.array(pts['points'], float).reshape(-1, 3) / TENTH_MM
    bones = [(name, parent, np.array(head, float) / TENTH_MM) for name, parent, head in pts['bones']]
    w = np.zeros((len(p), len(bones)))
    if pts['joints']:
        np.add.at(w, (np.arange(len(p))[:, None], np.array(pts['joints']).reshape(-1, 4)),
                  np.array(pts['weights'], float).reshape(-1, 4) / 255)
    else:   # a rigid piece (a helmet)
        w[:, 0] = 1.0
    tris = np.array(faces['triangles'], np.int64).reshape(-1, 3)
    mats = np.array(faces['classes'])[np.array(faces['class'], np.int64)]
    split = paint.SPLIT.get((suit, file), {})
    mats = np.array([split.get(m, m) for m in mats]) if split else mats
    return p, tris, mats, w, bones, palette.to_linear(np.array(pts['paint'], float).reshape(-1, 3))


def _turn(a, b):
    """The rotation taking direction `a` to direction `b`."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v = np.cross(a, b)
    k = np.array([[0.0, -v[2], v[1]], [v[2], 0.0, -v[0]], [-v[1], v[0], 0.0]])
    return np.eye(3) + k + k @ k / (1.0 + a @ b)


def arms_down(p, w, bones):
    """Points `p`, weighted `w` on `bones`, with the model's arms turned down onto the rig's rest: each upper arm about
    its shoulder onto the rig's shoulder to elbow, each forearm about its elbow onto elbow to wrist, all below them
    turned with them."""
    names = [b[0] for b in bones]
    T = []
    for name, parent, head in bones:
        M = T[parent] if parent >= 0 else np.eye(4)
        part, _, side = name.partition('.')
        if part in ('upper_arm', 'forearm'):
            a, b, child = ('uarm', 'farm', 'forearm') if part == 'upper_arm' else ('farm', 'hand', 'hand')
            tip = bones[names.index(f'{child}.{side}')][2]
            at = M[:3, :3] @ head + M[:3, 3]
            R = np.eye(4)
            R[:3, :3] = _turn(M[:3, :3] @ (tip - head), np.subtract(rest(f'{b}_{side}'), rest(f'{a}_{side}')))
            R[:3, 3] = at - R[:3, :3] @ at
            M = R @ M
        T.append(M)
    total = w.sum(axis=1, keepdims=True)
    out = p * (total == 0)
    for j, M in enumerate(T):
        if w[:, j].any():
            out = out + w[:, j:j + 1] / np.maximum(total, 1e-9) * (p @ M[:3, :3].T + M[:3, 3])
    return out


def lies_on(w, bones, pieces):
    """Each point's pieces of the body, of `pieces`: those of the limb the model's weights `w` on `bones` lean on
    most (a bone's limb is its own in LIMBS, else its parent's; the torso's at the root), or all of `pieces` where
    that limb's are none of them or the weights lean on it under LEAN. A torso's side by the arm hanging at it lies
    on the torso; the crotch, between the legs, on whichever skin is nearest."""
    limb = []
    for name, parent, _ in bones:
        stem, _, side = name.partition('.')
        own = LIMBS.get(stem)
        limb.append(tuple(q.format(side) for q in own) if own else limb[parent] if parent >= 0 else ('torso',))
    kinds = sorted(set(limb))
    share = w @ np.array([[lb == k for k in kinds] for lb in limb], dtype=float)
    total = np.maximum(share.sum(axis=1, keepdims=True), 1e-9)
    lean = [tuple(q for q in kinds[k] if q in pieces) for k in share.argmax(axis=1)]
    return [on if on and t >= LEAN else tuple(pieces) for on, t in zip(lean, (share / total).max(axis=1))]


def _under(p, skin, normals, piece, on):
    """Each point's place on the skin under it and the skin's normal there, of the body's pieces `on` names for it
    (`piece`: each skin point's)."""
    from scipy.spatial import cKDTree
    under, n = np.empty_like(p), np.empty_like(p)
    for group in set(on):
        m = np.array([o == group for o in on])
        pick = np.flatnonzero(np.isin(piece, group))
        d, i = cKDTree(skin[pick]).query(p[m], k=6)
        w = 1.0 / np.maximum(d, 1e-4)
        w /= w.sum(axis=1, keepdims=True)
        under[m] = np.einsum('nk,nkd->nd', w, skin[pick][i])
        n[m] = np.einsum('nk,nkd->nd', w, normals[pick][i])
    return under, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)


def slim(p, tris, skin, normals, piece, on, keep_height=False):
    """Points `p` (triangles `tris`) drawn toward `skin` (its points, normals and each one's `piece`, a point's
    pieces `on`): each one's distance off it cut to SLIM of itself and eased to no nearer than FLOOR, along the
    skin's normal under it (flat, `keep_height`); a part of the mesh under SMALL across moves whole, as its point
    nearest the skin."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    under, n = _under(p, skin, normals, piece, on)
    s = np.einsum('nd,nd->n', p - under, n)
    move = (FLOOR + EASE * np.logaddexp(0.0, (SLIM * s - FLOOR) / EASE) - s)[:, None] * n
    if keep_height:
        move[:, 2] = 0.0
    e = np.concatenate([tris[:, :2], tris[:, 1:], tris[:, ::2]])
    _, part = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(p), len(p))), False)
    lo, hi = np.full((part.max() + 1, 3), np.inf), np.full((part.max() + 1, 3), -np.inf)
    np.minimum.at(lo, part, p)
    np.maximum.at(hi, part, p)
    order = np.lexsort((s, part))
    inner = order[np.unique(part[order], return_index=True)[1]]   # each part's point nearest the skin
    small = (hi - lo).max(axis=1) < SMALL
    whole = small[part]
    move[whole] = move[inner[part[whole]]]
    return p + move


def _mesh(suit, p, tris, mats, paint):
    from outfitkit import Mesh
    return Mesh().add(p, tris.tolist(), [slot(f'{suit}_{m}') for m in mats], paint=paint)


def attire(fit, suit, pieces):
    """Every piece of suit `suit` on `fit` (patrolsuit.Fit), each (object name, file, the body's pieces it lies on,
    whether it keeps its height: a boot's sole, on the ground) bent as the skin it lies on. Gives their objects."""
    from body import normals
    skin, nrm = fit.body.rest, normals(fit.body.me)
    items = []
    for name, file, on_pieces, keep_height in pieces:
        p, tris, mats, w, bones, paint = load(suit, file)
        on = lies_on(w, bones, on_pieces)
        p = slim(arms_down(p, w, bones), tris, skin, nrm, fit.piece, on, keep_height)
        items.append((name, _mesh(suit, p, tris, mats, paint), on))
    return fit.follow(items)


def helmet(fit, suit, name, file):
    """Suit `suit`'s helmet (`file`) on `fit`, rigid on the head, as object `name`. Gives its objects."""
    p, tris, mats, _, _, paint = load(suit, file)
    return fit.hang([(name, _mesh(suit, p, tris, mats, paint), 'head')])
