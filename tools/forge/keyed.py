"""The keyed moves: the stand, the walk, the flinch and the blade's attack, each keyed joint by joint, and the fall and
the body lying dead, played from the captured fall. The flinch and the attack take each view's own adjustment of
their keys (specs/view-adjustments.json), so each view draws its own pose, the attack's other side (views 5 to 7) its
twin's mirrored (`OTHER`); the stand and the walk are each one pose turned to every view, so neither wobbles as a
walker is circled.

Each stand and walk is one pose, with the blade carried in the right fist, forward and level at the hip, its point
ahead and its edge down (`carry_idle`, `carry_walk`), and empty-handed, the same with the right arm as free as the
left, hanging at rest or swinging against its leg (`idle`, `walk`)."""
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


OTHER = 5   # the first view of the other side: view k's twin on this side is 8 - k


def adjustment(move, view, frame):
    """A frame's adjustment of its keys; on the other side, its twin's mirrored."""
    if view < OTHER:
        return ADJUSTMENTS.get(f'{move}:{view}:{frame}', {})
    return _mirrored(ADJUSTMENTS.get(f'{move}:{8 - view}:{frame}', {}))


def _mirrored(adj):
    """Adjustment `adj` seen from the other side: each joint's turn on its twin, mirrored (`mirror_legs`); the body's
    turn, the blade's roll and each elbow's swivel the other way round; the fist and the point across."""
    out = {}
    for key, value in adj.items():
        if key == 'rot':
            out[key] = mirror_legs(value)
        elif key.startswith('elbow_'):
            out[_twin(key)] = -value
        elif key in ('turn', 'roll'):
            out[key] = -value
        elif key in ('fist', 'head'):
            out[key] = (-value[0], value[1])
        else:   # the slide along the haft
            out[key] = value
    return out


def _idle_pose(yaw):
    # at rest: the feet under the hips, the weight a little more on one, the knees soft, the trunk upright and the
    # head level; one pose turned to every view, as the walk is, so the figure stands still as it is circled
    return stance({
        'pelvis': (0, 0, 3), 'spine': (2, 0, -1), 'chest': (1, 0, -1), 'neck': (4, 0, 0), 'head': (-4, 0, 1),
        'thigh_R': (-2, 2, 4), 'shin_R': (3, 0, 0), 'foot_R': (0, 0, -6),
        'thigh_L': (1, -2, -3), 'shin_L': (5, 0, 0), 'foot_L': (2, 0, 6),
        'clav_L': (0, -2, 0), 'uarm_L': (4, -4, 0), 'farm_L': (-12, 0, 6),
        'clav_R': (0, 3, 0), 'uarm_R': (4, 4, 0), 'farm_R': (-12, 0, -6)}, yaw)


def idle(frame, view, yaw):
    """Standing empty-handed, both arms hanging at rest, the hands open."""
    return _idle_pose(yaw), {'fist': {'L': False, 'R': False}}


def carry_idle(frame, view, yaw):
    """Standing, the blade carried in the right fist."""
    p = _idle_pose(yaw)
    fist, line, edge, pole = IDLE_CARRY
    return p, {'right': hold(p, fist, line, edge, pole_r=pole), 'fist': {'L': False, 'R': True}}


# walk: contact, passing, contact, passing; the left leg leads on frame 0
WALK_LEGS = [
    {'thigh_L': (-24, -5, -6), 'shin_L': (6, 0, 0), 'foot_L': (-6, 0, 6),
     'thigh_R': (20, 5, 6), 'shin_R': (22, 0, 0), 'foot_R': (10, 0, -6)},
    {'thigh_L': (-4, -5, -6), 'shin_L': (4, 0, 0), 'foot_L': (2, 0, 6),
     'thigh_R': (-14, 5, 6), 'shin_R': (48, 0, 0), 'foot_R': (-6, 0, -6)},
]


def _twin(name):
    """The other side's joint of `name`: `_L` for `_R` and back; one on the middle is its own."""
    return name.replace('_L', '_X').replace('_R', '_L').replace('_X', '_R')


def mirror_legs(legs):
    """The other foot's step: the legs mirrored, as any joints' turns are."""
    return {_twin(j): (x, -y, -z) for j, (x, y, z) in legs.items()}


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


def _walk_pose(frame, yaw):
    # the free left arm as near the side as the right's carry: its fist as far out as the right fist
    arm = swing_left(frame)
    arm.update({'uarm_L': (arm['uarm_L'][0], -4, 0), 'farm_L': (-16, 0, 0), 'clav_R': (0, 6, 0),
                'uarm_R': (-arm['uarm_L'][0], 4, 0), 'farm_R': (-16, 0, 0)})   # the right's, free: against the left
    with posing.adjusted({}):
        return stance({**walk_legs(frame), **arm}, yaw)


def walk(frame, view, yaw):
    """Walking empty-handed, both arms swinging, each against its own leg, the hands open."""
    return _walk_pose(frame, yaw), {'fist': {'L': False, 'R': False}}


def carry_walk(frame, view, yaw):
    """Walking, the blade carried in the right fist, bobbing with the stride."""
    p = _walk_pose(frame, yaw)
    (x, y, z), line, edge, pole = WALK_CARRY
    bob = (0.0, 0.015, 0.0, 0.015)[frame]
    with posing.adjusted({}):
        return p, {'right': hold(p, (x, y, z + bob), line, edge, pole_r=pole), 'fist': {'L': False, 'R': True}}


def hurt(frame, view, yaw):
    """Knocked back: thrown onto the left leg, the right knee kicked up, the free arm flung straight out to the side,
    the right fist raised high and back over the right shoulder, as it is with a weapon in it."""
    with posing.adjusted(adjustment('hurt', view, 0) if view < OTHER else {}):   # keyed in body space: it turns
        p = stance({
            'pelvis': (-12, 0, 0), 'spine': (-16, 0, 4), 'chest': (-14, 0, 4), 'neck': (-8, 0, 0), 'head': (-20, 0, 0),
            'thigh_R': (-62, 12, 12), 'shin_R': (72, 0, 0), 'foot_R': (-10, 0, -6),
            'thigh_L': (12, -6, -8), 'shin_L': (10, 0, 0), 'foot_L': (2, 0, 6),
            'clav_L': (0, -14, 0), 'uarm_L': (-12, -82, 0), 'farm_L': (-6, 0, 0), 'clav_R': (0, 16, 0)}, yaw)
        hold(p, (-0.36, 0.04, 1.44), (-0.8, 0.22, 0.8), (1, 0, 0.8), pole_r=(-1, 0.3, -0.5))
    return p, {'fist': {'L': True, 'R': True}}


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
    """The blade's two-handed attack as each view keys it; the other side's views as their twin's, mirrored, the blade
    still in the right fist."""
    other = view >= OTHER
    with posing.adjusted(adjustment('blade_attack', view, frame)):
        turn, fist, point, depth, crouch, lean, edge = ATTACK[8 - view if other else view][frame]
        if other:
            turn, fist, point = -turn, (-fist[0], fist[1]), (-point[0], point[1])
        fist, point = tuple(posing.plus(fist, 'fist')), tuple(posing.plus(point, 'head'))
        bend = crouch * 220
        legs = {'thigh_L': (-14 - bend * 0.5, -14, -14), 'shin_L': (10 + bend, 0, 0), 'foot_L': (4 - bend * 0.5, 0, 10),
                'thigh_R': (16 - bend * 0.5, 14, 12), 'shin_R': (12 + bend, 0, 0), 'foot_R': (2 - bend * 0.5, 0, -8)}
        p = stance({
            'pelvis': (0, 0, 0), 'spine': (lean * 0.5, 0, 0), 'chest': (lean * 0.5, 0, 0), 'neck': (4, 0, 0),
            'head': (-6 - lean * 0.4, 0, 0), **(mirror_legs(legs) if other else legs)}, yaw + turn)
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
