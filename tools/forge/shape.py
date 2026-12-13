"""Each body's proportions over the mannequin as built: every part scaled about its own axis or centre, and the whole
body's size on screen (specs/<body>-shape.json). The meshes the forge renders and the points its depth pass reads go
through the same `transform`, so what is drawn and what is measured agree."""
import json
import os

import numpy as np

from anatomy import ARM, LEG, PIECES, TORSO, TORSO_LEAN
from rig import rest

DEFAULT = {
    'scale': 1.0,       # the whole body's pixels a metre, past stage.PX_PER_M
    'torso_w': 1.0, 'torso_d': 1.0, 'arm_r': 1.0, 'leg_r': 1.0, 'head': 1.0, 'hand': 1.0,
    'waist_w': 1.0, 'chest_w': 1.0,   # the torso's width below the ribs and across the chest, past torso_w
    'head_dy': 0.0, 'head_dz': 0.0,   # the whole head moved back (+y) or forward, up (+z) or down, on its neck
    'head_w': 1.0,   # the head's width alone, past `head`
    # a factor a cross-section of the body (anatomy.py's rows), eased between: the torso's width and depth, the arms'
    # and the legs' girth
    'torso_pw': [1.0] * len(TORSO), 'torso_pd': [1.0] * len(TORSO), 'arm_p': [1.0] * len(ARM),
    'leg_p': [1.0] * len(LEG),
}
SHAPE = dict(DEFAULT)


def path_of(body):
    """Body `body`'s proportions file."""
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), 'specs', f'{body}-shape.json')


def load_shape(path):
    SHAPE.clear()
    SHAPE.update(DEFAULT)
    if os.path.exists(path):
        with open(path) as f:
            SHAPE.update(json.load(f))


def _chain_xy(points, z):
    pts = sorted(points, key=lambda v: v.z)
    zs = [p.z for p in pts]
    return np.interp(z, zs, [p.x for p in pts]), np.interp(z, zs, [p.y for p in pts])


def transform(name, p, S=None, alpha=None):
    """Part `name`'s points `p` (its mesh space: rest space for a skinned part, its joint's for a rigid one) under the
    proportions `S`. The fused body and its shells give `alpha`, each point's share of each of anatomy's PIECES: a
    point moves as each piece would move it, by its shares. A part the proportions do not name is left as it is."""
    S = S or SHAPE
    if alpha is not None:
        return sum(alpha[:, k:k + 1] * transform(piece, p, S) for k, piece in enumerate(PIECES) if alpha[:, k].any())
    base = name.split('.')[0]
    if base == 'skull':   # the body's own head, in rest space: sized about the head joint, then moved
        c = np.array(rest('head'))
        out = c + (p - c) * S.get('head', 1.0)
        out[:, 0] = c[0] + (out[:, 0] - c[0]) * S.get('head_w', 1.0)
        out[:, 1] += S.get('head_dy', 0.0)
        out[:, 2] += S.get('head_dz', 0.0)
        return out
    if base == 'torso':
        cy = np.interp(p[:, 2], *TORSO_LEAN)
        out = p.copy()
        t = np.clip((p[:, 2] - 1.12) / 0.16, 0.0, 1.0)
        t = t * t * (3 - 2 * t)
        out[:, 0] *= S['torso_w'] * (S.get('waist_w', 1.0) * (1 - t) + S.get('chest_w', 1.0) * t)
        zs = [row[0] for row in TORSO]
        out[:, 0] *= np.interp(p[:, 2], zs, S.get('torso_pw', [1.0] * len(zs)))
        out[:, 1] = cy + (p[:, 1] - cy) * S['torso_d'] * np.interp(p[:, 2], zs, S.get('torso_pd', [1.0] * len(zs)))
        back = np.interp(p[:, 2], zs, S.get('torso_pb', [1.0] * len(zs)))
        behind = (p[:, 1] > cy) & (back != 1.0)   # +y is behind: the seat drawn in alone (`torso_pb`), the belly left;
        out[behind, 1] = cy[behind] + (out[behind, 1] - cy[behind]) * back[behind]   # a body without it is untouched
        return out
    if base.startswith('arm_') or base.startswith('leg_'):
        s = base[-1]
        chain = ([rest(f'uarm_{s}'), rest(f'farm_{s}'), rest(f'hand_{s}')] if base.startswith('arm_')
                 else [rest(f'thigh_{s}'), rest(f'shin_{s}'), rest(f'foot_{s}')])
        cx, cy = _chain_xy(chain, p[:, 2])
        rows, key = (ARM, 'arm_p') if base.startswith('arm_') else (LEG, 'leg_p')
        zs = [row[0] for row in rows][::-1]   # the rows run down the limb; np.interp wants them rising
        prof = np.interp(p[:, 2], zs, list(S.get(key, [1.0] * len(rows)))[::-1])
        out = p.copy()
        k = S['arm_r' if base.startswith('arm_') else 'leg_r'] * prof
        out[:, 0] = cx + (p[:, 0] - cx) * k
        out[:, 1] = cy + (p[:, 1] - cy) * k
        if base.startswith('leg_'):   # the seat at the thigh's top drawn in behind alone (`leg_pb`), the front left
            back = np.interp(p[:, 2], zs, list(S.get('leg_pb', [1.0] * len(rows)))[::-1])
            behind = (p[:, 1] > cy) & (back != 1.0)
            out[behind, 1] = cy[behind] + (out[behind, 1] - cy[behind]) * back[behind]
        return out
    if base.startswith('hand_'):
        return p * S['hand']
    return p
