"""The keyed moves: the stand, the walk, the flinch and the blade's attack, each keyed joint by joint, and the fall and
the body lying dead, played from the captured fall. The stand, the flinch and the attack take each view's own
adjustment of their keys (specs/view-adjustments.json), so each view draws its own pose; the walk is one pose turned
to every view, so it never wobbles as a walker is circled.

Each stand and walk comes two ways: empty-handed, both arms keyed and the hands open (`idle`, `walk`), and with the
blade carried in the right fist, forward and level at the hip, its point ahead and its edge down (`carry_idle`,
`carry_walk`)."""
import json
import os

from mathx import Matrix, Vector  # noqa: F401
import posing
from posing import captured, dropped_by, held, hold, root_matrix, stance

with open(os.path.join(posing.SPECS, 'view-adjustments.json')) as _f:
    ADJUSTMENTS = json.load(_f)   # '<move>:<view>:<frame>' -> the frame's adjustment (posing.py `ADJ`)

# the carry: the fist, the blade's line, its edge's way and the elbow's pole, walking and standing
WALK_CARRY = ((-0.35, -0.16, 0.86), (-0.10, -1.0, 0.02), (0.5, -0.1, -0.86), (-1.0, 0.3, -0.5))
IDLE_CARRY = ((-0.30, -0.28, 0.86), (-0.18, -1.0, 0.13), (0.5, -0.1, -0.86), (-1.0, 0.6, -0.3))
CARRIED = ('grip', 'haft', 'roll', 'slide', 'elbow_R')   # the adjustments that move a held weapon and its arm


def adjustment(move, view, frame, keep=None):
    """A frame's adjustment of its keys, only those named in `keep` if given."""
    adj = ADJUSTMENTS.get(f'{move}:{view}:{frame}', {})
    return {k: v for k, v in adj.items() if keep is None or k in keep}


def _idle_pose(view, yaw, empty):
    # the weight on one leg, its hip a little out and the spine set back over it, the carrying shoulder a little
    # lower, the head tilted and turned a few degrees: no two sides alike, as no one stands
    right = {'clav_R': (0, 3, 0), 'uarm_R': (4, 12, 0), 'farm_R': (-12, 0, -8)} if empty else {'clav_R': (0, 3, 0)}
    with posing.adjusted(adjustment('idle', view, 0, ('rot', 'turn'))):
        return stance({
            'pelvis': (0, 3, 10), 'spine': (4, -2, -4), 'chest': (2, 0, -4), 'neck': (6, 0, 2), 'head': (-8, 4, 3),
            'thigh_R': (-15, 14, 14), 'shin_R': (8, 0, 0), 'foot_R': (8, 0, -8),
            'thigh_L': (25, -2, -10), 'shin_L': (16, 0, 0), 'foot_L': (4, 0, 8),
            'clav_L': (0, -6, 0), 'uarm_L': (4, -12, 0), 'farm_L': (-12, 0, 8), **right}, yaw)


def idle(frame, view, yaw):
    """Standing empty-handed, the hands open at the sides."""
    return _idle_pose(view, yaw, True), {'fist': {'L': False, 'R': False}}


def carry_idle(frame, view, yaw):
    """Standing, the blade carried in the right fist."""
    p = _idle_pose(view, yaw, False)
    fist, line, edge, pole = IDLE_CARRY
    return p, {'right': hold(p, fist, line, edge, pole_r=pole), 'fist': {'L': False, 'R': True}}


# walk: contact, passing, contact, passing; the left leg leads on frame 0
WALK_LEGS = [
    {'thigh_L': (-24, -5, -6), 'shin_L': (6, 0, 0), 'foot_L': (-6, 0, 6),
     'thigh_R': (20, 5, 6), 'shin_R': (22, 0, 0), 'foot_R': (10, 0, -6)},
    {'thigh_L': (-4, -5, -6), 'shin_L': (4, 0, 0), 'foot_L': (2, 0, 6),
     'thigh_R': (-14, 5, 6), 'shin_R': (48, 0, 0), 'foot_R': (-6, 0, -6)},
]


def mirror_legs(legs):
    """The other foot's step: the legs mirrored."""
    out = {}
    for j, (x, y, z) in legs.items():
        out[j.replace('_L', '_X').replace('_R', '_L').replace('_X', '_R')] = (x, -y, -z)
    return out


def walk_legs(frame):
    """The walk's legs and trunk at `frame` (0 to 3)."""
    legs = WALK_LEGS[frame % 2] if frame < 2 else mirror_legs(WALK_LEGS[frame % 2])
    lead_left = frame in (0, 1)
    return {**legs, 'pelvis': (0, 0, -5 if lead_left else 5), 'spine': (8, 0, 0),
            'chest': (3, 0, 3 if lead_left else -3), 'neck': (6, 0, 0), 'head': (-8, 0, 0)}


def swing_left(frame):
    """The free left arm through the walk, as far back as forward."""
    swing = (16 if frame == 0 else -16 if frame == 2 else 0)
    return {'clav_L': (0, -6, 0), 'uarm_L': (swing, -15, 0), 'farm_L': (-16, 0, 8)}


def _walk_pose(frame, yaw, empty):
    arm = swing_left(frame)
    if empty:   # the right arm swinging against the left leg as the left arm swings against the right
        back = (-14 if frame == 0 else 11 if frame == 2 else 0)
        arm.update({'clav_R': (0, 6, 0), 'uarm_R': (back, 15, 0), 'farm_R': (-16, 0, -8)})
    else:   # the free left arm as near the side as the right's carry: its fist as far out as the right fist
        arm.update({'uarm_L': (arm['uarm_L'][0], -4, 0), 'farm_L': (-16, 0, 0), 'clav_R': (0, 6, 0)})
    with posing.adjusted({}):
        return stance({**walk_legs(frame), **arm}, yaw)


def walk(frame, view, yaw):
    """Walking empty-handed, both arms swinging, the hands open."""
    return _walk_pose(frame, yaw, True), {'fist': {'L': False, 'R': False}}


def carry_walk(frame, view, yaw):
    """Walking, the blade carried in the right fist, bobbing with the stride."""
    p = _walk_pose(frame, yaw, False)
    (x, y, z), line, edge, pole = WALK_CARRY
    bob = (0.0, 0.015, 0.0, 0.015)[frame]
    with posing.adjusted({}):
        return p, {'right': hold(p, (x, y, z + bob), line, edge, pole_r=pole), 'fist': {'L': False, 'R': True}}


def hurt(frame, view, yaw):
    """Knocked back: thrown onto the left leg, the right knee kicked up, both arms flung out to the sides."""
    with posing.adjusted(adjustment('hurt', view, 0, ('rot', 'turn'))):
        p = stance({
            'pelvis': (-12, 0, 0), 'spine': (-16, 0, 4), 'chest': (-14, 0, 4), 'neck': (-8, 0, 0), 'head': (-20, 0, 0),
            'thigh_R': (-62, 12, 12), 'shin_R': (72, 0, 0), 'foot_R': (-10, 0, -6),
            'thigh_L': (12, -6, -8), 'shin_L': (10, 0, 0), 'foot_L': (2, 0, 6),
            'clav_L': (0, -14, 0), 'uarm_L': (-12, -82, 0), 'farm_L': (-6, 0, 0),
            'clav_R': (0, 12, 0), 'uarm_R': (-20, 70, 0), 'farm_R': (-10, 0, 0)}, yaw)
    return p, {'fist': {'L': False, 'R': False}}


# The blade's attack, keyed per view: (turn, fist, the blade's point, depth, crouch, lean, edge). The turn in degrees
# past the view's angle; the right fist and the point as the viewer sees them (metres right and up from the ground
# under the body); the point away from the viewer (+) or toward them (-) where the blade is foreshortened; the
# crouch's depth and the trunk's lean; and the blade seen flat ('face') or edge on ('edge').
ATTACK = {
    0: [(0, (-0.506, 0.953), (-1.227, 1.273), 0, 0.04, 4, 'face'),
        (0, (-0.406, 0.809), (-1.303, 0.857), 0, 0.04, 4, 'face'),
        (0, (-0.409, 1.161), (-1.29, 1.161), 0, 0.04, 4, 'face'),
        (0, (-0.208, 1.626), (-0.448, 1.706), 1, 0.04, 4, 'face'),
        (0, (0.466, 1.546), (0.562, 1.866), -1, 0.04, 4, 'edge'),
        (0, (0.256, 1.065), (0.785, 1.241), 0, 0.04, 4, 'face')],
    1: [(0, (-0.306, 1.033), (-0.53, 1.273), 0, 0.04, 4, 'face'),
        (0, (-0.401, 0.889), (-0.689, 0.889), -1, 0.04, 4, 'face'),
        (0, (-0.485, 1.177), (-0.886, 1.161), -1, 0.04, 4, 'face'),
        (0, (-0.496, 1.546), (-0.977, 1.658), -1, 0.04, 4, 'face'),
        (0, (0.812, 1.786), (1.004, 1.898), 0, 0.04, 4, 'face'),
        (0, (0.812, 1.786), (1.004, 1.898), 0, 0.04, 4, 'edge')],
    2: [(0, (-0.096, 0.921), (-0.128, 0.761), 1, 0.04, 4, 'edge'),
        (0, (-0.096, 0.921), (-0.128, 0.761), -1, 0.04, 4, 'face'),
        (0, (0.424, 0.809), (0.424, 0.649), 0, 0.04, 4, 'edge'),
        (0, (-0.537, 1.434), (-1.018, 1.594), -1, 0.04, 4, 'face'),
        (0, (0.472, 1.754), (0.905, 1.962), 0, 0.04, 4, 'face'),
        (0, (0.416, 0.745), (0.448, 0.601), 0, 0.04, 4, 'face')],
    3: [(0, (0.57, 0.921), (1.163, 1.225), 0, 0.04, 4, 'face'),
        (0, (0.419, 0.857), (1.076, 0.857), -1, 0.04, 4, 'face'),
        (0, (0.415, 1.113), (0.719, 1.113), -1, 0.04, 4, 'face'),
        (0, (0.415, 1.113), (0.719, 1.113), 1, 0.04, 4, 'edge'),
        (0, (-0.275, 1.578), (-0.019, 1.834), 0, 0.04, 4, 'face'),
        (0, (0.001, 0.937), (-0.704, 1.193), -1, 0.04, 4, 'face')],
    4: [(0, (0.505, 0.921), (1.258, 1.241), -1, 0.04, 4, 'face'),
        (0, (0.432, 0.841), (1.297, 0.841), -1, 0.04, 4, 'edge'),
        (0, (0.378, 1.097), (1.115, 1.097), -1, 0.04, 4, 'face'),
        (0, (0.378, 1.097), (1.115, 1.097), -1, 0.04, 4, 'edge'),
        (0, (-0.444, 1.466), (-0.556, 1.947), 1, 0.04, 4, 'edge'),
        (0, (-0.258, 1.033), (-0.691, 1.161), -1, 0.04, 4, 'face')],
}
LEFT_UNDER = -0.09   # the left fist under the right on the hilt, toward the pommel


def attack(frame, view, yaw):
    """The blade's two-handed attack as each view keys it."""
    with posing.adjusted(adjustment('blade_attack', view, frame)):
        turn, fist, point, depth, crouch, lean, edge = ATTACK[view][frame]
        fist, point = tuple(posing.plus(fist, 'fist')), tuple(posing.plus(point, 'head'))
        bend = crouch * 220
        p = stance({
            'pelvis': (0, 0, 0), 'spine': (lean * 0.5, 0, 0), 'chest': (lean * 0.5, 0, 0), 'neck': (4, 0, 0),
            'head': (-6 - lean * 0.4, 0, 0),
            'thigh_L': (-14 - bend * 0.5, -14, -14), 'shin_L': (10 + bend, 0, 0), 'foot_L': (4 - bend * 0.5, 0, 10),
            'thigh_R': (16 - bend * 0.5, 14, 12), 'shin_R': (12 + bend, 0, 0), 'foot_R': (2 - bend * 0.5, 0, -8),
        }, yaw + turn)
        # screen to body space: the root turned by the yaw; the fist sits a little in front of the trunk
        R = root_matrix(p)
        to_body = R.inverted().to_3x3()
        fwd = R.to_3x3() @ Vector((0, -1, 0))
        fist_w = Vector((fist[0], 0, fist[1])) + Vector((fwd.x, fwd.y, 0)) * 0.28
        span = Vector((point[0] - fist[0], 0, point[1] - fist[1]))
        lift = max(posing.BLADE_REACH ** 2 - span.length_squared, 0.0) ** 0.5
        line_w = (span + Vector((0, lift * depth, 0))).normalized()
        if edge == 'face':
            edge_w = line_w.cross(Vector((0, 1, 0)))
            if edge_w.length < 1e-3:
                edge_w = Vector((1, 0, 0))
        else:
            edge_w = Vector((0, 1, 0))
        M = hold(p, R.inverted() @ fist_w, to_body @ line_w, to_body @ edge_w, left_at=LEFT_UNDER)
    return p, {'right': M, 'fist': {'L': True, 'R': True}}


# The fall: struck, the knees going, down hard and over onto the back, still. The fist lets the blade go as the body
# goes over, and it lies flat by the right hand
DEATH_FRAMES = 6
DEATH_DROP = 3   # the first frame the weapon lies on the ground


def death(frame, view, yaw):
    p = captured('death', frame, yaw)
    if frame < DEATH_DROP:   # still in the fist, its point sagging
        return p, {'right': held(p, (-0.15, -0.45, -0.88)), 'fist': {'L': False, 'R': True}}
    return p, {'right': dropped_by(p), 'fist': {'L': False, 'R': False}}


def dead(frame, view, yaw):
    """The body as it lies once fallen: the fall's last frame alone."""
    return death(DEATH_FRAMES - 1, view, yaw)
