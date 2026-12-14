"""The weapons in first person: the layers `blade`, `rifle` and each sight's `sight_<name>`, what each draws in a frame
in its hold's part space (fpheld.py), the weapons' own moves, and what the index tells the page of them.

Each weapon is built once in Blender and read into arrays, a piece a material (`_made`), so a frame only moves
pieces: the blade's `fold`, the cell carried by the reload's `load`, the flash as large as `flash`. The rifle's part
space has the bore at the forestock as its origin, so its own frame (photon_rifle.py) lies there moved by `grip`.
The moves added: the draws and holsters, and the aim with each sight (aim.py), in the rifle's hold and lit as it is."""
import numpy as np

import aim
import folding_blade
import fpheld
import fplayers
import photon_rifle
import sights
import weaponkit as wk

FLASH_AHEAD = 0.035   # the flash's middle ahead of the muzzle
FLASH_SIZE = 2.0      # the flash drawn larger than the figure's: the muzzle is a metre off, and the shot must read


def _base(pose):
    return {k: v for k, v in pose.items() if k != 'fold'}


# the blade's draw as the eye sees it: the fist comes up from the left hip into sight low on the left with the folded
# hilt, rises and crosses to the guard as the segments come out one after another, and the element lights along the
# blade from the guard to the point once it stands in the guard (the blade's idle). Each frame: the idle's pose keys,
# eased from the first frame's, and the blade's state
DRAW_FROM = {'base': [105.0, 218.0], 'depth': 0.45, 'tip': [215.0, -160.0], 'roll': -5.0, 'lean': 0.0, 'swing': 0.0}
# the screen shows the blade's lower half in the guard, so its lighting takes two frames there before the whole
DRAW_EASE = (0.0, 0.35, 0.7, 0.92, 1.0, 1.0, 1.0)
DRAW_FOLD = ((0.0, 0.0), (0.3, 0.0), (0.7, 0.0), (1.0, 0.0), (1.0, 0.15), (1.0, 0.35), (1.0, 1.0))
# the rifle's: brought up from below the screen's right, its muzzle first, into the ready
RIFLE_FROM = {'base': [262.0, 262.0], 'depth': 0.72, 'tip': [236.0, 214.0], 'roll': -55.0, 'flash': 0.0}
RIFLE_EASE = (0.0, 0.3, 0.6, 0.85, 1.0)
# the rifle lowered in the air or against a wall: from the ready, turned 25 degrees muzzle-down and 12 left about the
# grip and dropped 9 cm, so it lies along the screen's foot, its muzzle lowest and its underside past the edge; eased
# there over its frames
RIFLE_LOWERED = {'base': [187.2, 191.8], 'depth': 0.738, 'tip': [168.6, 191.6], 'roll': -0.664, 'flash': 0.0}
LOWER_EASE = (0.3, 0.6, 0.85, 1.0)


def weapon_moves(holds):
    """The weapons' draws, holsters and the rifle's lowering ({hold: {move: [pose]}}), from the holds' idle and ready
    poses."""
    idle, ready = holds['blade']['moves']['blade_idle'][0], holds['rifle']['moves']['rifle_ready'][0]
    draw = [{**aim.blend(DRAW_FROM, _base(idle), k), 'fold': list(f)} for k, f in zip(DRAW_EASE, DRAW_FOLD)]
    up = [aim.blend(RIFLE_FROM, ready, k) for k in RIFLE_EASE]
    lower = [aim.blend(ready, RIFLE_LOWERED, k) for k in LOWER_EASE]
    return {'blade': {'blade_draw': draw, 'blade_holster': draw[::-1]},
            'rifle': {'rifle_draw': up, 'rifle_holster': up[::-1], 'rifle_lower': lower}}


def _hard(v, t, crease=wk.SHARP):
    """Piece (v, t) with each vertex split between faces meeting it more than `crease` degrees apart: first person
    shades smooth, so a weapon's hard surfaces keep their faces flat and their edges crisp while a curve and a bevel
    stay round, as the figure's render shades them."""
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    near, verts, groups, out = np.cos(np.radians(crease)), [], {}, np.empty_like(t)
    for i, tri in enumerate(t):
        for c, k in enumerate(tri):
            j = next((j for m, j in groups.setdefault(k, []) if m @ n[i] > near), None)
            if j is None:
                j = len(verts)
                verts.append(v[k])
                groups[k].append((n[i], j))
            out[i, c] = j
    return np.array(verts), out


def _arrays(ob):
    """An object's mesh as it stands in its frame: [(vertices, triangles, material)], a piece a material; a plate split
    at its hard edges, a turned or swept body (no hard edge marked, weaponkit `smooth`) left whole to shade round."""
    me = ob.data
    me.calc_loop_triangles()
    sharp = me.attributes.get('sharp_edge')
    crisp = sharp is not None and any(e.value for e in sharp.data)
    v = np.array([tuple(x.co) for x in me.vertices], dtype=np.float64)
    M = np.array(ob.matrix_world)
    v = v @ M[:3, :3].T + M[:3, 3]
    tris = np.array([tuple(t.vertices) for t in me.loop_triangles], dtype=np.int64).reshape(-1, 3)
    mats = np.array([t.material_index for t in me.loop_triangles], dtype=np.int64)
    out = []
    for k in np.unique(mats):
        t = tris[mats == k]
        used = np.unique(t)
        remap = np.full(len(v), -1, np.int64)
        remap[used] = np.arange(len(used))
        piece = _hard(v[used], remap[t]) if crisp else (v[used], remap[t])
        out.append((*piece, me.materials[int(k)].name.split('.')[0]))
    return out


_MADE = {}


def _made(name, build):
    """Weapon `name` built once by `build()` ({part: [objects]}), read into arrays, its objects kept out of sight."""
    if name not in _MADE:
        parts = build()
        _MADE[name] = {k: [a for ob in obs for a in _arrays(ob)] for k, obs in parts.items()}
        for obs in parts.values():
            for ob in obs:
                ob.hide_render = True
    return _MADE[name]


def _moved(pieces, M=None, at=(0.0, 0.0, 0.0), scale=1.0):
    out = []
    for v, t, m in pieces:
        if M is not None:
            v = v @ M[:3, :3].T + M[:3, 3]
        out.append((v * scale + np.asarray(at), t, m))
    return out


def make_blade(hold, move, frame, pose):
    """The blade's meshes at a frame: drawn and lit, or at the frame's `fold`."""
    if 'blade' not in _MADE:
        made = folding_blade.build()
        folding_blade.set_state(made, 1.0, 1.0)
        _MADE['blade'] = made, {ob: _arrays(ob) for ob in made['all']}
        for ob in made['all']:
            ob.hide_render = True
    made, arrays = _MADE['blade']
    out = []
    for ob, (m, shown) in folding_blade.pose(made, *pose.get('fold', (1.0, 1.0))).items():
        if shown:
            out += _moved(arrays[ob], np.array(m))
    return out


def make_rifle(hold, move, frame, pose):
    """The rifle's meshes at a frame: its body, its cell (carried with the left hand by the frame's `load` through a
    reload), and the shot's flash ahead of the muzzle, as large as the frame's `flash`."""
    made = _made('rifle', lambda: {**photon_rifle.build(), 'flash': photon_rifle.flash()})
    grip = aim.grip()
    out = _moved(made['body'], at=grip)
    load = np.asarray(pose.get('load', (0.0, 0.0, 0.0))) if move in fpheld.holds()['rifle']['load_moves'] else 0.0
    out += _moved(made['cell'], at=grip + load)
    k = pose.get('flash', 0.0)
    if k > 0:
        at = aim.muzzle() + np.array([0.0, 0.0, FLASH_AHEAD])
        out += _moved(made['flash'], at=at, scale=FLASH_SIZE * k ** 0.5)
    return out


def make_sight(name):
    """Sight `name`'s meshes at a frame: the optic's lens tinted glass, but a hole in its own aim moves, where the page
    draws the view through it."""
    def make(hold, move, frame, pose):
        hole = aim.sight_of(move) == name
        made = _made(f'sight_{name}{"_hole" * hole}', lambda: {'sight': sights.build(name, hole)})
        return _moved(made['sight'], at=aim.grip())
    return make


def marks(move):
    """The index's marks of a rifle move: its muzzle; an aim move's sight too (aim.py)."""
    if fpheld.hold_of(move) != 'rifle':
        return {}
    return aim.marks(move)


def register():
    """The weapons' moves added to the holds, their layers and marks registered."""
    holds = fpheld.holds()
    for name, added in weapon_moves(holds).items():
        holds[name]['moves'].update(added)
    rifle = holds['rifle']
    rifle['moves'].update(aim.moves(rifle))
    fplayers.hold('blade', ('blade',), make_blade)
    fplayers.hold('rifle', ('rifle',), make_rifle)
    for name in sights.NAMES:
        fplayers.hold(f'sight_{name}', ('rifle',), make_sight(name),
                      moves=[m for m in rifle['moves'] if aim.sight_of(m) in (None, name)])
    fplayers.MARKS.append(marks)


register()
