"""The hand check: in every frame first person or a body draws a weapon in, the hands, bare and in the attire's gloves,
against the weapons. A finding is a hand vertex more than `CLIP` inside a weapon, a declared contact more than `GAP`
off (a bare hand's past the glove's thickness there, read off the glove's mesh), or a weapon that declares none: a
hold's `contacts` (specs/fp-holds.json) or a weapon layer's (layers.py) name each hand's parts on the weapon's `SOLIDS`
or the thumb on its `fingers`; the empty hands (fpheld.py `FISTS`) hold no weapon, and declare their thumb on their
fingers alone. The render draws nothing while a first-person finding stands (`gate`); a body's findings are
reported, never gated.

    python -I tools/forge/handaudit.py [--fp] [--body unisex] [--views 0,1,2,3,4]"""
import argparse
import json
import os
import re
import sys
from collections import namedtuple

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import fparm  # noqa: E402
import fpheld  # noqa: E402

CLIP, GAP = 0.0005, 0.001
FINGERS = ('index', 'middle', 'ring', 'little')
PARTS = ('palm',) + FINGERS + ('thumb',)
REACH = 0.02   # how far round a solid's box a point is measured against it
# the rays inside is told along: skewed off every axis, so none runs along a face's edge
RAYS = [d / np.linalg.norm(d) for d in np.array([[0.5371, 0.6213, 0.5703], [-0.7129, 0.3117, 0.6281],
                                                 [0.2087, -0.8423, 0.4969]])]
Finding = namedtuple('Finding', 'scope move frame view dress side kind what mm')
# a hand as measured: its side, bare or gloved, its vertices, each part's (masks, `PARTS` and `fingers`), and the
# outward normals of the first `own` vertices, the mesh with the fingers
Hand = namedtuple('Hand', 'side dress v parts n own')


def named():
    """Every weapon's solids by name: the objects whose names begin so."""
    import folding_blade
    import photon_rifle
    return {**photon_rifle.SOLIDS, **folding_blade.SOLIDS}


class Solid:
    """A weapon's closed piece, its triangles in a tree for the nearest point, laid each frame by `place` (a rigid
    4x4 from its own coordinates). Inside is told by how many faces a ray crosses, so a face wound either way counts."""

    def __init__(self, name, v, t):
        from mathutils.bvhtree import BVHTree
        self.name, self.v = name, v
        self.a, self.e1, self.e2 = v[t[:, 0]], v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]
        self.box = v.min(axis=0), v.max(axis=0)
        self.tree = BVHTree.FromPolygons(v.tolist(), t.tolist(), all_triangles=True)
        self.place(np.eye(4))

    def place(self, M):
        self.R, self.at = np.asarray(M)[:3, :3], np.asarray(M)[:3, 3]
        w = self.v @ self.R.T + self.at
        self.lo, self.hi = w.min(axis=0) - REACH, w.max(axis=0) + REACH
        return self

    def inside(self, p):
        """Whether points `p` (its own coordinates) lie inside: odd crossings along most of three skewed rays."""
        votes = np.zeros(len(p), int)
        for d in RAYS:
            q = np.cross(d, self.e2)
            det = np.einsum('ij,ij->i', self.e1, q)
            ok = np.abs(det) > 1e-15
            inv = np.where(ok, 1.0 / np.where(ok, det, 1.0), 0.0)
            s = p[:, None, :] - self.a[None]
            u = np.einsum('kij,ij->ki', s, q) * inv
            r = np.cross(s, self.e1)
            v = (r @ d) * inv
            t = np.einsum('kij,ij->ki', r, self.e2) * inv
            votes += ((ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0)).sum(axis=1) % 2).astype(int)
        return votes >= 2

    def measure(self, P):
        """Points `P` near it (indices) and each one's distance to its surface, less than 0 inside."""
        on = np.flatnonzero(np.all((P > self.lo) & (P < self.hi), axis=1))
        local = (P[on] - self.at) @ self.R
        out = np.array([self.tree.find_nearest(tuple(p))[3] for p in local])
        boxed = np.flatnonzero(np.all((local >= self.box[0]) & (local <= self.box[1]), axis=1))
        if len(boxed):
            out[boxed[self.inside(local[boxed])]] *= -1.0
        return on, out


def closed(v, t):
    """Whether triangles `t` close a solid: every edge, its ends welded, met by two."""
    _, w = np.unique(np.round(v / 1e-7).astype(np.int64), axis=0, return_inverse=True)
    w = w.ravel()[t]
    e = np.sort(np.concatenate([w[:, [0, 1]], w[:, [1, 2]], w[:, [2, 0]]]), axis=1)
    e = e[e[:, 0] != e[:, 1]]
    return bool(len(e)) and (np.unique(e, axis=0, return_counts=True)[1] == 2).all()


def mesh(ob, world=True):
    """A Blender object's mesh: (vertices, triangles), in the world or its own coordinates."""
    me = ob.data
    me.calc_loop_triangles()
    v = np.array([tuple(x.co) for x in me.vertices], dtype=np.float64)
    if world:
        M = np.array(ob.matrix_world)
        v = v @ M[:3, :3].T + M[:3, 3]
    return v, np.array([tuple(t.vertices) for t in me.loop_triangles], dtype=np.int64).reshape(-1, 3)


def solids(obs, world=True):
    """The closed pieces of Blender objects `obs` as solids, each laid by its own object."""
    out = []
    for ob in obs:
        v, t = mesh(ob, world)
        if len(t) and closed(v, t):
            out.append((ob, Solid(ob.name, v, t)))
    return out


def target(placed, name):
    return [s for s in placed if s.name.startswith(named()[name])]


def outward(v, t):
    """Each vertex's normal from triangles `t`, turned to face out of the mesh."""
    n = fpheld._normals(v, t)
    return -n if np.einsum('ij,ij->', n, v - v.mean(axis=0)) < 0.0 else n


def _near(P, Q, n):
    """How far each point of `P` lies out of the surface of points `Q` (normals `n`) nearest it, less than 0 in, and
    which point of `Q` that is."""
    from scipy.spatial import cKDTree
    _, i = cKDTree(Q).query(P)
    return np.einsum('ij,ij->i', P - Q[i], n[i]), i


def thickness(hand, glove, idx):
    """The glove's thickness over bare hand `hand`'s vertices `idx`: how far out along each one's normal the glove's
    nearest point lies (0 with no glove)."""
    if glove is None:
        return np.zeros(len(idx))
    from scipy.spatial import cKDTree
    _, j = cKDTree(glove.v[:glove.own]).query(hand.v[idx])
    return np.maximum(np.einsum('ij,ij->i', glove.v[j] - hand.v[idx], hand.n[idx]), 0.0)


def contact(hand, glove, part, on, placed):
    """How far part `part` of `hand` lies off the solid named `on` beyond the glove's thickness there (metres, 0 if it
    touches), and how far into it it passes, if `on` is the hand's own fingers."""
    idx = np.flatnonzero(hand.parts[part])
    if on == 'fingers':
        under = np.flatnonzero(hand.parts['fingers'])
        d, j = _near(hand.v[idx], hand.v[under], hand.n[under])
        off = d - thickness(hand, glove, idx) - thickness(hand, glove, under[j])
        return max(off.min(), 0.0), max(-d.min(), 0.0)
    d = np.full(len(idx), np.inf)
    for s in target(placed, on):
        at, got = s.measure(hand.v[idx])
        d[at] = np.minimum(d[at], got)
    return max((d - thickness(hand, glove, idx)).min(), 0.0), 0.0


def audit(scope, where, hands, placed, held):
    """The findings of one frame: `hands` against the solids `placed`, each hand's declared contacts `held` ({side:
    {part: solid}}) on them, a bare hand's beyond its glove's thickness (the glove of its side in `hands`)."""
    found = []
    for hand in hands:
        deep = np.zeros(len(hand.v))
        what = np.full(len(hand.v), '', dtype=object)
        for s in placed:
            on, d = s.measure(hand.v)
            worse = -d > deep[on]
            deep[on[worse]], what[on[worse]] = -d[worse], s.name
        if deep.max() > CLIP:
            i = int(np.argmax(deep))
            found.append(Finding(scope, *where, hand.dress, hand.side, 'clip', f'{what[i]} ({(deep > CLIP).sum()} '
                                 'vertices)', round(deep[i] * 1000, 2)))
        glove = next((h for h in hands if h.side == hand.side and h.dress == 'glove'), None) \
            if hand.dress == 'bare' else None
        for part, on in held.get(hand.side, {}).items():
            if on != 'fingers' and on not in named():
                found.append(Finding(scope, *where, hand.dress, hand.side, 'undeclared', f'no solid {on}', None))
                continue
            off, into = contact(hand, glove, part, on, placed)
            if off > GAP:
                found.append(Finding(scope, *where, hand.dress, hand.side, 'gap', f'{part} to the {on}',
                                     round(off * 1000, 2) if np.isfinite(off) else None))
            if into > CLIP:
                found.append(Finding(scope, *where, hand.dress, hand.side, 'clip', f'{part} into the {on}',
                                     round(into * 1000, 2)))
    return found


# first person ---------------------------------------------------------------------------------------------------

_FP = {}


def _fp_made():
    """The weapons for first person, built once: the rifle's body and cell, each sight, and the blade."""
    if not _FP:
        import folding_blade
        import photon_rifle
        import sights
        # unpainted: the paint's cut only adds points on the same surfaces, and leaves flat faces along bevels that
        # do not close
        r = photon_rifle.build(painted=False)
        _FP['body'], _FP['cell'] = solids(r['body']), solids(r['cell'])
        _FP['sights'] = {n: solids(sights.build(n, hole=True)) for n in sights.NAMES}
        b = folding_blade.build()
        folding_blade.set_state(b, 1.0, 1.0)
        _FP['blade'] = b, dict(solids(b['all']))
        for ob in bpy_objects():
            ob.hide_render = True
    return _FP


def bpy_objects():
    import bpy
    return [ob for ob in bpy.data.objects if ob.type == 'MESH']


def _moved(at):
    M = np.eye(4)
    M[:3, 3] = at
    return M


def fp_placed(hold, move, pose):
    """The weapons' solids as first person shows them at a frame (the rifle's three sights all on it); none in the
    empty hands."""
    if hold == fpheld.FISTS:
        return []
    import aim
    made = _fp_made()
    if hold == 'blade':
        import folding_blade
        b, by = made['blade']
        return [by[ob].place(np.array(m)) for ob, (m, shown) in folding_blade.pose(b, *pose.get('fold', (1.0, 1.0)))
                .items() if shown and ob in by]
    grip = np.asarray(aim.grip())
    load = np.asarray(pose.get('load', (0.0, 0.0, 0.0))) if move in fpheld.holds()['rifle']['load_moves'] else 0.0
    out = [s.place(_moved(grip)) for _, s in made['body']] + [s.place(_moved(grip + load)) for _, s in made['cell']]
    for name, got in made['sights'].items():
        if aim.sight_of(move) in (None, name):
            out += [s.place(_moved(grip)) for _, s in got]
    return out


def fp_parts(R):
    """A first-person hand mesh's parts by its rig: the palm, each finger's last bone, the thumb's two far bones, and
    the index's and middle finger's two far bones (`fingers`, what the thumb closes over)."""
    fingers, thumb = fpheld.links(R)
    parts = {n: fingers[i][2] for i, n in enumerate(FINGERS)}
    parts['thumb'] = thumb[1] | thumb[2]
    parts['fingers'] = fingers[0][1] | fingers[0][2] | fingers[1][1] | fingers[1][2]
    parts['palm'] = (R['piece'] == 0) & (R['thumb']['w'][0] <= 0.5)
    return parts


def fp_hands(hold, move, pose, garments, dress):
    """The hands of hold `hold` at a frame, dressed in `garments`: each mesh of a hand (its vertices on the hand
    alone), the parts and normals read off the one with fingers (the bare hand or the glove), first."""
    S = fpheld.holds()[hold]['shape']
    pieces = fparm.dressed(S, garments)
    got = fpheld.arms(hold, move, pose, garments)
    one = hold in ('blade', fpheld.FISTS)   # the right arm alone
    sides = (fpheld.RIGHT,) if one else (fpheld.RIGHT, fpheld.LEFT)
    upper = not one and (not garments or any(fparm.GARMENTS[g].cover == 'arm' for g, _ in garments))
    want = [(s, p) for s in sides for p in list(pieces) + ([None] if upper else [])]
    assert len(want) == len(got), (hold, len(want), len(got))
    out = []
    for side in sides:
        vs, parts, n = [], None, None
        for (s, p), (_, v, t, _) in zip(want, got):
            if s != side or p is None or not (p.rig['piece'] >= 0).any():
                continue
            on = p.rig['piece'] >= 0
            if p.rig['f0']['on'].any() and parts is None:
                parts = {k: m[on] for k, m in fp_parts(p.rig).items()}
                n = outward(v, t)[on]
                vs.insert(0, v[on])
            else:
                vs.append(v[on])
        total = sum(len(v) for v in vs)
        parts = {k: np.concatenate([m, np.zeros(total - len(m), bool)]) for k, m in parts.items()}
        out.append(Hand(side, dress, np.concatenate(vs), parts, n, len(n)))
    return out


def fp_held(hold, move):
    """The contacts hold `hold` declares in move `move` ({side: {part: solid}}), its `load` ones in a reload; None if
    it declares none there."""
    h = fpheld.holds()[hold]
    c = h.get('contacts') or {}
    load = move in h.get('load_moves', ())
    if 'held' not in c or (load and 'load' not in c):
        return None
    held = {side: dict(parts) for side, parts in c['held'].items()}
    if load:
        held.update(c['load'])
    return held


def fp_audit(only=None):
    """Every first-person frame's findings, bare and in the attire's glove, and the frames measured ({(hold, move,
    frame)}): of every hold, or of the holds `only` names."""
    import fp_weapons  # noqa: F401  the weapons' moves and holds registered
    import fplayers
    import patrol
    garments = fplayers.LAYERS[patrol.ATTIRE].garments
    found, seen = [], set()
    for hold, h in fpheld.holds().items():
        if only is not None and hold not in only:
            continue
        for move, poses in h['moves'].items():
            held = fp_held(hold, move)
            if held is None:
                found.append(Finding('fp', move, None, None, '', '', 'undeclared', f'hold {hold}: no contacts', None))
                continue
            for f, pose in enumerate(poses):
                placed = fp_placed(hold, move, pose)
                hands = fp_hands(hold, move, pose, (), 'bare') + fp_hands(hold, move, pose, garments, 'glove')
                found += audit('fp', (move, f, 0), hands, placed, held)
                seen.add((hold, move, f))
    return found, seen


def fp_drawn():
    """Every frame first person draws a weapon in, by the registry ({(hold, move, frame)})."""
    import fplayers
    holds = fpheld.holds()
    return {(fpheld.hold_of(m), m, f) for name, L in fplayers.LAYERS.items() if L.make for m in fplayers.moves()
            if fplayers.draws(name, m) for f in range(len(holds[fpheld.hold_of(m)]['moves'][m]))}


# third person ---------------------------------------------------------------------------------------------------

def tp_parts(hand_ob, kind, side):
    """A figure's hand mesh's parts, each vertex given to the nearest of the hand's bones as it was built
    (mannequin.py `hand_bones`), on its rest: the palm where no finger's or thumb's bone is near."""
    import mannequin
    from rig import rest
    me = hand_ob.data
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.attributes['rest'].data.foreach_get('vector', v)
    v = v.reshape(-1, 3).astype(np.float64)
    J = np.array(rest(f'hand_{side}'))
    fingers, thumb = mannequin.hand_bones(1.0 if side == 'L' else -1.0, kind != 'open')
    bones = [(n, k, np.array(a) - J, np.array(b) - J, r) for n, bs in zip(FINGERS + ('thumb',), fingers + [thumb])
             for k, (a, b, r) in enumerate(bs)]
    d = np.stack([_to_segment(v, a, b) - r for _, _, a, b, r in bones], axis=1)
    near = np.argmin(d, axis=1)
    on = lambda n, ks: np.isin(near, [i for i, (m, k, *_) in enumerate(bones) if m == n and k in ks])  # noqa: E731
    parts = {n: on(n, (2,)) for n in FINGERS}
    parts['thumb'] = on('thumb', (1, 2))
    parts['fingers'] = on('index', (1, 2)) | on('middle', (1, 2))
    parts['palm'] = d.min(axis=1) > 0.004
    return parts


def _to_segment(P, a, b):
    ab = b - a
    t = np.clip((P - a) @ ab / max(ab @ ab, 1e-12), 0.0, 1.0)
    return np.linalg.norm(P - (a + np.outer(t, ab)), axis=1)


def _base(name):
    return re.sub(r'\.\d{3}$', '', name)


def weapon_layers(built):
    """The weapon layers of figure layers `built` ({layer: (figure, objects)}): those with an object a hand holds,
    or a copy of one (a carry, made of the held weapon's pieces)."""
    held = {_base(ob.name) for f, _ in built.values() for obs in f.held.values() for ob in obs}
    return [n for n, (_, obs) in built.items() if any(_base(ob.name) in held for ob in obs)]


def tp_audit(body, views=None):
    """Every frame's findings on body `body` in `views`, its hands bare and in the attire's gloves, and the frames
    measured ({(move, frame, view)}): every registered layer built, its weapons found by what the figure holds."""
    import bpy
    import layers
    import moves
    views = range(len(moves.VIEW_YAW)) if views is None else views
    import patrol
    import shape
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _FP.clear()
    shape.load_shape(shape.path_of(body))
    built = layers.build(body, tuple(layers.LAYERS))
    fig = built['body'][0]
    names = weapon_layers(built)
    found = [Finding(body, n, None, None, '', '', 'undeclared', f'layer {n}: no contacts', None)
             for n in names if layers.LAYERS[n].contacts is None]
    sol = {n: solids(built[n][1], world=False) for n in names}
    gloves = {hand: cover for hand, cover in fig.covers if cover in built[patrol.ATTIRE][1]}
    hands = []
    for side, kinds in fig.hands.items():
        for kind, ob in kinds.items():
            parts = tp_parts(ob, kind, side)
            hands.append((side, 'bare', ob, parts))
            if ob in gloves:
                extra = len(gloves[ob].data.vertices) - len(ob.data.vertices)
                hands.append((side, 'glove', gloves[ob], {k: np.concatenate([m, np.zeros(extra, bool)])
                                                          for k, m in parts.items()}))
    seen = set()
    for move in moves.MOVES:
        drawn = [n for n in names if layers.draws(n, move)]
        if not drawn:
            continue
        for f in range(moves.MOVES[move].frames):
            for view in views:
                pose, gear = moves.pose(move, f, view, moves.VIEW_YAW[view])
                for n in drawn:
                    for ob in built[n][1]:
                        ob.hide_render = False
                fig.place(pose, gear)
                placed = [s.place(np.array(ob.matrix_world)) for n in drawn for ob, s in sol[n] if not ob.hide_render]
                measured = []
                for side, dress, ob, parts in hands:
                    if not ob.hide_render:
                        v, t = mesh(ob)
                        n = len(ob.data.vertices) if dress == 'bare' else len(next(
                            h for h, c in gloves.items() if c is ob).data.vertices)
                        measured.append(Hand(side, dress, v, parts, outward(v, t), n))
                found += audit(body, (move, f, view), measured, placed, tp_held(drawn, gear))
                seen.add((move, f, view))
    return found, seen, names


def tp_drawn(names, views=None):
    """Every frame a body draws one of weapon layers `names` in, by the registry ({(move, frame, view)})."""
    import layers
    import moves
    views = range(len(moves.VIEW_YAW)) if views is None else views
    return {(m, f, v) for n in names for m in moves.MOVES if layers.draws(n, m)
            for f in range(moves.MOVES[m].frames) for v in views}


def tp_held(drawn, gear):
    """The contacts the closed fists of a frame make ({side: {part: solid}}): those the weapon layer shown in the
    right fist declares, its left hand's `load` ones while the left hand has the cell."""
    import layers
    import weapons
    fists = gear.get('fist', {})
    shown = [layers.LAYERS[n].contacts for n in drawn if layers.LAYERS[n].contacts and weapons.shows(n, gear)]
    if not shown or not fists.get('R') or gear.get('right') is None:
        return {}
    c = shown[0]
    held = {'R': c['held']['R']}
    if fists.get('L') and 'L' in c['held']:
        held['L'] = c['load']['L'] if gear.get('left') is not None and 'load' in c else c['held']['L']
    return held


# the gate -------------------------------------------------------------------------------------------------------

def report(found):
    """The findings counted: per scope, dress, hand, kind and what, the frames and the worst, as lines."""
    out = {}
    for x in found:
        key = (x.scope, x.dress, x.side, x.kind, x.what.split(' (')[0])
        n, worst, at = out.get(key, (0, 0.0, None))
        mm = x.mm if x.mm is not None else float('inf')
        out[key] = (n + 1, max(worst, mm), at if worst >= mm else (x.move, x.frame, x.view))
    return [f'{scope:5} {dress:5} {side:1} {kind:4} {what:36} {n:4} frames, worst {worst:8.2f} mm at {at}'
            for (scope, dress, side, kind, what), (n, worst, at) in sorted(out.items())] + [f'{len(found)} findings']


def gate(out, fp):
    """Run first person's hand check before anything is drawn, if `fp`; its pass kept in <out>/hands.json with each
    hold's key (madeof.py `unchecked`), so a hold is checked again only when what it is made of changes. Any finding
    stops the run with the findings, nothing drawn; there is no way past it. A body's check (`tp_audit`) is run by hand
    and stops nothing: seen at its size, the figure's holds stand as they are."""
    scopes = ('fp',) if fp else ()
    if not scopes:
        return
    import madeof
    path = os.path.join(out, 'hands.json')
    passed = {}
    if os.path.exists(path):
        with open(path) as f:
            passed = json.load(f)
    found = []
    for scope in scopes:
        stale, now = madeof.unchecked(passed.get(scope))
        got = fp_audit(stale)[0] if stale else []
        print(f'hand check {scope}: {len(stale)} holds checked, {len(got)} findings', flush=True)
        if got:
            found += got
        else:
            passed[scope] = now
    os.makedirs(out, exist_ok=True)
    with open(path + '.tmp', 'w') as f:
        json.dump(passed, f, indent=1)
    os.replace(path + '.tmp', path)
    if found:
        print('\n'.join(report(found)), flush=True)
        raise SystemExit(f'the hand check failed with {len(found)} findings: no weapon is drawn until its hands pass')


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--fp', action='store_true')
    ap.add_argument('--body', default='')
    ap.add_argument('--views', default='0,1,2,3,4,5,6,7')
    args = ap.parse_args(argv)
    found = fp_audit()[0] if args.fp else []
    for b in [b for b in args.body.split(',') if b]:
        found += tp_audit(b, [int(v) for v in args.views.split(',')])[0]
    print('\n'.join(report(found)))
    return found


if __name__ == '__main__':
    main()
